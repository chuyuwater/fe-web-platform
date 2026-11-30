/// <reference types="vite/client" />

/** 环境变量类型声明 */
interface ImportMetaEnv {
  /** 当前环境变量 dev 开发环境| test 测试环境| pre 预发环境| prod 生产环境 */
  readonly VITE_APP_ENV: 'dev' | 'test' | 'pre' | 'prod'
  /** 代理 URL */
  readonly VITE_PROXY_URL: string
  /** 弱密码黑名单（CI 以密钥填充，逗号分隔） */
  readonly VITE_WEAK_PASSWORD_BLACKLIST: string
  /** 登录态 Cookie 镜像有效期（秒），默认 604800（7 天），需与 auth-center sa-token timeout 对齐 */
  readonly VITE_COOKIE_MAX_AGE_SECONDS?: string
}

interface Window {
  /** 由同源site-config.js提供的公开站点展示配置 */
  __SITE_CONFIG__?: { siteFlag?: string }
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
