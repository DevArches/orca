import { describe, expect, it } from 'vitest'

import {
  buildKatanaStatusMeta,
  getKatanaItemStatusMeta,
  groupKatanaItemsByType
} from './katana-status-presentation'
import type { KatanaWorkEntitySummary, KatanaWorkStatus } from '../../../shared/katana-types'

function status(overrides: Partial<KatanaWorkStatus>): KatanaWorkStatus {
  return {
    statusId: 1,
    key: 'open',
    label: 'Open',
    category: 'prequest',
    color: '#888',
    position: 0,
    ...overrides
  } as KatanaWorkStatus
}

function item(overrides: Partial<KatanaWorkEntitySummary>): KatanaWorkEntitySummary {
  return {
    publicId: 'aaaaaaaaaa',
    type: 'ticket',
    title: 'An item',
    status: 'open',
    createdAt: '2026-08-17T10:02:09Z',
    updatedAt: '2026-08-17T10:02:09Z',
    ...overrides
  } as KatanaWorkEntitySummary
}

describe('buildKatanaStatusMeta', () => {
  it('keys by status key, not label, because Katana lets them diverge', () => {
    const meta = buildKatanaStatusMeta([
      status({ key: 'ready_to_invoice', label: 'Completed', category: 'reward' }),
      status({ key: 'paid', label: 'Closed', category: 'closed' })
    ])
    expect(meta.ready_to_invoice?.label).toBe('Completed')
    expect(meta.paid?.label).toBe('Closed')
    expect(meta.Completed).toBeUndefined()
  })

  it('gives terminal and in-flight categories distinct tones', () => {
    const meta = buildKatanaStatusMeta([
      status({ key: 'a', category: 'reward' }),
      status({ key: 'b', category: 'quest' }),
      status({ key: 'c', category: 'prequest' })
    ])
    expect(new Set([meta.a?.tone, meta.b?.tone, meta.c?.tone]).size).toBe(3)
  })
})

describe('getKatanaItemStatusMeta', () => {
  it('prefers the project status pool when the key is known', () => {
    const meta = buildKatanaStatusMeta([status({ key: 'open', label: 'Preparation' })])
    expect(getKatanaItemStatusMeta(item({ status: 'open' }), meta).label).toBe('Preparation')
  })

  it('falls back to the binary state for todos and questions, which have no status pool', () => {
    expect(getKatanaItemStatusMeta(item({ type: 'todo', status: 'done' }), {}).label).toBe('done')
    expect(getKatanaItemStatusMeta(item({ type: 'todo', status: 'done' }), {}).tone).not.toBe(
      getKatanaItemStatusMeta(item({ type: 'todo', status: 'open' }), {}).tone
    )
  })
})

describe('groupKatanaItemsByType', () => {
  it('orders sections and drops empty types', () => {
    const sections = groupKatanaItemsByType([
      item({ publicId: 'q', type: 'question' }),
      item({ publicId: 't', type: 'ticket' })
    ])
    expect(sections.map((section) => section.type)).toEqual(['ticket', 'question'])
  })
})
