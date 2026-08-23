import { useAppStore } from '@/store'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatTokens } from '@/components/stats/usage-formatters'
import type { ClaudeContextWindowUsage } from '../../../../shared/claude-statusline-context-window'

/** Latest statusline-reported context reading for a pane, or null when it never reported one. */
export function useClaudeContextForPane(
  paneKey: string,
  active = true
): ClaudeContextWindowUsage | null {
  return useAppStore((s) => (active ? (s.claudeContextByPaneKey[paneKey] ?? null) : null))
}

/**
 * Share of the model's context window this session has consumed, shown in the sidebar agent row.
 *
 * Why: the number Claude Code itself computes (input + cache read + cache write over the reported
 * window size), forwarded by the managed statusline — so it can't drift from what the CLI shows.
 */
export default function ClaudeContextMeter({
  usage
}: {
  usage: ClaudeContextWindowUsage
}): React.JSX.Element {
  const { usedPercentage, usedTokens, contextWindowSize } = usage
  // Why: auto-compact fires in the last stretch of the window, so escalate before the user is surprised by it.
  const critical = usedPercentage >= 90
  const warning = !critical && usedPercentage >= 75

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'shrink-0 select-none font-mono text-[10px] leading-none tabular-nums',
            critical ? 'text-red-400' : warning ? 'text-yellow-400' : 'text-muted-foreground/70'
          )}
        >
          {usedPercentage}%
        </span>
      </TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        <span>
          {`Context ${usedPercentage}% used - ${formatTokens(usedTokens)} of ${formatTokens(contextWindowSize)} tokens`}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}
