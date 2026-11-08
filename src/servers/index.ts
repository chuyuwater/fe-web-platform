import type { AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { message } from 'ant-design-vue'
import axios from 'axios'
import router from '@/router'
import { clearVisualHeaders } from '@/utils/jimuHeaders'
import { getToken, getUserInfo, removeToken, removeUserInfo } from '@/utils/storage'

/**
 * 请求响应数据结构
 */
export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
  success?: boolean
}

/**
 * 请求白名单配置
 * 支持字符串（精确匹配或包含匹配）或正则表达式
 */
const tokenWhitelist: (string | RegExp)[] = [
  // 示例：可以添加需要 token 的接口路径
  // '/user/info',
  // '/api/protected',
  // /^\/api\/user/,
  '/api/portal/v1/auth/captcha',
  '/api/portal/v1/auth/login',
  '/api/portal/v1/auth/sms-code',
  '/api/portal/v1/auth/sms-tenants',
  '/api/portal/v1/auth/account-tenants',
  '/api/portal/v1/auth/login/sms',
  '/api/portal/v1/auth/forgot/',
  '/api/portal/v1/auth/first-login/',
  '/api/portal/v1/auth/passwd-policy',
  '/api/portal/v1/auth/site-info',
]

/**
 * 检查请求 URL 是否在白名单内
 */
function isInWhitelist(url: string): boolean {
  if (tokenWhitelist.length === 0) {
    // 如果白名单为空，默认所有请求都需要 token
    return true
  }

  return tokenWhitelist.some((pattern) => {
    if (typeof pattern === 'string') {
      // 字符串匹配：支持精确匹配或包含匹配
      return url === pattern || url.includes(pattern)
    }
    else if (pattern instanceof RegExp) {
      // 正则表达式匹配
      return pattern.test(url)
    }
    return false
  })
}

// 创建 axios 实例
const request = axios.create({
  baseURL: '/',
  timeout: 30000,
})

// 请求拦截器
request.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    // 获取完整的请求 URL（包含 baseURL）
    const url = config.url || ''
    const fullUrl = config.baseURL ? `${config.baseURL}${url}` : url

    // 检查是否在白名单内，如果在白名单内则不添加 token
    if (!isInWhitelist(fullUrl)) {
      const token = getToken()
      const userInfo = getUserInfo()
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`
        config.headers['X-AUTH-TOKEN'] = token
        if (config.headers['X-APP-ID'] == null && config.headers['x-app-id'] == null)
          config.headers['X-APP-ID'] = 'portal'
        config.headers['X-ORG-ID'] = userInfo?.orgId
      }
    }

    return config
  },
  (error: any) => {
    return Promise.reject(error)
  },
)

interface UnauthorizedResponse {
  msg?: string
}

interface HandledAxiosError {
  __messageHandled?: boolean
  config?: InternalAxiosRequestConfig
  response?: {
    status?: number
    data?: UnauthorizedResponse
  }
}

/**
 * 处理401未授权，执行退出登录
 */
function handleUnauthorized(responseData?: UnauthorizedResponse) {
  console.warn('[请求] 401 未授权，执行退出登录')
  // 清除用户信息和 token
  removeUserInfo()
  removeToken()
  clearVisualHeaders()
  // 提示用户
  message.warning(responseData?.msg || '登录已过期，请重新登录')
  // 跳转到登录页；若已在登录页则不再重复跳转，
  // 避免把登录页 URL 上的 ?redirect=（第三方 OAuth2 授权回跳地址）洗掉
  if (router.currentRoute.value.path !== '/login') {
    router.push('/login')
  }
}

// 响应拦截器
request.interceptors.response.use(
  (response: AxiosResponse) => {
    const { data } = response
    return data
  },
  (error: HandledAxiosError) => {
    // 处理 401 未授权
    if (error.response?.status === 401) {
      const reqUrl = (error.config?.url || '')
      // 主动退出（logout）请求即便返回 401 也属于正常登出，不应当作 token 失效处理，
      // 由 logout 自身负责清本地态，这里直接放行避免误报"登录已过期"。
      if (reqUrl.includes('/api/portal/v1/auth/logout')) {
        return Promise.reject(error)
      }
      // 登录类接口的 401 是「业务失败」而非「登录态过期」：后端用 HTTP 401 + body {status,msg}
      // 表达（如 status=14 账号未激活、密码错误等），统一 resolve 给调用方按 res.status 判断，
      // 否则会被当作登录过期处理（跳转/提示"登录已过期"），且首登等业务错误弹窗永远触发不了。
      if (reqUrl.includes('/api/portal/v1/auth/login')) {
        return error.response?.data
          ? Promise.resolve(error.response.data)
          : Promise.reject(error)
      }
      handleUnauthorized(error.response?.data)
      error.__messageHandled = true
      return Promise.reject(error)
    }

    // 如果有响应数据，resolve 而非 reject
    // 原因：后端业务错误（如"请15秒后再试"）通过 HTTP 4xx + body {status,msg} 返回，
    // 统一走 resolve 让调用方自行判断 res.status，避免在 catch 中丢失结构化错误信息。
    if (error.response?.data) {
      return Promise.resolve(error.response.data)
    }
    // 如果没有响应数据（网络错误等），则reject
    return Promise.reject(error)
  },
)

export default request
