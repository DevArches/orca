import { describe, expect, it } from 'vitest'

import { bindTaskPageKatanaItemSourceContext } from './task-page-katana-item-source-context'
import type { KatanaAccount, KatanaWorkEntitySummary } from '../../../shared/katana-types'
import type { TaskSourceContext } from '../../../shared/task-source-context'

const ACCOUNT: KatanaAccount = {
  id: 'account-1',
  baseUrl: 'https://katana.example/mcp',
  label: 'Katana'
}

const OTHER_ACCOUNT: KatanaAccount = {
  id: 'account-2',
  baseUrl: 'https://other.example/mcp',
  label: 'Other'
}

const ITEM: KatanaWorkEntitySummary = {
  publicId: 'MweEa53hPk',
  type: 'ticket',
  title: 'Tracking export is missing rows',
  status: 'open',
  createdAt: '2026-08-17T10:02:09Z',
  updatedAt: '2026-08-19T10:04:00Z'
}

const CONTEXT: TaskSourceContext = {
  kind: 'task-source',
  provider: 'katana',
  projectId: 'katana:project',
  hostId: 'local'
}

function bind(overrides: Partial<Parameters<typeof bindTaskPageKatanaItemSourceContext>[0]> = {}) {
  return bindTaskPageKatanaItemSourceContext({
    item: ITEM,
    projectPublicId: 'lErjn1HX9V',
    accounts: [ACCOUNT],
    accountId: ACCOUNT.id,
    sourceContext: CONTEXT,
    ...overrides
  })
}

describe('bindTaskPageKatanaItemSourceContext', () => {
  it('binds the account and project onto the identity', () => {
    expect(bind()?.providerIdentity).toEqual({
      provider: 'katana',
      accountId: 'account-1',
      baseUrl: 'https://katana.example/mcp',
      projectPublicId: 'lErjn1HX9V'
    })
  })

  it('falls back to the only account when the item names none', () => {
    expect(bind({ accountId: null })?.providerIdentity).toMatchObject({ accountId: 'account-1' })
  })

  it('refuses to guess between several accounts', () => {
    expect(bind({ accountId: null, accounts: [ACCOUNT, OTHER_ACCOUNT] })).toBeNull()
  })

  it('refuses an account id that matches nothing stored', () => {
    expect(bind({ accountId: 'account-gone' })).toBeNull()
  })

  it('refuses a context belonging to another provider', () => {
    expect(bind({ sourceContext: { ...CONTEXT, provider: 'jira' } })).toBeNull()
  })

  it('refuses when the project is unknown', () => {
    expect(bind({ projectPublicId: '' })).toBeNull()
  })

  it('labels by account label, falling back to the base url', () => {
    expect(bind()?.accountLabel).toBe('Katana')
    expect(bind({ accounts: [{ ...ACCOUNT, label: '' }] })?.accountLabel).toBe(
      'https://katana.example/mcp'
    )
  })
})
