import type { LoginInfo } from '@/servers/user'
import type { RememberAccount } from '@/utils/storage'
import { logoutByToken } from '@/servers/user'
import { resetUnauthorizedHandling } from '@/utils/authSession'
import { getToken, getUserInfo, removeRememberAccount, setRememberAccount, setUserInfo } from '@/utils/storage'
import { establishSessionWithSwitch } from './sessionSwitch.ts'

/** 建立会话后，所有认证方式使用相同的存储及导航收尾 */
export type CompleteLogin = (info: LoginInfo, remembered?: RememberAccount | null) => void

export function establishSession(info: LoginInfo, remembered?: RememberAccount | null) {
  establishSessionWithSwitch(info, remembered, {
    getPreviousToken: getToken,
    getPreviousOrgId: () => getUserInfo()?.orgId ?? undefined,
    revokePreviousToken: logoutByToken,
    saveUserInfo: setUserInfo,
    resetUnauthorized: resetUnauthorizedHandling,
    saveRememberAccount: setRememberAccount,
    clearRememberAccount: removeRememberAccount,
  })
}

export function isFirstLoginRequired(response: { msg?: string }) {
  return response.msg?.includes('未激活') || response.msg?.includes('首次登录')
}
