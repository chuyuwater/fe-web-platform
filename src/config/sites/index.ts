import { sites } from './definitions'
import { resolveSite } from './resolveSite'

/** 启动时解析一次，登录页和主布局共享同一个站点结果 */
function loadSite() {
  try {
    return { site: resolveSite(window.location, window.__SITE_CONFIG__), error: '' }
  }
  catch (error) {
    return { site: sites.default, error: error instanceof Error ? error.message : '站点配置加载失败' }
  }
}

export const { site: currentSite, error: siteConfigError } = loadSite()

export function applySiteMetadata() {
  document.title = currentSite.title
  document.querySelector('meta[name="description"]')?.setAttribute('content', currentSite.title)
}
