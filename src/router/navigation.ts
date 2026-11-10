import type { Router } from 'vue-router'
import type { SiteEntry } from '@/config/sites/types'
import { ref } from 'vue'
import { currentSite } from '@/config/sites'
import { getToken } from '@/utils/storage'
import { decideLoginNavigation, isRestorablePath, resolveOAuthRedirect } from './navigationPolicy'

const RESTORE_PATH_KEY = 'portal_login_restore_path'
const OAUTH_REDIRECT_KEY = 'oauth2_login_redirect'
const AUTO_LOGIN_TRIED_KEY = 'oauth2_auto_login_tried'

export const documentNavigating = ref(false)

function read(key: string) {
  try {
    return sessionStorage.getItem(key)
  }
  catch { return null }
}

function write(key: string, value?: string) {
  try {
    if (value)
      sessionStorage.setItem(key, value)
    else
      sessionStorage.removeItem(key)
  }
  catch { /* 存储不可用时仍可通过当前地址续接 */ }
}

export function canRestorePath(router: Router, path: string): boolean {
  return isRestorablePath(path, value => router.resolve(value))
}

export function saveLoginTarget(router: Router, path: string) {
  if (canRestorePath(router, path))
    write(RESTORE_PATH_KEY, path)
}

export function clearLoginTarget() {
  write(RESTORE_PATH_KEY)
}

export async function navigateEntry(router: Router, entry: SiteEntry, replace = false) {
  if (entry.mode === 'document') {
    documentNavigating.value = true
    window.location.replace(entry.path)
    return
  }
  await (replace ? router.replace(entry.path) : router.push(entry.path))
}

export function navigateToHome(router: Router, replace = false) {
  return navigateEntry(router, currentSite.defaultEntry, replace)
}

export function readOAuthRedirect(router: Router) {
  const query = router.currentRoute.value.query.redirect
  // 显式提供无效地址时清理旧备份，避免续接到上一次授权
  const redirect = resolveOAuthRedirect(query === undefined ? read(OAUTH_REDIRECT_KEY) : query, window.location.origin)
  write(OAUTH_REDIRECT_KEY, redirect)
  return redirect
}

/** 密码、短信、多租户重试和首次设密均复用同一导航优先级 */
export async function finishLoginNavigation(router: Router) {
  const decision = decideLoginNavigation({
    origin: window.location.origin,
    oauthRedirect: readOAuthRedirect(router),
    token: getToken(),
    restorePath: read(RESTORE_PATH_KEY),
    canRestore: path => canRestorePath(router, path),
    defaultEntry: currentSite.defaultEntry,
  })
  await navigateEntry(router, decision, true)
  clearLoginTarget()
  if (decision.reason === 'oauth')
    write(OAUTH_REDIRECT_KEY)
  else
    write(AUTO_LOGIN_TRIED_KEY)
}

/** 同一授权地址只自动续接一次，失效token被退回时展示登录表单 */
export function tryOAuthAutoLogin(router: Router): boolean {
  const redirect = readOAuthRedirect(router)
  if (redirect && getToken() && read(AUTO_LOGIN_TRIED_KEY) !== redirect) {
    write(AUTO_LOGIN_TRIED_KEY, redirect)
    void finishLoginNavigation(router)
    return true
  }
  write(AUTO_LOGIN_TRIED_KEY)
  return false
}
