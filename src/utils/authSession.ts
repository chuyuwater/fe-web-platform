import { message } from 'ant-design-vue'
import router from '@/router'
import { documentNavigating, saveLoginTarget } from '@/router/navigation'
import { getUnauthorizedTarget } from '@/router/navigationPolicy'
import { clearVisualHeaders } from './jimuHeaders'
import { getToken, removeToken, removeUserInfo } from './storage'

let handlingUnauthorized = false

/** 同一轮并发401统一清理会话、提示并导航一次，新会话重新启用处理 */
export function handleUnauthorized(response?: { msg?: string }) {
  if (handlingUnauthorized && !getToken())
    return
  handlingUnauthorized = true
  documentNavigating.value = false
  const route = router.currentRoute.value
  const target = getUnauthorizedTarget(route, window.location)
  const isLoginPage = router.resolve(target).path === '/login'
  if (!isLoginPage)
    saveLoginTarget(router, target)
  removeUserInfo()
  removeToken()
  clearVisualHeaders()
  message.warning(response?.msg || '登录已过期，请重新登录')
  if (!isLoginPage)
    void router.replace('/login')
}

export function resetUnauthorizedHandling() {
  handlingUnauthorized = false
}
