export interface SessionInfoLike {
  token: string
}

export interface SessionSwitchDeps<T extends SessionInfoLike, R> {
  getPreviousToken: () => string | undefined
  getPreviousOrgId?: () => string | undefined
  revokePreviousToken: (token: string, orgId?: string) => void | Promise<void>
  saveUserInfo: (info: T) => void
  resetUnauthorized: () => void
  saveRememberAccount: (remembered: R) => void
  clearRememberAccount: () => void
}

/**
 * 写入新登录会话，并在存在不同旧Token时异步通知后端注销旧会话，避免覆盖登录导致串号
 */
export function establishSessionWithSwitch<T extends SessionInfoLike, R>(
  info: T,
  remembered: R | null | undefined,
  deps: SessionSwitchDeps<T, R>,
) {
  const previousToken = deps.getPreviousToken()
  const previousOrgId = deps.getPreviousOrgId?.()
  deps.saveUserInfo(info)
  deps.resetUnauthorized()
  if (remembered)
    deps.saveRememberAccount(remembered)
  else if (remembered === null)
    deps.clearRememberAccount()
  if (previousToken && previousToken !== info.token)
    void Promise.resolve(deps.revokePreviousToken(previousToken, previousOrgId)).catch(() => {})
}
