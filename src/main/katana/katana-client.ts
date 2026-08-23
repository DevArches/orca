import { KatanaMcpSession, type KatanaConnection } from './mcp-session'
import type {
  KatanaProject,
  KatanaStatusEntityType,
  KatanaWorkEntityDetail,
  KatanaWorkEntityPage,
  KatanaWorkEntityQuery,
  KatanaWorkStatus
} from '../../shared/katana-types'

/** Read-only view of Katana. One MCP session, reused across calls. */
export class KatanaClient {
  private readonly session: KatanaMcpSession

  constructor(connection: KatanaConnection) {
    this.session = new KatanaMcpSession(connection)
  }

  async listProjects(options: { limit?: number; offset?: number } = {}): Promise<KatanaProject[]> {
    const page = await this.session.callTool<{ items?: KatanaProject[] }>(
      'katana_list_projects',
      options
    )
    return page.items ?? []
  }

  async listWorkStatuses(
    projectPublicId: string,
    entityType: KatanaStatusEntityType
  ): Promise<KatanaWorkStatus[]> {
    const page = await this.session.callTool<{ items?: KatanaWorkStatus[] }>(
      'katana_list_work_statuses',
      { projectPublicId, entityType }
    )
    return page.items ?? []
  }

  async listWorkEntities(query: KatanaWorkEntityQuery): Promise<KatanaWorkEntityPage> {
    const page = await this.session.callTool<Partial<KatanaWorkEntityPage>>(
      'katana_list_work_entities',
      query
    )
    return { items: page.items ?? [], ...(page.nextCursor ? { nextCursor: page.nextCursor } : {}) }
  }

  getWorkEntity(publicId: string, projectPublicId?: string): Promise<KatanaWorkEntityDetail> {
    return this.session.callTool<KatanaWorkEntityDetail>('katana_get_work_entity', {
      publicId,
      ...(projectPublicId ? { projectPublicId } : {})
    })
  }
}

export type * from '../../shared/katana-types'
export type { KatanaConnection } from './mcp-session'
export { KatanaError, type KatanaErrorKind } from './mcp-session'
