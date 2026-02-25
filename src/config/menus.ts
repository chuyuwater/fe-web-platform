import type { PlatformKey } from './apps'

export interface MenuItem {
  key: string
  title: string
  icon?: string
  path?: string
  children?: MenuItem[]
}

/**
 * 平台配置：路由前缀 → 平台 key / 显示标签 / 默认跳转路径
 * 匹配规则：按数组顺序用 startsWith 匹配，未命中则归入 basic
 */
export const platformConfigs: {
  key: PlatformKey
  prefix: string
  label: string
  defaultPath: string
}[] = [
  { key: 'ops', prefix: '/ops', label: '运维平台', defaultPath: '/ops/home' },
]

/** 根据路由路径推断当前所属平台 */
export function getPlatformByPath(path: string): PlatformKey {
  const matched = platformConfigs.find(c => path.startsWith(c.prefix))
  return matched?.key ?? 'basic'
}

/** 根据平台 key 获取默认跳转路径 */
export function getDefaultPath(key: PlatformKey): string {
  if (key === 'basic')
    return '/application-store'
  return platformConfigs.find(c => c.key === key)?.defaultPath ?? '/'
}

/**
 * 各平台左侧菜单数据
 * 新增平台只需在此追加对应 key 的菜单配置
 */
export const platformMenus: Record<PlatformKey, MenuItem[]> = {
  basic: [
    {
      key: 'home',
      title: '应用管理',
      icon: 'home',
      children: [
        { key: 'application-store', title: '应用列表', icon: 'app', path: '/application-store' },
        { key: 'my-application', title: '我的应用', icon: 'app', path: '/my-application' },
      ],
    },
    {
      key: 'tenant-management',
      title: '租户管理',
      icon: 'team',
      children: [
        { key: 'tenant-list', title: '租户列表', icon: 'setting', path: '/tenant-list' },
      ],
    },
    {
      key: 'organization-management',
      title: '组织管理',
      icon: 'setting',
      children: [
        { key: 'organization-list', title: '组织列表', icon: 'setting', path: '/organization-list' },
      ],
    },
    {
      key: 'user-management',
      title: '用户管理',
      icon: 'user',
      children: [
        { key: 'user-list', title: '用户列表', icon: 'setting', path: '/user-list' },
      ],
    },
    {
      key: 'role',
      title: '权限管理',
      icon: 'setting',
      children: [
        { key: 'role-management', title: '角色管理', icon: 'setting', path: '/role-management' },
      ],
    },
  ],

  ops: [
    { key: 'ops-home', title: '首页', icon: 'app', path: '/ops/home' },
    {
      key: 'ops-emergency-group',
      title: '警情中心',
      icon: 'team',
      children: [
        { key: 'ops-emergency-alert', title: '告警信息管理', icon: 'team', path: '/ops/emergency-alert' },
        { key: 'ops-emergency-warning', title: '预警信息管理', icon: 'team', path: '/ops/emergency-warning' },
      ],
    },
    {
      key: 'ops-config',
      title: '配置中心',
      icon: 'setting',
      children: [
        { key: 'ops-region', title: '区域站点设置', icon: 'setting', path: '/ops/region' },
        { key: 'ops-slaRuleIndex', title: 'SLA规则设置', icon: 'setting', path: '/ops/slaRuleIndex' },
        { key: 'ops-incidentAlertRuleList', title: '告警工单自动生成规则', icon: 'setting', path: '/ops/incidentAlertRuleList' },
      ],
    },
    { key: 'ops-incidentAlert', title: '告警工单管理', icon: 'app', path: '/ops/incidentAlert' },
    {
      key: 'ops-inspection-group',
      title: '巡检工单',
      icon: 'app',
      children: [
        { key: 'ops-inspection', title: '巡检工单管理', icon: 'app', path: '/ops/inspection' },
        { key: 'ops-inspection-plan', title: '巡检计划', icon: 'app', path: '/ops/inspection-plan' },
        { key: 'ops-inspection-template', title: '巡检模板', icon: 'app', path: '/ops/inspection-template' },
        { key: 'ops-inspection-template-item', title: '巡检常用项模板', icon: 'app', path: '/ops/inspection-template-item' },
        { key: 'ops-inspection-template-detail', title: '巡检模板明细', icon: 'app', path: '/ops/inspection-template-detail' },
      ],
    },
    { key: 'ops-repair', title: '维修工单管理', icon: 'setting', path: '/ops/repair' },
    {
      key: 'ops-system',
      title: '系统管理',
      icon: 'setting',
      children: [
        { key: 'ops-dict', title: '数据字典', icon: 'setting', path: '/ops/dict' },
        { key: 'ops-permission', title: '权限', icon: 'setting', path: '/ops/permission' },
      ],
    },
    { key: 'ops-wiki', title: '知识中心', icon: 'home', path: '/ops/wiki' },
  ],
}
