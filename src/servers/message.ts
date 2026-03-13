/**
 * 用户层面消息：收件箱 /api/portal/v1/user/inbox，详情与已读
 */
import request from './index'

/** 消息列表项（与后端 UserMsgDTO 对应） */
export interface MsgItem {
  id?: string
  srcApp?: string
  msgTitle?: string
  msgContent?: string
  sendTime?: string
  viewStatus?: number
  msgType?: number
  relateLink?: string
}

/** 消息详情（与后端 MsgDTO 对应，portal 详情接口返回） */
export interface MsgDetailItem extends MsgItem {
  srcAppName?: string
  targetUser?: string
  targetUserName?: string
}

/** 消息分页结果 */
export interface MsgListResult {
  list: MsgItem[]
  total: number
  page?: number
  size?: number
}

/**
 * 查询当前用户消息列表（首页消息中心、消息中心列表页）
 */
export function getMessageList(params: {
  page?: number
  size?: number
  keyword?: string
  viewStatus?: number
  msgType?: number
  srcApp?: string
  sendTimeStart?: string
  sendTimeEnd?: string
}): Promise<MsgListResult> {
  const query: Record<string, any> = {
    page: params.page ?? 1,
    size: params.size ?? 10,
  }
  if (params.keyword)
    query.keyword = params.keyword
  if (params.viewStatus !== undefined && params.viewStatus !== null)
    query.viewStatus = params.viewStatus
  if (params.msgType !== undefined && params.msgType !== null)
    query.msgType = params.msgType
  if (params.srcApp)
    query.srcApp = params.srcApp
  if (params.sendTimeStart)
    query.sendTimeStart = params.sendTimeStart
  if (params.sendTimeEnd)
    query.sendTimeEnd = params.sendTimeEnd
  return request({
    url: '/api/portal/v1/user/inbox',
    method: 'get',
    params: query,
  }).then((res: any) => {
    const data = res?.data ?? res
    if (data && typeof data.list === 'undefined' && Array.isArray(data))
      return { list: data, total: data.length, page: 1, size: data.length }
    return {
      list: data?.list ?? [],
      total: Number(data?.total ?? 0),
      page: data?.page,
      size: data?.size,
    }
  })
}

/**
 * 根据 id 查询消息详情（portal 接口，含来源名称等）
 */
export function getMessageDetail(id: string): Promise<MsgDetailItem | null> {
  return request({
    url: `/api/portal/v1/msg/${id}`,
    method: 'get',
  }).then((res: any) => {
    const data = res?.data ?? res
    return data ?? null
  })
}

/**
 * 标记消息为已读（当前用户）
 */
export function markMessageAsRead(msgIds: string[]): Promise<void> {
  return request({
    url: '/api/portal/v1/user/inbox/mark-as-read',
    method: 'post',
    data: { msgIds },
  }).then(() => {})
}

/**
 * 全部标记为已读（当前用户全部未读）
 */
export function markAllMessagesAsRead(): Promise<void> {
  return request({
    url: '/api/portal/v1/user/inbox/mark-all-read',
    method: 'post',
  }).then(() => {})
}

/** 消息来源应用（用于筛选下拉） */
export interface MsgSourceAppItem {
  srcApp: string
  srcAppName: string
}

/**
 * 查询已推送消息的应用列表（消息来源下拉）
 */
export function getMsgSourceApps(): Promise<MsgSourceAppItem[]> {
  return request({
    url: '/api/portal/v1/msg/source-apps',
    method: 'get',
  }).then((res: any) => {
    const data = res?.data ?? res
    return Array.isArray(data) ? data : []
  })
}

/** 从 relateLink 中解析 oa 协议 id，如 "oa://81104" -> "81104" */
export function getOaIdFromRelateLink(relateLink: string | undefined): string | null {
  if (!relateLink || !relateLink.startsWith('oa://'))
    return null
  const oaId = relateLink.slice(5).trim() // "oa://".length === 5
  return oaId || null
}

/**
 * 调用 bridge 接口获取 OA 消息真实跳转链接
 * @param oaId 来自 relateLink 的 id，如 "oa://81104" 中的 "81104"
 * @returns 带 ssoToken 的可直接打开的链接，失败返回 null
 */
export function getOaMsgLink(oaId: string): Promise<string | null> {
  return request({
    url: `/api/bridge/v1/oa/msg/${encodeURIComponent(oaId)}`,
    method: 'get',
  }).then((res: any) => {
    const url = typeof res === 'string' ? res : (res?.data ?? res)
    return url && typeof url === 'string' ? url : null
  }).catch(() => null)
}

/**
 * 解析消息关联链接：若为 oa:// 开头则请求 bridge 获取真实链接，否则返回原链接
 */
export async function resolveMessageRelateLink(relateLink: string | undefined): Promise<string | null> {
  if (!relateLink)
    return null
  const oaId = getOaIdFromRelateLink(relateLink)
  if (oaId) {
    const realUrl = await getOaMsgLink(oaId)
    return realUrl ?? null
  }
  return relateLink
}
