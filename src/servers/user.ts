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
  avatar: string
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

export function logout() {
  return request({
    url: '/api/portal/v1/auth/logout',
    method: 'post',
  })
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
  avatar?: string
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
  avatar?: string
}

export function updateProfile(data: UpdateProfileParams): Promise<CommonResponse> {
  return request({
    url: '/api/portal/v1/self/profile',
    method: 'put',
    data,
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
