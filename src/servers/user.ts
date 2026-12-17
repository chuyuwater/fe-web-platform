import request from './index'

interface GetCaptchaResponse {
  status: number
  msg: string
  data: {
    base64: string
    id: string
  }
}

export interface CommonResponse<T = any> {
  status: number
  msg: string
  data?: T
  /** 后端控制：是否需要图形验证码（如连续输错短信验证码达到阈值） */
  needCaptcha?: boolean
}

export function getCaptcha(): Promise<GetCaptchaResponse> {
  return request({
    url: '/api/portal/v1/auth/captcha',
    method: 'get',
  }).then((response: unknown) => {
    if (typeof response === 'string') {
      if (response.trimStart().startsWith('<'))
        throw new Error('验证码接口返回了 HTML 页面，而不是 JSON 验证码数据')
      throw new Error('验证码接口返回格式无效')
    }

    if (!response || typeof response !== 'object')
      throw new Error('验证码接口返回格式无效')

    const payload = response as Record<string, unknown>
    const backendMessage = typeof payload.msg === 'string' ? payload.msg.trim() : ''
    if (payload.status !== 0 && payload.status !== 200)
      throw new Error(backendMessage || '获取验证码失败')

    if (!payload.data || typeof payload.data !== 'object')
      throw new Error('验证码响应缺少图片数据')

    const captcha = payload.data as Record<string, unknown>
    if (typeof captcha.id !== 'string' || !captcha.id.trim() || typeof captcha.base64 !== 'string' || !captcha.base64.trim())
      throw new Error('验证码响应缺少有效的验证码 ID 或图片数据')

    return response as GetCaptchaResponse
  })
}

export interface LoginInfo {
  adminFlag: number
  lastLoginTime: string
  orgId: string | null
  realName: string
  tenantId: string
  token: string
  userId: string
}

/**
 * 短信登录校验通过但账号未激活（首登）时的返回：
 * 已证明手机号归属，前端直接弹窗设置密码，无需再发一次验证码
 */
export interface FirstLoginPasswordRequired {
  needSetPassword: true
  firstLoginToken: string
  userId: string
  tenantId: string
  realName: string
}

export type LoginResult = LoginInfo | FirstLoginPasswordRequired

export function isFirstLoginPasswordRequired(data: unknown): data is FirstLoginPasswordRequired {
  return !!data && typeof data === 'object' && (data as Record<string, unknown>).needSetPassword === true
}

interface LoginResponse {
  status: number
  msg: string
  data: LoginResult | { nameCn: string, id: string }[]
  /** 后端控制：是否需要图形验证码（如连续输错短信验证码达到阈值） */
  needCaptcha?: boolean
}

export function login(data: {
  identifier?: string // 三合一位：账号/手机号/邮箱原始串，后端按三列 OR 匹配
  account?: string // 账号
  phone?: string // 手机号
  email?: string // 邮箱
  password: string
  captchaId: string
  captchaCode: string
  tenantId?: string // 租户id
}): Promise<LoginResponse> {
  return request({
    url: '/api/portal/v1/auth/login',
    method: 'post',
    data,
  })
}

/**
 * 退出登录
 * 主动退出语义：无论后端返回成功还是 401（token 已失效），本地登录态都会被主动清除，
 * 因此这里吞掉异常，避免被响应拦截器当作 token 失效处理而误报"登录已过期"。
 * 建议调用方在调本方法前后自行 removeToken/removeUserInfo/clearVisualHeaders 并跳登录页，
 * 本方法仅负责尽力通知后端作废 token。
 */
export async function logout() {
  try {
    await request({
      url: '/api/portal/v1/auth/logout',
      method: 'post',
    })
  }
  catch {
    // 后端 logout 失败（含 401）不影响前端主动登出，忽略即可
  }
}

/**
 * 按指定旧Token静默通知后端注销，用于不退出直接登录新账号时的旧会话清理
 */
export async function logoutByToken(token: string, orgId?: string) {
  if (!token)
    return
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'X-AUTH-TOKEN': token,
    'X-APP-ID': 'portal',
  }
  if (orgId)
    headers['X-ORG-ID'] = orgId
  try {
    // 使用 keepalive 确保OAuth2紧随其后的整页跳转不会中止旧会话注销请求
    await fetch('/api/portal/v1/auth/logout', {
      method: 'POST',
      headers,
      keepalive: true,
    })
  }
  catch {
    // 旧Token可能已过期或被踢，静默忽略，不阻塞新账号登录
  }
}

/**
 * 发送短信验证码（按需图形验证码防刷）
 * 发码不再需要租户：验证码短信统一使用系统租户的模板/渠道发送
 * @param phone 手机号
 * @param captchaId 图形验证码ID
 * @param captchaCode 图形验证码
 */
export function sendSmsCode(phone: string, captchaId: string, captchaCode: string): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/sms-code',
    method: 'post',
    data: {
      phone,
      captchaId,
      captchaCode,
    },
  })
}

/**
 * 查询手机号关联的租户列表（短信登录前选择租户）
 * @param phone 手机号
 */
export interface SmsTenantDTO {
  id: string
  nameCn: string
  forbidden: number
}
export function listSmsTenants(phone: string): Promise<CommonResponse<SmsTenantDTO[]>> {
  return request({
    url: '/api/portal/v1/auth/sms-tenants',
    method: 'get',
    params: { phone },
  })
}

/**
 * 查询账号 / 手机号 / 邮箱关联的租户列表（密码登录前选择租户）
 *
 * 三个参数只需传其一。登录时携带选中的 tenantId，
 * 便于登录失败时后端把错误日志记录到正确的租户下。
 */
export function listAccountTenants(params: {
  account?: string
  phone?: string
  email?: string
}): Promise<CommonResponse<SmsTenantDTO[]>> {
  return request({
    url: '/api/portal/v1/auth/account-tenants',
    method: 'get',
    params,
  })
}

/**
 * 短信验证码登录
 * @param phone 手机号
 * @param smsCode 短信验证码
 * @param tenantId 租户ID（多租户场景可选）
 */
export function loginBySms(phone: string, smsCode: string, tenantId?: string): Promise<LoginResponse> {
  return request({
    url: '/api/portal/v1/auth/login/sms',
    method: 'post',
    data: {
      phone,
      smsCode,
      tenantId: tenantId || undefined,
    },
  })
}

export interface SelfProfile {
  id: string
  realName: string
  account?: string
  phone?: string
  email?: string
  createTime?: string
}

export function getUserInfo(): Promise<CommonResponse<SelfProfile>> {
  return request({
    url: '/api/portal/v1/self/profile',
    method: 'get',
  })
}

export function updatePassword(data: { oldPasswd: string, password: string }): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/self/update-passwd',
    method: 'post',
    data,
  })
}

export interface UpdateProfileParams {
  realName: string
  email?: string
}

export function updateProfile(data: UpdateProfileParams): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/self/profile',
    method: 'put',
    data,
  })
}

// ═══════════════════════════════════════════════════════════
// 修改手机号（自助换绑）
// ═══════════════════════════════════════════════════════════

/** 换绑上下文：脱敏当前手机号与是否允许自助换绑 */
export interface PhoneContextDTO {
  phoneMasked: string
  selfServiceAllowed: boolean
}

/** 身份验证通过后的临时凭证 */
export interface PhonePasswordTokenDTO {
  passwordToken: string
  expireSeconds: number
}

/** 跨租户同步候选账号（旧号在其他租户的绑定） */
export interface PhoneSyncCandidateDTO {
  tenantId: string
  tenantName: string
  accountMasked: string
  occupied: boolean
  /** 是否允许同步（未被占用且目标账号支持自助换绑） */
  syncAllowed?: boolean
  /** 不可同步原因 */
  reason?: string
}

/** 发送换绑验证码结果 */
export interface PhoneSendCodeResultDTO {
  resendAfterSeconds: number
  syncCandidates: PhoneSyncCandidateDTO[]
}

/** 换绑结果中的租户项 */
export interface PhoneSyncTenantDTO {
  tenantId: string
  tenantName: string
  reason?: string
}

/** 提交换绑结果 */
export interface PhoneChangeResultDTO {
  newPhoneMasked: string
  syncedTenants: PhoneSyncTenantDTO[]
  unsyncedTenants: PhoneSyncTenantDTO[]
  failedTenants: PhoneSyncTenantDTO[]
}

/** 获取当前账号换绑上下文（进入流程时展示脱敏当前号、判断是否开放自助换绑） */
export function getPhoneContext(): Promise<CommonResponse<PhoneContextDTO>> {
  return request({
    url: '/api/portal/v1/self/phone/context',
    method: 'get',
  })
}

/** 换绑第一步：校验当前登录密码，换取换绑临时凭证 */
export function verifyPhonePassword(data: { password: string }): Promise<CommonResponse<PhonePasswordTokenDTO>> {
  return request({
    url: '/api/portal/v1/self/phone/verify-password',
    method: 'post',
    data,
  })
}

/** 换绑第二步：向新手机号发送验证码，并返回跨租户同步候选账号 */
export function sendPhoneChangeCode(data: {
  passwordToken: string
  newPhone: string
}): Promise<CommonResponse<PhoneSendCodeResultDTO>> {
  return request({
    url: '/api/portal/v1/self/phone/send-code',
    method: 'post',
    data,
  })
}

/** 换绑第三步：校验验证码并提交换绑（可携带勾选的跨租户同步账号） */
export function changePhone(data: {
  passwordToken: string
  newPhone: string
  smsCode: string
  syncTenantIds: string[]
  /** 旧手机号，仅用于后端审计留痕（新旧号对照），不参与业务判定 */
  oldPhone?: string
}): Promise<CommonResponse<PhoneChangeResultDTO>> {
  return request({
    url: '/api/portal/v1/self/phone/change',
    method: 'post',
    data,
  })
}

/** 作废换绑临时凭证（上一步回退/取消时调用） */
export function cancelPhoneChange(passwordToken?: string): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/self/phone/cancel',
    method: 'post',
    data: { passwordToken },
  })
}

/** 当前用户关联的人员信息（含头像） */
export interface SelfStaffInfo {
  id: string
  realName: string
  avatar?: string
  phone?: string
  email?: string
}

/** 查询当前用户关联的人员信息 */
export function getSelfStaff(): Promise<CommonResponse<SelfStaffInfo>> {
  return request({
    url: '/api/portal/v1/self/staff',
    method: 'get',
  })
}

/** 修改当前用户头像（通过关联的人员记录） */
export function updateSelfAvatar(avatar: string): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/self/staff/avatar',
    method: 'put',
    data: { avatar },
  })
}

/** 用户自定义样式项：导航类型（与后端约定 NAV_TYPE） */
export const USER_CUSTOM_STYLE_NAV_TYPE = 'NAV_TYPE'

/** setting：0 菜单（entry）| 1 应用（app） */
export interface UserCustomStyleDTO {
  id: string
  item: string
  setting: string
  userId: string
  createTime: string
  updateTime: string
}

export function getUserCustomStyle(item: string): Promise<CommonResponse<UserCustomStyleDTO>> {
  return request({
    url: `/api/portal/v1/user/custom-style/${encodeURIComponent(item)}`,
    method: 'get',
  })
}

export function saveUserCustomStyle(data: { item: string, setting: string }): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/user/custom-style',
    method: 'post',
    data,
  })
}

/** 将接口 setting 转为导航布局：0=菜单 entry，其余按应用 app */
export function settingToNavLayoutMode(setting: string | undefined | null): 'app' | 'entry' {
  const s = setting == null ? '' : String(setting).trim()
  return s === '0' ? 'entry' : 'app'
}

export function navLayoutModeToSetting(mode: 'app' | 'entry'): '0' | '1' {
  return mode === 'entry' ? '0' : '1'
}

// ═══════════════════════════════════════════════════════════
// 忘记密码
// ══════════════════════════════════════════════════════════

/** 临时凭证响应 */
export interface TempTokenDTO {
  tempToken: string
  expireSeconds: number
}

/** 忘记密码-验证码校验结果 */
export interface ForgotVerifyCodeDTO {
  /** true=命中多个租户，需前端选择；false=单租户，前端自动选 tenants[0] */
  needTenantSelect: boolean
  /** 手机号已验证凭证，用于查询策略与最终重置；重置成功才消费 */
  phoneToken: string
  /** 该手机号命中的租户列表（含禁用项） */
  tenants: SmsTenantDTO[]
}

/** 忘记密码-第一步：发送短信验证码（仅依赖手机号） */
export function forgotSendCode(data: {
  phone: string
}): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/forgot/send-code',
    method: 'post',
    data,
  })
}

/** 忘记密码-第二步：校验短信验证码（按手机号） */
export function forgotVerifyCode(data: {
  phone: string
  smsCode: string
}): Promise<CommonResponse<ForgotVerifyCodeDTO>> {
  return request({
    url: '/api/portal/v1/auth/forgot/verify-code',
    method: 'post',
    data,
  })
}

/** 忘记密码-设置新密码（选租户为纯前端，重置时携带 phoneToken + tenantId） */
export function forgotResetPassword(data: {
  tempToken: string
  tenantId: string
  password: string
  confirmPassword: string
}): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/forgot/reset-password',
    method: 'post',
    data,
  })
}

// ═══════════════════════════════════════════════════════════
// 首次登录
// ═══════════════════════════════════════════════════════════

/** 首次登录-第一步：身份验证 */
export function firstLoginVerifyAccount(data: {
  account: string
  phone: string
  tenantId: string
}): Promise<CommonResponse<TempTokenDTO>> {
  return request({
    url: '/api/portal/v1/auth/first-login/verify-account',
    method: 'post',
    data,
  })
}

/** 首次登录-第二步：发送短信验证码 */
export function firstLoginSendCode(tempToken: string, phone: string): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/first-login/send-code',
    method: 'post',
    params: { tempToken, phone },
  })
}

/** 首次登录-第三步：设置密码并自动登录 */
export function firstLoginSetPassword(tempToken: string, smsCode: string, password: string): Promise<LoginResponse> {
  return request({
    url: '/api/portal/v1/auth/first-login/set-password',
    method: 'post',
    params: { tempToken, smsCode, password },
  })
}

/**
 * 短信登录后的首登设密：手机号归属已由登录验证码校验，无需再次发送验证码
 * 凭证与密码走请求体，避免明文密码出现在 URL 与访问日志中
 * @param tempToken 短信登录返回的首登设密临时凭证
 * @param password        新密码
 */
export function firstLoginSetPasswordBySms(tempToken: string, password: string): Promise<LoginResponse> {
  return request({
    url: '/api/portal/v1/auth/first-login/sms-set-password',
    method: 'post',
    data: { tempToken, password },
  })
}

/**
 * 首次登录（密码登录已校验密码）：向凭证绑定的手机号发送设置密码的验证码
 * 手机号由后端凭证决定，前端不传，避免给任意号码发码
 * @param tempToken 密码登录返回的首登设密临时凭证
 */
export function firstLoginPwdSendCode(tempToken: string): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/first-login/pwd-send-code',
    method: 'post',
    data: { tempToken },
  })
}

/**
 * 首次登录（密码登录已校验密码）：校验短信验证码并设置密码，成功后自动登录
 * @param tempToken 密码登录返回的首登设密临时凭证
 * @param smsCode 短信验证码
 * @param password 新密码
 */
export function firstLoginPwdSetPassword(tempToken: string, smsCode: string, password: string): Promise<LoginResponse> {
  return request({
    url: '/api/portal/v1/auth/first-login/pwd-set-password',
    method: 'post',
    data: { tempToken, smsCode, password },
  })
}

// ═══════════════════════════════════════════════════════════
// 免登录公开接口
// ══════════════════════════════════════════════════════════

/** 密码策略 DTO */
export interface PasswdPolicyDTO {
  digitEnabled: boolean
  upperEnabled: boolean
  lowerEnabled: boolean
  specialEnabled: boolean
  specialChars: string
  minLength: number
  genStrategy: number
}

/** 平台基础信息 DTO */
export interface SiteInfoDTO {
  platformName: string
  platformLogo: string
  showHomepage: number
  /** 是否展示「首次登录」入口：1-显示 / 0-隐藏；旧配置缺省时后端回退 1 */
  showFirstLogin: number
}

/** 查询当前登录租户的密码策略（已登录，修改密码弹窗用） */
export function getUserPasswdPolicy(): Promise<CommonResponse<PasswdPolicyDTO>> {
  return request({
    url: '/api/portal/v1/user/passwd-policy',
    method: 'get',
  })
}

/**
 * 查询密码策略（免登录，凭忘记密码/首次登录临时凭证，租户以凭证绑定为准）
 * 忘记密码手机号凭证场景需同时传 tenantId（后端按该租户校验并返回策略）；
 * 其它来源 token 忽略 tenantId，保持原行为。
 */
export function getPasswdPolicyByTempToken(tempToken: string, tenantId?: string): Promise<CommonResponse<PasswdPolicyDTO>> {
  return request({
    url: '/api/portal/v1/auth/passwd-policy',
    method: 'get',
    params: { tempToken, tenantId },
  })
}

/** 查询平台基础信息（免登录） */
export function getSiteInfo(tenantId: string): Promise<CommonResponse<SiteInfoDTO>> {
  return request({
    url: '/api/portal/v1/auth/site-info',
    method: 'get',
    params: { tenantId },
  })
}
