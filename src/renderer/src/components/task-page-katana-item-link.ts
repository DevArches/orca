import type { KatanaWorkEntitySummary, KatanaWorkEntityType } from '../../../shared/katana-types'

/** Katana's web routes are one path segment per entity type. */
const PATH_BY_TYPE: Record<KatanaWorkEntityType, string> = {
  todo: 'todos',
  question: 'questions',
  feature: 'features',
  ticket: 'tickets'
}

/**
 * Web URL for a Katana item, built on the account's endpoint origin.
 *
 * ponytail: the stored credential is Katana's API endpoint and its web UI is served from a
 * different host, so this path is right but the origin may not be — the link identifies the
 * item unambiguously without being guaranteed clickable. Give KatanaAccount an explicit
 * webBaseUrl (connect dialog + account store) when someone needs the link to open.
 * Deliberately not inferred from the API host: that convention is unverified, and a
 * confidently wrong URL would send an unattended agent to a 404.
 */
export function getKatanaItemUrl(
  baseUrl: string | null,
  projectPublicId: string,
  item: Pick<KatanaWorkEntitySummary, 'publicId' | 'type'>
): string | null {
  if (!baseUrl || !projectPublicId) {
    return null
  }
  let origin: string
  try {
    origin = new URL(baseUrl).origin
  } catch {
    return null
  }
  const segment = PATH_BY_TYPE[item.type]
  return segment ? `${origin}/projects/${projectPublicId}/${segment}/${item.publicId}` : null
}

/**
 * Workspace name seed. Katana public IDs are case-sensitive base62, so they are never
 * upper-cased the way Linear/Jira keys are — a different case is a different item.
 */
export function getKatanaItemWorkspaceSeed(
  item: Pick<KatanaWorkEntitySummary, 'publicId' | 'title'>
): string {
  const title = item.title.trim()
  return title ? `${item.publicId} ${title}` : item.publicId
}

/**
 * Prompt for running an item in an existing workspace.
 *
 * Names the public id rather than only the URL: the agent has Katana's MCP tools, and
 * looking the item up by id is more reliable than following a link whose origin this
 * build cannot guarantee (see getKatanaItemUrl).
 */
export function buildKatanaItemPrompt(
  item: Pick<KatanaWorkEntitySummary, 'publicId' | 'title' | 'type'>
): string {
  return [
    `Work on Katana ${item.type} ${item.publicId}: ${item.title}`.trim(),
    '',
    `Read the item first with katana_get_work_entity for ${item.publicId}, then implement it in the current workspace.`
  ].join('\n')
}
