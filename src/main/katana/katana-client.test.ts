import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KatanaClient, KatanaError } from './katana-client'

const ENDPOINT = 'https://katana.example.dev/mcp'
const SESSION_ID = 'session-abc'
const OLD_FETCH = globalThis.fetch

type RpcPayload = {
  id?: number
  method: string
  params?: Record<string, unknown>
}

type RecordedCall = { payload: RpcPayload; sessionId: string | null; authorization: string | null }

type Responder = (payload: RpcPayload, call: number) => Response

let calls: RecordedCall[] = []

function installFetch(respond: Responder): ReturnType<typeof vi.fn> {
  const mock = vi.fn(async (_url: string, init: RequestInit) => {
    const payload = JSON.parse(String(init.body)) as RpcPayload
    const headers = new Headers(init.headers)
    calls.push({
      payload,
      sessionId: headers.get('mcp-session-id'),
      authorization: headers.get('authorization')
    })
    return respond(payload, calls.length)
  })
  globalThis.fetch = mock as unknown as typeof globalThis.fetch
  return mock
}

function jsonRpcBody(id: number | undefined, result: unknown): string {
  return JSON.stringify({ jsonrpc: '2.0', id: id ?? 1, result })
}

function toolContent(payload: unknown, isError = false): unknown {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload) }],
    ...(isError ? { isError } : {})
  }
}

function sseReply(id: number | undefined, result: unknown, headers: HeadersInit = {}): Response {
  return new Response(`event: message\ndata: ${jsonRpcBody(id, result)}\n\n`, {
    status: 200,
    headers: { 'content-type': 'text/event-stream', ...headers }
  })
}

function jsonReply(id: number | undefined, result: unknown, headers: HeadersInit = {}): Response {
  return new Response(jsonRpcBody(id, result), {
    status: 200,
    headers: { 'content-type': 'application/json', ...headers }
  })
}

function acceptedNotification(): Response {
  return new Response('', { status: 202 })
}

/** Handshake that hands out SESSION_ID, then one scripted tools/call reply. */
function handshakeThen(toolReply: (payload: RpcPayload, call: number) => Response): Responder {
  return (payload, call) => {
    if (payload.method === 'initialize') {
      return sseReply(
        payload.id,
        { protocolVersion: '2025-06-18' },
        { 'mcp-session-id': SESSION_ID }
      )
    }
    if (payload.method === 'notifications/initialized') {
      return acceptedNotification()
    }
    return toolReply(payload, call)
  }
}

function client(): KatanaClient {
  return new KatanaClient({ baseUrl: ENDPOINT, token: 'ktn_mcp_secret' })
}

function katanaError(error: unknown): KatanaError {
  expect(error).toBeInstanceOf(KatanaError)
  return error as KatanaError
}

beforeEach(() => {
  calls = []
})

afterEach(() => {
  globalThis.fetch = OLD_FETCH
  vi.restoreAllMocks()
})

describe('handshake', () => {
  it('initializes and notifies before the first tool call', async () => {
    installFetch(handshakeThen((payload) => sseReply(payload.id, toolContent({ items: [] }))))

    await client().listProjects()

    expect(calls.map((entry) => entry.payload.method)).toEqual([
      'initialize',
      'notifications/initialized',
      'tools/call'
    ])
    expect(calls[0]?.payload.params).toMatchObject({ protocolVersion: '2025-06-18' })
    expect(calls[1]?.payload.id).toBeUndefined()
    expect(calls.every((entry) => entry.authorization === 'Bearer ktn_mcp_secret')).toBe(true)
  })

  it('carries the issued session id and reuses the session across calls', async () => {
    installFetch(handshakeThen((payload) => sseReply(payload.id, toolContent({ items: [] }))))

    const katana = client()
    await katana.listProjects()
    await katana.listProjects()

    expect(calls[0]?.sessionId).toBeNull()
    expect(calls.slice(1).every((entry) => entry.sessionId === SESSION_ID)).toBe(true)
    expect(calls.filter((entry) => entry.payload.method === 'initialize')).toHaveLength(1)
    expect(calls).toHaveLength(4)
  })

  it('re-handshakes once when the server has forgotten the session', async () => {
    installFetch((payload, call) => {
      if (payload.method === 'initialize') {
        return sseReply(payload.id, {}, { 'mcp-session-id': `${SESSION_ID}-${call}` })
      }
      if (payload.method === 'notifications/initialized') {
        return acceptedNotification()
      }
      return call === 3
        ? new Response('session expired', { status: 404 })
        : sseReply(payload.id, toolContent({ items: [{ publicId: 'p1' }] }))
    })

    const projects = await client().listProjects()

    expect(projects).toEqual([{ publicId: 'p1' }])
    expect(calls.filter((entry) => entry.payload.method === 'initialize')).toHaveLength(2)
  })

  it('re-handshakes when the server rejects a call as uninitialized', async () => {
    installFetch((payload, call) => {
      if (payload.method === 'initialize') {
        return sseReply(payload.id, {}, { 'mcp-session-id': SESSION_ID })
      }
      if (payload.method === 'notifications/initialized') {
        return acceptedNotification()
      }
      if (call === 3) {
        return new Response(
          JSON.stringify({
            jsonrpc: '2.0',
            id: payload.id,
            error: {
              code: -32600,
              message: 'method "tools/call" is invalid during session initialization'
            }
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      }
      return sseReply(payload.id, toolContent({ items: [] }))
    })

    await expect(client().listProjects()).resolves.toEqual([])
    expect(calls.filter((entry) => entry.payload.method === 'initialize')).toHaveLength(2)
  })
})

describe('reply parsing', () => {
  it('reads a payload out of an SSE stream', async () => {
    installFetch(
      handshakeThen((payload) =>
        sseReply(
          payload.id,
          toolContent({ items: [{ publicId: 'a', name: 'Alpha', isActive: true }] })
        )
      )
    )

    await expect(client().listProjects()).resolves.toEqual([
      { publicId: 'a', name: 'Alpha', isActive: true }
    ])
  })

  it('reads a payload out of a bare JSON body', async () => {
    installFetch(
      handshakeThen((payload) =>
        jsonReply(
          payload.id,
          toolContent({ items: [{ publicId: 'b', name: 'Beta', isActive: false }] })
        )
      )
    )

    await expect(client().listProjects()).resolves.toEqual([
      { publicId: 'b', name: 'Beta', isActive: false }
    ])
  })

  it('fails loudly when the reply carries no JSON-RPC message', async () => {
    installFetch(handshakeThen(() => new Response(': keep-alive\n\n', { status: 200 })))

    const error = katanaError(
      await client()
        .listProjects()
        .catch((cause: unknown) => cause)
    )
    expect(error.kind).toBe('transport')
  })
})

describe('read calls', () => {
  it('lists work statuses for one entity type', async () => {
    installFetch(
      handshakeThen((payload) =>
        sseReply(
          payload.id,
          toolContent({
            items: [
              {
                statusId: 46,
                key: 'ready_to_invoice',
                label: 'Completed',
                category: 'reward',
                color: 'green',
                entityType: 'feature',
                position: 7
              }
            ]
          })
        )
      )
    )

    const statuses = await client().listWorkStatuses('proj-1', 'feature')

    expect(calls.at(-1)?.payload.params).toEqual({
      name: 'katana_list_work_statuses',
      arguments: { projectPublicId: 'proj-1', entityType: 'feature' }
    })
    expect(statuses[0]?.category).toBe('reward')
  })

  it('walks pages with the cursor the previous page returned', async () => {
    installFetch(
      handshakeThen((payload, call) =>
        sseReply(
          payload.id,
          toolContent(
            call === 3
              ? { items: [{ publicId: 'w1' }], nextCursor: 'cursor-2' }
              : { items: [{ publicId: 'w2' }] }
          )
        )
      )
    )

    const katana = client()
    const first = await katana.listWorkEntities({ projectPublicId: 'proj-1', limit: 1 })
    expect(first.nextCursor).toBe('cursor-2')

    const second = await katana.listWorkEntities({
      projectPublicId: 'proj-1',
      limit: 1,
      cursor: first.nextCursor
    })

    expect(second.nextCursor).toBeUndefined()
    expect(second.items).toEqual([{ publicId: 'w2' }])
    expect(calls.at(-1)?.payload.params).toEqual({
      name: 'katana_list_work_entities',
      arguments: { projectPublicId: 'proj-1', limit: 1, cursor: 'cursor-2' }
    })
  })

  it('returns the discriminated detail of one work entity', async () => {
    installFetch(
      handshakeThen((payload) =>
        sseReply(
          payload.id,
          toolContent({
            publicId: 'MweEa53hPk',
            type: 'ticket',
            title: 'Crash on open',
            status: 'open',
            severity: 'high',
            createdAt: '2026-08-17T10:02:09Z',
            updatedAt: '2026-08-17T10:02:09Z',
            assignees: [],
            customFields: []
          })
        )
      )
    )

    const entity = await client().getWorkEntity('MweEa53hPk', 'proj-1')

    expect(entity.type).toBe('ticket')
    expect(entity.type === 'ticket' && entity.severity).toBe('high')
    expect(calls.at(-1)?.payload.params).toEqual({
      name: 'katana_get_work_entity',
      arguments: { publicId: 'MweEa53hPk', projectPublicId: 'proj-1' }
    })
  })
})

describe('error classes', () => {
  it('reports a rejected token as an auth failure', async () => {
    installFetch(() => new Response('invalid token', { status: 401 }))

    const error = katanaError(
      await client()
        .listProjects()
        .catch((cause: unknown) => cause)
    )
    expect(error.kind).toBe('auth')
    expect(error.detail).toContain('invalid token')
  })

  it('reports an unreachable host as a transport failure', async () => {
    installFetch(() => {
      throw new Error('ECONNREFUSED')
    })

    const error = katanaError(
      await client()
        .listProjects()
        .catch((cause: unknown) => cause)
    )
    expect(error.kind).toBe('transport')
    expect(error.detail).toBe('ECONNREFUSED')
  })

  it('reports a 5xx as a transport failure', async () => {
    installFetch(handshakeThen(() => new Response('boom', { status: 503 })))

    const error = katanaError(
      await client()
        .listProjects()
        .catch((cause: unknown) => cause)
    )
    expect(error.kind).toBe('transport')
    expect(error.message).toContain('503')
  })

  it('reports an isError tool result as a tool failure, never as empty data', async () => {
    installFetch(
      handshakeThen((payload) =>
        sseReply(payload.id, toolContent({ message: 'project not found' }, true))
      )
    )

    const error = katanaError(
      await client()
        .listWorkEntities({ projectPublicId: 'nope' })
        .catch((cause: unknown) => cause)
    )
    expect(error.kind).toBe('tool')
    expect(error.detail).toContain('project not found')
  })
})
