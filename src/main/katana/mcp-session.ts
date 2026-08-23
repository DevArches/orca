// Katana speaks MCP over Streamable HTTP: POST JSON-RPC, get SSE or bare JSON back.
const PROTOCOL_VERSION = '2025-06-18'
const CLIENT_INFO = { name: 'orca', version: '1' }

export type KatanaConnection = {
  /** Full MCP endpoint, e.g. https://api-katana2.q-app04.qubidu.dev/mcp */
  baseUrl: string
  /** PAT (`ktn_mcp_...`), with or without a `Bearer ` prefix. */
  token: string
}

/**
 * `kind` is the whole point: a caller must never confuse "Katana says there is no
 * data" with "we never reached Katana". Discriminate on it, not on the message.
 */
export type KatanaErrorKind = 'auth' | 'transport' | 'tool'

export class KatanaError extends Error {
  readonly kind: KatanaErrorKind
  readonly detail: string | undefined

  constructor(kind: KatanaErrorKind, message: string, detail?: string) {
    super(message)
    this.name = 'KatanaError'
    this.kind = kind
    this.detail = detail
  }
}

// The server forgot our session (restart or expiry); one silent re-handshake beats surfacing it.
class ExpiredSessionError extends Error {}

type JsonRpcMessage = {
  result?: unknown
  error?: { code?: number; message?: string }
}

type ToolResult = {
  isError?: boolean
  content?: { type?: string; text?: string }[]
}

/** One handshake, reused across every tool call on this instance. */
export class KatanaMcpSession {
  private readonly connection: KatanaConnection
  private sessionId: string | null = null
  private ready: Promise<void> | null = null
  private lastRequestId = 0

  constructor(connection: KatanaConnection) {
    this.connection = connection
  }

  async callTool<T>(name: string, args: Record<string, unknown>): Promise<T> {
    try {
      return await this.invoke<T>(name, args)
    } catch (error) {
      if (!(error instanceof ExpiredSessionError)) {
        throw error
      }
    }
    this.reset()
    try {
      return await this.invoke<T>(name, args)
    } catch (error) {
      if (error instanceof ExpiredSessionError) {
        throw new KatanaError('transport', `Katana kept rejecting the session on ${name}.`)
      }
      throw error
    }
  }

  private reset(): void {
    this.sessionId = null
    this.ready = null
  }

  private async invoke<T>(name: string, args: Record<string, unknown>): Promise<T> {
    await this.open()
    return readToolPayload<T>(name, await this.request('tools/call', { name, arguments: args }))
  }

  private open(): Promise<void> {
    this.ready ??= this.handshake()
    return this.ready
  }

  private async handshake(): Promise<void> {
    try {
      await this.request('initialize', {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: CLIENT_INFO
      })
      // Without this notification every tools/call fails as "invalid during session initialization".
      await this.post({ jsonrpc: '2.0', method: 'notifications/initialized' })
    } catch (error) {
      this.reset()
      throw error
    }
  }

  private async request(method: string, params: Record<string, unknown>): Promise<unknown> {
    this.lastRequestId += 1
    const body = await this.post({ jsonrpc: '2.0', id: this.lastRequestId, method, params })
    return unwrapJsonRpc(method, body)
  }

  private async post(payload: Record<string, unknown>): Promise<string> {
    const headers: Record<string, string> = {
      authorization: this.connection.token.startsWith('Bearer ')
        ? this.connection.token
        : `Bearer ${this.connection.token}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream'
    }
    if (this.sessionId) {
      headers['mcp-session-id'] = this.sessionId
    }

    let response: Response
    try {
      response = await fetch(this.connection.baseUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      })
    } catch (error) {
      throw new KatanaError(
        'transport',
        `Cannot reach Katana at ${this.connection.baseUrl}.`,
        error instanceof Error ? error.message : String(error)
      )
    }

    const issuedSessionId = response.headers.get('mcp-session-id')
    if (issuedSessionId) {
      this.sessionId = issuedSessionId
    }
    const body = await response.text().catch(() => '')

    if (response.status === 401 || response.status === 403) {
      throw new KatanaError('auth', 'Katana rejected the access token.', body.slice(0, 200))
    }
    if (response.status === 404 && this.sessionId) {
      throw new ExpiredSessionError('session not found')
    }
    if (!response.ok) {
      throw new KatanaError(
        'transport',
        `Katana returned HTTP ${response.status}.`,
        body.slice(0, 200)
      )
    }
    return body
  }
}

/** Accepts a bare JSON-RPC body or an SSE stream carrying one. */
function unwrapJsonRpc(method: string, body: string): unknown {
  for (const line of body.split('\n')) {
    const raw = line.startsWith('data:') ? line.slice(5).trim() : line.trim()
    if (!raw.startsWith('{')) {
      continue
    }
    const message = parseJson<JsonRpcMessage>(raw)
    if (!message) {
      continue
    }
    if (message.error) {
      const text = message.error.message ?? 'unknown error'
      // Cheap heuristic; worst case costs one extra handshake.
      if (/session/i.test(text)) {
        throw new ExpiredSessionError(text)
      }
      throw new KatanaError('tool', `Katana rejected ${method}: ${text}`)
    }
    if (Object.hasOwn(message, 'result')) {
      return message.result
    }
  }
  throw new KatanaError(
    'transport',
    `Katana sent no JSON-RPC result for ${method}.`,
    body.slice(0, 200)
  )
}

/** Tool payloads arrive as JSON encoded into the text block of `result.content[]`. */
function readToolPayload<T>(name: string, result: unknown): T {
  const tool = (result ?? {}) as ToolResult
  const text = tool.content?.find((block) => block.type === 'text')?.text
  if (tool.isError) {
    throw new KatanaError('tool', `Katana tool ${name} failed.`, text)
  }
  if (text === undefined) {
    throw new KatanaError('transport', `Katana tool ${name} returned no text content.`)
  }
  const payload = parseJson<T>(text)
  if (payload === null) {
    throw new KatanaError(
      'transport',
      `Katana tool ${name} returned unparseable JSON.`,
      text.slice(0, 200)
    )
  }
  return payload
}

function parseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
