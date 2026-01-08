/**
 * 微应用配置
 * 在此处配置需要加载的子应用
 */

export interface MicroApp {
  /** 子应用唯一标识 */
  name: string
  /** 子应用入口地址 */
  url: string
  /** 菜单显示名称 */
  title: string
  /** 菜单图标 */
  icon?: string
  /** 是否在菜单中显示 */
  showInMenu?: boolean
  /** 执行模式: alive(保活) / umd / single */
  exec?: 'alive' | 'umd' | 'single'
  /** 是否开启预加载 */
  preload?: boolean
  /** 自定义 props 传递给子应用 */
  props?: Record<string, unknown>
}

/**
 * 微应用列表配置
 * 请根据实际情况修改子应用的入口地址
 */
export const microApps: MicroApp[] = [
  {
    name: 'app-vue',
    url: 'http://localhost:5174/',
    title: 'Vue 子应用',
    icon: '🟢',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'application-store',
    url: 'http://localhost:5174/application-store',
    title: '应用商店',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'my-application',
    url: 'http://localhost:5174/my-application',
    title: '我的应用',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'tenant-list',
    url: 'http://localhost:5174/tenant-list',
    title: '租户管理',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'organization-list',
    url: 'http://localhost:5174/organization-list',
    title: '组织管理',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'user-list',
    url: 'http://localhost:5174/user-list',
    title: '用户管理',
    icon: 'user',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'role-management',
    url: 'http://localhost:5174/role-management',
    title: '角色管理',
    icon: 'user',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
]

/**
 * 获取菜单中显示的应用列表
 */
export function getMenuApps(): MicroApp[] {
  return microApps.filter(app => app.showInMenu !== false)
}

/**
 * 根据名称获取应用配置
 */
export function getAppByName(name: string): MicroApp | undefined {
  return microApps.find(app => app.name === name)
}
