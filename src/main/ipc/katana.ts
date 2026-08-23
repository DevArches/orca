import { ipcMain } from 'electron'
import {
  connect,
  disconnect,
  getStatus,
  getWorkEntity,
  listProjects,
  listWorkEntities,
  listWorkStatuses,
  selectAccount,
  testConnection
} from '../katana/katana-connection'
import { _resetPreflightCache } from './preflight'
import type {
  KatanaAccountSelection,
  KatanaConnectArgs,
  KatanaStatusEntityType,
  KatanaWorkEntityQuery,
  KatanaWorkEntityType
} from '../../shared/katana-types'

const ENTITY_TYPES = new Set<KatanaWorkEntityType>(['todo', 'question', 'feature', 'ticket'])

function trimmedString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function normalizeAccountSelection(value: unknown): KatanaAccountSelection | undefined {
  return trimmedString(value) as KatanaAccountSelection | undefined
}

function normalizeEntityType(value: unknown): KatanaStatusEntityType | null {
  return value === 'feature' || value === 'ticket' ? value : null
}

// Katana caps at 200 server-side; clamp here so a bad renderer value cannot ask for more.
function clampLimit(value: unknown, fallback = 50): number {
  const limit = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.min(Math.max(1, Math.trunc(limit)), 200)
}

function normalizeEntityQuery(value: unknown): KatanaWorkEntityQuery | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  const args = value as Record<string, unknown>
  const projectPublicId = trimmedString(args.projectPublicId)
  if (!projectPublicId) {
    return null
  }
  const type = ENTITY_TYPES.has(args.type as KatanaWorkEntityType)
    ? (args.type as KatanaWorkEntityType)
    : undefined
  const fieldKey = trimmedString(args.fieldKey)
  const fieldValue = typeof args.fieldValue === 'string' ? args.fieldValue : undefined
  return {
    projectPublicId,
    limit: clampLimit(args.limit),
    ...(type ? { type } : {}),
    // Katana rejects a half-specified custom-field filter, so send both or neither.
    ...(fieldKey && fieldValue !== undefined ? { fieldKey, fieldValue } : {}),
    ...(trimmedString(args.cursor) ? { cursor: trimmedString(args.cursor) } : {})
  }
}

export function registerKatanaHandlers(): void {
  ipcMain.handle('katana:connect', async (_event, args: KatanaConnectArgs) => {
    if (typeof args?.baseUrl !== 'string' || typeof args?.token !== 'string') {
      return { ok: false, error: 'Katana URL and access token are required.' }
    }
    const result = await connect({
      baseUrl: args.baseUrl,
      token: args.token,
      label: typeof args.label === 'string' ? args.label : undefined
    })
    if (result.ok) {
      _resetPreflightCache()
    }
    return result
  })

  ipcMain.handle('katana:disconnect', async (_event, args?: { accountId?: string }) => {
    disconnect(trimmedString(args?.accountId))
    _resetPreflightCache()
  })

  ipcMain.handle('katana:selectAccount', async (_event, args: { accountId: string }) => {
    const accountId = normalizeAccountSelection(args?.accountId)
    return accountId ? selectAccount(accountId) : getStatus()
  })

  ipcMain.handle('katana:status', async () => getStatus())

  ipcMain.handle('katana:readStatus', async () => getStatus())

  ipcMain.handle('katana:testConnection', async (_event, args?: { accountId?: string }) =>
    testConnection(trimmedString(args?.accountId))
  )

  ipcMain.handle('katana:listProjects', async (_event, args?: { accountId?: string }) =>
    listProjects(normalizeAccountSelection(args?.accountId))
  )

  ipcMain.handle(
    'katana:listWorkStatuses',
    async (_event, args: { projectPublicId: string; entityType: string; accountId?: string }) => {
      const entityType = normalizeEntityType(args?.entityType)
      const projectPublicId = trimmedString(args?.projectPublicId)
      if (!entityType || !projectPublicId) {
        return []
      }
      return listWorkStatuses(projectPublicId, entityType, trimmedString(args.accountId))
    }
  )

  ipcMain.handle(
    'katana:listWorkEntities',
    async (_event, args: KatanaWorkEntityQuery & { accountId?: string }) => {
      const query = normalizeEntityQuery(args)
      if (!query) {
        return { items: [] }
      }
      return listWorkEntities(query, trimmedString(args.accountId))
    }
  )

  ipcMain.handle(
    'katana:getWorkEntity',
    async (_event, args: { publicId: string; projectPublicId?: string; accountId?: string }) => {
      const publicId = trimmedString(args?.publicId)
      if (!publicId) {
        return null
      }
      return getWorkEntity(
        publicId,
        trimmedString(args.projectPublicId),
        trimmedString(args.accountId)
      )
    }
  )
}
