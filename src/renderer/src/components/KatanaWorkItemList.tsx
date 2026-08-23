import React, { useMemo } from 'react'
import { AlertTriangle, ArrowRight, LoaderCircle } from 'lucide-react'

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
import type { KatanaProject, KatanaWorkEntitySummary } from '../../../shared/katana-types'

type KatanaWorkItemListProps = {
  checked: boolean
  connected: boolean
  error: string | null
  items: KatanaWorkEntitySummary[]
  loading: boolean
  onSelectProject: (projectPublicId: string) => void
  onStartWorkspace: (item: KatanaWorkEntitySummary) => void
  projects: KatanaProject[]
  selectedProjectId: string
}

const TYPE_LABELS: Record<KatanaWorkEntitySummary['type'], string> = {
  todo: 'Todo',
  question: 'Question',
  feature: 'Feature',
  ticket: 'Ticket'
}

function Centered({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="mt-4 flex items-center justify-center py-14">{children}</div>
}

export function KatanaWorkItemList({
  checked,
  connected,
  error,
  items,
  loading,
  onSelectProject,
  onStartWorkspace,
  projects,
  selectedProjectId
}: KatanaWorkItemListProps): React.JSX.Element {
  // Katana normalises status per type; group so a long list stays scannable without
  // pulling in the configurable per-project column order, which only features/tickets have.
  const sections = useMemo(() => {
    const byStatus = new Map<string, KatanaWorkEntitySummary[]>()
    for (const item of items) {
      const key = item.status || 'unknown'
      const bucket = byStatus.get(key)
      if (bucket) {
        bucket.push(item)
      } else {
        byStatus.set(key, [item])
      }
    }
    return [...byStatus.entries()]
  }, [items])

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
    <div className="mt-4">
      <div className="mb-3 flex items-center gap-2">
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

      {!error && !loading && items.length === 0 ? (
        <Centered>
          <p className="text-[13px] text-muted-foreground">
            {translate('components.KatanaWorkItemList.empty', 'No work items in this project.')}
          </p>
        </Centered>
      ) : null}

      <div className="divide-y divide-border/50">
        {sections.map(([status, statusItems]) => (
          <div key={status}>
            <div className="flex h-9 items-center bg-muted/35 px-3 text-[11px] text-muted-foreground">
              <span className="truncate">{status}</span>
              <span className="ml-2 shrink-0">{statusItems.length}</span>
            </div>
            {statusItems.map((item) => (
              <div
                key={item.publicId}
                className="group/row flex min-w-0 items-center gap-2 px-3 py-2 transition-colors hover:bg-accent"
              >
                <span className="shrink-0 rounded-full border border-border/50 bg-muted/35 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {TYPE_LABELS[item.type]}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                  {item.publicId}
                </span>
                <span className={cn('min-w-0 flex-1 truncate text-[13px]')}>{item.title}</span>
                <div className="flex shrink-0 items-center justify-end gap-1 md:opacity-0 md:transition-opacity md:group-hover/row:opacity-100 md:group-focus-within/row:opacity-100">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        aria-label={translate(
                          'components.KatanaWorkItemList.startWorkspace',
                          'Start a workspace for this item'
                        )}
                        onClick={() => onStartWorkspace(item)}
                        size="icon"
                        variant="ghost"
                      >
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {translate(
                        'components.KatanaWorkItemList.startWorkspace',
                        'Start a workspace for this item'
                      )}
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
