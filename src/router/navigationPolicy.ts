import type { SiteEntry } from '../config/sites/types'

/** OAuth2续接只允许当前源的既有授权入口 */
export function resolveOAuthRedirect(value: unknown, origin: string): string | undefined {
  if (typeof value !== 'string' || !value.trim())
    return
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin || url.username || url.password || url.pathname !== '/api/portal/v1/oauth2/authorize')
      return
    return url.href
  }
  catch {
    return undefined
  }
}

export interface NavigationDecision extends SiteEntry {
  reason: 'oauth' | 'restore' | 'default'
}

/** 初次导航完成前使用浏览器原地址，避免把实际目标误记成路由初始值/ */
export function getUnauthorizedTarget(route: { fullPath: string, matched: readonly unknown[] }, location: { pathname: string, search: string, hash: string }) {
  return route.matched.length ? route.fullPath : `${location.pathname}${location.search}${location.hash}`
}

/** 仅恢复实际注册的主应用页面，查询参数和hash保留在原路径中 */
export function isRestorablePath(path: string, resolve: (path: string) => { path: string, matched: readonly unknown[], name?: unknown }): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\'))
    return false
  try {
    const target = resolve(path)
    return target.path !== '/login' && target.matched.length > 0 && target.name !== 'NotFound'
  }
  catch { return false }
}

/** 纯决策函数，路由恢复的有效性由调用方结合实际路由表校验 */
export function decideLoginNavigation(options: {
  origin: string
  oauthRedirect?: unknown
  token?: string | null
  restorePath?: string | null
  canRestore: (path: string) => boolean
  defaultEntry: SiteEntry
}): NavigationDecision {
  const oauth = resolveOAuthRedirect(options.oauthRedirect, options.origin)
  if (oauth) {
    const url = new URL(oauth)
    if (options.token)
      url.searchParams.set('token', options.token)
    return { mode: 'document', path: url.href, reason: 'oauth' }
  }
  if (options.restorePath && options.canRestore(options.restorePath))
    return { mode: 'router', path: options.restorePath, reason: 'restore' }
  return { ...options.defaultEntry, reason: 'default' }
}
