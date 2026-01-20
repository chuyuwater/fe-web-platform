import type { AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios'

/**
 * 请求配置接口
 */
export interface RequestConfig extends AxiosRequestConfig {
  interceptors?: RequestInterceptors
}

/**
 * 拦截器接口
 */
export interface RequestInterceptors {
  // 请求拦截器
  requestInterceptors?: (config: InternalAxiosRequestConfig) => InternalAxiosRequestConfig
  requestInterceptorsCatch?: (error: any) => any
  // 响应拦截器
  responseInterceptors?: (response: AxiosResponse) => AxiosResponse
  responseInterceptorsCatch?: (error: any) => any
}
