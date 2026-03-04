/**
 * 微应用配置
 * 在此处配置需要加载的子应用
 */

/** 平台标识 */
export type PlatformKey = 'portal' | 'ops' | 'project'

export interface MicroApp {
  /** 子应用唯一标识 */
  name: string
  /** 子应用入口地址（wujie 加载地址） */
  url: string
  /** 菜单显示名称 */
  title: string
  /** 所属平台 */
  platform: PlatformKey
  /** 自定义路由路径，默认为 /${name} */
  routePath?: string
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
  // ========== 基础平台 ==========
  {
    name: 'application-store',
    url: '/portal-basic-platform/application-store',
    title: '应用商店',
    platform: 'portal',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'my-application',
    url: '/portal-basic-platform/my-application',
    title: '我的应用',
    platform: 'portal',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'tenant-list',
    url: '/portal-basic-platform/tenant-list',
    title: '租户管理',
    platform: 'portal',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'organization-list',
    url: '/portal-basic-platform/organization-list',
    title: '组织管理',
    platform: 'portal',
    icon: 'home',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'user-list',
    url: '/portal-basic-platform/user-list',
    title: '用户管理',
    platform: 'portal',
    icon: 'user',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'role-management',
    url: '/portal-basic-platform/role-management',
    title: '角色管理',
    platform: 'portal',
    icon: 'user',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  // ========== 运维平台 ==========
  {
    name: 'ops-home',
    url: '/ops/home',
    title: '首页',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-region',
    url: '/ops/region',
    title: '区域站点设置',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-slaRuleIndex',
    url: '/ops/slaRuleIndex',
    title: 'SLA规则设置',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-incidentAlertRuleList',
    url: '/ops/incidentAlertRuleList',
    title: '告警工单自动生成规则',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-inspection',
    url: '/ops/inspection',
    title: '巡检工单管理',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-inspection-plan',
    url: '/ops/inspection-plan',
    title: '巡检计划',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-inspection-template',
    url: '/ops/inspection-template',
    title: '巡检模板',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-inspection-template-item',
    url: '/ops/inspection-template-item',
    title: '巡检常用项模板',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-repair',
    url: '/ops/repair',
    title: '维修工单管理',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-incidentAlert',
    url: '/ops/incidentAlert',
    title: '告警工单管理',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-emergency-alert',
    url: '/ops/emergency-alert',
    title: '告警信息管理',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-dict',
    url: '/ops/dict',
    title: '数据字典',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-permission',
    url: '/ops/permission',
    title: '权限',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'ops-wiki',
    url: '/ops/wiki',
    title: '知识中心',
    platform: 'ops',
    exec: 'alive',
    preload: false,
  },
  {
    name: 'project-filing',
    url: '/pms/projectFiling',
    title: '项目报备',
    platform: 'project',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  {
    name: 'project-approval',
    url: '/pms/preApproval',
    title: '项目预立项',
    platform: 'project',
    showInMenu: true,
    exec: 'alive',
    preload: false,
  },
  { name: 'project-project-initiation', url: '/pms/projectInitiation', title: '项目立项', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-project-ledger', url: '/pms/projectLedger', title: '项目台账', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-project-list', url: '/pms/projectList', title: '项目清单', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-station', url: '/pms/station', title: '站点管理', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-equipment', url: '/pms/equipment', title: '设备管理', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-warehouse', url: '/pms/warehouse', title: '仓库管理', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-warehouse-rk', url: '/pms/warehouse/rk', title: '仓库入库', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-warehouse-ck', url: '/pms/warehouse/ck', title: '仓库出库', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-warehouse-inventory', url: '/pms/warehouse/inventory', title: '库存管理', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-base-data-tree-list', url: '/pms/baseDataTree/pmProjectBaseDataTreeList', title: '仓库物资种类', platform: 'project', exec: 'alive', preload: false },
  { name: 'project-equipment-manufacturer', url: '/pms/pmEquipmentManufacturer', title: '供应商管理', platform: 'project', exec: 'alive', preload: false },
]

/**
 * 获取菜单中显示的应用列表（可按平台过滤）
 */
export function getMenuApps(platform?: PlatformKey): MicroApp[] {
  return microApps.filter(
    app => app.showInMenu !== false && (platform ? app.platform === platform : true),
  )
}

/**
 * 根据名称获取应用配置
 */
export function getAppByName(name: string): MicroApp | undefined {
  return microApps.find(app => app.name === name)
}

/**
 * 计算微应用的路由路径：/micro/{platform}/{subPath}
 * subPath 规则：如果 name 以 "{platform}-" 开头，则去掉前缀；否则直接使用 name
 */
export function getAppRoutePath(app: MicroApp): string {
  if (app.routePath)
    return app.routePath
  const prefix = `${app.platform}-`
  const subPath = app.name.startsWith(prefix) ? app.name.slice(prefix.length) : app.name
  return `/micro/${app.platform}/${subPath}`
}
