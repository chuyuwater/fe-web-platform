/**
 * 微应用相关配置与工具
 * 应用列表、菜单等已由后端鉴权中心配置，此处仅保留路由与 URL 计算
 */

const LEGACY_SSR_APPS = new Set(['visual-report', 'visual-bi'])

/** 平台标识 */
export type PlatformKey = 'portal' | 'ops' | 'pms'

/**
 * 判断是否为传统 SSR 子应用（前后端不分离）。
 * 这类应用由子应用自行处理侧栏与页面内导航。
 */
export function isLegacySsrApp(appId: string): boolean {
  return appId.startsWith('ssr-') || LEGACY_SSR_APPS.has(appId)
}

/**
 * 根据 appId 与 subPath（菜单 customId，无则用 routeLink）计算 wujie 子应用完整加载地址
 * 不做路由映射：应用名 portal、ops 即作为路由段，子应用 base 为 /{appId}
 */
export function getMicroAppUrl(appId: string, subPath: string): string {
  if (!appId)
    return ''
  const baseNorm = `/${appId}`.replace(/\/+$/, '')
  const pathNorm = subPath.startsWith('/') ? subPath.slice(1) : subPath
  return pathNorm ? `${baseNorm}/${pathNorm}` : baseNorm
}

/**
 * 根据 appId 获取前端微应用路由前缀（/micro/{appId}）
 */
export function getMicroRoutePrefix(appId: string): string {
  return `/micro/${appId}`
}

/**
 * 拼接路径，避免多余斜杠（根据 suffix 是否以 / 开头决定是否再加 /）
 */
export function joinPath(prefix: string, suffix: string): string {
  if (!suffix)
    return prefix.replace(/\/+$/, '') || '/'
  return (suffix.startsWith('/') ? `${prefix.replace(/\/+$/, '')}${suffix}` : `${prefix.replace(/\/+$/, '')}/${suffix}`).replace(/\/+/g, '/')
}
