// import Antd from 'ant-design-vue'
import { setupCyComponent } from '@chuyu/component'
import { message } from 'ant-design-vue'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import WujieVue from 'wujie-vue3'
import App from './App.vue'
import router from './router'
import request from './servers'
import { clearVisualHeaders } from './utils/jimuHeaders'
import { removeToken, removeUserInfo } from './utils/storage'
import '@chuyu/component/dist/index.css'
import 'ant-design-vue/dist/reset.css'
import './style.css'
import './styles/scrollbar.less'

if (window.location.hostname === 'ylbs-dev.chuyuwater.cn')
  document.title = '引隆补水一体化门户'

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
  clearVisualHeaders()
  // 提示用户
  message.warning('登录已过期，请重新登录')
  // 跳转到登录页；若已在登录页则不再重复跳转，
  // 避免把登录页 URL 上的 ?redirect=（第三方 OAuth2 授权回跳地址）洗掉
  if (router.currentRoute.value.path !== '/login') {
    router.push('/login')
  }
})

// 监听跳转到首页事件（从 NotFound 页面触发）
WujieVue.bus.$on('navigateToHome', () => {
  console.log('[主应用] 收到跳转到首页通知')
  // 跳转到主应用首页
  router.replace({ name: 'Home' })
})

// 微应用由后端配置，按需加载，不再做静态预加载

setupCyComponent({ request })

app.mount('#app')

console.log('%c[微前端平台] 主应用已启动', 'color: #6366f1; font-weight: bold; font-size: 14px;')
