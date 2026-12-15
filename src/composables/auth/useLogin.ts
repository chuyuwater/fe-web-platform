import type { CompleteLogin } from './session'
import type { LoginMethod } from '@/config/sites/types'
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { currentSite } from '@/config/sites'
import { finishLoginNavigation } from '@/router/navigation'
import { getSiteInfo } from '@/servers/user'
import { establishSession } from './session'
import { useFirstLogin } from './useFirstLogin'
import { useForgotPassword } from './useForgotPassword'
import { usePasswordLogin } from './usePasswordLogin'
import { useSmsLogin } from './useSmsLogin'

/** 统一创建登录上下文，各展示页面共享相同认证流程 */
export function useLogin() {
  const router = useRouter()
  const loginType = ref<LoginMethod>(currentSite.loginMethods[0]!)
  const completeLogin: CompleteLogin = (info, remembered) => {
    establishSession(info, remembered)
    void finishLoginNavigation(router)
  }
  const firstLogin = useFirstLogin(completeLogin)
  const forgot = useForgotPassword()
  const password = usePasswordLogin(
    loginType,
    completeLogin,
    firstLogin.openFirstLoginModal,
    firstLogin.openFirstLoginSetPasswordByLogin,
  )
  const sms = useSmsLogin(
    loginType,
    completeLogin,
    firstLogin.openFirstLoginModal,
    firstLogin.openFirstLoginSetPassword,
  )
  const showFirstLogin = ref(false)
  const visibilityCache = new Map<string, boolean>()
  let visibilityVersion = 0

  // 首次登录入口显隐仅由短信登录的租户驱动；
  // 密码登录已改为登录后按需识别，不再依赖租户预查，故不参与该 watch。
  watch(() => sms.smsTenantId.value, async (tenantId) => {
    const version = ++visibilityVersion
    showFirstLogin.value = visibilityCache.get(tenantId) ?? false
    if (!tenantId || visibilityCache.has(tenantId))
      return
    try {
      const response = await getSiteInfo(tenantId)
      if (response.status === 0 && response.data) {
        const visible = response.data.showFirstLogin === 1
        visibilityCache.set(tenantId, visible)
        if (version === visibilityVersion)
          showFirstLogin.value = visible
      }
    }
    catch { /* 配置请求失败时保留隐藏状态，下次选择该租户时重试 */ }
  })

  return {
    ...password,
    ...sms,
    ...forgot,
    ...firstLogin,
    loginType,
    showFirstLogin,
    site: currentSite,
    loginMethods: currentSite.loginMethods,
  }
}
