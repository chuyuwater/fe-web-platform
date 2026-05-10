import request from '@/servers/index'

/** 是否为 http(s) 绝对地址（外链应用自动创建的菜单常把 URL 写在 routeLink，但未标 resType=2） */
export function isAbsoluteHttpUrl(text: string): boolean {
  return /^https?:\/\//i.test(text.trim())
}

/**
 * 从接口响应体中解析「真实跳转地址」
 * 兼容常见：{ status:0, data: "https://..." }、{ data: { url } }、纯字符串等
 */
export function extractRedirectUrlFromApiResponse(body: unknown): string | null {
  if (body == null)
    return null
  if (typeof body === 'string') {
    const s = body.trim()
    return s || null
  }
  if (typeof body !== 'object')
    return null
  const o = body as Record<string, unknown>
  const d = o.data
  if (typeof d === 'string' && d.trim())
    return d.trim()
  if (d && typeof d === 'object') {
    const inner = d as Record<string, unknown>
    for (const key of ['url', 'redirectUrl', 'redirect', 'link', 'targetUrl'] as const) {
      const v = inner[key]
      if (typeof v === 'string' && v.trim())
        return v.trim()
    }
  }
  for (const key of ['url', 'redirectUrl', 'redirect', 'link', 'targetUrl'] as const) {
    const v = o[key]
    if (typeof v === 'string' && v.trim())
      return v.trim()
  }
  return null
}

/** 将相对路径或绝对 URL 规范为可在新窗口打开的绝对地址 */
export function toAbsoluteOpenUrl(link: string): string {
  const t = link.trim()
  if (/^https?:\/\//i.test(t))
    return t
  try {
    return new URL(t.startsWith('/') ? t : `/${t}`, window.location.origin).href
  }
  catch {
    return t
  }
}

/**
 * 解析外部应用配置的 URL：若与当前页同源且 path 以 /api 开头，则先请求该接口拿到真实地址再打开
 */
export async function resolveExternalAppOpenUrl(raw: string): Promise<string> {
  const rawTrim = raw.trim()
  if (!rawTrim)
    throw new Error('empty url')

  let parsed: URL
  try {
    parsed = /^https?:\/\//i.test(rawTrim)
      ? new URL(rawTrim)
      : new URL(rawTrim, window.location.origin)
  }
  catch {
    throw new Error('invalid url')
  }

  const sameOrigin = parsed.origin === window.location.origin
  const pathIsApi = parsed.pathname.startsWith('/api')

  if (!sameOrigin || !pathIsApi) {
    return /^https?:\/\//i.test(rawTrim) ? rawTrim : `https://${rawTrim}`
  }

  const pathWithQuery = `${parsed.pathname}${parsed.search}`
  const res = await request.get<unknown>(pathWithQuery)
  if (res && typeof res === 'object' && 'status' in res) {
    const st = (res as { status?: number, msg?: string }).status
    if (typeof st === 'number' && st !== 0) {
      const m = (res as { msg?: string }).msg
      throw new Error(m || '接口返回失败')
    }
  }
  const real = extractRedirectUrlFromApiResponse(res)
  if (!real)
    throw new Error('接口未返回有效跳转地址')
  return toAbsoluteOpenUrl(real)
}
