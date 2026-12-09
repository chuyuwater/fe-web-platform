import { ref } from 'vue'
import { resolveShareDomain } from './cookieDomain.ts'
import { resolveSyncedToken } from './tokenSyncPolicy.ts'

/**
 * Storage 存储键名常量
 */
/** 用户信息 */
export const CHUYU_PLATFORM_USER_INFO = 'chuyu-platform-user-info'
/** Token */
export const CHUYU_PLATFORM_TOKEN = 'chuyu-platform-token'
/** 记住账号 */
export const CHUYU_PLATFORM_REMEMBER_ACCOUNT = 'chuyu-platform-remember-account'

/**
 * 用户信息类型
 */
export interface UserInfo {
  adminFlag: number
  lastLoginTime: string
  orgId: string | null
  orgName?: string
  realName: string
  tenantId: string
  token: string
  userId: string
}

/**
 * 记住账号信息类型
 */
export interface RememberAccount {
  username: string
  accountType?: 'account' | 'phone' | 'email'
}

/**
 * Cookie 镜像有效期默认值（秒）：与 auth-center sa-token timeout（604800s = 7 天）对齐
 */
const DEFAULT_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7

/**
 * 解析 Cookie 镜像有效期（秒）：优先取 .env 的 VITE_COOKIE_MAX_AGE_SECONDS，
 * 未配置或非法（非正数）时回落默认 7 天。注意该值在构建时内联，改动后需重新构建生效。
 */
function resolveCookieMaxAgeSeconds(): number {
  const seconds = Number(import.meta.env.VITE_COOKIE_MAX_AGE_SECONDS)
  return Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : DEFAULT_COOKIE_MAX_AGE_SECONDS
}

/**
 * Cookie 镜像有效期（秒）
 */
const COOKIE_MAX_AGE_SECONDS = resolveCookieMaxAgeSeconds()

/**
 * Cookie 属性。SameSite=None 必须搭配 Secure，否则 Chrome/Firefox 会直接丢弃该 Cookie；
 * 页面被第三方页面 iframe 内嵌时需要 None 才能在跨站上下文中读写，故 https 下用 None + Secure，
 * http 环境（本地开发）无法携带 Secure，退化为 SameSite=Lax
 */
const COOKIE_SAMESITE_ATTR = window.location.protocol === 'https:' ? 'SameSite=None; Secure' : 'SameSite=Lax'

/**
 * Cookie 共享域：按当前页面域名自动推导出注册域，使同站点的不同子域
 * （如 syb.hbsfjt.com 与 hbsfjt.com）共享登录态。localhost / IP 等无法共享的
 * 场景返回空串，退化为 host-only Cookie（与改造前行为一致）。
 */
const COOKIE_DOMAIN_ATTR = (() => {
  const domain = resolveShareDomain(window.location.hostname)
  return domain ? `; domain=${domain}` : ''
})()

/**
 * 写入 Cookie 镜像（JS 可读，非 HttpOnly；仅作为 localStorage 不可用时的兜底存储）
 */
function setCookie(key: string, value: string): void {
  try {
    document.cookie = `${key}=${encodeURIComponent(value)}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; ${COOKIE_SAMESITE_ATTR}${COOKIE_DOMAIN_ATTR}`
    // 清理改造前写入的同名 host-only Cookie：它与共享域 Cookie 同名不同域会同时存在，
    // 读取时可能命中旧值；删除时不带 domain，只影响 host-only 那条
    if (COOKIE_DOMAIN_ATTR)
      document.cookie = `${key}=; path=/; max-age=0; ${COOKIE_SAMESITE_ATTR}`
  }
  catch (error) {
    console.error('Storage setCookie error:', error)
  }
}

/**
 * 读取 Cookie 镜像
 */
function getCookie(key: string): string | null {
  try {
    // 同名 Cookie 可能因历史 host-only 残留与共享域并存，按出现顺序取最后一个（后写入优先）
    let value: string | null = null
    for (const pair of document.cookie ? document.cookie.split('; ') : []) {
      const separator = pair.indexOf('=')
      if (separator > 0 && pair.slice(0, separator) === key)
        value = pair.slice(separator + 1)
    }
    return value ? decodeURIComponent(value) : null
  }
  catch {
    return null
  }
}

/**
 * 删除 Cookie 镜像
 */
function removeCookie(key: string): void {
  try {
    document.cookie = `${key}=; path=/; max-age=0; ${COOKIE_SAMESITE_ATTR}${COOKIE_DOMAIN_ATTR}`
    // 同时清理改造前写入的同名 host-only Cookie
    if (COOKIE_DOMAIN_ATTR)
      document.cookie = `${key}=; path=/; max-age=0; ${COOKIE_SAMESITE_ATTR}`
  }
  catch (error) {
    console.error('Storage removeCookie error:', error)
  }
}

/**
 * 设置值：localStorage 与 Cookie 双写。
 * 页面被 iframe 内嵌等场景下 localStorage 可能被浏览器禁用，Cookie 镜像作为兜底
 */
export function setItem<T = any>(key: string, value: T): void {
  try {
    const serializedValue = JSON.stringify(value)
    try {
      localStorage.setItem(key, serializedValue)
    }
    catch {
      // localStorage 被禁用时静默，Cookie 镜像仍可工作
    }
    setCookie(key, serializedValue)
  }
  catch (error) {
    console.error('Storage setItem error:', error)
  }
}

/**
 * 获取值：优先 localStorage，不可用或无值时回落 Cookie
 */
export function getItem<T = any>(key: string): T | null {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(key)
  }
  catch {
    // localStorage 被禁用时静默，走 Cookie 兜底
  }
  if (raw === null) {
    raw = getCookie(key)
  }
  if (raw === null) {
    return null
  }
  try {
    return JSON.parse(raw) as T
  }
  catch (error) {
    console.error('Storage getItem error:', error)
    return null
  }
}

/**
 * 移除值：同时清除 localStorage 与 Cookie 镜像
 */
export function removeItem(key: string): void {
  try {
    localStorage.removeItem(key)
  }
  catch (error) {
    console.error('Storage removeItem error:', error)
  }
  removeCookie(key)
}

/**
 * 用户信息的响应式内存镜像，供组件以 `userInfo.value` 的形式读取。
 * 唯一数据源仍是 localStorage/Cookie：所有写入口（setUserInfo / updateUserInfo /
 * removeUserInfo / clear）写存储后都会同步刷新此 ref，避免出现「内存一份旧值、存储一份新值」的分叉。
 * 初始化调用的 getUserInfo 是函数声明（会提升），故可放在此处先于其定义执行。
 */
export const userInfo = ref<UserInfo | null>(getUserInfo())

/**
 * 清空：localStorage 全清 + 移除全部 Cookie 镜像
 */
export function clear(): void {
  try {
    localStorage.clear()
  }
  catch (error) {
    console.error('Storage clear error:', error)
  }
  removeCookie(CHUYU_PLATFORM_USER_INFO)
  removeCookie(CHUYU_PLATFORM_TOKEN)
  removeCookie(CHUYU_PLATFORM_REMEMBER_ACCOUNT)
  userInfo.value = null
}

/**
 * 设置用户信息
 */
export function setUserInfo(info: UserInfo): void {
  setItem(CHUYU_PLATFORM_USER_INFO, info)
  // 同时单独存储 token
  if (info.token) {
    setToken(info.token)
  }
  userInfo.value = info
}

/**
 * 获取用户信息（实时读持久化存储，供请求拦截器、路由守卫等非响应式场景使用）
 */
export function getUserInfo(): UserInfo | null {
  return getItem<UserInfo>(CHUYU_PLATFORM_USER_INFO)
}

/**
 * 更新部分用户信息
 */
export function updateUserInfo(partialUserInfo: Partial<UserInfo>): void {
  const currentUserInfo = getUserInfo()
  if (!currentUserInfo) {
    return
  }
  // 合并现有用户信息和新的部分信息
  const updatedUserInfo: UserInfo = {
    ...currentUserInfo,
    ...partialUserInfo,
  }
  setUserInfo(updatedUserInfo)
}

/**
 * 移除用户信息
 */
export function removeUserInfo(): void {
  removeItem(CHUYU_PLATFORM_USER_INFO)
  userInfo.value = null
}

/**
 * 设置 Token：localStorage 与 Cookie 镜像双写。
 * 注意：此处为裸值存储（不走 JSON.stringify），与历史格式及同域子应用的裸读习惯保持兼容；
 * cookie 镜像同样存裸值（setCookie 内部仅做 encodeURIComponent），不可改用 setItem 的 JSON 格式。
 */
export function setToken(token: string): void {
  try {
    localStorage.setItem(CHUYU_PLATFORM_TOKEN, token)
  }
  catch (error) {
    console.error('Storage setToken error:', error)
  }
  setCookie(CHUYU_PLATFORM_TOKEN, token)
}

/**
 * 获取 Token
 */
export function getToken(): string | undefined {
  let localToken: string | null = null
  try {
    localToken = localStorage.getItem(CHUYU_PLATFORM_TOKEN)
  }
  catch (error) {
    console.error('Storage getToken error:', error)
  }
  // 读取Cookie镜像（同为裸值，直接getCookie读取，勿走JSON.parse的getItem）
  const cookieToken = getCookie(CHUYU_PLATFORM_TOKEN)
  const synced = resolveSyncedToken(localToken, cookieToken, Boolean(COOKIE_DOMAIN_ATTR))
  if (synced.syncLocal) {
    try {
      localStorage.setItem(CHUYU_PLATFORM_TOKEN, synced.syncLocal)
    }
    catch {
      // localStorage被禁用时静默忽略
    }
    const rawCookieUserInfo = getCookie(CHUYU_PLATFORM_USER_INFO)
    if (rawCookieUserInfo) {
      try {
        const parsed = JSON.parse(rawCookieUserInfo) as UserInfo
        if (parsed?.token === synced.syncLocal) {
          try {
            localStorage.setItem(CHUYU_PLATFORM_USER_INFO, rawCookieUserInfo)
          }
          catch {
            // 忽略localStorage写入失败
          }
          userInfo.value = parsed
        }
      }
      catch {
        // 忽略非法JSON
      }
    }
  }
  if (synced.token) {
    return synced.token
  }
  // 如果没有单独的token，则从userInfo中获取
  const localUserInfo = getUserInfo()
  return localUserInfo?.token
}

/**
 * 移除 Token
 */
export function removeToken(): void {
  removeItem(CHUYU_PLATFORM_TOKEN)
}

/**
 * 设置记住的账号
 */
export function setRememberAccount(account: RememberAccount): void {
  setItem(CHUYU_PLATFORM_REMEMBER_ACCOUNT, account)
}

/**
 * 获取记住的账号
 */
export function getRememberAccount(): RememberAccount | null {
  return getItem<RememberAccount>(CHUYU_PLATFORM_REMEMBER_ACCOUNT)
}

/**
 * 移除记住的账号
 */
export function removeRememberAccount(): void {
  removeItem(CHUYU_PLATFORM_REMEMBER_ACCOUNT)
}
