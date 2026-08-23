import type { KatanaWorkEntitySummary, KatanaWorkStatus } from '../../../shared/katana-types'

export type KatanaStatusMeta = { label: string; tone: string }

/**
 * Katana's four status categories, in workflow order.
 *
 * Tones follow the Jira convention rather than Katana's per-status hex colours: the
 * server colours are arbitrary per project and would not stay legible in both themes.
 */
function toneForCategory(category: string): string {
  if (category === 'reward') {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
  }
  if (category === 'quest') {
    return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-200'
  }
  if (category === 'closed') {
    return 'border-border/50 bg-muted/60 text-muted-foreground line-through'
  }
  return 'border-border/50 bg-muted/40 text-muted-foreground'
}

/**
 * Status key -> label + tone.
 *
 * Keyed by status key, never by label: Katana lets the two diverge hard (`ready_to_invoice`
 * is labelled "Completed", `paid` is labelled "Closed"), so deriving one from the other
 * mislabels real items.
 */
export function buildKatanaStatusMeta(
  statuses: readonly KatanaWorkStatus[]
): Record<string, KatanaStatusMeta> {
  const meta: Record<string, KatanaStatusMeta> = {}
  for (const status of statuses) {
    meta[status.key] = { label: status.label, tone: toneForCategory(status.category) }
  }
  return meta
}

/**
 * Todos and questions have no configurable statuses — Katana normalises them to a binary
 * done/open, so they are presented from that rather than looked up in the status pool.
 */
export function getKatanaItemStatusMeta(
  item: KatanaWorkEntitySummary,
  statusMeta: Record<string, KatanaStatusMeta>
): KatanaStatusMeta {
  const known = statusMeta[item.status]
  if (known) {
    return known
  }
  return {
    label: item.status || 'unknown',
    tone: toneForCategory(isKatanaBinaryDone(item.status) ? 'reward' : 'prequest')
  }
}

export type KatanaCategory = 'prequest' | 'quest' | 'reward' | 'closed'

/** Tab order, matching Katana's own project board left to right. */
export const KATANA_CATEGORY_ORDER: readonly KatanaCategory[] = [
  'prequest',
  'quest',
  'reward',
  'closed'
]

export const KATANA_CATEGORY_LABELS: Record<KatanaCategory, string> = {
  prequest: 'Prequest',
  quest: 'Quest',
  reward: 'Reward',
  closed: 'Closed'
}

/**
 * Category for an item, mirroring Katana's board.
 *
 * Todos and questions have no status pool, so Katana buckets them by done-ness:
 * closed once completed/answered, quest otherwise. Features and tickets resolve
 * through the project's statuses, and an unknown or stale key falls back to
 * prequest so the item still appears somewhere rather than vanishing from every tab.
 */
export function getKatanaItemCategory(
  item: KatanaWorkEntitySummary,
  statusCategories: Record<string, KatanaCategory>
): KatanaCategory {
  if (item.type === 'todo' || item.type === 'question') {
    return isKatanaBinaryDone(item.status) ? 'closed' : 'quest'
  }
  return statusCategories[item.status] ?? 'prequest'
}

export function buildKatanaStatusCategories(
  statuses: readonly KatanaWorkStatus[]
): Record<string, KatanaCategory> {
  const categories: Record<string, KatanaCategory> = {}
  for (const status of statuses) {
    if (KATANA_CATEGORY_ORDER.includes(status.category as KatanaCategory)) {
      categories[status.key] = status.category as KatanaCategory
    }
  }
  return categories
}

function isKatanaBinaryDone(status: string): boolean {
  return status === 'done' || status === 'answered' || status === 'completed'
}

export const KATANA_TYPE_ORDER: readonly KatanaWorkEntitySummary['type'][] = [
  'ticket',
  'feature',
  'todo',
  'question'
]

export const KATANA_TYPE_LABELS: Record<KatanaWorkEntitySummary['type'], string> = {
  ticket: 'Tickets',
  feature: 'Features',
  todo: 'Todos',
  question: 'Questions'
}

/** Group items by entity type, in KATANA_TYPE_ORDER, dropping types with nothing in them. */
export function groupKatanaItemsByType(
  items: readonly KatanaWorkEntitySummary[]
): { type: KatanaWorkEntitySummary['type']; label: string; items: KatanaWorkEntitySummary[] }[] {
  return KATANA_TYPE_ORDER.map((type) => ({
    type,
    label: KATANA_TYPE_LABELS[type],
    items: items.filter((item) => item.type === type)
  })).filter((section) => section.items.length > 0)
}
