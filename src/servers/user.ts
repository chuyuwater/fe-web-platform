import request from './index'

interface GetCaptchaResponse {
  status: number
  msg: string
  data: {
    base64: string
    id: string
  }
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

export function getUserInfo() {
  return request({
    url: '/api/portal/v1/self/profile',
    method: 'get',
  })
}
