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

/** PUT /api/flowlong/instance/{instanceId}/revoke（发起人撤回） */
export function revokeFlowInstance(
  instanceId: number | string,
): Promise<ApiResponse<boolean> | boolean> {
  return request({
    url: `/api/flowlong/instance/${instanceId}/revoke`,
    method: 'put',
  })
}
