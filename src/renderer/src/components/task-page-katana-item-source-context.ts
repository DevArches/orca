import type { KatanaAccount, KatanaWorkEntitySummary } from '../../../shared/katana-types'
import {
  normalizeTaskSourceContext,
  type TaskSourceContext
} from '../../../shared/task-source-context'

/**
 * Bind a clicked Katana item to the source context the composer creates a workspace from.
 *
 * Returning null is the difference between "click does nothing" and a workspace that
 * outlives the click, so every caller must treat null as a hard stop rather than a
 * default. The account must resolve: a context carrying an id no stored account matches
 * would create a workspace that can never read its own item back.
 */
export function bindTaskPageKatanaItemSourceContext(args: {
  item: KatanaWorkEntitySummary
  projectPublicId: string
  accounts: readonly KatanaAccount[]
  accountId: string | null
  sourceContext: TaskSourceContext | null
}): TaskSourceContext | null {
  if (args.sourceContext?.provider !== 'katana' || !args.projectPublicId) {
    return null
  }
  // With one account, an item need not name it; with several, an unnamed item is ambiguous
  // and guessing would silently bind the workspace to the wrong Katana server.
  const account = args.accountId
    ? args.accounts.find((candidate) => candidate.id === args.accountId)
    : args.accounts.length === 1
      ? args.accounts[0]
      : undefined
  if (!account) {
    return null
  }
  return normalizeTaskSourceContext({
    ...args.sourceContext,
    providerIdentity: {
      provider: 'katana',
      accountId: account.id,
      baseUrl: account.baseUrl,
      projectPublicId: args.projectPublicId
    },
    accountLabel: account.label || account.baseUrl
  })
}
