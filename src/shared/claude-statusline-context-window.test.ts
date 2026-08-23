import { describe, expect, it } from 'vitest'
import { parseClaudeStatusLineContextWindow } from './claude-statusline-context-window'

function body(payload: unknown, paneKey = 'tab-1:leaf-1'): Record<string, string> {
  return { paneKey, payload: JSON.stringify(payload) }
}

describe('parseClaudeStatusLineContextWindow', () => {
  it('reads the CLI-reported percentage and totals', () => {
    expect(
      parseClaudeStatusLineContextWindow(
        body({
          context_window: {
            total_input_tokens: 96_000,
            total_output_tokens: 4_000,
            context_window_size: 200_000,
            used_percentage: 48,
            remaining_percentage: 52
          }
        })
      )
    ).toEqual({
      paneKey: 'tab-1:leaf-1',
      usedPercentage: 48,
      usedTokens: 96_000,
      contextWindowSize: 200_000
    })
  })

  it('derives a percentage when the CLI has not computed one yet', () => {
    // Why: used_percentage is null until the session's first API response.
    expect(
      parseClaudeStatusLineContextWindow(
        body({
          context_window: {
            total_input_tokens: 20_000,
            context_window_size: 200_000,
            used_percentage: null
          }
        })
      )?.usedPercentage
    ).toBe(10)
  })

  it('clamps a drifting percentage into 0-100', () => {
    expect(
      parseClaudeStatusLineContextWindow(
        body({
          context_window: {
            total_input_tokens: 300_000,
            context_window_size: 200_000,
            used_percentage: 150
          }
        })
      )?.usedPercentage
    ).toBe(100)
  })

  it('returns null without a pane key, a context window, or a usable window size', () => {
    expect(
      parseClaudeStatusLineContextWindow(
        body({ context_window: { total_input_tokens: 1, context_window_size: 200_000 } }, '')
      )
    ).toBeNull()
    expect(parseClaudeStatusLineContextWindow(body({ rate_limits: {} }))).toBeNull()
    expect(
      parseClaudeStatusLineContextWindow(
        body({ context_window: { total_input_tokens: 1, context_window_size: 0 } })
      )
    ).toBeNull()
    expect(parseClaudeStatusLineContextWindow({ paneKey: 'a:b', payload: 'not json' })).toBeNull()
  })
})
