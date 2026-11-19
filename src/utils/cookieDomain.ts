/**
 * 常见二级公共后缀（如 com.cn）。
 * 命中最后两段时需要再多取一段，否则共享域会错误地落到公共后缀上，
 * 浏览器会直接拒绝写入 Cookie。这里只覆盖本项目可能遇到的组合，
 * 引入完整公共后缀列表需要额外依赖，收益不大。
 */
const SECOND_LEVEL_PUBLIC_SUFFIXES = new Set([
  'com.cn',
  'net.cn',
  'org.cn',
  'gov.cn',
  'edu.cn',
  'ac.cn',
  'co.uk',
  'org.uk',
  'ac.uk',
  'gov.uk',
  'com.hk',
  'com.tw',
  'com.mo',
  'co.jp',
  'com.sg',
])

/** IPv4 字面量：IP 无法作为 Cookie 共享域 */
const IPV4_LITERAL = /^\d{1,3}(?:\.\d{1,3}){3}$/

/**
 * 根据当前页面的 hostname 推导 Cookie 共享域（注册域）。
 * 例如 syb.hbsfjt.com → .hbsfjt.com，使子域与根域共享登录态。
 *
 * localhost、IP（含 IPv6）与非法输入返回空串，调用方应退化为 host-only Cookie，
 * 避免浏览器因 domain 与当前 host 不匹配而整条丢弃 Cookie。
 */
export function resolveShareDomain(hostname: string): string {
  // 末尾点与大小写不影响 Cookie 域识别，先归一化
  const host = hostname.trim().toLowerCase().replace(/\.+$/, '')
  if (!host)
    return ''
  // localhost 与 IPv6 字面量（含 [::1] 形式）无法共享
  if (host === 'localhost' || host.includes(':'))
    return ''
  // IPv4 字面量直接按 host-only 处理
  if (IPV4_LITERAL.test(host))
    return ''

  const labels = host.split('.')
  if (labels.length < 2 || labels.includes(''))
    return ''

  const lastTwo = labels.slice(-2).join('.')
  const take = SECOND_LEVEL_PUBLIC_SUFFIXES.has(lastTwo) ? 3 : 2
  // 例如 host 本身就是 com.cn，无法再向上取注册域
  if (labels.length < take)
    return ''
  return `.${labels.slice(-take).join('.')}`
}
