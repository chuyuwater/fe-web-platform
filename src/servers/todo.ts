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
  viewState?: number
  processState?: number
  todoType?: number
  relateLink?: string
  /** 是否催办：0-否，1-是 */
  urgeFlag?: number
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

/** 列表 Tab 类型 */
export type TodoListType = 'myTodo' | 'initiate_by_me' | 'my_done' | 'sendToMe'

/**
 * 按 Tab 生成待办列表查询参数（与后端 UserTodoQueryByMeVO 一致）：scope + processState + orderBy
 * orderBy 规则：多列用逗号分隔，以 "-" 开头为倒序（与 PageVO 一致）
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
        // 与基础平台任务中心一致：催办优先，再按创建/接收时间倒序（最新在前）
        orderBy: '-urge_flag,-create_time',
      }
    case 'my_done':
    case 'initiate_by_me':
    case 'sendToMe':
      return {
        scope: tab === 'initiate_by_me' ? TODO_QUERY_SCOPE.INITIATOR_ME : TODO_QUERY_SCOPE.TARGET_ME,
        processState: tab === 'initiate_by_me' ? undefined : (tab === 'my_done' ? TODO_PROCESS_STATE.DONE : TODO_PROCESS_STATE.CC),
        orderBy: '-sendTime', // 发起时间倒序（最新排最前）
      }
    default:
      return { scope: TODO_QUERY_SCOPE.TARGET_ME, orderBy: '-sendTime' }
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
  todoType?: number
  sendTimeStart?: string
  sendTimeEnd?: string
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
  if (params.todoType !== undefined && params.todoType !== null)
    query.todoType = params.todoType
  if (params.sendTimeStart)
    query.sendTimeStart = params.sendTimeStart
  if (params.sendTimeEnd)
    query.sendTimeEnd = params.sendTimeEnd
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
