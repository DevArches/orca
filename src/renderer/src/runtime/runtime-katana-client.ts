import type { GlobalSettings } from '../../../shared/global-settings-types'
import type {
  KatanaAccount,
  KatanaAccountSelection,
  KatanaConnectArgs,
  KatanaConnectionStatus,
  KatanaProject,
  KatanaStatusEntityType,
  KatanaWorkEntityDetail,
  KatanaWorkEntityPage,
  KatanaWorkEntityQuery,
  KatanaWorkStatus
} from '../../../shared/katana-types'
import {
  getTaskSourceRuntimeSettings,
  type TaskSourceContext
} from '../../../shared/task-source-context'
import { callRuntimeRpc, getActiveRuntimeTarget } from './runtime-rpc-client'

export type RuntimeKatanaSettings =
  | Pick<GlobalSettings, 'activeRuntimeEnvironmentId'>
  | TaskSourceContext
  | null
  | undefined

export type KatanaConnectResult =
  | { ok: true; account: KatanaAccount }
  | { ok: false; error: string }

function isTaskSourceRuntimeSettings(
  settings: RuntimeKatanaSettings
): settings is TaskSourceContext {
  return settings !== null && settings !== undefined && 'kind' in settings
}

export function getKatanaRuntimeTarget(
  settings: RuntimeKatanaSettings
): ReturnType<typeof getActiveRuntimeTarget> {
  return getActiveRuntimeTarget(
    isTaskSourceRuntimeSettings(settings) ? getTaskSourceRuntimeSettings(settings) : settings
  )
}

export async function katanaStatus(
  settings: RuntimeKatanaSettings
): Promise<KatanaConnectionStatus> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaConnectionStatus>(target, 'katana.status', undefined, {
        timeoutMs: 15_000
      })
    : window.api.katana.status()
}

export async function katanaReadStatus(
  settings: RuntimeKatanaSettings
): Promise<KatanaConnectionStatus> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaConnectionStatus>(target, 'katana.readStatus', undefined, {
        timeoutMs: 15_000
      })
    : window.api.katana.readStatus()
}

export async function katanaConnect(
  settings: RuntimeKatanaSettings,
  args: KatanaConnectArgs
): Promise<KatanaConnectResult> {
  const target = getKatanaRuntimeTarget(settings)
  // Why: connect verifies the PAT against the live server before storing it, so
  // it needs the slower budget a network round-trip to Katana can take.
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaConnectResult>(target, 'katana.connect', args, { timeoutMs: 30_000 })
    : window.api.katana.connect(args)
}

export async function katanaDisconnect(
  settings: RuntimeKatanaSettings,
  accountId?: string
): Promise<void> {
  const target = getKatanaRuntimeTarget(settings)
  if (target.kind === 'environment') {
    await callRuntimeRpc(target, 'katana.disconnect', { accountId })
    return
  }
  await window.api.katana.disconnect(accountId ? { accountId } : undefined)
}

export async function katanaSelectAccount(
  settings: RuntimeKatanaSettings,
  accountId: KatanaAccountSelection
): Promise<KatanaConnectionStatus> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaConnectionStatus>(target, 'katana.selectAccount', { accountId })
    : window.api.katana.selectAccount({ accountId })
}

export async function katanaTestConnection(
  settings: RuntimeKatanaSettings,
  accountId?: string
): Promise<KatanaConnectResult> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaConnectResult>(
        target,
        'katana.testConnection',
        { accountId },
        { timeoutMs: 30_000 }
      )
    : window.api.katana.testConnection(accountId ? { accountId } : undefined)
}

export async function katanaListProjects(
  settings: RuntimeKatanaSettings,
  accountId?: KatanaAccountSelection
): Promise<KatanaProject[]> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaProject[]>(target, 'katana.listProjects', { accountId })
    : window.api.katana.listProjects(accountId ? { accountId } : undefined)
}

export async function katanaListWorkStatuses(
  settings: RuntimeKatanaSettings,
  args: { projectPublicId: string; entityType: KatanaStatusEntityType; accountId?: string }
): Promise<KatanaWorkStatus[]> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaWorkStatus[]>(target, 'katana.listWorkStatuses', args)
    : window.api.katana.listWorkStatuses(args)
}

export async function katanaListWorkEntities(
  settings: RuntimeKatanaSettings,
  args: KatanaWorkEntityQuery & { accountId?: string }
): Promise<KatanaWorkEntityPage> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaWorkEntityPage>(target, 'katana.listWorkEntities', args)
    : window.api.katana.listWorkEntities(args)
}

export async function katanaGetWorkEntity(
  settings: RuntimeKatanaSettings,
  args: { publicId: string; projectPublicId?: string; accountId?: string }
): Promise<KatanaWorkEntityDetail | null> {
  const target = getKatanaRuntimeTarget(settings)
  return target.kind === 'environment'
    ? callRuntimeRpc<KatanaWorkEntityDetail | null>(target, 'katana.getWorkEntity', args)
    : window.api.katana.getWorkEntity(args)
}
