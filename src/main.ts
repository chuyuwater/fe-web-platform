// import Antd from 'ant-design-vue'
import { createApp } from 'vue'
import WujieVue from 'wujie-vue3'
import App from './App.vue'
import { microApps } from './config/apps'
import router from './router'
import 'ant-design-vue/dist/reset.css'
import './style.css'
import './styles/scrollbar.less'

const app = createApp(App)

// 注册 Ant Design Vue
// app.use(Antd)

// 注册路由
app.use(router)

// 注册 wujie
app.use(WujieVue)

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
