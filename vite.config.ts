import path from 'node:path'
import process from 'node:process'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // 加载环境变量
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [vue()],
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
            proxy.on('proxyReq', (proxyReq, req) => {
              const u = req.url || ''
              if (u.startsWith('/api/visual')) {
                // 1. URL query 中的 token（HTML 页面首次请求）
                const qm = u.match(/[?&]token=([^&]+)/)
                // 2. Cookie 中的 token（备用）
                const cookies = (proxyReq.getHeader('cookie') as string) || ''
                const cm = cookies.match(/(?:^|;\s*)ssr_token=([^;]+)/)
                const token = qm ? decodeURIComponent(qm[1]) : (cm ? decodeURIComponent(cm[1]) : cachedSsrToken)
                if (token) {
                  if (qm) {
                    cachedSsrToken = token
                  }
                  proxyReq.setHeader('X-AUTH-TOKEN', token)
                  proxyReq.setHeader('Authorization', `Bearer ${token}`)
                }
                // X-APP-ID 从 Cookie ssr_app_id 读取（MicroApp.vue 写入当前 appId）
                const am = cookies.match(/(?:^|;\s*)ssr_app_id=([^;]+)/)
                const appId = am ? decodeURIComponent(am[1]) : cachedSsrAppId
                if (appId) {
                  if (am) {
                    cachedSsrAppId = appId
                  }
                  proxyReq.setHeader('X-APP-ID', appId)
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
