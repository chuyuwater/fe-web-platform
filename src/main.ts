// import Antd from 'ant-design-vue'
import { setupCyComponent } from '@chuyu/component'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import WujieVue from 'wujie-vue3'
import App from './App.vue'
import { applySiteMetadata } from './config/sites'
import router from './router'
import { navigateToHome } from './router/navigation'
import request from './servers'
import { handleUnauthorized } from './utils/authSession'
import '@chuyu/component/dist/index.css'
import 'ant-design-vue/dist/reset.css'
import './style.css'
import './styles/scrollbar.less'

applySiteMetadata()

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
WujieVue.bus.$on('unauthorized', () => handleUnauthorized())

// 主布局、404和子应用使用同一个站点默认入口
WujieVue.bus.$on('navigateToHome', () => {
  void navigateToHome(router, true)
})

// 微应用由后端配置，按需加载，不再做静态预加载

setupCyComponent({ request })

app.mount('#app')

console.log('%c[微前端平台] 主应用已启动', 'color: #6366f1; font-weight: bold; font-size: 14px;')
