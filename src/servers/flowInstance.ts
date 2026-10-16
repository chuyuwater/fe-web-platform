/**
 * 流程实例接口（首页待办中心与基础平台任务中心共用后端）
 */
import type { ApiResponse } from './index'
import request from './index'

function unwrapArray<T>(res: any): T[] {
  if (Array.isArray(res))
    return res as T[]
  if (Array.isArray(res?.data))
    return res.data as T[]
  if (Array.isArray(res?.list))
    return res.list as T[]
  return []
}

/** GET /api/flowlong/instance/{instanceId}/active-task-actors */
export async function getFlowInstanceActiveTaskActors(instanceId: number | string) {
  try {
    const res = await request({
      url: `/api/flowlong/instance/${instanceId}/active-task-actors`,
      method: 'get',
    })
    return unwrapArray<Record<string, any>>(res)
  }
  catch {
    return []
  }
}

/**
 * POST /api/flowlong/instance/list-by-ids
 * 按实例 ID 批量查询；后端回填 currentApprover。
 * 雪花 ID 超过 Number.MAX_SAFE_INTEGER，必须以字符串传参，后端 StringToLong 兼容。
 */
export async function listFlowInstancesByIds(instanceIds: Array<number | string>) {
  const ids = [...new Set(
    (instanceIds || [])
      .map(id => String(id ?? '').trim())
      .filter(Boolean),
  )]
  if (!ids.length)
    return [] as Record<string, any>[]
  try {
    const res = await request({
      url: '/api/flowlong/instance/list-by-ids',
      method: 'post',
      data: ids,
    })
    return unwrapArray<Record<string, any>>(res)
  }
  catch {
    return []
  }
}

/** GET /api/flowlong/task/instance/{instanceId}/history 历史任务（含 taskActors） */
export async function getFlowHisTasksByInstanceId(instanceId: number | string) {
  try {
    const res = await request({
      url: `/api/flowlong/task/instance/${instanceId}/history`,
      method: 'get',
    })
    const optional = res && typeof res === 'object' && 'present' in res
      ? (res as any).present
      : (res && typeof res === 'object' && (res as any).data && 'present' in (res as any).data
          ? (res as any).data.present
          : res)
    if (optional === undefined || optional === null)
      return unwrapArray<Record<string, any>>(res)
    return unwrapArray<Record<string, any>>(optional)
  }
  catch {
    return []
  }
}

function unwrapEntity<T>(res: any): T | null {
  if (res == null || typeof res !== 'object')
    return null
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data))
    return res.data as T
  if ('id' in res || 'instanceState' in res || 'instance_state' in res)
    return res as T
  return null
}

/** GET /api/flowlong/instance/{instanceId} 流程实例详情（含 instanceState） */
export async function getFlowInstanceById(instanceId: number | string) {
  try {
    const res = await request({
      url: `/api/flowlong/instance/${instanceId}`,
      method: 'get',
    })
    return unwrapEntity<Record<string, any>>(res)
  }
  catch {
    return null
  }
}

/** GET /api/flowlong/instance/{instanceId}/ext 实例扩展信息（含流程模型 modelContent） */
export async function getFlowInstanceExt(instanceId: number | string) {
  try {
    const res = await request({
      url: `/api/flowlong/instance/${instanceId}/ext`,
      method: 'get',
    }) as any
    if (res?.data && typeof res.data === 'object' && !Array.isArray(res.data))
      return res.data as Record<string, any>
    if (res && typeof res === 'object' && ('modelContent' in res || 'id' in res))
      return res as Record<string, any>
    return null
  }
  catch {
    return null
  }
}

/** PUT /api/flowlong/instance/{instanceId}/revoke（发起人撤回） */
export function revokeFlowInstance(
  instanceId: number | string,
  params?: { opinion?: string },
): Promise<ApiResponse<boolean> | boolean> {
  const opinion = params?.opinion?.trim()
  return request({
    url: `/api/flowlong/instance/${instanceId}/revoke`,
    method: 'put',
    data: opinion ? { opinion } : undefined,
  })
}
