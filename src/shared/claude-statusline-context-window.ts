// Why: Claude Code pipes `context_window` to the statusLine command on every turn, alongside
// the `rate_limits` this pipe already carries (see claude-statusline-rate-limits.ts). Reading it
// gives a live per-pane context gauge for free — no transcript tailing, and no model→window
// table to maintain, because the CLI reports its own `context_window_size`.

export type ClaudeContextWindowUsage = {
  /** `${tabId}:${leafId}` of the reporting pane. */
  paneKey: string
  /** 0-100. Matches the CLI's own arithmetic: (input + cache read + cache write) / window. */
  usedPercentage: number
  usedTokens: number
  contextWindowSize: number
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * Parses the form-encoded body posted by the managed Claude statusline script.
 * Returns null when the payload carries no usable context-window reading.
 */
export function parseClaudeStatusLineContextWindow(body: unknown): ClaudeContextWindowUsage | null {
  if (typeof body !== 'object' || body === null) {
    return null
  }
  const fields = body as { payload?: unknown; paneKey?: unknown }
  const paneKey = typeof fields.paneKey === 'string' ? fields.paneKey.trim() : ''
  if (!paneKey || typeof fields.payload !== 'string' || !fields.payload) {
    return null
  }
  let payload: unknown
  try {
    payload = JSON.parse(fields.payload)
  } catch {
    return null
  }
  if (typeof payload !== 'object' || payload === null) {
    return null
  }
  const contextWindow = (payload as { context_window?: unknown }).context_window
  if (typeof contextWindow !== 'object' || contextWindow === null) {
    return null
  }
  const raw = contextWindow as {
    total_input_tokens?: unknown
    context_window_size?: unknown
    used_percentage?: unknown
  }
  const contextWindowSize = finiteNumber(raw.context_window_size)
  const usedTokens = finiteNumber(raw.total_input_tokens)
  if (contextWindowSize === undefined || contextWindowSize <= 0 || usedTokens === undefined) {
    return null
  }
  // Why: used_percentage is null until the session's first API response; derive it from the
  // token totals so a fresh pane reads 0% instead of going dark.
  const reported = finiteNumber(raw.used_percentage)
  const usedPercentage = reported ?? Math.round((usedTokens / contextWindowSize) * 100)
  return {
    paneKey,
    usedPercentage: Math.min(100, Math.max(0, usedPercentage)),
    usedTokens: Math.max(0, usedTokens),
    contextWindowSize
  }
}
