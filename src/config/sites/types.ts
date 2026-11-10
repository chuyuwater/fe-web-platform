/** 站点展示标识，与业务租户ID分别维护 */
export type SiteFlag = 'default' | 'shuifa' | 'ylbs'
export type LoginMethod = 'password' | 'sms'
export type AccountType = 'account' | 'phone' | 'email'

/** 默认入口导航方式：主应用路由或由部署入口承载的整页导航 */
export interface SiteEntry {
  mode: 'router' | 'document'
  path: string
}

export interface SiteConfig {
  flag: SiteFlag
  title: string
  loginTitle: string
  logo: string
  background: string
  banner: string
  loginPage: SiteFlag
  loginMethods: readonly LoginMethod[]
  accountTypes: readonly AccountType[]
  defaultEntry: SiteEntry
}

export interface SiteMatch {
  hostname: string
  port?: number
  siteFlag: SiteFlag
}

export interface SiteLocation {
  hostname: string
  port: string
  protocol: string
}
