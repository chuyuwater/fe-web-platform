/**
 * 密码登录请求参数（三合一）。
 * 账号 / 手机号 / 邮箱统一放在 `identifier` 中，由后端对三列做 OR 匹配；
 * 前端不再区分账号类型，也不在登录前携带租户，多租户改由登录后返回列表再选择。
 */
export interface PasswordLoginParams {
  identifier: string
  password: string
  captchaId: string
  captchaCode: string
  /** 多租户弹窗选定后重新提交时携带；无值则不设置该键 */
  tenantId?: string
}

/** 构造密码登录请求参数：identifier 仅去空格，不做类型/格式判断 */
export function buildPasswordLoginParams(
  username: string,
  password: string,
  captchaId: string,
  captchaCode: string,
  tenantId?: string,
): PasswordLoginParams {
  const params: PasswordLoginParams = {
    identifier: username.trim(),
    password,
    captchaId,
    captchaCode,
  }
  if (tenantId)
    params.tenantId = tenantId
  return params
}
