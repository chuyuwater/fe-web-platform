import { getUserInfo as getCachedUserInfo } from '@/utils/storage'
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

interface LoginResponse {
  status: number
  msg: string
  data: LoginInfo | { nameCn: string, id: string }[]
  /** 后端控制：是否需要图形验证码（如连续输错短信验证码达到阈值） */
  needCaptcha?: boolean
}

export function login(data: {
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
 * 发送短信验证码（必须先完成图形验证码校验）
 * @param phone 手机号
 * @param tenantId 租户ID
 * @param captchaId 图形验证码ID
 * @param captchaCode 图形验证码
 */
export function sendSmsCode(phone: string, tenantId: string, captchaId: string, captchaCode: string): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/sms-code',
    method: 'post',
    data: {
      phone,
      tenantId,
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
  phone: string
  email?: string
}

export function updateProfile(data: UpdateProfileParams): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/self/profile',
    method: 'put',
    data,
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

/** 忘记密码-第一步：校验账号与手机号 */
export function forgotVerifyAccount(data: {
  account: string
  phone: string
  tenantId: string
}): Promise<CommonResponse<TempTokenDTO>> {
  return request({
    url: '/api/portal/v1/auth/forgot/verify-account',
    method: 'post',
    data,
  })
}

/** 忘记密码-第二步：发送短信验证码 */
export function forgotSendCode(data: {
  tempToken: string
  phone: string
}): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/forgot/send-code',
    method: 'post',
    data,
  })
}

/** 忘记密码-第三步：校验短信验证码 */
export function forgotVerifyCode(data: {
  tempToken: string
  smsCode: string
}): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/auth/forgot/verify-code',
    method: 'post',
    data,
  })
}

/** 忘记密码-第四步：设置新密码 */
export function forgotResetPassword(data: {
  tempToken: string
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
}

/** 查询当前租户的密码策略（已登录） */
export function getPasswdPolicy(): Promise<CommonResponse<PasswdPolicyDTO>> {
  const userInfo = getCachedUserInfo()
  return request({
    url: '/api/portal/v1/auth/passwd-policy',
    method: 'get',
    params: { tenantId: userInfo?.tenantId },
  })
}

/** 查询指定租户的密码策略（免登录） */
export function getPasswdPolicyByTenant(tenantId: string): Promise<CommonResponse<PasswdPolicyDTO>> {
  return request({
    url: '/api/portal/v1/auth/passwd-policy',
    method: 'get',
    params: { tenantId },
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
