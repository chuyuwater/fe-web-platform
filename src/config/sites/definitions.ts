import type { SiteConfig, SiteFlag, SiteMatch } from './types'

export const ACCOUNT_TYPE_LABELS = {
  account: '用户账号',
  phone: '手机号',
  email: '邮箱',
} as const

const commonSite: SiteConfig = {
  flag: 'default',
  title: '楚禹数字平台',
  loginTitle: '楚禹数字平台',
  logo: '/logo-badge.png',
  background: '/login-bg.png',
  banner: '/login-banner.png',
  loginPage: 'default',
  loginMethods: ['password', 'sms'],
  accountTypes: ['phone', 'account', 'email'],
  defaultEntry: { mode: 'router', path: '/' },
}

/** 所有站点进入同一份构建产物，客户差异仅在此维护 */
export const sites: Record<SiteFlag, SiteConfig> = {
  default: commonSite,
  shuifa: {
    ...commonSite,
    flag: 'shuifa',
    title: '水发数字平台',
    loginTitle: '水发数字平台',
    logo: '/shuifa/logo-badge.png',
    background: '/shuifa/login-bg.png',
    banner: '/shuifa/login-banner.png',
    loginPage: 'shuifa',
    accountTypes: ['phone', 'account'],
  },
  ylbs: {
    ...commonSite,
    flag: 'ylbs',
    title: '引隆补水一体化门户',
    loginTitle: '引隆补水数字孪生系统',
    background: '/ylbs/login-map.webp',
    loginPage: 'ylbs',
    accountTypes: ['account', 'phone', 'email'],
    defaultEntry: { mode: 'document', path: '/nav' },
  },
}

export const siteMatches: readonly SiteMatch[] = [
  { hostname: 'auth.hbsfjtgs.com', siteFlag: 'shuifa' },
  { hostname: 'ylbs-dev.chuyuwater.cn', siteFlag: 'ylbs' },
]
