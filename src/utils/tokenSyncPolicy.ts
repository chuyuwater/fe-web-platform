export interface TokenSyncResult {
  token?: string
  syncLocal?: string
}

/**
 * 同主域多子域共享Cookie同步决策：
 * 当启用共享域Cookie且共享Cookie中的Token与本源localStorage不同（说明其他子域已切换账号）时，
 * 以共享域Cookie作为跨子域权威状态并通知调用方同步本地localStorage；
 * 若Cookie被浏览器/iframe禁用或无值，则保留当前localStorage，避免误清空已登录会话
 */
export function resolveSyncedToken(
  localToken: string | null | undefined,
  cookieToken: string | null | undefined,
  hasSharedDomain: boolean,
): TokenSyncResult {
  if (hasSharedDomain && cookieToken && cookieToken !== localToken) {
    return { token: cookieToken, syncLocal: cookieToken }
  }
  if (localToken) {
    return { token: localToken }
  }
  if (cookieToken) {
    return { token: cookieToken }
  }
  return {}
}
