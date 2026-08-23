// Wire shapes for the Katana MCP provider. They live in shared because the
// preload/renderer TS project cannot reach src/main.

export type KatanaProject = {
  publicId: string
  name: string
  description?: string
  isActive: boolean
  accountId?: string
  accountLabel?: string
}

/** Drives board placement and completion stamping; Katana defines exactly these four. */
export type KatanaWorkStatusCategory = 'prequest' | 'quest' | 'reward' | 'closed'

/** Only features and tickets have a configurable status set. */
export type KatanaStatusEntityType = 'feature' | 'ticket'

export type KatanaWorkStatus = {
  statusId: number
  key: string
  /** Diverges from `key` (`ready_to_invoice` is labelled "Completed"); never derive one from the other. */
  label: string
  category: KatanaWorkStatusCategory
  color: string
  entityType: KatanaStatusEntityType
  /** Workflow order, not an index — deleted statuses leave gaps. */
  position: number
}

export type KatanaWorkEntityType = 'todo' | 'question' | 'feature' | 'ticket'

export type KatanaWorkEntitySummary = {
  publicId: string
  type: KatanaWorkEntityType
  title: string
  /** Normalised status key (todos are `open`, questions `answered`/`unanswered`), not a label. */
  status: string
  createdAt: string
  updatedAt: string
}

export type KatanaWorkEntityPage = {
  items: KatanaWorkEntitySummary[]
  /** Absent on the last page. */
  nextCursor?: string
}

export type KatanaWorkEntityQuery = {
  projectPublicId: string
  type?: KatanaWorkEntityType
  /** Custom-field filter; both key and value are required together. */
  fieldKey?: string
  fieldValue?: string
  /** Defaults to 50 server-side, max 200. */
  limit?: number
  cursor?: string
}

export type KatanaAssignee = { publicId: string; name: string; email: string }

/** `value` is a string whatever `fieldType` claims. */
export type KatanaCustomField = {
  definitionId: number
  key: string
  label: string
  fieldType: string
  value: string
}

// Katana omits empty scalars instead of nulling them, so every optional here means "may be absent".
type KatanaWorkEntityShared = {
  publicId: string
  title: string
  createdAt: string
  updatedAt: string
  description?: string
  assignees: KatanaAssignee[]
  customFields: KatanaCustomField[]
}

export type KatanaTodoDetail = KatanaWorkEntityShared & { type: 'todo' }

export type KatanaQuestionDetail = KatanaWorkEntityShared & {
  type: 'question'
  answer?: string
  /** Nanosecond precision, unlike the second-precision `createdAt`/`updatedAt`. */
  answeredAt?: string
}

export type KatanaFeatureDetail = KatanaWorkEntityShared & {
  type: 'feature'
  status: string
  external?: boolean
}

export type KatanaTicketDetail = KatanaWorkEntityShared & {
  type: 'ticket'
  status: string
  severity?: string
  stepsToReproduce?: string
  expectedBehavior?: string
  actualBehavior?: string
}

/** Discriminate on `type` — only features and tickets carry `status` here. */
export type KatanaWorkEntityDetail =
  | KatanaTodoDetail
  | KatanaQuestionDetail
  | KatanaFeatureDetail
  | KatanaTicketDetail

/** One Katana server plus the PAT identity used against it. */
export type KatanaAccount = {
  id: string
  /** Full MCP endpoint, e.g. https://api-katana2.q-app04.qubidu.dev/mcp */
  baseUrl: string
  label: string
}

export type KatanaAccountSelection = (string & {}) | 'all'

export type KatanaConnectionStatus = {
  connected: boolean
  accounts: KatanaAccount[]
  activeAccountId: string | null
  selectedAccountId: KatanaAccountSelection | null
  // Set when a stored token file exists but could not be decrypted, so the
  // UI can explain reads failing while the connection still looks saved.
  credentialError?: string
}

export type KatanaConnectArgs = {
  baseUrl: string
  token: string
  label?: string
}
