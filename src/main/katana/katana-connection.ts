import { createHash } from 'node:crypto'
import { CredentialDecryptionError } from '../integration-credential-file'
import { KatanaClient, KatanaError } from './katana-client'
import {
  credentialErrors,
  deleteToken,
  getAccountFile,
  hasStoredToken,
  readToken,
  saveToken,
  writeAccountFile
} from './katana-account-store'
import type {
  KatanaAccount,
  KatanaAccountSelection,
  KatanaConnectArgs,
  KatanaConnectionStatus,
  KatanaProject,
  KatanaStatusEntityType,
  KatanaWorkEntityDetail,
  KatanaWorkEntityPage,
  KatanaWorkEntityQuery,
  KatanaWorkStatus
} from '../../shared/katana-types'

// Why: each client owns an MCP handshake, so rebuilding one per call would
// re-initialize the session on every read.
const clients = new Map<string, { token: string; client: KatanaClient }>()

export function normalizeKatanaBaseUrl(value: string): string {
  const url = new URL(value.trim())
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Unsupported protocol')
  }
  // Katana's MCP endpoint is a fixed path; a bare origin is the common paste.
  const path = url.pathname.replace(/\/+$/, '') || '/mcp'
  return `${url.origin}${path}`
}

function accountIdFor(baseUrl: string): string {
  return createHash('sha256').update(baseUrl).digest('hex').slice(0, 16)
}

function defaultLabel(baseUrl: string): string {
  try {
    return new URL(baseUrl).host
  } catch {
    return baseUrl
  }
}

function clientFor(account: KatanaAccount, token: string): KatanaClient {
  const cached = clients.get(account.id)
  if (cached && cached.token === token) {
    return cached.client
  }
  const client = new KatanaClient({ baseUrl: account.baseUrl, token })
  clients.set(account.id, { token, client })
  return client
}

export type KatanaAccountClient = { account: KatanaAccount; client: KatanaClient }

export function getClients(selection?: KatanaAccountSelection | null): KatanaAccountClient[] {
  const file = getAccountFile()
  const selected = selection ?? file.selectedAccountId ?? file.activeAccountId
  const isAllSelection = selected === 'all'
  const accounts = isAllSelection
    ? file.accounts
    : file.accounts.filter((account) => account.id === (selected ?? file.activeAccountId))

  return accounts.flatMap((account) => {
    let token: string | null
    try {
      token = readToken(account.id)
    } catch (error) {
      // Why: under 'all' one un-decryptable account must not collapse reads for
      // the healthy ones; readToken already recorded it for getStatus.
      if (isAllSelection && error instanceof CredentialDecryptionError) {
        return []
      }
      throw error
    }
    return token ? [{ account, client: clientFor(account, token) }] : []
  })
}

function requireClient(accountId?: KatanaAccountSelection): KatanaAccountClient {
  const client = getClients(accountId)[0]
  if (!client) {
    throw new Error('Not connected to Katana.')
  }
  return client
}

export function getStatus(): KatanaConnectionStatus {
  const file = getAccountFile()
  const accounts = file.accounts.filter((account) => hasStoredToken(account.id))
  const active = accounts.find((account) => account.id === file.activeAccountId) ?? accounts[0]
  const credentialError = accounts
    .map((account) => credentialErrors.get(account.id))
    .find((message) => message !== undefined)
  return {
    connected: accounts.length > 0,
    accounts,
    activeAccountId: active?.id ?? null,
    selectedAccountId: file.selectedAccountId ?? active?.id ?? null,
    ...(credentialError ? { credentialError } : {})
  }
}

export async function connect(
  args: KatanaConnectArgs
): Promise<{ ok: true; account: KatanaAccount } | { ok: false; error: string }> {
  let baseUrl: string
  try {
    baseUrl = normalizeKatanaBaseUrl(args.baseUrl)
  } catch {
    return { ok: false, error: 'Enter a valid Katana MCP URL.' }
  }
  const token = args.token.trim()
  if (!token) {
    return { ok: false, error: 'Personal access token is required.' }
  }

  const account: KatanaAccount = {
    id: accountIdFor(baseUrl),
    baseUrl,
    label: args.label?.trim() || defaultLabel(baseUrl)
  }
  try {
    // Cheapest authenticated call Katana exposes; proves the PAT before we store it.
    await new KatanaClient({ baseUrl, token }).listProjects({ limit: 1 })
  } catch (error) {
    return { ok: false, error: describeError(error) }
  }

  saveToken(account.id, token)
  clients.delete(account.id)
  const file = getAccountFile()
  writeAccountFile({
    version: 1,
    activeAccountId: account.id,
    selectedAccountId: account.id,
    accounts: [account, ...file.accounts.filter((entry) => entry.id !== account.id)]
  })
  return { ok: true, account }
}

export function disconnect(accountId?: string): void {
  const file = getAccountFile()
  const ids = accountId ? [accountId] : file.accounts.map((account) => account.id)
  for (const id of ids) {
    deleteToken(id)
    clients.delete(id)
  }
  writeAccountFile({
    version: 1,
    activeAccountId: file.activeAccountId,
    selectedAccountId: file.selectedAccountId,
    accounts: file.accounts.filter((account) => !ids.includes(account.id))
  })
}

export function selectAccount(accountId: KatanaAccountSelection): KatanaConnectionStatus {
  const file = getAccountFile()
  if (accountId !== 'all' && !file.accounts.some((account) => account.id === accountId)) {
    return getStatus()
  }
  writeAccountFile({
    ...file,
    activeAccountId: accountId === 'all' ? file.activeAccountId : accountId,
    selectedAccountId: accountId
  })
  return getStatus()
}

export async function testConnection(
  accountId?: string
): Promise<{ ok: true; account: KatanaAccount } | { ok: false; error: string }> {
  try {
    const { account, client } = requireClient(accountId)
    await client.listProjects({ limit: 1 })
    return { ok: true, account }
  } catch (error) {
    return { ok: false, error: describeError(error) }
  }
}

export async function listProjects(accountId?: KatanaAccountSelection): Promise<KatanaProject[]> {
  const accountClients = getClients(accountId)
  const results = await Promise.all(
    accountClients.map(async ({ account, client }) => {
      try {
        return (await client.listProjects()).map((project) => ({
          ...project,
          accountId: account.id,
          accountLabel: account.label
        }))
      } catch (error) {
        // Why: one unreachable server must not empty the list for the others;
        // a single-account read still surfaces the error.
        if (accountClients.length === 1) {
          throw error
        }
        return []
      }
    })
  )
  return results.flat()
}

export function listWorkStatuses(
  projectPublicId: string,
  entityType: KatanaStatusEntityType,
  accountId?: string
): Promise<KatanaWorkStatus[]> {
  return requireClient(accountId).client.listWorkStatuses(projectPublicId, entityType)
}

export function listWorkEntities(
  query: KatanaWorkEntityQuery,
  accountId?: string
): Promise<KatanaWorkEntityPage> {
  return requireClient(accountId).client.listWorkEntities(query)
}

export function getWorkEntity(
  publicId: string,
  projectPublicId?: string,
  accountId?: string
): Promise<KatanaWorkEntityDetail> {
  return requireClient(accountId).client.getWorkEntity(publicId, projectPublicId)
}

function describeError(error: unknown): string {
  if (error instanceof KatanaError) {
    return error.detail ? `${error.message} (${error.detail})` : error.message
  }
  return error instanceof Error ? error.message : 'Connection failed.'
}
