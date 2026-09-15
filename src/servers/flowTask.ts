/**
 * 流程任务审批接口（首页待办 / 与基础平台任务中心共用后端）
 */
import type { ApiResponse } from './index'
import type { TodoItem } from './todo'
import { getFlowInstanceActiveTaskActors } from './flowInstance'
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

/**
 * 为我发起的列表回填「当前审批人」
 */
export async function enrichTodosCurrentApprover(list: TodoItem[]): Promise<TodoItem[]> {
  if (!list.length)
    return list

  const instanceIds = [...new Set(
    list.map(resolveInstanceIdFromTodo).filter((id): id is string => !!id),
  )]
  if (!instanceIds.length)
    return list

  const nameMap = new Map<string, string>()
  await Promise.all(instanceIds.map(async (instanceId) => {
    try {
      const actors = await getFlowInstanceActiveTaskActors(instanceId)
      const names = [...new Set(
        (actors || [])
          .map(a => String(a?.actorName || '').trim())
          .filter(Boolean),
      )]
      if (names.length)
        nameMap.set(instanceId, names.join('、'))
    }
    catch {
      // ignore
    }
  }))

  if (!nameMap.size)
    return list

  return list.map((item) => {
    const instanceId = resolveInstanceIdFromTodo(item)
    if (!instanceId)
      return item
    const currentApprover = nameMap.get(instanceId)
    return currentApprover ? { ...item, currentApprover } : item
  })
}

function unwrapEntity<T extends Record<string, any>>(res: any): T | null {
  if (!res || typeof res !== 'object')
    return null
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data))
    return res.data as T
  return res as T
}

/** GET /api/flowlong/task/{taskId} */
export async function getFlowTaskById(taskId: number | string) {
  try {
    const res = await request({
      url: `/api/flowlong/task/${taskId}`,
      method: 'get',
    })
    return unwrapEntity<Record<string, any>>(res)
  }
  catch {
    return null
  }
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

/** PUT /api/flowlong/task/{taskId}/reject */
export function rejectFlowTask(
  taskId: number | string,
  args?: Record<string, any>,
): Promise<ApiResponse<any> | any> {
  return request({
    url: `/api/flowlong/task/${taskId}/reject`,
    method: 'put',
    data: args || {},
  })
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

/** PUT /api/flowlong/task/{taskId}/add-actor */
export function addActorFlowTask(
  taskId: number | string,
  taskActors: Array<{ actorId: string, actorName: string, actorType?: number }>,
  options?: { performType?: number, addSignMode?: 'before' | 'after', opinion?: string },
): Promise<ApiResponse<boolean> | boolean> {
  return request({
    url: `/api/flowlong/task/${taskId}/add-actor`,
    method: 'put',
    params: {
      performType: options?.performType,
      addSignMode: options?.addSignMode,
    },
    data: taskActors,
  })
}
