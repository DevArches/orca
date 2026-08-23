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
  const done = item.status === 'done' || item.status === 'answered' || item.status === 'completed'
  return {
    label: item.status || 'unknown',
    tone: done ? toneForCategory('reward') : toneForCategory('prequest')
  }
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
