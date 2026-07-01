const JIMU_REPORT_CUSTOM_HEADER_KEY = 'JmReport-Custom-Header'

interface JimuHeaderPayload {
  'X-AUTH-TOKEN': string
  'X-ORG-ID': string
  'X-APP-ID': string
}

/**
 * 为 visual JimuReport 子应用写入统一鉴权头。
 * JimuReport 会在其 axios 请求拦截器中读取该 localStorage 键。
 */
export function setVisualHeaders(token?: string, orgId?: string | null, appId = 'visual'): void {
  if (!token || !orgId) {
    clearVisualHeaders()
    return
  }

  const headers: JimuHeaderPayload = {
    'X-AUTH-TOKEN': token,
    'X-ORG-ID': orgId,
    'X-APP-ID': appId,
  }

  localStorage.setItem(JIMU_REPORT_CUSTOM_HEADER_KEY, JSON.stringify(headers))
}

/**
 * 清理 visual JimuReport 自定义请求头，避免污染其他应用。
 */
export function clearVisualHeaders(): void {
  localStorage.removeItem(JIMU_REPORT_CUSTOM_HEADER_KEY)
}
