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
 * 所有微应用路由统一格式：/micro/{platformKey}/{subPath}
 */
export const platformConfigs: {
  key: PlatformKey
  prefix: string
  label: string
  defaultPath: string
}[] = [
  { key: 'portal', prefix: '/micro/portal', label: '基础平台', defaultPath: '/micro/portal/application-store' },
  { key: 'ops', prefix: '/micro/ops', label: '运维平台', defaultPath: '/micro/ops/home' },
  { key: 'pms', prefix: '/micro/pms', label: '项目管理', defaultPath: '/micro/pms/filing' },
]

/** 根据路由路径推断当前所属平台 */
export function getPlatformByPath(path: string): PlatformKey {
  const matched = platformConfigs.find(c => path.startsWith(c.prefix))
  return matched?.key ?? 'portal'
}

/** 根据平台 key 获取默认跳转路径 */
export function getDefaultPath(key: PlatformKey): string {
  return platformConfigs.find(c => c.key === key)?.defaultPath ?? '/'
}

/**
 * 各平台左侧菜单数据
 * 新增平台只需在此追加对应 key 的菜单配置
 */
export const platformMenus: Record<PlatformKey, MenuItem[]> = {
  portal: [
    {
      key: 'home',
      title: '应用管理',
      icon: 'home',
      children: [
        { key: 'application-store', title: '应用列表', icon: 'app', path: '/micro/portal/application-store' },
        { key: 'my-application', title: '我的应用', icon: 'app', path: '/micro/portal/my-application' },
      ],
    },
    {
      key: 'tenant-management',
      title: '租户管理',
      icon: 'team',
      children: [
        { key: 'tenant-list', title: '租户列表', icon: 'setting', path: '/micro/portal/tenant-list' },
      ],
    },
    {
      key: 'organization-management',
      title: '组织管理',
      icon: 'setting',
      children: [
        { key: 'organization-list', title: '组织列表', icon: 'setting', path: '/micro/portal/organization-list' },
      ],
    },
    {
      key: 'user-management',
      title: '用户管理',
      icon: 'user',
      children: [
        { key: 'user-list', title: '用户列表', icon: 'setting', path: '/micro/portal/user-list' },
      ],
    },
    {
      key: 'role',
      title: '权限管理',
      icon: 'setting',
      children: [
        { key: 'role-management', title: '角色管理', icon: 'setting', path: '/micro/portal/role-management' },
      ],
    },
    {
      key: 'config-management',
      title: '配置管理',
      icon: 'setting',
      children: [
        { key: 'dict-management', title: '字典管理', icon: 'setting', path: '/micro/portal/dict-management' },
      ],
    },
  ],

  ops: [
    { key: 'ops-home', title: '首页', icon: 'app', path: '/micro/ops/home' },
    { key: 'ops-emergency-alert', title: '告警信息管理', icon: 'team', path: '/micro/ops/emergency-alert' },
    {
      key: 'ops-config',
      title: '配置中心',
      icon: 'setting',
      children: [
        { key: 'ops-region', title: '区域站点设置', icon: 'setting', path: '/micro/ops/region' },
        { key: 'ops-slaRuleIndex', title: 'SLA规则设置', icon: 'setting', path: '/micro/ops/slaRuleIndex' },
        { key: 'ops-incidentAlertRuleList', title: '告警工单自动生成规则', icon: 'setting', path: '/micro/ops/incidentAlertRuleList' },
      ],
    },
    { key: 'ops-incidentAlert', title: '告警工单管理', icon: 'app', path: '/micro/ops/incidentAlert' },
    {
      key: 'ops-inspection-group',
      title: '巡检工单',
      icon: 'app',
      children: [
        { key: 'ops-inspection', title: '巡检工单管理', icon: 'app', path: '/micro/ops/inspection' },
        { key: 'ops-inspection-plan', title: '巡检计划', icon: 'app', path: '/micro/ops/inspection-plan' },
        { key: 'ops-inspection-template', title: '巡检模板', icon: 'app', path: '/micro/ops/inspection-template' },
        { key: 'ops-inspection-template-item', title: '巡检常用项模板', icon: 'app', path: '/micro/ops/inspection-template-item' },
      ],
    },
    { key: 'ops-repair', title: '维修工单管理', icon: 'setting', path: '/micro/ops/repair' },
    {
      key: 'ops-system',
      title: '系统管理',
      icon: 'setting',
      children: [
        { key: 'ops-dict', title: '数据字典', icon: 'setting', path: '/micro/ops/dict' },
        { key: 'ops-permission', title: '权限', icon: 'setting', path: '/micro/ops/permission' },
      ],
    },
    { key: 'ops-wiki', title: '知识中心', icon: 'home', path: '/micro/ops/wiki' },
  ],
  pms: [
    { key: 'pms-filing', title: '项目报备', icon: 'app', path: '/micro/pms/filing' },
    { key: 'pms-approval', title: '项目预立项', icon: 'team', path: '/micro/pms/approval' },
    { key: 'pms-project-initiation', title: '项目立项', icon: 'app', path: '/micro/pms/project-initiation' },
    { key: 'pms-project-ledger', title: '项目台账', icon: 'team', path: '/micro/pms/project-ledger' },
    { key: 'pms-project-list', title: '项目清单', icon: 'app', path: '/micro/pms/project-list' },
    { key: 'pms-station', title: '站点管理', icon: 'team', path: '/micro/pms/station' },
    { key: 'pms-equipment', title: '设备管理', icon: 'app', path: '/micro/pms/equipment' },
    {
      key: 'pms-warehouse',
      title: '仓库管理',
      icon: 'team',
      children: [
        { key: 'pms-warehouse-rk', title: '仓库入库', icon: 'app', path: '/micro/pms/warehouse-rk' },
        { key: 'pms-warehouse-ck', title: '仓库出库', icon: 'team', path: '/micro/pms/warehouse-ck' },
        { key: 'pms-warehouse-inventory', title: '库存管理', icon: 'app', path: '/micro/pms/warehouse-inventory' },
        { key: 'pms-base-data-tree-list', title: '仓库物资种类', icon: 'team', path: '/micro/pms/base-data-tree-list' },
      ],
    },
    { key: 'pms-equipment-manufacturer', title: '供应商管理', icon: 'app', path: '/micro/pms/equipment-manufacturer' },
  ],
}
