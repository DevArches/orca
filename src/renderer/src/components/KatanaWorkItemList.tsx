import React, { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, CornerDownRight, LoaderCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import {
  getKatanaItemCategory,
  getKatanaItemStatusMeta,
  groupKatanaItemsByType,
  KATANA_CATEGORY_LABELS,
  KATANA_CATEGORY_ORDER,
  type KatanaCategory,
  type KatanaStatusMeta
} from './katana-status-presentation'
import type { KatanaProject, KatanaWorkEntitySummary } from '../../../shared/katana-types'

type KatanaWorkItemListProps = {
  checked: boolean
  connected: boolean
  currentWorkspaceName: string | null
  error: string | null
  items: KatanaWorkEntitySummary[]
  loading: boolean
  onSelectProject: (projectPublicId: string) => void
  onStartHere: (item: KatanaWorkEntitySummary) => void
  onStartWorktree: (item: KatanaWorkEntitySummary) => void
  projects: KatanaProject[]
  selectedProjectId: string
  statusCategories: Record<string, KatanaCategory>
  statusMeta: Record<string, KatanaStatusMeta>
}

function Centered({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="mt-4 flex items-center justify-center py-14">{children}</div>
}

function RowActions({
  currentWorkspaceName,
  item,
  onStartHere,
  onStartWorktree
}: {
  currentWorkspaceName: string | null
  item: KatanaWorkEntitySummary
  onStartHere: (item: KatanaWorkEntitySummary) => void
  onStartWorktree: (item: KatanaWorkEntitySummary) => void
}): React.JSX.Element {
  const hereLabel = currentWorkspaceName
    ? translate(
        'components.KatanaWorkItemList.startHere',
        'Work on this in {{workspace}} (no new worktree)',
        { workspace: currentWorkspaceName }
      )
    : translate(
        'components.KatanaWorkItemList.startHereUnavailable',
        'Open a workspace first to work on this without a new worktree'
      )
  return (
    <div className="flex shrink-0 items-center justify-end gap-1 md:opacity-0 md:transition-opacity md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100">
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={hereLabel}
            disabled={!currentWorkspaceName}
            onClick={() => onStartHere(item)}
            size="icon"
            variant="ghost"
          >
            <CornerDownRight className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{hereLabel}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            aria-label={translate(
              'components.KatanaWorkItemList.startWorktree',
              'Start this in a new worktree'
            )}
            onClick={() => onStartWorktree(item)}
            size="icon"
            variant="ghost"
          >
            <ArrowRight className="size-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {translate('components.KatanaWorkItemList.startWorktree', 'Start this in a new worktree')}
        </TooltipContent>
      </Tooltip>
    </div>
  )
}

export function KatanaWorkItemList({
  checked,
  connected,
  currentWorkspaceName,
  error,
  items,
  loading,
  onSelectProject,
  onStartHere,
  onStartWorktree,
  projects,
  selectedProjectId,
  statusCategories,
  statusMeta
}: KatanaWorkItemListProps): React.JSX.Element {
  // Default to Quest: the work actually in flight. Closed is the tab you opt into.
  const [category, setCategory] = useState<KatanaCategory>('quest')
  const countByCategory = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const item of items) {
      const key = getKatanaItemCategory(item, statusCategories)
      counts[key] = (counts[key] ?? 0) + 1
    }
    return counts
  }, [items, statusCategories])

  // Katana's four entity types have unrelated status vocabularies, so one flat
  // status-grouped list mixes scales that cannot be compared. Group by type first.
  const sections = useMemo(
    () =>
      groupKatanaItemsByType(
        items.filter((item) => getKatanaItemCategory(item, statusCategories) === category)
      ),
    [category, items, statusCategories]
  )

  if (!checked) {
    return (
      <Centered>
        <LoaderCircle className="size-5 animate-spin text-muted-foreground" />
      </Centered>
    )
  }

  if (!connected) {
    return (
      <Centered>
        <p className="text-[13px] text-muted-foreground">
          {translate(
            'components.KatanaWorkItemList.notConnected',
            'Connect Katana in Settings to see its work items here.'
          )}
        </p>
      </Centered>
    )
  }

  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex shrink-0 items-center gap-2">
        <Select value={selectedProjectId} onValueChange={onSelectProject}>
          <SelectTrigger className="h-8 w-[260px] text-[12px]">
            <SelectValue
              placeholder={translate(
                'components.KatanaWorkItemList.selectProject',
                'Select a project'
              )}
            />
          </SelectTrigger>
          <SelectContent>
            {projects.map((project) => (
              <SelectItem key={project.publicId} value={project.publicId}>
                {project.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loading ? <LoaderCircle className="size-4 animate-spin text-muted-foreground" /> : null}
      </div>

      <div className="mb-2 flex shrink-0 items-center gap-1 border-b border-border/50">
        {KATANA_CATEGORY_ORDER.map((tab) => {
          const active = tab === category
          const count = countByCategory[tab] ?? 0
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setCategory(tab)}
              aria-pressed={active}
              className={cn(
                '-mb-px flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-[12px] transition-colors',
                active
                  ? 'border-foreground/60 text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              <span>{KATANA_CATEGORY_LABELS[tab]}</span>
              <span className="text-[11px] text-muted-foreground/70">{count}</span>
            </button>
          )
        })}
      </div>

      {/* An empty list and a failed read must never look alike. */}
      {error ? (
        <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-destructive">
              {translate('components.KatanaWorkItemList.loadFailed', 'Couldn’t load Katana items')}
            </p>
            <p className="mt-0.5 break-words text-[11px] text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : null}

      {!error && !loading && sections.length === 0 ? (
        <Centered>
          <p className="text-[13px] text-muted-foreground">
            {items.length === 0
              ? translate('components.KatanaWorkItemList.empty', 'No work items in this project.')
              : translate(
                  'components.KatanaWorkItemList.emptyCategory',
                  'Nothing in {{category}}.',
                  { category: KATANA_CATEGORY_LABELS[category] }
                )}
          </p>
        </Centered>
      ) : null}

      <div className="scrollbar-sleek min-h-0 flex-1 space-y-4 overflow-y-auto">
        {sections.map((section) => (
          <section key={section.type}>
            <header className="flex h-8 items-center gap-2 border-b border-border/50 px-3">
              <h3 className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {section.label}
              </h3>
              <span className="text-[11px] text-muted-foreground/70">{section.items.length}</span>
            </header>
            <div className="divide-y divide-border/40">
              {section.items.map((item) => {
                const status = getKatanaItemStatusMeta(item, statusMeta)
                return (
                  <div
                    key={item.publicId}
                    className="group/row flex min-w-0 items-center gap-2 px-3 py-2 transition-colors hover:bg-accent"
                  >
                    <span
                      className={cn(
                        'w-[110px] shrink-0 truncate rounded-full border px-1.5 py-0.5 text-center text-[10px]',
                        status.tone
                      )}
                      title={status.label}
                    >
                      {status.label}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px]">{item.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground/70 max-md:!hidden">
                      {item.publicId}
                    </span>
                    <RowActions
                      currentWorkspaceName={currentWorkspaceName}
                      item={item}
                      onStartHere={onStartHere}
                      onStartWorktree={onStartWorktree}
                    />
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
