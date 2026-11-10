import type { LoginInfo } from '@/servers/user'
import type { RememberAccount } from '@/utils/storage'
import { resetUnauthorizedHandling } from '@/utils/authSession'
import { removeRememberAccount, setRememberAccount, setUserInfo } from '@/utils/storage'

/** 建立会话后，所有认证方式使用相同的存储及导航收尾 */
export type CompleteLogin = (info: LoginInfo, remembered?: RememberAccount | null) => void

export function establishSession(info: LoginInfo, remembered?: RememberAccount | null) {
  setUserInfo(info)
  resetUnauthorizedHandling()
  if (remembered)
    setRememberAccount(remembered)
  else if (remembered === null)
    removeRememberAccount()
}

export function isFirstLoginRequired(response: { msg?: string }) {
  return response.msg?.includes('未激活') || response.msg?.includes('首次登录')
}
