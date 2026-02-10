// import Antd from 'ant-design-vue'
import { message } from 'ant-design-vue'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import WujieVue from 'wujie-vue3'
import App from './App.vue'
import { microApps } from './config/apps'
import router from './router'
import { removeToken, removeUserInfo } from './utils/storage'
import 'ant-design-vue/dist/reset.css'
import './style.css'
import './styles/scrollbar.less'

const pinia = createPinia()
const app = createApp(App)

app.use(pinia)
// 注册 Ant Design Vue
// app.use(Antd)

// 注册路由
app.use(router)

// 注册 wujie
app.use(WujieVue)

// 监听子应用 401 未授权事件，执行退出登录并跳转到登录页
WujieVue.bus.$on('unauthorized', () => {
  console.warn('[主应用] 收到子应用 401 未授权通知，执行退出登录')
  // 清除用户信息和 token
  removeUserInfo()
  removeToken()
  // 提示用户
  message.warning('登录已过期，请重新登录')
  // 跳转到登录页
  router.push('/login')
})

// 监听跳转到首页事件（从 NotFound 页面触发）
WujieVue.bus.$on('navigateToHome', () => {
  console.log('[主应用] 收到跳转到首页通知')
  // 跳转到主应用首页
  router.replace({ name: 'Home' })
})

// 预加载配置的微应用
microApps.forEach((microApp) => {
  if (microApp.preload) {
    // 使用 wujie 预加载
    WujieVue.preloadApp({
      name: microApp.name,
      url: microApp.url,
      exec: microApp.exec === 'umd',
      alive: microApp.exec === 'alive',
      props: microApp.props,
    })
  }
})

app.mount('#app')

// 日志输出
console.log('%c[微前端平台] 主应用已启动', 'color: #6366f1; font-weight: bold; font-size: 14px;')
console.log('%c已配置的微应用:', 'color: #10b981; font-weight: bold;')
microApps.forEach((app) => {
  console.log(`  📦 ${app.title} (${app.name}) - ${app.url}`)
})
