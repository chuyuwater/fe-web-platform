/**
 * 鉴权中心 - 前端渲染相关接口
 * 获取当前用户授权的应用列表、应用下的菜单（资源树）等
 */
import { message } from 'ant-design-vue'
import request from './index'

/** 后端返回的应用卡片（授权应用） */
export interface AppCardDTO {
  appId: string
  nameCn: string
  icon?: string
  memo?: string
  /** 授权 id（GrantAppDTO 扩展字段） */
  grantId?: string
  /** 是否禁用 0-启用 1-禁用（GrantAppDTO 扩展字段） */
  forbidden?: number
  /** 1-平台应用，2-外部应用 */
  appType?: number
  /** 外部应用链接（用于新窗口打开） */
  appUrl?: string
  createTime?: string
  createUser?: string
  createUserName?: string
}

/** 资源树节点（菜单） */
export interface ResourceTreeRes {
  id: string
  nameCn: string
  appId: string
  customId?: string
  parentId?: string
  idPath?: string
  clientType?: number
  icon?: string
  /** 路由地址，用于前端跳转与微应用加载 */
  routeLink?: string
  showOrder?: number
  hidden?: number
  showLevel?: number
}

/** 资源树节点 DTO（后端返回的菜单节点） */
export interface ResTreeDTO {
  res?: ResourceTreeRes
  perm?: unknown
  granted?: boolean
}

/** 树节点（与后端 TreeNode 结构一致） */
export interface TreeNode<T = unknown> {
  data?: T
  children?: TreeNode<T>[]
}

/** /client/entry 返回的原始节点：data 为资源扁平字段（与 ResourceTreeRes 一致） */
export type ClientEntryTreeNodeRaw = TreeNode<Partial<ResourceTreeRes>>

/**
 * 将 entry 接口返回的树转为与 /client/res 一致的 ResTreeDTO 结构，供 Menu、getResFromNode 使用
 */
export function normalizeEntryTreeToResTree(
  nodes: ClientEntryTreeNodeRaw[] | null | undefined,
): TreeNode<ResTreeDTO>[] {
  if (!nodes?.length)
    return []
  return nodes.map((node) => {
    const d = node.data ?? {}
    const res: ResourceTreeRes = {
      id: String(d.id ?? ''),
      nameCn: String(d.nameCn ?? ''),
      appId: String(d.appId ?? ''),
      customId: d.customId,
      parentId: d.parentId,
      idPath: d.idPath,
      clientType: d.clientType,
      icon: d.icon,
      routeLink: d.routeLink,
      showOrder: d.showOrder,
      hidden: d.hidden,
      showLevel: d.showLevel,
    }
    return {
      data: { res },
      children: normalizeEntryTreeToResTree(node.children as ClientEntryTreeNodeRaw[] | undefined),
    }
  })
}

/** 从后端菜单树节点中取出 res（兼容 data.res 或直接 res） */
export function getResFromNode(node: TreeNode<ResTreeDTO>): ResourceTreeRes | undefined {
  const d = (node as TreeNode<ResTreeDTO>).data ?? (node as any).data
  const res = d?.res ?? (node as any).res
  return res
}

/**
 * 壳路由 /micro/:appId/:path* 使用的 path 段：**优先 routeLink**（非 http(s) 完整地址），否则 customId。
 * 去掉首尾空白与首尾斜杠，保留中间 `/`。
 */
export function resourceShellSubPath(res: ResourceTreeRes | undefined): string {
  if (!res)
    return ''
  const link = (res.routeLink ?? '').trim()
  if (link && !/^https?:\/\//i.test(link))
    return link.replace(/^\/+/g, '').replace(/\/+$/g, '')
  return (res.customId ?? '').trim().replace(/^\/+/g, '').replace(/\/+$/g, '')
}

/** 用户组织 DTO（当前用户的组织树节点） */
export interface UserOrgDTO {
  userId: string
  orgId: string
  nodeId: string
  /** 0-组织，1-部门 */
  nodeType: number
  orgName: string
  idPath: string
  namePath: string
  orgForbidden: number
  nodeCategory: number
  /** 0-兼职，1-主职 */
  mainJob: number
}

/** 用户快捷入口 */
export interface QuickLinkItem {
  id: string
  resId: string
  appId?: string
  nameCn: string
  icon?: string
  customId?: string
  routeLink?: string
  showOrder?: number
}

/** 获取当前用户的组织树（含主职和兼职） */
export function getUserOrgTree(): Promise<TreeNode<UserOrgDTO>[]> {
  return request({
    url: '/api/portal/v1/client/org-tree',
    method: 'get',
  })
    .then((res: any) => (Array.isArray(res) ? res : res?.data ?? []))
    .catch((err: any) => {
      message.error(err?.message || err?.msg || '获取组织树失败')
      return []
    })
}

/** 获取当前用户有权访问的应用列表（用于导航栏） */
export function listApps(): Promise<AppCardDTO[]> {
  return request({
    url: '/api/portal/v1/client/app',
    method: 'get',
  })
    .then((res: any) => (Array.isArray(res) ? res : res?.data ?? []))
    .catch((err: any) => {
      message.error(err?.message || err?.msg || '获取应用列表失败')
      return []
    })
}

/** 获取当前用户已授权的应用列表（用于创建快捷入口） */
export function listGrantedApps(): Promise<AppCardDTO[]> {
  return request({
    url: '/api/portal/v1/granted/app',
    method: 'get',
  })
    .then((res: any) => (Array.isArray(res) ? res : res?.data ?? []))
    .catch((err: any) => {
      message.error(err?.message || err?.msg || '获取已授权应用失败')
      return []
    })
}

/** PC 端 clientType */
export const CLIENT_TYPE_PC = 1

/** 获取当前用户快捷入口 */
export function listQuickLinks(clientType: number = CLIENT_TYPE_PC): Promise<QuickLinkItem[]> {
  return request({
    url: '/api/portal/v1/self/quick-link',
    method: 'get',
    params: { clientType },
  })
    .then((res: any) => (Array.isArray(res) ? res : res?.data ?? []))
    .catch((err: any) => {
      message.error(err?.message || err?.msg || '获取快捷入口失败')
      return []
    })
}

/** 覆盖保存当前用户快捷入口 */
export function overwriteQuickLinks(resIds: string[], clientType: number = CLIENT_TYPE_PC): Promise<any> {
  return request({
    url: '/api/portal/v1/self/quick-link',
    method: 'post',
    data: {
      resIds,
      clientType,
    },
  })
}

/** 资源类型：0-页面（菜单），1-按钮 */
export const RES_TYPE_MENU = 0
export const RES_TYPE_BUTTON = 1

/** listAppMenuTree 可选参数 */
export interface ListAppMenuTreeOptions {
  resType?: number
  /** 菜单导航模式下按父级资源的 customId 拉取子菜单 */
  parentCustomId?: string
}

/**
 * 获取当前用户、当前组织下、指定应用的资源树（菜单）
 * 用于点击导航栏应用后渲染左侧菜单；菜单模式下可传 parentCustomId 限定父级
 * @param appId 应用 ID
 * @param options 可选；`resType` 默认菜单类型，`parentCustomId` 有值时作为查询参数传给后端，见 {@link ListAppMenuTreeOptions}
 */
export function listAppMenuTree(
  appId: string,
  options?: ListAppMenuTreeOptions,
): Promise<TreeNode<ResTreeDTO>[]> {
  const resType = options?.resType ?? RES_TYPE_MENU
  const params: Record<string, string | number | boolean> = {
    clientType: CLIENT_TYPE_PC,
    withPerm: false,
    resType,
  }
  const parentCustomId = options?.parentCustomId?.trim()
  if (parentCustomId)
    params.parentCustomId = parentCustomId
  return request({
    url: '/api/portal/v1/client/res',
    method: 'get',
    headers: appId ? { 'X-APP-ID': appId } : undefined,
    params,
  })
    .then((res: any) => (Array.isArray(res) ? res : res?.data ?? []))
    .catch((err: any) => {
      message.error(err?.message || err?.msg || '获取菜单失败')
      return []
    })
}

/**
 * 获取统一入口菜单树（导航栏展示一级，侧栏展示各入口下的子菜单）
 * GET /api/portal/v1/client/entry
 */
export function listClientEntry(): Promise<TreeNode<ResTreeDTO>[]> {
  return request({
    url: '/api/portal/v1/client/entry',
    method: 'get',
    params: {
      clientType: CLIENT_TYPE_PC,
    },
  })
    .then((res: any) => {
      const raw = Array.isArray(res) ? res : res?.data ?? []
      return normalizeEntryTreeToResTree(raw)
    })
    .catch((err: any) => {
      message.error(err?.message || err?.msg || '获取入口菜单失败')
      return []
    })
}
