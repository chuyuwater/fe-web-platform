/**
 * 首页待办中心：调用用户待办接口 /api/portal/v1/user/todo
 */
import request from './index'

/** 待办列表项（与后端 UserTodoDTO 对应） */
export interface TodoItem {
  id?: string
  srcApp?: string
  srcAppName?: string
  srcId?: string
  originJson?: string
  bizKey?: string | number
  todoTitle?: string
  todoContent?: string
  /** 发起人 */
  initiatorId?: string
  /** 发起人名称 */
  initiatorName?: string
  sendTime?: string
  createTime?: string
  updateTime?: string
  /** 流程实例发起时间 */
  instanceCreateTime?: string
  viewState?: number
  processState?: number
  todoType?: number
  relateLink?: string
  /** 是否催办：0-否，1-是 */
  urgeFlag?: number
  /** 流程实例状态（对齐 flowlong InstanceEventType） */
  instanceState?: number
  /** 处置结果，字典 TODO_RESULT_STATE */
  resultState?: number
  /** 来源菜单名称（单据名称） */
  srcMenuName?: string
  /** 当前审批人（前端按实例回填） */
  currentApprover?: string
  /** 当前节点名称（我发起的：按实例回填） */
  currentNodeName?: string
  /** 当前节点 key（我发起的：按实例回填） */
  currentNodeKey?: string
  /** 审批意见（已办；接口或 originJson 中解析） */
  comment?: string
}

/** 解析已办审批意见：接口直出字段优先，其次 originJson 内变量 */
export function resolveTodoOpinion(item?: TodoItem | Record<string, any> | null): string {
  if (!item)
    return ''
  const raw = item as Record<string, any>
  const direct = String(raw.comment ?? raw.opinion ?? raw.approveOpinion ?? '').trim()
  if (direct)
    return direct
  const origin = raw.originJson ?? raw.origin_json
  if (!origin)
    return ''
  try {
    const parsed = typeof origin === 'string' ? JSON.parse(origin) : origin
    if (!parsed || typeof parsed !== 'object')
      return ''
    const variable = (parsed as any).variable ?? parsed
    const fromVar = typeof variable === 'string'
      ? (() => {
          try {
            return JSON.parse(variable)
          }
          catch {
            return null
          }
        })()
      : variable
    if (fromVar && typeof fromVar === 'object') {
      return String(
        (fromVar as any).opinion
        ?? (fromVar as any).comment
        ?? (fromVar as any).remark
        ?? (fromVar as any).approveOpinion
        ?? '',
      ).trim()
    }
    return String(
      (parsed as any).opinion
      ?? (parsed as any).comment
      ?? (parsed as any).remark
      ?? (parsed as any).approveOpinion
      ?? '',
    ).trim()
  }
  catch {
    return ''
  }
}

/** 待办来源应用（下拉选项，与任务中心 / 后端 SourceAppDTO 一致） */
export interface TodoSourceApp {
  srcApp: string
  srcAppName: string
}

/** 待办分页结果 */
export interface TodoListResult {
  list: TodoItem[]
  total: number
  page?: number
  size?: number
}

/** 待办处理状态（与后端 TodoProcessStateEnum 一致） */
export const TODO_PROCESS_STATE = {
  /** 待办 */
  TODO: 0,
  /** 已办 */
  DONE: 2,
  /** 发起 */
  INITIATED: 4,
  /** 抄送 */
  CC: 8,
} as const

/** 待办查询范围（与后端 TodoQueryScopeEnum 一致，传枚举名供 Enum.valueOf 转换） */
export const TODO_QUERY_SCOPE = {
  /** 按接收人（我）：target_user=当前用户 */
  TARGET_ME: 'TARGET_ME',
  /** 按发起人（我）：initiator_id=当前用户 */
  INITIATOR_ME: 'INITIATOR_ME',
} as const

/** 处置结果：字典 TODO_RESULT_STATE */
export const TODO_RESULT_STATE = {
  /** 待处理（未处置 / 空） */
  pending: 0,
  /** 通过 */
  approve: 1,
  /** 拒绝 */
  reject: 2,
  /** 转办 */
  transfer: 3,
  /** 委派（我的待办「处理中」） */
  delegate: 4,
  /** 撤回 */
  withdraw: 5,
  /** 拿回 */
  reclaim: 6,
  /** 撤销 */
  revoke: 7,
  /** 终止 */
  terminate: 8,
  /** 自动通过（超时自动通过 / 身份重复自动通过的处置结果） */
  autoSkip: 9,
} as const

export const TODO_RESULT_STATE_LABEL: Record<number, string> = {
  [TODO_RESULT_STATE.pending]: '待处理',
  [TODO_RESULT_STATE.approve]: '已完成',
  [TODO_RESULT_STATE.reject]: '已拒绝',
  [TODO_RESULT_STATE.transfer]: '转办',
  [TODO_RESULT_STATE.delegate]: '处理中',
  [TODO_RESULT_STATE.withdraw]: '已撤回',
  [TODO_RESULT_STATE.reclaim]: '拿回',
  [TODO_RESULT_STATE.revoke]: '已撤销',
  [TODO_RESULT_STATE.terminate]: '已终止',
  [TODO_RESULT_STATE.autoSkip]: '自动通过',
}

/** 我的待办：resultState 0 待处理 / 4 委派=处理中 */
export const TODO_VIEW_STATUS = {
  pending: TODO_RESULT_STATE.pending,
  processing: TODO_RESULT_STATE.delegate,
} as const

export const TODO_VIEW_STATUS_LABEL: Record<number, string> = {
  [TODO_RESULT_STATE.pending]: '待处理',
  [TODO_RESULT_STATE.delegate]: '处理中',
}

export const TODO_TASK_STATUS_OPTIONS = [
  { label: '全部', value: undefined as number | undefined },
  { label: '待处理', value: TODO_RESULT_STATE.pending },
  { label: '处理中', value: TODO_RESULT_STATE.delegate },
]

/**
 * 门户 UserTodo.instanceState：对齐流程引擎实例状态 InstanceState 的 value 值域
 * （由 HbcyInstanceListener 实例事件写入；不再使用 InstanceEventType ordinal）
 */
export const INITIATED_INSTANCE_STATE = {
  running: 0,
  approved: 1,
  rejected: 2,
  revoked: 3,
  timeout: 4,
  terminated: 5,
  suspended: -2,
} as const

export const INITIATED_INSTANCE_STATE_LABEL: Record<number, string> = {
  [INITIATED_INSTANCE_STATE.running]: '审批中',
  [INITIATED_INSTANCE_STATE.approved]: '审批通过',
  [INITIATED_INSTANCE_STATE.rejected]: '审批拒绝',
  [INITIATED_INSTANCE_STATE.revoked]: '已撤回',
  [INITIATED_INSTANCE_STATE.timeout]: '超时终止',
  [INITIATED_INSTANCE_STATE.terminated]: '已终止',
  [INITIATED_INSTANCE_STATE.suspended]: '已挂起',
}

export const DONE_TASK_STATUS_OPTIONS = [
  { label: '全部', value: undefined as number | undefined },
  { label: '已完成', value: TODO_RESULT_STATE.approve },
  { label: '已拒绝', value: TODO_RESULT_STATE.reject },
  { label: '已撤回', value: TODO_RESULT_STATE.withdraw },
]

export const INITIATED_STATUS_OPTIONS = [
  { label: '全部', value: undefined as number | undefined },
  { label: '审批中', value: INITIATED_INSTANCE_STATE.running },
  { label: '审批通过', value: INITIATED_INSTANCE_STATE.approved },
  { label: '审批拒绝', value: INITIATED_INSTANCE_STATE.rejected },
  { label: '已撤回', value: INITIATED_INSTANCE_STATE.revoked },
  { label: '超时终止', value: INITIATED_INSTANCE_STATE.timeout },
  { label: '已终止', value: INITIATED_INSTANCE_STATE.terminated },
  { label: '已挂起', value: INITIATED_INSTANCE_STATE.suspended },
]

export const CC_STATUS_OPTIONS = [
  { label: '全部', value: undefined as number | undefined },
  { label: '待处理', value: TODO_RESULT_STATE.pending },
  { label: '处理中', value: TODO_RESULT_STATE.delegate },
  { label: '已完成', value: TODO_RESULT_STATE.approve },
  { label: '已拒绝', value: TODO_RESULT_STATE.reject },
  { label: '已撤回', value: TODO_RESULT_STATE.withdraw },
  { label: '已终止', value: TODO_RESULT_STATE.terminate },
]

export function getTodoStatusChipOptions(tab: TodoListType) {
  // 我的待办仅含待处理，不再提供状态筛选
  if (tab === 'myTodo')
    return []
  if (tab === 'my_done')
    return DONE_TASK_STATUS_OPTIONS
  if (tab === 'sendToMe')
    return CC_STATUS_OPTIONS
  return INITIATED_STATUS_OPTIONS
}

export function getInitiatedStatusLabel(status?: number) {
  if (status == null)
    return '-'
  return INITIATED_INSTANCE_STATE_LABEL[status] ?? String(status)
}

export function getResultStateLabel(resultState?: number | null) {
  if (resultState == null || resultState === TODO_RESULT_STATE.pending)
    return TODO_RESULT_STATE_LABEL[TODO_RESULT_STATE.pending]
  return TODO_RESULT_STATE_LABEL[resultState] ?? String(resultState)
}

export function getDoneTaskStatusLabel(status?: number, processState?: number) {
  if (status != null && TODO_RESULT_STATE_LABEL[status] != null)
    return TODO_RESULT_STATE_LABEL[status]
  if (processState === TODO_PROCESS_STATE.DONE)
    return '已完成'
  return '-'
}

export function getTodoTaskStatusColor(resultState?: number) {
  if (resultState === TODO_RESULT_STATE.delegate)
    return 'orange'
  return 'default'
}

export function getDoneTaskStatusColor(status?: number) {
  if (status === TODO_RESULT_STATE.approve || status === TODO_RESULT_STATE.autoSkip)
    return 'success'
  if (status === TODO_RESULT_STATE.reject)
    return 'error'
  if (status === TODO_RESULT_STATE.delegate)
    return 'orange'
  return 'default'
}

export function getInitiatedStatusColor(status?: number) {
  if (status == null)
    return 'default'
  if (status === INITIATED_INSTANCE_STATE.running)
    return 'orange'
  if (status === INITIATED_INSTANCE_STATE.approved)
    return 'success'
  if (status === INITIATED_INSTANCE_STATE.rejected)
    return 'error'
  if (status === INITIATED_INSTANCE_STATE.revoked)
    return 'default'
  if (status === INITIATED_INSTANCE_STATE.timeout || status === INITIATED_INSTANCE_STATE.terminated)
    return 'magenta'
  if (status === INITIATED_INSTANCE_STATE.suspended)
    return 'purple'
  return 'default'
}

/** 列表 Tab 类型 */
export type TodoListType = 'myTodo' | 'initiate_by_me' | 'my_done' | 'sendToMe'

/**
 * 时间列 dataIndex → 后端 orderBy 字段（与基础平台一致）
 * - instanceCreateTime → instance_create_time
 * - sendTime → send_time
 */
export const TODO_TIME_ORDER_FIELD: Record<string, string> = {
  instanceCreateTime: 'instance_create_time',
  sendTime: 'send_time',
}

/** 时间列点击顺序：先倒序再升序，避免第三次点击取消后跳到别的列 */
export const TODO_TIME_SORT_DIRECTIONS: Array<'descend' | 'ascend'> = ['descend', 'ascend']

function resolveTodoSortColumnKey(sorter: any): string {
  return String(sorter?.columnKey || sorter?.field || sorter?.column?.key || sorter?.column?.dataIndex || '').trim()
}

/**
 * 解析表格 change 的 sorter。
 * - 分页/筛选不改排序
 * - 点哪列就排哪列；取消排序时列头不高亮，列表走 Tab 默认 orderBy
 */
export function applyTodoTableSorter(
  _tab: TodoListType,
  sorter: any,
  extraAction: string | undefined,
  current: { columnKey: string, order: 'ascend' | 'descend' | null },
): { columnKey: string, order: 'ascend' | 'descend' | null } {
  const fallback = current.columnKey && current.order && TODO_TIME_ORDER_FIELD[current.columnKey]
    ? { columnKey: current.columnKey, order: current.order }
    : { columnKey: '', order: null }

  if (extraAction && extraAction !== 'sort')
    return fallback

  const items = (Array.isArray(sorter) ? sorter : [sorter]).filter(Boolean)
  const active = items.find((s) => {
    const key = resolveTodoSortColumnKey(s)
    return (s?.order === 'ascend' || s?.order === 'descend') && TODO_TIME_ORDER_FIELD[key]
  })
  if (active) {
    return {
      columnKey: resolveTodoSortColumnKey(active),
      order: active.order,
    }
  }

  // 取消列头选中：列表仍走 Tab 默认 orderBy，列头不高亮
  if (extraAction === 'sort')
    return { columnKey: '', order: null }

  return fallback
}

/** 由列排序状态生成 orderBy；无法识别时回落 Tab 默认 */
export function buildTodoOrderBy(
  tab: TodoListType,
  columnKey?: string | null,
  order?: 'ascend' | 'descend' | null,
): string {
  if (order && columnKey) {
    const field = TODO_TIME_ORDER_FIELD[columnKey]
    if (field)
      return order === 'descend' ? `-${field}` : field
  }
  return getTodoQueryByTab(tab).orderBy
}

/**
 * 按 Tab 生成待办列表查询参数。
 * 必须与基础平台 web-basic-platform/src/servers/todo.ts#getTodoQueryByTab 保持一致：
 * - 我的待办：TARGET_ME + processState=0 + orderBy=-send_time（到达时间倒序）
 * - 我的已办：TARGET_ME + processState=2 + orderBy=-send_time（处理时间倒序）
 * - 抄送我的：TARGET_ME + processState=8 + orderBy=-send_time（抄送时间倒序）
 * - 我发起的：INITIATOR_ME + processState=4 + orderBy=-instance_create_time（发起时间倒序）
 *   （缺 processState=4 时同实例多节点会整表混入，首页会出现重复行）
 */
export function getTodoQueryByTab(tab: TodoListType): {
  scope: string
  processState?: number
  orderBy: string
} {
  switch (tab) {
    case 'myTodo':
      return {
        scope: TODO_QUERY_SCOPE.TARGET_ME,
        processState: TODO_PROCESS_STATE.TODO,
        orderBy: '-send_time',
      }
    case 'my_done':
      return {
        scope: TODO_QUERY_SCOPE.TARGET_ME,
        processState: TODO_PROCESS_STATE.DONE,
        orderBy: '-send_time',
      }
    case 'sendToMe':
      return {
        scope: TODO_QUERY_SCOPE.TARGET_ME,
        processState: TODO_PROCESS_STATE.CC,
        orderBy: '-send_time',
      }
    case 'initiate_by_me':
      return {
        scope: TODO_QUERY_SCOPE.INITIATOR_ME,
        processState: TODO_PROCESS_STATE.INITIATED,
        orderBy: '-instance_create_time',
      }
    default:
      return { scope: TODO_QUERY_SCOPE.TARGET_ME, orderBy: '-send_time' }
  }
}

/**
 * 查询当前用户待办列表（首页待办中心、待办列表页）
 * 前端传 scope（TARGET_ME / INITIATOR_ME），后端根据登录用户填充 userId / initiatorId
 */
export function getTodoList(params: {
  page?: number
  size?: number
  scope?: string
  processState?: number
  orderBy?: string
  keyword?: string
  srcApp?: string[]
  viewState?: number
  instanceState?: number
  resultState?: number
  todoType?: number
  sendTimeStart?: string
  sendTimeEnd?: string
  createTimeStart?: string
  createTimeEnd?: string
  instanceCreateTimeStart?: string
  instanceCreateTimeEnd?: string
}): Promise<{ list: TodoItem[], total: number, page?: number, size?: number }> {
  const query: Record<string, any> = {
    page: params.page ?? 1,
    size: params.size ?? 10,
  }
  if (params.scope)
    query.scope = params.scope
  if (params.processState !== undefined && params.processState !== null)
    query.processState = params.processState
  if (params.orderBy)
    query.orderBy = params.orderBy
  if (params.keyword)
    query.keyword = params.keyword
  if (params.viewState !== undefined && params.viewState !== null)
    query.viewState = params.viewState
  if (params.instanceState !== undefined && params.instanceState !== null)
    query.instanceState = params.instanceState
  if (params.resultState !== undefined && params.resultState !== null)
    query.resultState = params.resultState
  if (params.todoType !== undefined && params.todoType !== null)
    query.todoType = params.todoType
  if (params.sendTimeStart)
    query.sendTimeStart = params.sendTimeStart
  if (params.sendTimeEnd)
    query.sendTimeEnd = params.sendTimeEnd
  if (params.createTimeStart)
    query.createTimeStart = params.createTimeStart
  if (params.createTimeEnd)
    query.createTimeEnd = params.createTimeEnd
  if (params.instanceCreateTimeStart)
    query.instanceCreateTimeStart = params.instanceCreateTimeStart
  if (params.instanceCreateTimeEnd)
    query.instanceCreateTimeEnd = params.instanceCreateTimeEnd
  if (params.srcApp?.length)
    query.srcApp = params.srcApp
  return request({
    url: '/api/portal/v1/user/todo',
    method: 'get',
    params: query,
  }).then((res: any) => {
    const data = res?.data ?? res
    if (data && typeof data.list === 'undefined' && Array.isArray(data)) {
      return {
        list: data.map((item: TodoItem) => ({
          ...item,
          initiatorName: item.initiatorName ?? item.initiatorId,
        })),
        total: data.length,
        page: 1,
        size: data.length,
      }
    }
    return {
      list: (data?.list ?? []).map((item: TodoItem) => ({
        ...item,
        initiatorName: item.initiatorName ?? item.initiatorId,
      })),
      total: Number(data?.total ?? 0),
      page: data?.page,
      size: data?.size,
    }
  })
}

/**
 * 调用 bridge 接口将待办 id 转为 OA 审批跳转链接（用于 relateLink 为 oa:// 开头的待办）
 * @param todoId 待办 id（即 TodoItem.id）
 * @returns 带 ssoToken 的可直接打开的链接，失败返回 null
 */
export function getOaTodoLink(todoId: string): Promise<string | null> {
  return request({
    url: `/api/bridge/v1/oa/todo/${encodeURIComponent(todoId)}`,
    method: 'get',
  }).then((res: any) => {
    const url = typeof res === 'string' ? res : (res?.data ?? res)
    return url && typeof url === 'string' ? url : null
  }).catch(() => null)
}

/**
 * 解析待办关联链接：若为 oa:// 开头则用待办 id 请求 bridge 获取真实链接，否则返回原链接
 */
export async function resolveTodoRelateLink(relateLink: string | undefined, todoId: string | undefined): Promise<string | null> {
  if (!relateLink)
    return null
  if (relateLink.startsWith('oa://') && todoId) {
    const url = await getOaTodoLink(todoId)
    return url ?? null
  }
  return relateLink
}

/**
 * 已推送待办的应用列表（待办来源下拉，调用 /api/portal/v1/todo/source-apps）
 * 字段与任务中心一致：srcApp / srcAppName
 */
export function getTodoSourceApps(): Promise<{ list?: TodoSourceApp[] } & Record<string, unknown>> {
  return request({
    url: '/api/portal/v1/todo/source-apps',
    method: 'get',
  }).then((res: any) => {
    const raw = res?.data ?? res
    const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.list) ? raw.list : [])
    const normalized: TodoSourceApp[] = list.map((item: any) => ({
      srcApp: String(item?.srcApp ?? item?.appId ?? ''),
      srcAppName: String(item?.srcAppName ?? item?.appName ?? item?.srcApp ?? item?.appId ?? ''),
    })).filter((item: TodoSourceApp) => item.srcApp)
    return { list: normalized }
  })
}

/**
 * 催办：按流程实例 id 标记进行中的待办
 * POST /api/portal/v1/user/todo/urge
 */
export function urgeUserTodo(instanceId: number | string): Promise<any> {
  return request({
    url: '/api/portal/v1/user/todo/urge',
    method: 'post',
    data: { instanceId: String(instanceId) },
  })
}
