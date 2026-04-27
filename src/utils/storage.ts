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
  avatar: string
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
 * 设置 localStorage 值
 */
export function setItem<T = any>(key: string, value: T): void {
  try {
    const serializedValue = JSON.stringify(value)
    localStorage.setItem(key, serializedValue)
  }
  catch (error) {
    console.error('Storage setItem error:', error)
  }
}

/**
 * 获取 localStorage 值
 */
export function getItem<T = any>(key: string): T | null {
  try {
    const item = localStorage.getItem(key)
    if (item === null) {
      return null
    }
    return JSON.parse(item) as T
  }
  catch (error) {
    console.error('Storage getItem error:', error)
    return null
  }
}

/**
 * 移除 localStorage 值
 */
export function removeItem(key: string): void {
  try {
    localStorage.removeItem(key)
  }
  catch (error) {
    console.error('Storage removeItem error:', error)
  }
}

/**
 * 清空所有 localStorage
 */
export function clear(): void {
  try {
    localStorage.clear()
  }
  catch (error) {
    console.error('Storage clear error:', error)
  }
}

/**
 * 设置用户信息
 */
export function setUserInfo(userInfo: UserInfo): void {
  setItem(CHUYU_PLATFORM_USER_INFO, userInfo)
  // 同时单独存储 token
  if (userInfo.token) {
    setToken(userInfo.token)
  }
}

/**
 * 获取用户信息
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
}

/**
 * 设置 Token
 */
export function setToken(token: string): void {
  try {
    localStorage.setItem(CHUYU_PLATFORM_TOKEN, token)
  }
  catch (error) {
    console.error('Storage setToken error:', error)
  }
}

/**
 * 获取 Token
 */
export function getToken(): string | undefined {
  // 优先从单独的 token 存储中获取
  try {
    const token = localStorage.getItem(CHUYU_PLATFORM_TOKEN)
    if (token) {
      return token
    }
  }
  catch (error) {
    console.error('Storage getToken error:', error)
  }
  // 如果没有单独的 token，则从 userInfo 中获取
  const userInfo = getUserInfo()
  return userInfo?.token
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
