/// <reference types="vite/client" />

/** 环境变量类型声明 */
interface ImportMetaEnv {
  /** 当前环境变量 dev 开发环境| test 测试环境| pre 预发环境| prod 生产环境 */
  readonly VITE_APP_ENV: 'dev' | 'test' | 'pre' | 'prod'
  /** 代理 URL */
  readonly VITE_PROXY_URL: string
  /** 站点标题，如不配置默认「楚禹数字平台」 */
  readonly VITE_APP_TITLE?: string
  /** 登录页皮肤，如不配置默认 default（右侧全高面板），可选 shuifa（居中卡片） */
  readonly VITE_LOGIN_SKIN?: string
  /** 登录页背景图，如不配置默认 /login-bg.png */
  readonly VITE_LOGIN_BG?: string
  /** 登录页左上角 Logo，如不配置默认 /logo-badge.png */
  readonly VITE_LOGIN_LOGO?: string
  /** 登录页系统标题图，如不配置默认 /login-banner.png */
  readonly VITE_LOGIN_BANNER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
