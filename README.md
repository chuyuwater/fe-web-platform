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

### 运行时站点定制

同一环境构建一份主应用，包含通用、水发、引隆补水三个登录页面。环境mode负责API代理和环境标识，站点展示在浏览器启动时选择

| 站点标识 | 内置地址匹配 | 默认入口 |
| --- | --- | --- |
| `default` | 公共入口 | 平台首页`/` |
| `shuifa` | `auth.hbsfjtgs.com`，任意端口 | 平台首页`/` |
| `ylbs` | `ylbs-dev.chuyuwater.cn`，任意端口 | 整页跳转`/nav` |

配置优先级：NGINX注入标识→内置域名/IP及端口规则→`default`

`src/config/sites/definitions.ts`集中维护站点标题、登录素材、登录方式、账号类型及默认入口，`siteMatches`维护地址规则。主机支持精确匹配及`*.example.com`，端口单独填写，省略表示任意端口。精确主机优先，同类规则中指定端口优先，同类通配规则中最长后缀优先；等精度冲突会展示配置错误

站点标识表示展示配置，业务租户继续通过现有账号查询及租户选择流程确定。登录后的平台名称和Logo继续使用现有后端配置，缺省时采用站点值

NGINX可按部署返回站点标识，入口在主应用脚本前加载`/site-config.js`：

```nginx
location = /site-config.js {
    default_type application/javascript;
    add_header Cache-Control "no-store" always;
    return 200 'window.__SITE_CONFIG__ = {"siteFlag":"shuifa"};';
}
```

镜像中的默认文件提供空配置，使用域名识别。启用注入时返回已注册的标识，`default`可显式指定通用站点。NGINX及外层Ingress均应将此路径路由到静态站点，并保留`no-store`响应头

本地预览：

```bash
pnpm dev:shuifa
SITE_PREVIEW=ylbs pnpm dev
```

`SITE_PREVIEW`仅作用于Vite开发服务。`pnpm build:shuifa`作为兼容命令执行通用生产构建，站点品牌与素材来自运行时配置

新增站点时，在配置注册表添加展示配置和地址规则；需要独立版式时，在登录组件注册表添加异步组件。调整配置或新增组件后发布通用主应用版本

### 登录与导航

登录入口提供类型化认证上下文，各页面复用密码、短信、多租户、首次设密及找回密码流程。登录方式和账号类型按站点配置顺序展示，只有一种方式或类型时直接展示对应表单

登录完成优先续接同源OAuth2授权入口，其次恢复登录前的有效站内页面，最后进入站点默认入口。首页按钮、根路径、列表返回、404及子应用`navigateToHome`共用默认入口。引隆补水的`/nav`由现有部署承载

### 验证

```bash
pnpm test
pnpm build
pnpm lint
```

测试位于`test/unit/`，使用Node24及以上版本自带的测试运行器，覆盖站点识别、导航决策、租户查询竞态及密码策略

## 📁 项目结构

```text
src/
├── config/sites/          # 站点类型、配置、地址规则和运行时解析
├── composables/auth/     # 认证上下文及各认证流程
├── views/login/          # 登录入口、组件注册表和三套展示页面
│   ├── components/       # 共用表单布局、首次登录和找回密码弹窗
│   └── styles/           # 各布局和弹窗样式
├── layouts/              # 主布局与菜单
├── router/               # 路由、导航决策和导航执行
├── servers/              # 现有后端接口
└── utils/                # 会话、存储等通用能力
public/site-config.js     # NGINX可覆盖的运行时标识入口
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
