import type { SiteConfig, SiteLocation, SiteMatch } from './types'
import { siteMatches, sites } from './definitions.ts'

/** 使用URL标准化国际化域名及IP，末尾点与大小写不影响站点选择 */
function normalizeHostname(hostname: string): string {
  return new URL(`http://${hostname.replace(/\.+$/, '')}`).hostname.toLowerCase()
}

export function matchSite(location: SiteLocation, rules: readonly SiteMatch[] = siteMatches) {
  const hostname = normalizeHostname(location.hostname)
  const port = Number(location.port || (location.protocol === 'https:' ? 443 : 80))
  const matches = rules.flatMap((rule) => {
    const wildcard = rule.hostname.startsWith('*.')
    const host = normalizeHostname(wildcard ? rule.hostname.slice(2) : rule.hostname)
    if (rule.port !== undefined && rule.port !== port)
      return []
    if (wildcard ? !hostname.endsWith(`.${host}`) : hostname !== host)
      return []
    return [{ rule, rank: [wildcard ? 0 : 1, rule.port === undefined ? 0 : 1, wildcard ? host.length : 0] }]
  })
  matches.sort((a, b) => {
    for (let i = 0; i < a.rank.length; i++) {
      const difference = b.rank[i]! - a.rank[i]!
      if (difference)
        return difference
    }
    return 0
  })
  const best = matches[0]
  if (!best)
    return 'default'
  if (matches.some(candidate => candidate.rank.every((value, index) => value === best.rank[index]) && candidate.rule.siteFlag !== best.rule.siteFlag))
    throw new Error('当前访问地址匹配到冲突的站点配置，请联系管理员')
  return best.rule.siteFlag
}

/** 注入值优先级最高，明确但未知的标识作为部署配置错误处理 */
export function resolveSite(location: SiteLocation, injected?: unknown, rules: readonly SiteMatch[] = siteMatches): SiteConfig {
  if (injected !== undefined && injected !== null) {
    if (typeof injected !== 'object' || Array.isArray(injected))
      throw new Error('站点注入配置格式错误，请联系管理员')
    const value = (injected as { siteFlag?: unknown }).siteFlag
    if (value !== undefined && value !== '') {
      if (typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(sites, value))
        throw new Error('站点标识未注册，请联系管理员')
      return sites[value as keyof typeof sites]
    }
  }
  return sites[matchSite(location, rules)]
}
