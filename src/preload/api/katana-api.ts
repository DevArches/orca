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
} from '../../shared/katana-types'

export type KatanaApi = {
  connect: (
    args: KatanaConnectArgs
  ) => Promise<{ ok: true; account: KatanaAccount } | { ok: false; error: string }>
  disconnect: (args?: { accountId?: string }) => Promise<void>
  selectAccount: (args: { accountId: KatanaAccountSelection }) => Promise<KatanaConnectionStatus>
  status: () => Promise<KatanaConnectionStatus>
  readStatus: () => Promise<KatanaConnectionStatus>
  testConnection: (args?: {
    accountId?: string
  }) => Promise<{ ok: true; account: KatanaAccount } | { ok: false; error: string }>
  listProjects: (args?: { accountId?: KatanaAccountSelection }) => Promise<KatanaProject[]>
  listWorkStatuses: (args: {
    projectPublicId: string
    entityType: KatanaStatusEntityType
    accountId?: string
  }) => Promise<KatanaWorkStatus[]>
  listWorkEntities: (
    args: KatanaWorkEntityQuery & { accountId?: string }
  ) => Promise<KatanaWorkEntityPage>
  getWorkEntity: (args: {
    publicId: string
    projectPublicId?: string
    accountId?: string
  }) => Promise<KatanaWorkEntityDetail | null>
}
