import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { getSecretStore } from '../../shared/secret-store'
import {
  CredentialDecryptionError,
  credentialFileHasContent,
  readStoredCredentialToken
} from '../integration-credential-file'
import type { KatanaAccount, KatanaAccountSelection } from '../../shared/katana-types'

export type KatanaAccountFile = {
  version: 1
  activeAccountId: string | null
  selectedAccountId: KatanaAccountSelection | null
  accounts: KatanaAccount[]
}

let cachedAccountFile: KatanaAccountFile | null = null
let accountFileLoaded = false
const cachedTokens = new Map<string, string>()
// Why: decrypt failures are recorded per account so getStatus can explain
// failing reads without re-touching the keychain on every status poll.
export const credentialErrors = new Map<string, string>()

function getOrcaDir(): string {
  return join(homedir(), '.orca')
}

function getAccountFilePath(): string {
  return join(getOrcaDir(), 'katana-accounts.json')
}

function getTokenPath(accountId: string): string {
  return join(getOrcaDir(), 'katana-tokens', `${Buffer.from(accountId).toString('base64url')}.enc`)
}

function ensureDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true })
  }
}

function emptyAccountFile(): KatanaAccountFile {
  return { version: 1, activeAccountId: null, selectedAccountId: null, accounts: [] }
}

export function hasStoredToken(accountId: string): boolean {
  return cachedTokens.has(accountId) || credentialFileHasContent(getTokenPath(accountId))
}

function normalizeAccount(input: unknown): KatanaAccount | null {
  if (!input || typeof input !== 'object') {
    return null
  }
  const record = input as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.baseUrl !== 'string') {
    return null
  }
  return {
    id: record.id,
    baseUrl: record.baseUrl,
    label: typeof record.label === 'string' && record.label ? record.label : record.baseUrl
  }
}

function readAccountFileFromDisk(): KatanaAccountFile {
  const path = getAccountFilePath()
  if (!existsSync(path)) {
    return emptyAccountFile()
  }
  try {
    const parsed = JSON.parse(
      readFileSync(path, { encoding: 'utf-8' })
    ) as Partial<KatanaAccountFile>
    const accounts = Array.isArray(parsed.accounts)
      ? parsed.accounts
          .map((account) => normalizeAccount(account))
          .filter((account): account is KatanaAccount => account !== null)
          .filter((account) => hasStoredToken(account.id))
      : []
    return { version: 1, accounts, ...resolveSelection(accounts, parsed) }
  } catch {
    return emptyAccountFile()
  }
}

function resolveSelection(
  accounts: KatanaAccount[],
  file: Pick<Partial<KatanaAccountFile>, 'activeAccountId' | 'selectedAccountId'>
): Pick<KatanaAccountFile, 'activeAccountId' | 'selectedAccountId'> {
  const activeAccountId =
    typeof file.activeAccountId === 'string' &&
    accounts.some((account) => account.id === file.activeAccountId)
      ? file.activeAccountId
      : (accounts[0]?.id ?? null)
  const selectedAccountId =
    file.selectedAccountId === 'all' ||
    (typeof file.selectedAccountId === 'string' &&
      accounts.some((account) => account.id === file.selectedAccountId))
      ? file.selectedAccountId
      : activeAccountId
  return { activeAccountId, selectedAccountId }
}

export function getAccountFile(): KatanaAccountFile {
  if (!accountFileLoaded || !cachedAccountFile) {
    cachedAccountFile = readAccountFileFromDisk()
    accountFileLoaded = true
  }
  return cachedAccountFile
}

export function writeAccountFile(file: KatanaAccountFile): void {
  ensureDir(getOrcaDir())
  // Why: an account without a stored token cannot authenticate, so it must
  // never survive a write — status would report it as connected.
  const accounts = file.accounts.filter((account) => hasStoredToken(account.id))
  cachedAccountFile = { version: 1, accounts, ...resolveSelection(accounts, file) }
  accountFileLoaded = true
  writeFileSync(getAccountFilePath(), JSON.stringify(cachedAccountFile, null, 2), {
    encoding: 'utf-8',
    mode: 0o600
  })
}

function writeEncryptedToken(path: string, token: string): void {
  if (getSecretStore().isEncryptionAvailable()) {
    writeFileSync(path, getSecretStore().encryptString(token), { mode: 0o600 })
    return
  }
  console.warn('[katana] secret encryption unavailable — storing token in plaintext')
  writeFileSync(path, token, { encoding: 'utf-8', mode: 0o600 })
}

export function readToken(accountId: string): string | null {
  const cached = cachedTokens.get(accountId)
  if (cached !== undefined) {
    return cached
  }
  const path = getTokenPath(accountId)
  if (!existsSync(path)) {
    return null
  }
  try {
    const token = readStoredCredentialToken('Katana', readFileSync(path))
    if (token) {
      cachedTokens.set(accountId, token)
    }
    credentialErrors.delete(accountId)
    return token
  } catch (error) {
    if (error instanceof CredentialDecryptionError) {
      credentialErrors.set(accountId, error.message)
      throw error
    }
    return null
  }
}

export function saveToken(accountId: string, token: string): void {
  ensureDir(getOrcaDir())
  ensureDir(join(getOrcaDir(), 'katana-tokens'))
  writeEncryptedToken(getTokenPath(accountId), token)
  cachedTokens.set(accountId, token)
  credentialErrors.delete(accountId)
}

export function deleteToken(accountId: string): void {
  cachedTokens.delete(accountId)
  credentialErrors.delete(accountId)
  try {
    unlinkSync(getTokenPath(accountId))
  } catch {
    // Token may not exist — safe to ignore.
  }
}
