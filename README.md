# 微前端平台 (fe-web-platform)

基于 [wujie](https://wujie-micro.github.io/doc/) 构建的微前端主应用平台。

## ✨ 特性

- 🚀 **极速加载** - 支持预加载和应用保活，切换应用秒开
- 🔒 **样式隔离** - 基于 Web Components，彻底隔离样式污染
- 🌐 **多框架支持** - Vue、React、Angular 等主流框架无缝接入
- 💬 **应用通信** - 提供 props、event、eventBus 多种通信方式
- 🎨 **现代化 UI** - 深色主题，美观大方

## 📦 技术栈

- Vue 3 + TypeScript
- Vite (Rolldown)
- Vue Router 4
- wujie-vue3

## 🚀 快速开始

### 安装依赖

```bash
pnpm install
```

### 启动开发服务器

```bash
pnpm dev
```

### 构建生产版本

```bash
pnpm build
```

### 租户定制构建

品牌相关的差异（站点标题、登录页素材）由构建 mode 决定，配置集中在 `src/config/site.ts`。

```bash
pnpm build:shuifa   # 水发租户，同 pnpm dev:shuifa 本地调试
```

新增一个租户只需三步，无需改动业务代码：

1. 素材放 `public/<tenant>/`（`login-bg.png`、`logo-badge.png`、`login-banner.png`）
2. 新增 `.env.prod.<tenant>` 覆盖 `VITE_APP_TITLE` / `VITE_LOGIN_BG` / `VITE_LOGIN_LOGO` / `VITE_LOGIN_BANNER`
   （注意该文件不会继承 `.env.prod`，`VITE_APP_ENV` 与 `VITE_PROXY_URL` 需一并补齐）
   可选：`VITE_LOGIN_ACCOUNT_TYPES=phone,account` 裁剪账号类型，`VITE_LOGIN_SHOW_FIRST_LOGIN=false` 隐藏「首次登录」入口
3. `package.json` 增加 `dev:<tenant>` / `build:<tenant>`，CI 打 tag `vX.Y.Z-<tenant>` 会自动命中 `build:<tenant>`

## 📁 项目结构

```
src/
├── config/
│   ├── apps.ts          # 微应用配置
│   └── site.ts          # 站点/租户品牌配置（标题与登录页素材）
├── layouts/
│   └── MainLayout.vue   # 主布局组件
├── router/
│   └── index.ts         # 路由配置
├── views/
│   ├── Home.vue         # 首页
│   ├── MicroApp.vue     # 微应用容器
│   └── NotFound.vue     # 404 页面
├── types/
│   └── wujie.d.ts       # wujie 类型声明
├── App.vue              # 根组件
├── main.ts              # 入口文件
└── style.css            # 全局样式
```

## ⚙️ 微应用配置

在 `src/config/apps.ts` 中配置子应用：

```typescript
export const microApps: MicroApp[] = [
  {
    name: 'app-vue', // 子应用唯一标识
    url: 'http://localhost:5001/', // 子应用入口地址
    title: 'Vue 子应用', // 菜单显示名称
    icon: '🟢', // 菜单图标
    showInMenu: true, // 是否在菜单中显示
    exec: 'alive', // 执行模式: alive(保活) / umd / single
    preload: true, // 是否预加载
  },
  // 添加更多子应用...
]
```

## 🔧 子应用接入

### Vue 子应用

1. 安装依赖（可选，用于通信）：
   ```bash
   pnpm add wujie-vue3
   ```

2. 确保子应用支持跨域访问（开发环境）：
   ```typescript
   // vite.config.ts
   export default defineConfig({
     server: {
       port: 5001,
       headers: {
         'Access-Control-Allow-Origin': '*',
       },
     },
   })
   ```

### React 子应用

1. 确保子应用支持跨域访问

2. 如需使用 umd 模式，需配置 webpack 或 vite 输出 umd 格式

## 📡 应用通信

### Props 传递

主应用在 `MicroApp.vue` 中通过 props 传递数据给子应用：

```typescript
const appProps = computed(() => ({
  mainAppData: {
    theme: 'dark',
    user: { name: '管理员' },
  },
}))
```

子应用通过 `window.$wujie?.props` 获取。

### EventBus 通信

```typescript
import WujieVue from 'wujie-vue3'

// 主应用发送消息
WujieVue.bus.$emit('main-to-sub', { data: 'hello' })

// 主应用监听消息
WujieVue.bus.$on('sub-to-main', (data) => {
  console.log(data)
})
```

## 🎯 路由同步

微应用的路由会自动同步到主应用 URL：

- 主应用路由：`/app-vue/dashboard`
- 实际加载：`http://localhost:5001/dashboard`

## 📄 License

MIT
