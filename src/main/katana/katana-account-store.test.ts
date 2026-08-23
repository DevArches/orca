import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import type * as Os from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let tempHome = ''

type SecretStoreOptions = {
  encryptionAvailable?: boolean
  decryptString?: (value: Buffer) => string
}

async function loadStore(options: SecretStoreOptions = {}) {
  vi.resetModules()
  const { setSecretStore } = await import('../../shared/secret-store')
  setSecretStore({
    isEncryptionAvailable: () => options.encryptionAvailable ?? false,
    encryptString: (value) => Buffer.from(`enc:${value}`),
    decryptString:
      options.decryptString ?? ((value) => value.toString('utf-8').replace(/^enc:/, '')),
    describeProtectionGap: () => null
  })
  vi.doMock('os', async () => {
    const actual = await vi.importActual<typeof Os>('os')
    return { ...actual, homedir: () => tempHome }
  })
  return import('./katana-account-store')
}

function writeAccountsJson(accounts: { id: string; baseUrl: string }[]): void {
  mkdirSync(join(tempHome, '.orca'), { recursive: true })
  writeFileSync(
    join(tempHome, '.orca', 'katana-accounts.json'),
    JSON.stringify({
      version: 1,
      activeAccountId: accounts[0]?.id ?? null,
      selectedAccountId: accounts[0]?.id ?? null,
      accounts: accounts.map((account) => ({ ...account, label: account.id }))
    })
  )
}

function tokenPath(accountId: string): string {
  return join(
    tempHome,
    '.orca',
    'katana-tokens',
    `${Buffer.from(accountId).toString('base64url')}.enc`
  )
}

beforeEach(() => {
  tempHome = mkdtempSync(join(tmpdir(), 'orca-katana-store-'))
})

describe('katana account store', () => {
  it('encrypts the token when the OS keyring is available', async () => {
    const store = await loadStore({ encryptionAvailable: true })
    store.saveToken('acct-1', 'ktn_mcp_secret')

    expect(readFileSync(tokenPath('acct-1')).toString('utf-8')).toBe('enc:ktn_mcp_secret')
    expect(store.readToken('acct-1')).toBe('ktn_mcp_secret')
  })

  it('falls back to plaintext with a warning when encryption is unavailable', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const store = await loadStore({ encryptionAvailable: false })
    store.saveToken('acct-1', 'ktn_mcp_plain')

    expect(readFileSync(tokenPath('acct-1')).toString('utf-8')).toBe('ktn_mcp_plain')
    expect(warn).toHaveBeenCalledWith(
      '[katana] secret encryption unavailable — storing token in plaintext'
    )
    warn.mockRestore()
  })

  it('drops accounts without a stored token on read and on write', async () => {
    writeAccountsJson([
      { id: 'acct-1', baseUrl: 'https://one.example/mcp' },
      { id: 'acct-2', baseUrl: 'https://two.example/mcp' }
    ])
    mkdirSync(join(tempHome, '.orca', 'katana-tokens'), { recursive: true })
    writeFileSync(tokenPath('acct-1'), 'ktn_mcp_one')

    const store = await loadStore({ encryptionAvailable: false })
    expect(store.getAccountFile().accounts.map((account) => account.id)).toEqual(['acct-1'])

    store.writeAccountFile({
      version: 1,
      activeAccountId: 'acct-3',
      selectedAccountId: 'acct-3',
      accounts: [
        ...store.getAccountFile().accounts,
        { id: 'acct-3', baseUrl: 'https://three.example/mcp', label: 'three' }
      ]
    })
    const persisted = JSON.parse(
      readFileSync(join(tempHome, '.orca', 'katana-accounts.json'), 'utf-8')
    )
    expect(persisted.accounts.map((account: { id: string }) => account.id)).toEqual(['acct-1'])
    expect(persisted.activeAccountId).toBe('acct-1')
  })

  it('records a decrypt failure per account instead of re-hitting the keychain', async () => {
    mkdirSync(join(tempHome, '.orca', 'katana-tokens'), { recursive: true })
    // Control bytes prove the file is ciphertext, not a legacy plaintext token.
    writeFileSync(tokenPath('acct-1'), Buffer.from([0x01, 0x02, 0x03]))
    const store = await loadStore({
      encryptionAvailable: true,
      decryptString: () => {
        throw new Error('keychain denied')
      }
    })

    expect(() => store.readToken('acct-1')).toThrow(/Could not decrypt saved Katana credential/)
    expect(store.credentialErrors.get('acct-1')).toMatch(/Katana/)
    expect(store.hasStoredToken('acct-1')).toBe(true)
  })
})
