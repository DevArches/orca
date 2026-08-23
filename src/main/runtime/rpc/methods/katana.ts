import { z } from 'zod'
import { defineMethod, type RpcAnyMethod } from '../core'
import { OptionalFiniteNumber, OptionalString, requiredString } from '../schemas'

const AccountSelection = z.object({ accountId: OptionalString }).optional()

const Connect = z.object({
  baseUrl: requiredString('Katana URL is required'),
  token: requiredString('Access token is required'),
  label: OptionalString
})

const SelectAccount = z.object({
  accountId: requiredString('Account ID is required')
})

const WorkStatuses = z.object({
  projectPublicId: requiredString('Project is required'),
  entityType: z.enum(['feature', 'ticket']),
  accountId: OptionalString
})

const WorkEntities = z.object({
  projectPublicId: requiredString('Project is required'),
  type: z.enum(['todo', 'question', 'feature', 'ticket']).optional(),
  fieldKey: OptionalString,
  fieldValue: OptionalString,
  limit: OptionalFiniteNumber,
  cursor: OptionalString,
  accountId: OptionalString
})

const WorkEntity = z.object({
  publicId: requiredString('Work item ID is required'),
  projectPublicId: OptionalString,
  accountId: OptionalString
})

export const KATANA_METHODS: RpcAnyMethod[] = [
  defineMethod({
    name: 'katana.connect',
    params: Connect,
    handler: async (params, { runtime }) =>
      runtime.katanaConnect({
        baseUrl: params.baseUrl.trim(),
        token: params.token.trim(),
        label: params.label?.trim()
      })
  }),
  defineMethod({
    name: 'katana.disconnect',
    params: AccountSelection,
    handler: async (params, { runtime }) => runtime.katanaDisconnect(params?.accountId)
  }),
  defineMethod({
    name: 'katana.selectAccount',
    params: SelectAccount,
    handler: async (params, { runtime }) => runtime.katanaSelectAccount(params.accountId.trim())
  }),
  defineMethod({
    name: 'katana.status',
    params: null,
    handler: async (_params, { runtime }) => runtime.katanaStatus()
  }),
  defineMethod({
    name: 'katana.readStatus',
    params: null,
    handler: async (_params, { runtime }) => runtime.katanaStatus()
  }),
  defineMethod({
    name: 'katana.testConnection',
    params: AccountSelection,
    handler: async (params, { runtime }) => runtime.katanaTestConnection(params?.accountId)
  }),
  defineMethod({
    name: 'katana.listProjects',
    params: AccountSelection,
    handler: async (params, { runtime }) => runtime.katanaListProjects(params?.accountId)
  }),
  defineMethod({
    name: 'katana.listWorkStatuses',
    params: WorkStatuses,
    handler: async (params, { runtime }) =>
      runtime.katanaListWorkStatuses(
        params.projectPublicId.trim(),
        params.entityType,
        params.accountId
      )
  }),
  defineMethod({
    name: 'katana.listWorkEntities',
    params: WorkEntities,
    handler: async (params, { runtime }) =>
      runtime.katanaListWorkEntities(
        {
          projectPublicId: params.projectPublicId.trim(),
          type: params.type,
          // Katana rejects a half-specified custom-field filter, so send both or neither.
          ...(params.fieldKey && params.fieldValue !== undefined
            ? { fieldKey: params.fieldKey, fieldValue: params.fieldValue }
            : {}),
          limit: params.limit,
          cursor: params.cursor
        },
        params.accountId
      )
  }),
  defineMethod({
    name: 'katana.getWorkEntity',
    params: WorkEntity,
    handler: async (params, { runtime }) =>
      runtime.katanaGetWorkEntity(params.publicId.trim(), params.projectPublicId, params.accountId)
  })
]
