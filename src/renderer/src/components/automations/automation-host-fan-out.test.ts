import { describe, expect, it, vi, beforeEach } from 'vitest'
import type { Automation } from '../../../../shared/automations-types'
import {
  buildAutomationHostSources,
  buildAutomationSourceLabels,
  fetchAutomationsAcrossHosts,
  getAutomationSourceTarget
} from './automation-host-fan-out'
import { callRuntimeRpc } from '@/runtime/runtime-rpc-client'

vi.mock('@/runtime/runtime-rpc-client', () => ({
  callRuntimeRpc: vi.fn()
}))

const mockApi = {
  automations: {
    list: vi.fn(),
    listRuns: vi.fn()
  }
}

// @ts-expect-error test window mock
globalThis.window = { api: mockApi }

const rpc = vi.mocked(callRuntimeRpc)

function makeAutomation(id: string): Automation {
  // Remote servers report their own automations as hostId 'local' — local *to that
  // server*. That is exactly why the fetching source has to be tracked separately.
  return { id, name: id, runContext: { hostId: 'local' } } as unknown as Automation
}

beforeEach(() => {
  vi.clearAllMocks()
  mockApi.automations.list.mockResolvedValue([])
  mockApi.automations.listRuns.mockResolvedValue([])
})

describe('buildAutomationHostSources', () => {
  it('puts local first and includes every paired environment', () => {
    const sources = buildAutomationHostSources([
      { id: 'env-spark', name: 'spark' },
      { id: 'env-two', name: 'two' }
    ])
    expect(sources.map((s) => s.key)).toEqual([
      'local',
      'environment:env-spark',
      'environment:env-two'
    ])
    expect(sources[1]).toMatchObject({
      label: 'spark',
      target: { kind: 'environment', environmentId: 'env-spark' }
    })
  })

  it('returns just local when nothing is paired', () => {
    expect(buildAutomationHostSources([]).map((s) => s.key)).toEqual(['local'])
  })
})

describe('fetchAutomationsAcrossHosts', () => {
  it('merges automations and runs from every host', async () => {
    mockApi.automations.list.mockResolvedValue([makeAutomation('a')])
    mockApi.automations.listRuns.mockResolvedValue([{ id: 'r1' }])
    rpc.mockImplementation(async (_target, method) =>
      method === 'automation.list'
        ? ({ automations: [makeAutomation('b')] } as never)
        : ({ runs: [{ id: 'r2' }] } as never)
    )

    const result = await fetchAutomationsAcrossHosts(
      buildAutomationHostSources([{ id: 'env-spark', name: 'spark' }])
    )

    expect(result.automations.map((a) => a.id)).toEqual(['a', 'b'])
    expect(result.runs.map((r) => r.id)).toEqual(['r1', 'r2'])
    expect(result.sourceKeyByAutomationId.get('a')).toBe('local')
    expect(result.sourceKeyByAutomationId.get('b')).toBe('environment:env-spark')
    expect(result.unreachable).toEqual([])
  })

  it('keeps the reachable hosts when one is down, and reports it', async () => {
    mockApi.automations.list.mockResolvedValue([makeAutomation('a')])
    rpc.mockRejectedValue(new Error('server asleep'))

    const result = await fetchAutomationsAcrossHosts(
      buildAutomationHostSources([{ id: 'env-spark', name: 'spark' }])
    )

    expect(result.automations.map((a) => a.id)).toEqual(['a'])
    expect(result.unreachable.map((s) => s.label)).toEqual(['spark'])
  })

  it('does not let a duplicate id retarget an existing row', async () => {
    mockApi.automations.list.mockResolvedValue([makeAutomation('same')])
    rpc.mockImplementation(async (_target, method) =>
      method === 'automation.list'
        ? ({ automations: [makeAutomation('same')] } as never)
        : ({ runs: [] } as never)
    )

    const result = await fetchAutomationsAcrossHosts(
      buildAutomationHostSources([{ id: 'env-spark', name: 'spark' }])
    )

    expect(result.automations).toHaveLength(1)
    expect(result.sourceKeyByAutomationId.get('same')).toBe('local')
  })
})

describe('getAutomationSourceTarget', () => {
  it('resolves the fetching host, not the automation runContext', async () => {
    mockApi.automations.list.mockResolvedValue([])
    rpc.mockImplementation(async (_target, method) =>
      method === 'automation.list'
        ? ({ automations: [makeAutomation('b')] } as never)
        : ({ runs: [] } as never)
    )

    const result = await fetchAutomationsAcrossHosts(
      buildAutomationHostSources([{ id: 'env-spark', name: 'spark' }])
    )

    // runContext.hostId is 'local' on this automation; the source must still win.
    expect(getAutomationSourceTarget('b', result, { kind: 'local' })).toEqual({
      kind: 'environment',
      environmentId: 'env-spark'
    })
    expect(buildAutomationSourceLabels(result).get('b')).toBe('spark')
  })

  it('falls back when the automation is unknown', () => {
    const empty = { sourceKeyByAutomationId: new Map(), sourceByKey: new Map() }
    expect(getAutomationSourceTarget('missing', empty, { kind: 'local' })).toEqual({
      kind: 'local'
    })
  })
})
