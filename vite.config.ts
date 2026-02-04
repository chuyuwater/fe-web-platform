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
            proxy.on('proxyRes', (proxyRes, req) => {
              // 在响应头中添加一个自定义 Header，显示最终请求的完整 URL
              const realUrl = new URL(req.url || '', options.target as string).href
              proxyRes.headers['x-real-url'] = realUrl
            })
          },
        },
      },
    },
  }
})
