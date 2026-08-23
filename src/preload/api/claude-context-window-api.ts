import type { ClaudeContextWindowUsage } from '../../shared/claude-statusline-context-window'

export type ClaudeContextWindowApi = {
  /** Live per-pane context-window readings forwarded from the managed Claude statusline. */
  onSet: (callback: (usage: ClaudeContextWindowUsage) => void) => () => void
}
