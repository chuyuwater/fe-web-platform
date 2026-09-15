import type { Plugin } from 'vite'
import path from 'node:path'
import process from 'node:process'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'

/**
 * index.html 中 %VITE_APP_TITLE% 的替换兜底
 * Vite 对未定义的环境变量会原样保留 %XXX% 字面量，这里统一按「租户配置 -> 楚禹数字平台」回退
 */
function htmlTitlePlugin(title: string): Plugin {
  return {
    name: 'html-title-replace',
    transformIndexHtml: {
      order: 'pre',
      handler: html => html.replace(/%VITE_APP_TITLE%/g, title),
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 加载环境变量
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [vue(), htmlTitlePlugin(env.VITE_APP_TITLE || '楚禹数字平台')],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      proxy: {
        '/api': {
          target: env.VITE_PROXY_URL,
          changeOrigin: true,
          rewrite: path => path, // 保留 /api 前缀
          configure: (proxy, options) => {
            // SSR 子应用 token 缓存：HTML 页从 URL 提取，静态资源复用缓存
            let cachedSsrToken = ''
            let cachedSsrAppId = ''
            let cachedSsrOrgId = ''
            proxy.on('proxyReq', (proxyReq, req) => {
              const u = req.url || ''
              if (u.startsWith('/api/visual')) {
                const qm = u.match(/[?&]token=([^&]+)/)
                const cookies = (proxyReq.getHeader('cookie') as string) || ''
                const cm = cookies.match(/(?:^|;\s*)ssr_token=([^;]+)/)
                const token = qm ? decodeURIComponent(qm[1]) : (cm ? decodeURIComponent(cm[1]) : cachedSsrToken)
                if (token) {
                  if (qm)
                    cachedSsrToken = token
                  proxyReq.setHeader('X-AUTH-TOKEN', token)
                  proxyReq.setHeader('Authorization', `Bearer ${token}`)
                }
                const am = cookies.match(/(?:^|;\s*)ssr_app_id=([^;]+)/)
                const appId = am ? decodeURIComponent(am[1]) : cachedSsrAppId
                if (appId) {
                  if (am)
                    cachedSsrAppId = appId
                  proxyReq.setHeader('X-APP-ID', appId)
                }
                const om = u.match(/[?&]orgId=([^&]+)/)
                  || cookies.match(/(?:^|;\s*)ssr_org_id=([^;]+)/)
                if (om) {
                  cachedSsrOrgId = decodeURIComponent(om[1])
                  proxyReq.setHeader('X-ORG-ID', cachedSsrOrgId)
                }
                else if (cachedSsrOrgId) {
                  proxyReq.setHeader('X-ORG-ID', cachedSsrOrgId)
                }
              }
            })
            proxy.on('proxyRes', (proxyRes, req) => {
              const realUrl = new URL(req.url || '', options.target as string).href
              proxyRes.headers['x-real-url'] = realUrl
            })
          },
        },
      },
    },
  }
})
