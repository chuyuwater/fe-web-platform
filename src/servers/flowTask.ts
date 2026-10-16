/**
 * 流程任务审批接口（首页待办 / 与基础平台任务中心共用后端）
 */
import type { ApiResponse } from './index'
import type { TodoItem } from './todo'
import { getFlowInstanceById, listFlowInstancesByIds } from './flowInstance'
import request from './index'

/**
 * 解析待办 srcId：固定格式 instanceId:taskId:actorId
 */
export function parseSrcIdParts(srcId?: string) {
  if (!srcId)
    return { instanceId: undefined as string | undefined, taskId: undefined as string | undefined }
  const parts = String(srcId).split(':').map(p => p.trim()).filter(Boolean)
  if (parts.length < 3)
    return { instanceId: undefined, taskId: undefined }
  return { instanceId: parts[0], taskId: parts[1] }
}

export function parseTodoOrigin(originJson?: string) {
  if (!originJson)
    return { instanceId: undefined as string | undefined, taskId: undefined as string | undefined }
  try {
    const obj = typeof originJson === 'string' ? JSON.parse(originJson) : originJson
    if (!obj || typeof obj !== 'object')
      return { instanceId: undefined, taskId: undefined }
    const instanceId = (obj as any).instanceId ?? (obj as any).instance_id ?? (obj as any).flwInstanceId
    const taskId = (obj as any).taskId ?? (obj as any).task_id ?? (obj as any).flwTaskId
    return {
      instanceId: instanceId != null && String(instanceId).trim() !== '' ? String(instanceId) : undefined,
      taskId: taskId != null && String(taskId).trim() !== '' ? String(taskId) : undefined,
    }
  }
  catch {
    return { instanceId: undefined, taskId: undefined }
  }
}

/** 是否像流程实例/任务 ID（纯数字） */
export function isLikelyFlowId(value?: string | number | null): boolean {
  const text = String(value ?? '').trim()
  return /^\d+$/.test(text)
}

/** 从待办项解析流程 instanceId */
export function resolveInstanceIdFromTodo(item: TodoItem): string | undefined {
  const fromSrc = parseSrcIdParts(item.srcId).instanceId
  if (isLikelyFlowId(fromSrc))
    return String(fromSrc)
  const fromOrigin = parseTodoOrigin(item.originJson).instanceId
  if (isLikelyFlowId(fromOrigin))
    return String(fromOrigin)
  if (isLikelyFlowId(item.bizKey))
    return String(item.bizKey)
  return undefined
}

/** 从待办项解析流程 taskId（用于打开审批弹窗） */
export function resolveTaskIdFromTodo(item: TodoItem): string | undefined {
  const fromOrigin = parseTodoOrigin(item.originJson)
  if (fromOrigin.taskId)
    return fromOrigin.taskId
  const fromSrc = parseSrcIdParts(item.srcId)
  return fromSrc.taskId
}

/** 后端 currentApprover 以英文逗号拼接，列表展示统一为顿号 */
function formatApproverNames(raw?: string | null): string {
  return String(raw || '')
    .split(/[,，、]/)
    .map(s => s.trim())
    .filter(Boolean)
    .join('、')
}

/**
 * 我的待办：按 instanceId 调 GET /api/flowlong/instance/{id} 回填 instanceState，
 * 用于识别驳回复审(-1)并切换「重新提交」操作（对齐基础平台任务中心）。
 */
export async function enrichTodosInstanceState(list: TodoItem[]): Promise<TodoItem[]> {
  if (!list.length)
    return list

  const instanceIds = [...new Set(
    list.map(resolveInstanceIdFromTodo).filter((id): id is string => !!id),
  )]
  if (!instanceIds.length)
    return list

  const stateMap = new Map<string, number>()
  await Promise.all(instanceIds.map(async (id) => {
    const inst = await getFlowInstanceById(id)
    const raw = inst?.instanceState ?? inst?.instance_state
    const n = raw == null || raw === '' ? Number.NaN : Number(raw)
    if (Number.isFinite(n))
      stateMap.set(id, n)
  }))
  if (!stateMap.size)
    return list

  return list.map((item) => {
    const instanceId = resolveInstanceIdFromTodo(item)
    if (!instanceId || !stateMap.has(instanceId))
      return item
    return {
      ...item,
      instanceState: stateMap.get(instanceId),
    }
  })
}

/**
 * 为我发起的列表回填「当前节点 / 当前审批人」：
 * 一次调用 instance/list-by-ids，避免 N 次 active-task-actors
 */
export async function enrichTodosCurrentApprover(list: TodoItem[]): Promise<TodoItem[]> {
  if (!list.length)
    return list

  const instanceIds = [...new Set(
    list.map(resolveInstanceIdFromTodo).filter((id): id is string => !!id),
  )]
  if (!instanceIds.length)
    return list

  const records = await listFlowInstancesByIds(instanceIds)
  const enrichMap = new Map<string, { currentApprover?: string, currentNodeName?: string, currentNodeKey?: string }>()
  for (const row of records) {
    const id = row?.id != null ? String(row.id) : ''
    if (!id)
      continue
    enrichMap.set(id, {
      currentApprover: formatApproverNames(row?.currentApprover) || undefined,
      currentNodeName: row?.currentNodeName ? String(row.currentNodeName) : undefined,
      currentNodeKey: row?.currentNodeKey ? String(row.currentNodeKey) : undefined,
    })
  }

  if (!enrichMap.size)
    return list

  return list.map((item) => {
    const instanceId = resolveInstanceIdFromTodo(item)
    if (!instanceId)
      return item
    const extra = enrichMap.get(instanceId)
    if (!extra)
      return item
    return {
      ...item,
      currentApprover: extra.currentApprover ?? item.currentApprover,
      currentNodeName: extra.currentNodeName ?? item.currentNodeName,
      currentNodeKey: extra.currentNodeKey ?? item.currentNodeKey,
    }
  })
}

function unwrapEntity<T extends Record<string, any>>(res: any): T | null {
  if (!res || typeof res !== 'object')
    return null
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data))
    return res.data as T
  return res as T
}

/** GET /api/flowlong/task/{taskId}（同 id 并发请求合并为一次） */
const flowTaskByIdInflight = new Map<string, Promise<Record<string, any> | null>>()

export async function getFlowTaskById(taskId: number | string) {
  const id = String(taskId ?? '').trim()
  if (!id)
    return null
  const cached = flowTaskByIdInflight.get(id)
  if (cached)
    return cached
  const req = (async () => {
    try {
      const res = await request({
        url: `/api/flowlong/task/${id}`,
        method: 'get',
      })
      return unwrapEntity<Record<string, any>>(res)
    }
    catch {
      return null
    }
    finally {
      flowTaskByIdInflight.delete(id)
    }
  })()
  flowTaskByIdInflight.set(id, req)
  return req
}

/** POST /api/flowlong/task/{taskId}/complete */
export function completeFlowTask(
  taskId: number | string,
  args?: Record<string, any>,
): Promise<ApiResponse<any> | any> {
  return request({
    url: `/api/flowlong/task/${taskId}/complete`,
    method: 'post',
    data: args || {},
  })
}

/** PUT /api/flowlong/task/{taskId}/transfer */
export function transferFlowTask(
  taskId: number | string,
  assigneeId: string,
  assigneeName: string,
  args?: Record<string, any>,
): Promise<ApiResponse<boolean> | boolean> {
  return request({
    url: `/api/flowlong/task/${taskId}/transfer`,
    method: 'put',
    params: { assigneeId, assigneeName },
    data: args || {},
  })
}

/** PUT /api/flowlong/task/{taskId}/delegate */
export function delegateFlowTask(
  taskId: number | string,
  assigneeId: string,
  assigneeName: string,
  args?: Record<string, any>,
): Promise<ApiResponse<boolean> | boolean> {
  return request({
    url: `/api/flowlong/task/${taskId}/delegate`,
    method: 'put',
    params: { assigneeId, assigneeName },
    data: args || {},
  })
}

/**
 * PUT /api/flowlong/task/{taskId}/resolve
 * 被委派人办理完成后归还给委托人
 */
export function resolveFlowTask(
  taskId: number | string,
  args?: Record<string, any>,
): Promise<ApiResponse<boolean> | boolean> {
  return request({
    url: `/api/flowlong/task/${taskId}/resolve`,
    method: 'put',
    data: args || {},
  })
}

/**
 * POST /api/flowlong/task/list-by-ids
 * 按任务 ID 批量查询；雪花 ID 必须以字符串传参。
 */
export async function listFlowTasksByIds(taskIds: Array<number | string>) {
  const ids = [...new Set(
    (taskIds || [])
      .map(id => String(id ?? '').trim())
      .filter(Boolean),
  )]
  if (!ids.length)
    return [] as Record<string, any>[]
  try {
    const res = await request({
      url: '/api/flowlong/task/list-by-ids',
      method: 'post',
      data: ids,
    })
    if (Array.isArray(res))
      return res as Record<string, any>[]
    if (Array.isArray((res as any)?.data))
      return (res as any).data as Record<string, any>[]
    if (Array.isArray((res as any)?.list))
      return (res as any).list as Record<string, any>[]
    return []
  }
  catch {
    return []
  }
}

/**
 * PUT /api/flowlong/task/{taskId}/reject 驳回 / 拒绝（同一接口，去向由参数决定）
 * @param taskId  任务 ID
 * @param args    驳回请求体参数
 * @param options 驳回选项
 * @param options.nodeKey     驳回跳转的目标节点 key；不传则按节点驳回策略兜底回上一节点
 * @param options.termination true 表示拒绝并终止流程实例
 */
export function rejectFlowTask(
  taskId: number | string,
  args?: Record<string, any>,
  options?: { nodeKey?: string, termination?: boolean },
): Promise<ApiResponse<any> | any> {
  return request({
    url: `/api/flowlong/task/${taskId}/reject`,
    method: 'put',
    params: {
      nodeKey: options?.nodeKey || undefined,
      termination: options?.termination ? true : undefined,
    },
    data: args || {},
  })
}

/** 驳回可选前置节点 */
export interface RejectPreviousNode {
  nodeKey?: string
  nodeName?: string
  actorNames?: string[]
  lastFinishTime?: string
}

/** GET /api/flowlong/task/{taskId}/previous-nodes */
export async function getPreviousNodes(
  taskId: number | string,
): Promise<RejectPreviousNode[]> {
  const id = String(taskId || '').trim()
  if (!id)
    return []
  const res: any = await request({
    url: `/api/flowlong/task/${id}/previous-nodes`,
    method: 'get',
  })
  const data = res?.data ?? res
  return Array.isArray(data) ? data : []
}

/** DELETE /api/flowlong/task/{taskId}/force-complete */
export function forceCompleteFlowTask(
  taskId: number | string,
): Promise<ApiResponse<boolean> | boolean> {
  return request({
    url: `/api/flowlong/task/${taskId}/force-complete`,
    method: 'delete',
  })
}

/**
 * PUT /api/flowlong/task/{taskId}/add-actor 加签
 * @param taskId      任务 ID
 * @param taskActors  追加的加签人列表
 * @param options     加签选项
 * @param options.addSignMode        加签模式：缺省=任务级加签；before=前加签；after=后加签
 * @param options.completeCurrentTask 任务级加签时，加签成功后当前用户是否同时办结本任务（执行同意主链路）
 * @param options.args               办结参数（审批意见等），completeCurrentTask=true 时以 argsJson 透传给后端
 */
export function addActorFlowTask(
  taskId: number | string,
  taskActors: Array<{ actorId: string, actorName: string, actorType?: number }>,
  options?: {
    addSignMode?: string
    completeCurrentTask?: boolean
    args?: Record<string, any>
  },
): Promise<ApiResponse<boolean> | boolean> {
  const args = options?.args
  return request({
    url: `/api/flowlong/task/${taskId}/add-actor`,
    method: 'put',
    params: {
      addSignMode: options?.addSignMode || undefined,
      completeCurrentTask: options?.completeCurrentTask ? true : undefined,
      argsJson: args && Object.keys(args).length ? JSON.stringify(args) : undefined,
    },
    data: taskActors,
  })
}
