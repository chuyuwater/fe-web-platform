<script setup lang="ts">
import type { AppCardDTO, ResTreeDTO, TreeNode } from '@/servers/client'
import { Menu as AntMenu, Dropdown, Form, FormItem, Input, MenuItem, message, Modal, Radio } from 'ant-design-vue'
import { storeToRefs } from 'pinia'
import { computed, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import defaultAppIcon from '@/assets/app.png'
import defaultAvatar from '@/assets/default-avatar.png'
import homeNavIcon from '@/assets/svg/home.svg'
import ChangePasswordModal from '@/components/ChangePasswordModal.vue'
import OrgSwitcher from '@/components/OrgSwitcher.vue'
import UserInfoModal from '@/components/UserInfoModal.vue'
import { getMicroRoutePrefix, joinPath } from '@/config/apps'
import { getResFromNode, listAppMenuTree, listApps, listClientEntry } from '@/servers/client'
import {
  getUserCustomStyle,
  logout,
  navLayoutModeToSetting,
  saveUserCustomStyle,
  settingToNavLayoutMode,
  USER_CUSTOM_STYLE_NAV_TYPE,
} from '@/servers/user'
import useGlobalStore from '@/store/global'
import { resolveExternalAppOpenUrl } from '@/utils/externalAppNav'
import { removeToken, removeUserInfo } from '../utils/storage'
import Menu from './Menu.vue'

/** 导航布局：按应用（顶栏应用 + /client/res 侧栏）| 菜单（顶栏 /client/entry + 侧栏 /client/res 且可带 parentCustomId）；持久化见 GET/POST /api/portal/v1/user/custom-style */
type NavLayoutMode = 'app' | 'entry'

async function fetchNavLayoutModeFromServer(): Promise<NavLayoutMode> {
  try {
    const res = await getUserCustomStyle(USER_CUSTOM_STYLE_NAV_TYPE)
    if (res.status !== 0 || res.data?.setting == null)
      return 'app'
    return settingToNavLayoutMode(res.data.setting)
  }
  catch {
    return 'app'
  }
}

const router = useRouter()
const route = useRoute()
const globalStore = useGlobalStore()
const { userInfo } = storeToRefs(globalStore)

const userInfoModalRef = ref<InstanceType<typeof UserInfoModal> | null>(null)
const changePasswordModalRef = ref<InstanceType<typeof ChangePasswordModal> | null>(null)

const navMode = ref<NavLayoutMode>('app')

/** 当前用户授权的应用列表（导航栏，仅 app 模式） */
const appList = ref<AppCardDTO[]>([])
const loadingApps = ref(false)

/** 统一入口菜单树根节点（仅 entry 模式，来自 /client/entry） */
const entryTree = ref<TreeNode<ResTreeDTO>[]>([])
const loadingEntry = ref(false)

/** 根据容器宽度动态计算的可展示应用数量，超出部分放入「更多」下拉 */
const visibleCount = ref(0)
const visibleApps = computed(() => appList.value.slice(0, visibleCount.value))
const overflowApps = computed(() => appList.value.slice(visibleCount.value))
const moreDropdownVisible = ref(false)
const moreTriggerRef = ref<HTMLElement | null>(null)
const menuContainerRef = ref<HTMLElement | null>(null)
const measureRef = ref<HTMLElement | null>(null)

/** 「...」按钮预留宽度（min-width + padding 等） */
const MORE_BUTTON_WIDTH = 56
/** 菜单项之间的 gap */
const MENU_GAP = 12

/** 顶栏可滚动项数量（应用卡片或入口一级菜单） */
const navScrollItemCount = computed(() =>
  navMode.value === 'app' ? appList.value.length : entryTree.value.length,
)

const visibleEntryRoots = computed(() => entryTree.value.slice(0, visibleCount.value))
const overflowEntryRoots = computed(() => entryTree.value.slice(visibleCount.value))

/** 「更多」下拉内按名称模糊过滤（支持空格分隔多关键词，均需匹配） */
const moreSearchKeyword = ref('')

function moreMenuTextMatches(text: string | undefined, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase()
  if (!q)
    return true
  const t = (text || '').toLowerCase()
  return q.split(/\s+/).filter(Boolean).every(part => t.includes(part))
}

const filteredOverflowApps = computed(() => {
  const q = moreSearchKeyword.value
  return overflowApps.value.filter(app =>
    moreMenuTextMatches(app.nameCn, q) || moreMenuTextMatches(app.memo, q),
  )
})

const filteredOverflowEntryRoots = computed(() => {
  const q = moreSearchKeyword.value
  return overflowEntryRoots.value.filter(root =>
    moreMenuTextMatches(getResFromNode(root)?.nameCn, q),
  )
})

watch(moreDropdownVisible, (open) => {
  if (open)
    moreSearchKeyword.value = ''
})

/** 根据导航栏可用宽度计算能展示的应用或入口项数量 */
function updateVisibleCount() {
  nextTick(() => {
    const container = menuContainerRef.value
    const measure = measureRef.value
    const total = navScrollItemCount.value
    if (!container || !measure) {
      visibleCount.value = total
      return
    }
    if (total === 0) {
      visibleCount.value = 0
      return
    }
    const containerWidth = container.getBoundingClientRect().width
    const children = measure.children
    if (!children.length) {
      visibleCount.value = total
      return
    }
    // children[0] 为「首页」，children[1..n] 为应用项或入口根节点
    const homeWidth = (children[0] as HTMLElement).offsetWidth
    let used = homeWidth + MENU_GAP + MORE_BUTTON_WIDTH
    let count = 0
    for (let i = 1; i < children.length; i++) {
      const itemWidth = (children[i] as HTMLElement).offsetWidth + MENU_GAP
      if (used + itemWidth <= containerWidth) {
        used += itemWidth
        count++
      }
      else {
        break
      }
    }
    visibleCount.value = count
  })
}

/**
 * 当前选中的导航项：'home' 表示首页；
 * app 模式下为 appId；entry 模式下为入口根节点资源 id
 */
const selectApplication = ref<string>('home')

/** 当前应用下的菜单树（左侧菜单数据），由接口 /client/res 返回 */
const appMenuTree = ref<TreeNode<ResTreeDTO>[]>([])
const loadingMenu = ref(false)

/** 按 appId 缓存已拉取的菜单树，避免重复请求 */
const menuTreeCache = ref<Record<string, TreeNode<ResTreeDTO>[]>>({})

const isHomePage = computed(() => route.path === '/')

/** 当前路由对应的 appId（在 /micro/:appId 下时） */
const currentAppId = computed(() => {
  const id = route.params.appId
  return typeof id === 'string' ? id : (Array.isArray(id) ? id[0] : '')
})

/** 供 MicroApp 根据 customId 查找接口返回的 routeLink */
provide('appMenuTree', appMenuTree)

const indicatorStyle = reactive({
  left: '0px',
  width: '0px',
})

/**
 * 壳路由 /micro/:appId/:path* 的 path 段应使用资源的 customId。
 * routeLink 常为子应用内真实地址或完整 URL，只给 MicroApp/wujie 解析，勿拼进壳路由，否则易 404。
 */
function normalizeMicroSubSegment(s: string | undefined): string {
  return (s ?? '').trim().replace(/^\/+/, '')
}

/** 仅按 customId 找第一个可跳转叶子，与 MicroApp 中按 customId 查 routeLink 一致 */
function getFirstLeafAppIdAndCustomSubPath(nodes: TreeNode<ResTreeDTO>[]): { appId: string, subPath: string } | null {
  for (const node of nodes) {
    const res = getResFromNode(node)
    if (res?.hidden === 1)
      continue
    const children = node.children ?? (node as any).children
    const sub = normalizeMicroSubSegment(res?.customId)
    if (sub && res?.appId && !(Array.isArray(children) && children.length > 0))
      return { appId: res.appId, subPath: sub }
    if (Array.isArray(children) && children.length > 0) {
      const found = getFirstLeafAppIdAndCustomSubPath(children)
      if (found)
        return found
    }
  }
  return null
}

/** 从菜单树中取第一个叶子节点的 path（用于进入应用时默认跳转，以 customId 为 subPath） */
function getFirstLeafPath(nodes: TreeNode<ResTreeDTO>[]): string | null {
  for (const node of nodes) {
    const res = getResFromNode(node)
    if (res?.hidden === 1)
      continue
    const subPath = res?.customId ?? res?.routeLink
    const children = node.children ?? (node as any).children
    if (subPath && !(Array.isArray(children) && children.length > 0))
      return subPath
    if (Array.isArray(children) && children.length > 0) {
      const found = getFirstLeafPath(children)
      if (found)
        return found
    }
  }
  return null
}

/** 侧栏子树中第一个可跳转叶子（含 appId + subPath） */
function getFirstLeafAppIdAndSubPath(nodes: TreeNode<ResTreeDTO>[]): { appId: string, subPath: string } | null {
  for (const node of nodes) {
    const res = getResFromNode(node)
    if (res?.hidden === 1)
      continue
    const children = node.children ?? (node as any).children
    const subPath = res?.customId ?? res?.routeLink
    if (subPath && res?.appId && !(Array.isArray(children) && children.length > 0))
      return { appId: res.appId, subPath }
    if (Array.isArray(children) && children.length > 0) {
      const found = getFirstLeafAppIdAndSubPath(children)
      if (found)
        return found
    }
  }
  return null
}

function microPathMatchesRoute(path: string, node: TreeNode<ResTreeDTO>): boolean {
  const res = getResFromNode(node)
  if (!res?.appId)
    return false
  const sub = res.customId ?? res.routeLink ?? ''
  if (!sub)
    return false
  const full = joinPath(getMicroRoutePrefix(res.appId), sub)
  return path === full || path.startsWith(`${full}/`)
}

function subtreeContainsMicroRoute(node: TreeNode<ResTreeDTO>, path: string): boolean {
  if (microPathMatchesRoute(path, node))
    return true
  for (const c of node.children ?? []) {
    if (subtreeContainsMicroRoute(c, path))
      return true
  }
  return false
}

/** 根据当前 /micro 路径定位其所属的入口根节点 */
function findEntryRootForMicroPath(roots: TreeNode<ResTreeDTO>[], path: string): TreeNode<ResTreeDTO> | null {
  for (const r of roots) {
    if (subtreeContainsMicroRoute(r, path))
      return r
  }
  return null
}

/**
 * 顶栏当前选中的入口根 id（存在 selectApplication）在 entry 一级列表中查找。
 * 用于：子页面仅出现在 /client/res 子树、entry 树无对应深层节点时，避免路由同步误判并清空侧栏。
 */
function findEntryRootByResourceId(roots: TreeNode<ResTreeDTO>[], rootResId: string): TreeNode<ResTreeDTO> | null {
  if (!rootResId || rootResId === 'home')
    return null
  for (const r of roots) {
    if (getResFromNode(r)?.id === rootResId)
      return r
  }
  return null
}

function entryRootHasChildren(root: TreeNode<ResTreeDTO>): boolean {
  const ch = root.children ?? (root as any).children
  return Array.isArray(ch) && ch.length > 0
}

/** 仅一个一级入口且在 entry 树中无子节点：一级即叶子，不按 parentCustomId 拉子树 */
function isSingleEntryRootWithoutChildren(root: TreeNode<ResTreeDTO>): boolean {
  return entryTree.value.length === 1 && !entryRootHasChildren(root)
}

/** 菜单模式下：按入口根节点的 appId + customId（parentCustomId）拉取侧栏 */
async function fetchEntrySideMenuForRoot(root: TreeNode<ResTreeDTO> | null) {
  if (!root) {
    appMenuTree.value = []
    return
  }
  const res = getResFromNode(root)
  if (!res?.appId) {
    appMenuTree.value = []
    return
  }
  if (isSingleEntryRootWithoutChildren(root)) {
    await fetchAppMenu(res.appId)
    return
  }
  const parentCustomId = res.customId?.trim() || undefined
  await fetchAppMenu(res.appId, parentCustomId)
}

function syncEntryLayoutFromRoute() {
  if (route.path === '/' || !route.path.startsWith('/micro/')) {
    selectApplication.value = 'home'
    appMenuTree.value = []
    return
  }
  let root = findEntryRootForMicroPath(entryTree.value, route.path)
  if (!root && selectApplication.value !== 'home') {
    root = findEntryRootByResourceId(entryTree.value, selectApplication.value)
  }
  if (root) {
    selectApplication.value = getResFromNode(root)?.id ?? 'home'
    void fetchEntrySideMenuForRoot(root)
  }
  else {
    selectApplication.value = 'home'
    appMenuTree.value = []
  }
}

function syncNavSelectionFromRoute() {
  if (navMode.value === 'entry') {
    syncEntryLayoutFromRoute()
    return
  }
  if (route.path === '/') {
    selectApplication.value = 'home'
    return
  }
  if (route.path.startsWith('/micro/')) {
    selectApplication.value = currentAppId.value ?? 'home'
    return
  }
  selectApplication.value = 'home'
}

async function setNavMode(mode: NavLayoutMode) {
  if (navMode.value === mode)
    return
  try {
    const res = await saveUserCustomStyle({
      item: USER_CUSTOM_STYLE_NAV_TYPE,
      setting: navLayoutModeToSetting(mode),
    })
    if (res.status !== 0) {
      message.error(res.msg || '保存导航风格失败')
      return
    }
  }
  catch {
    message.error('保存导航风格失败')
    return
  }
  navMode.value = mode
  menuTreeCache.value = {}
  if (mode === 'app') {
    entryTree.value = []
    await fetchAppList()
    if (currentAppId.value)
      await fetchAppMenu(currentAppId.value)
    else
      appMenuTree.value = []
  }
  else {
    appList.value = []
    await fetchEntryTree()
  }
  syncNavSelectionFromRoute()
  await nextTick()
  updateVisibleCount()
}

/** 页面配置：导航风格弹窗 */
const pageConfigVisible = ref(false)
const pageConfigDraft = ref<NavLayoutMode>('app')
const pageConfigSubmitting = ref(false)

function openPageConfigModal() {
  pageConfigDraft.value = navMode.value
  pageConfigVisible.value = true
}

function closePageConfigModal() {
  pageConfigVisible.value = false
}

async function confirmPageConfig() {
  pageConfigSubmitting.value = true
  try {
    if (pageConfigDraft.value !== navMode.value)
      await setNavMode(pageConfigDraft.value)
    pageConfigVisible.value = false
  }
  finally {
    pageConfigSubmitting.value = false
  }
}

/** 拉取用户授权的应用列表 */
async function fetchAppList() {
  loadingApps.value = true
  try {
    const list = await listApps()
    appList.value = (list || []).filter((app: AppCardDTO) => app.forbidden !== 1)
  }
  finally {
    loadingApps.value = false
  }
}

/** 拉取统一入口菜单树（仅用于顶栏一级；侧栏仍走 /client/res） */
async function fetchEntryTree() {
  loadingEntry.value = true
  try {
    entryTree.value = await listClientEntry()
  }
  finally {
    loadingEntry.value = false
  }
}

/** 侧栏菜单缓存键：应用模式仅 appId；菜单模式为 appId + 父级 customId */
function menuTreeCacheKey(appId: string, parentCustomId?: string) {
  return parentCustomId ? `${appId}::${parentCustomId}` : appId
}

/** 拉取指定应用下的菜单树（带缓存；菜单模式可传入口根的 customId 作为 parentCustomId） */
async function fetchAppMenu(appId: string, parentCustomId?: string) {
  if (!appId) {
    appMenuTree.value = []
    return
  }
  const cacheKey = menuTreeCacheKey(appId, parentCustomId)
  if (menuTreeCache.value[cacheKey]) {
    appMenuTree.value = menuTreeCache.value[cacheKey]
    return
  }
  appMenuTree.value = []
  loadingMenu.value = true
  try {
    const tree = await listAppMenuTree(
      appId,
      parentCustomId ? { parentCustomId } : undefined,
    )
    const list = tree || []
    menuTreeCache.value[cacheKey] = list
    appMenuTree.value = list
  }
  finally {
    loadingMenu.value = false
  }
}

function updateIndicator(target?: HTMLElement) {
  nextTick(() => {
    // 若当前选中的是「更多」里的项，指示器指向「...」按钮
    const isActiveInOverflow = navMode.value === 'app'
      ? overflowApps.value.some(app => selectApplication.value === app.appId)
      : overflowEntryRoots.value.some(r => getResFromNode(r)?.id === selectApplication.value)
    const activeItem = isActiveInOverflow && moreTriggerRef.value
      ? moreTriggerRef.value
      : (target || document.querySelector('.header-right-menu-item-active') as HTMLElement)
    if (activeItem) {
      const menuContainer = document.querySelector('.header-right-menu') as HTMLElement
      if (menuContainer) {
        const containerRect = menuContainer.getBoundingClientRect()
        const itemRect = activeItem.getBoundingClientRect()
        indicatorStyle.left = `${itemRect.left - containerRect.left}px`
        indicatorStyle.width = `${itemRect.width}px`
      }
    }
  })
}

function handleNavHome(event: MouseEvent) {
  selectApplication.value = 'home'
  moreDropdownVisible.value = false
  updateIndicator(event.currentTarget as HTMLElement)
  router.push('/')
}

/** 外部应用：新标签页打开链接，不在壳内路由 */
const APP_TYPE_EXTERNAL = 2

async function openExternalAppUrl(app: AppCardDTO): Promise<boolean> {
  if (app.appType !== APP_TYPE_EXTERNAL)
    return false
  const url = app.appUrl?.trim()
  if (!url) {
    message.warning('该外部应用未配置应用URL')
    return true
  }
  const hide = message.loading('正在获取跳转地址…', 0)
  try {
    const openUrl = await resolveExternalAppOpenUrl(url)
    window.open(openUrl, '_blank', 'noopener,noreferrer')
  }
  catch (e: unknown) {
    const msg = e instanceof Error ? e.message : '获取跳转地址失败'
    message.error(msg)
  }
  finally {
    hide()
  }
  return true
}

async function handleNavApp(app: AppCardDTO, event: MouseEvent) {
  moreDropdownVisible.value = false
  if (await openExternalAppUrl(app))
    return
  selectApplication.value = app.appId
  updateIndicator(event.currentTarget as HTMLElement)
  await fetchAppMenu(app.appId)
  const firstPath = getFirstLeafPath(appMenuTree.value)
  const path = firstPath ? joinPath(getMicroRoutePrefix(app.appId), firstPath) : getMicroRoutePrefix(app.appId)
  router.push(path)
}

/** 点击菜单模式顶栏根节点：侧栏走 /client/res（带 parentCustomId），并跳入第一个叶子页 */
async function handleNavEntryRoot(root: TreeNode<ResTreeDTO>, event: MouseEvent) {
  moreDropdownVisible.value = false
  const rootRes = getResFromNode(root)
  selectApplication.value = rootRes?.id ?? ''
  updateIndicator(event.currentTarget as HTMLElement)
  if (!rootRes?.appId) {
    message.warning('该入口未配置应用')
    return
  }
  if (isSingleEntryRootWithoutChildren(root)) {
    await fetchAppMenu(rootRes.appId)
    const seg = normalizeMicroSubSegment(rootRes.customId)
    if (seg) {
      router.push(joinPath(getMicroRoutePrefix(rootRes.appId), seg))
      return
    }
    const leaf = getFirstLeafAppIdAndCustomSubPath(appMenuTree.value)
    if (leaf) {
      router.push(joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath))
      return
    }
    router.push(getMicroRoutePrefix(rootRes.appId))
    return
  }
  const parentCustomId = rootRes.customId?.trim() || undefined
  await fetchAppMenu(rootRes.appId, parentCustomId)
  const leaf = getFirstLeafAppIdAndCustomSubPath(appMenuTree.value) ?? getFirstLeafAppIdAndSubPath(appMenuTree.value)
  if (leaf) {
    router.push(joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath))
    return
  }
  const rootSeg = normalizeMicroSubSegment(rootRes.customId)
  if (rootSeg) {
    router.push(joinPath(getMicroRoutePrefix(rootRes.appId), rootSeg))
    return
  }
  message.warning('该菜单下暂无可打开页面')
}

async function handleNavEntryRootFromMore(root: TreeNode<ResTreeDTO>) {
  moreDropdownVisible.value = false
  selectApplication.value = getResFromNode(root)?.id ?? ''
  updateIndicator()
  const rootRes = getResFromNode(root)
  if (!rootRes?.appId) {
    message.warning('该入口未配置应用')
    return
  }
  if (isSingleEntryRootWithoutChildren(root)) {
    await fetchAppMenu(rootRes.appId)
    const seg = normalizeMicroSubSegment(rootRes.customId)
    if (seg) {
      router.push(joinPath(getMicroRoutePrefix(rootRes.appId), seg))
      return
    }
    const leaf = getFirstLeafAppIdAndCustomSubPath(appMenuTree.value)
    if (leaf) {
      router.push(joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath))
      return
    }
    router.push(getMicroRoutePrefix(rootRes.appId))
    return
  }
  const parentCustomId = rootRes.customId?.trim() || undefined
  await fetchAppMenu(rootRes.appId, parentCustomId)
  const leaf = getFirstLeafAppIdAndCustomSubPath(appMenuTree.value) ?? getFirstLeafAppIdAndSubPath(appMenuTree.value)
  if (leaf) {
    router.push(joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath))
    return
  }
  const rootSeg = normalizeMicroSubSegment(rootRes.customId)
  if (rootSeg) {
    router.push(joinPath(getMicroRoutePrefix(rootRes.appId), rootSeg))
    return
  }
  message.warning('该菜单下暂无可打开页面')
}

/** 从「更多」下拉中点击应用时 */
async function handleNavAppFromMore(app: AppCardDTO) {
  moreDropdownVisible.value = false
  if (await openExternalAppUrl(app))
    return
  selectApplication.value = app.appId
  updateIndicator()
  await fetchAppMenu(app.appId)
  const firstPath = getFirstLeafPath(appMenuTree.value)
  const path = firstPath ? joinPath(getMicroRoutePrefix(app.appId), firstPath) : getMicroRoutePrefix(app.appId)
  router.push(path)
}

watch(
  () => [route.path, navMode.value, entryTree.value.length, currentAppId.value] as const,
  () => {
    syncNavSelectionFromRoute()
    updateIndicator()
  },
  { immediate: true },
)

watch(currentAppId, (appId) => {
  if (navMode.value === 'entry')
    return
  if (appId)
    fetchAppMenu(appId)
  else
    appMenuTree.value = []
}, { immediate: true })

let resizeObserver: ResizeObserver | null = null
onMounted(async () => {
  navMode.value = await fetchNavLayoutModeFromServer()
  if (navMode.value === 'entry')
    await fetchEntryTree()
  else
    await fetchAppList()
  syncNavSelectionFromRoute()
  updateIndicator()
  visibleCount.value = navScrollItemCount.value
  resizeObserver = new ResizeObserver(() => updateVisibleCount())
  nextTick(() => {
    if (menuContainerRef.value)
      resizeObserver?.observe(menuContainerRef.value)
  })
})
onUnmounted(() => {
  if (resizeObserver && menuContainerRef.value)
    resizeObserver.unobserve(menuContainerRef.value)
  resizeObserver?.disconnect()
  resizeObserver = null
})
watch(
  () => [appList.value.length, entryTree.value.length, navMode.value],
  () => updateVisibleCount(),
)

// 退出登录
async function handleLogout() {
  await logout()
  removeUserInfo()
  removeToken()
  router.push('/login')
}

function handleUserMenuClick({ key }: { key: string | number }) {
  if (key === 'profile') {
    userInfoModalRef.value?.open()
    return
  }
  if (key === 'changePassword') {
    changePasswordModalRef.value?.open()
    return
  }
  if (key === 'logout') {
    Modal.confirm({
      title: '确定退出吗？',
      okText: '退出',
      cancelText: '取消',
      onOk: () => handleLogout(),
    })
    return
  }
  if (key === 'pageConfig') {
    openPageConfigModal()
  }
}

/** 判断接口 /api/portal/v1/client/app 返回的 icon 是否为 URL */
function isAppIconUrl(icon: string | undefined): boolean {
  if (!icon || typeof icon !== 'string')
    return false
  return icon.startsWith('http://') || icon.startsWith('https://') || icon.startsWith('/')
}

function getAppIconSrc(icon: string | undefined): string {
  if (icon && isAppIconUrl(icon))
    return icon

  return defaultAppIcon
}
</script>

<template>
  <div class="layout">
    <!-- Header 区域 -->
    <header class="header">
      <div class="header-content">
        <div class="logo">
          <img src="/logo-badge.png" alt="logo" class="logo-image">
          <span class="logo-text">数字平台</span>
        </div>
        <div class="header-right">
          <div ref="menuContainerRef" class="header-right-menu">
            <!-- 测量层：与菜单项同款样式，用于根据容器宽度计算可见数量 -->
            <div ref="measureRef" class="header-right-menu-measure" aria-hidden="true">
              <div class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon">
                <img :src="homeNavIcon" class="nav-app-icon" alt="">
                首页
              </div>
              <template v-if="navMode === 'app'">
                <div
                  v-for="app in appList"
                  :key="app.appId"
                  class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon"
                >
                  <img :src="getAppIconSrc(app.icon)" class="nav-app-icon" alt="">
                  {{ app.nameCn }}
                </div>
              </template>
              <template v-else>
                <div
                  v-for="(root, eidx) in entryTree"
                  :key="getResFromNode(root)?.id || `entry-m-${eidx}`"
                  class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon"
                >
                  <img :src="getAppIconSrc(getResFromNode(root)?.icon)" class="nav-app-icon" alt="">
                  {{ getResFromNode(root)?.nameCn }}
                </div>
              </template>
            </div>
            <div
              class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon"
              :class="{ 'header-right-menu-item-active': selectApplication === 'home' }"
              @click="handleNavHome($event)"
            >
              <img :src="homeNavIcon" class="nav-app-icon" alt="">
              首页
            </div>
            <template v-if="navMode === 'app'">
              <template v-for="app in visibleApps" :key="app.appId">
                <div
                  class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon"
                  :class="{ 'header-right-menu-item-active': selectApplication === app.appId }"
                  @click="handleNavApp(app, $event)"
                >
                  <img :src="getAppIconSrc(app.icon)" class="nav-app-icon" alt="">
                  {{ app.nameCn }}
                </div>
              </template>
            </template>
            <template v-else>
              <template v-for="(root, vidx) in visibleEntryRoots" :key="getResFromNode(root)?.id || `entry-v-${vidx}`">
                <div
                  class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon"
                  :class="{ 'header-right-menu-item-active': selectApplication === (getResFromNode(root)?.id ?? '') }"
                  @click="handleNavEntryRoot(root, $event)"
                >
                  <img :src="getAppIconSrc(getResFromNode(root)?.icon)" class="nav-app-icon" alt="">
                  {{ getResFromNode(root)?.nameCn }}
                </div>
              </template>
            </template>
            <Dropdown
              v-if="navMode === 'app' && overflowApps.length > 0"
              v-model:open="moreDropdownVisible"
              trigger="click"
              placement="bottomLeft"
              overlay-class-name="header-more-dropdown-overlay"
            >
              <div
                ref="moreTriggerRef"
                class="header-right-menu-item header-right-menu-item-more"
                :class="{ 'header-right-menu-item-active': overflowApps.some(a => selectApplication === a.appId) }"
              >
                ...
              </div>
              <template #overlay>
                <div class="header-more-dropdown-inner">
                  <div class="header-more-dropdown-search" @click.stop @mousedown.stop>
                    <Input
                      v-model:value="moreSearchKeyword"
                      allow-clear
                      placeholder="搜索应用名称"
                      size="small"
                    />
                  </div>
                  <div class="header-more-dropdown-menu-wrap">
                    <AntMenu
                      v-if="filteredOverflowApps.length > 0"
                      selectable
                      :selected-keys="selectApplication !== 'home' && overflowApps.some(a => a.appId === selectApplication) ? [selectApplication] : []"
                      @click="({ key }) => { const app = filteredOverflowApps.find(a => a.appId === key); app && handleNavAppFromMore(app) }"
                    >
                      <MenuItem v-for="app in filteredOverflowApps" :key="app.appId" class="nav-dropdown-item-with-icon">
                        <img :src="getAppIconSrc(app.icon)" class="nav-app-icon nav-app-icon-dropdown" alt="">
                        <span>{{ app.nameCn }}</span>
                      </MenuItem>
                    </AntMenu>
                    <div v-else class="header-more-dropdown-empty">
                      无匹配项
                    </div>
                  </div>
                </div>
              </template>
            </Dropdown>
            <Dropdown
              v-else-if="navMode === 'entry' && overflowEntryRoots.length > 0"
              v-model:open="moreDropdownVisible"
              trigger="click"
              placement="bottomLeft"
              overlay-class-name="header-more-dropdown-overlay"
            >
              <div
                ref="moreTriggerRef"
                class="header-right-menu-item header-right-menu-item-more"
                :class="{ 'header-right-menu-item-active': overflowEntryRoots.some(r => getResFromNode(r)?.id === selectApplication) }"
              >
                ...
              </div>
              <template #overlay>
                <div class="header-more-dropdown-inner">
                  <div class="header-more-dropdown-search" @click.stop @mousedown.stop>
                    <Input
                      v-model:value="moreSearchKeyword"
                      allow-clear
                      placeholder="搜索菜单名称"
                      size="small"
                    />
                  </div>
                  <div class="header-more-dropdown-menu-wrap">
                    <AntMenu
                      v-if="filteredOverflowEntryRoots.length > 0"
                      selectable
                      :selected-keys="selectApplication !== 'home' && overflowEntryRoots.some(r => getResFromNode(r)?.id === selectApplication) ? [selectApplication] : []"
                      @click="({ key }) => { const root = filteredOverflowEntryRoots.find(r => getResFromNode(r)?.id === key); root && handleNavEntryRootFromMore(root) }"
                    >
                      <MenuItem
                        v-for="(root, oidx) in filteredOverflowEntryRoots"
                        :key="getResFromNode(root)?.id || `entry-o-${oidx}`"
                        class="nav-dropdown-item-with-icon"
                      >
                        <img :src="getAppIconSrc(getResFromNode(root)?.icon)" class="nav-app-icon nav-app-icon-dropdown" alt="">
                        <span>{{ getResFromNode(root)?.nameCn }}</span>
                      </MenuItem>
                    </AntMenu>
                    <div v-else class="header-more-dropdown-empty">
                      无匹配项
                    </div>
                  </div>
                </div>
              </template>
            </Dropdown>
            <!-- 滑动指示器 -->
            <div class="menu-indicator" :style="indicatorStyle" />
          </div>
          <div class="header-right-information">
            <div class="header-right-tree">
              <OrgSwitcher />
            </div>
            <Dropdown :trigger="['hover']">
              <div class="header-right-user">
                <img
                  :src="userInfo?.avatar || defaultAvatar"
                  alt="用户头像"
                  class="header-right-user-avatar"
                  draggable="false"
                >
                <div class="header-right-user-name">
                  {{ userInfo?.realName }}
                </div>
              </div>
              <template #overlay>
                <AntMenu @click="handleUserMenuClick">
                  <MenuItem key="profile">
                    用户信息
                  </MenuItem>
                  <MenuItem key="changePassword">
                    修改密码
                  </MenuItem>
                  <MenuItem key="pageConfig">
                    页面配置
                  </MenuItem>
                  <MenuItem key="logout">
                    退出登录
                  </MenuItem>
                </AntMenu>
              </template>
            </Dropdown>
          </div>
        </div>
      </div>
    </header>
    <div class="body">
      <!-- 左侧菜单 - 进入应用后根据接口渲染 -->
      <Menu
        v-if="!isHomePage && currentAppId"
        :app-id="currentAppId"
        :menu-tree="appMenuTree"
      />

      <!-- 右侧内容区域 -->
      <main class="content">
        <router-view />
      </main>
    </div>
    <UserInfoModal ref="userInfoModalRef" />
    <ChangePasswordModal ref="changePasswordModalRef" />

    <Modal
      v-model:open="pageConfigVisible"
      title="页面配置"
      ok-text="确定"
      cancel-text="取消"
      :mask-closable="false"
      :confirm-loading="pageConfigSubmitting"
      destroy-on-close
      @ok="confirmPageConfig"
      @cancel="closePageConfigModal"
    >
      <Form layout="vertical" class="page-config-form">
        <FormItem label="导航风格" required>
          <Radio.Group v-model:value="pageConfigDraft" class="page-config-nav-style">
            <Radio value="app">
              应用
            </Radio>
            <Radio value="entry">
              菜单
            </Radio>
          </Radio.Group>
        </FormItem>
      </Form>
    </Modal>
  </div>
</template>

<style scoped lang="less">
.layout {
  min-height: 100vh;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

// Header 样式
.header {
  height: 55px;
  width: 100%;
  flex-shrink: 0;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  display: flex;
  align-items: center;
  position: relative;
  z-index: 10;
  box-shadow: 0 4px 4px 0 rgba(0, 0, 0, 0.03);
}

.header-content {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 16px;

  .logo {
    width: max-content;
    display: flex;
    align-items: center;
    gap: 12px;
    padding-right: 16px;
    flex-shrink: 0;
    .logo-image{
      height: 30px;
    }
    .logo-text {
      font-size: 24px;
      font-weight: 600;
      color: var(--primary-color);
    }
  }

  .header-right {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 100%;
    .header-right-information{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 20px;
      flex-shrink: 0;
      .header-right-tree {
        flex-shrink: 0;
      }
    }
    .header-right-menu {
      width: 100%;
      min-width: 0;
      height: 100%;
      display: flex;
      align-items: center;
      position: relative;
      gap: 12px;
      flex-wrap: nowrap;
      overflow: hidden;
      /* 测量层：脱离文档流、移出视口，用于根据宽度计算可见项数 */
      .header-right-menu-measure {
        position: absolute;
        left: -9999px;
        top: 0;
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: nowrap;
        visibility: hidden;
        pointer-events: none;
        .header-right-menu-item {
          flex-shrink: 0;
          white-space: nowrap;
        }
      }
      .header-right-menu-item {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        padding: 12px;
        cursor: pointer;
        transition: all 0.3s ease;
        color: #212529;
        font-size: 16px;
        position: relative;

        &:hover {
          color: var(--primary-color);
          background: rgb(var(--primary-color-rgb) / 4%);
        }

        &.header-right-menu-item-with-icon {
          gap: 8px;
        }

        .nav-app-icon {
          width: 20px;
          height: 20px;
          object-fit: contain;
          flex-shrink: 0;
        }

        .nav-app-icon-default {
          font-size: 18px;
          flex-shrink: 0;
        }
      }
      .header-right-menu-item-nowrap {
        flex-shrink: 0;
        white-space: nowrap;
      }
      .header-right-menu-item-more {
        flex-shrink: 0;
        min-width: 44px;
      }

      .header-right-menu-item-active {
        color: var(--primary-color);
        background: rgb(var(--primary-color-rgb) / 8%);
        font-weight: 500;
      }

      // 滑动指示器
      .menu-indicator {
        position: absolute;
        bottom: 0;
        height: 3px;
        background: var(--primary-color);
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      }
    }
    .header-right-user{
      display: flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
      cursor: pointer;
      padding: 4px 8px;
      border-radius: 4px;
      transition: background-color 0.3s;

      &:hover {
        background-color: rgba(0, 0, 0, 0.04);
      }

      .header-right-user-avatar{
        width: 36px;
        height: 36px;
        border-radius: 50%;
        object-fit: cover;
        user-select: none;
        -webkit-user-drag: none;
        pointer-events: none;
      }
      .header-right-user-name{
        font-size: 14px;
        color: #212529;
      }
    }
  }
}

// Body 区域样式
.body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

// 顶栏「更多」下拉：顶部搜索 + 下方列表滚动（挂载在 body）
:global(.header-more-dropdown-overlay) {
  padding: 0;
  overflow: hidden;
  box-shadow: 2px 2px 8px 1px #5858587a;
}

:global(.header-more-dropdown-overlay .header-more-dropdown-inner) {
  display: flex;
  flex-direction: column;
  min-width: 220px;
  max-height: min(50vh, 400px);
  background: #fff;
}

:global(.header-more-dropdown-overlay .header-more-dropdown-search) {
  flex-shrink: 0;
  padding: 8px;
  border-bottom: 1px solid #f0f0f0;
}

:global(.header-more-dropdown-overlay .header-more-dropdown-search .ant-input-affix-wrapper) {
  height: 32px;
  min-height: 32px;
  padding-block: 0;
  display: flex;
  align-items: center;
}

:global(.header-more-dropdown-overlay .header-more-dropdown-search .ant-input-affix-wrapper .ant-input) {
  line-height: 22px;
}

:global(.header-more-dropdown-overlay .header-more-dropdown-menu-wrap) {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
}

:global(.header-more-dropdown-overlay .header-more-dropdown-empty) {
  padding: 16px;
  font-size: 13px;
  color: rgba(0, 0, 0, 0.45);
  text-align: center;
}

// 导航栏「更多」下拉中的应用项图标
:deep(.nav-dropdown-item-with-icon) {
  display: flex;
  align-items: center;
  gap: 8px;

  .ant-dropdown-menu-title-content {
    display: flex;
    align-items: center;
  }

  .nav-app-icon,
  .nav-app-icon-default {
    flex-shrink: 0;
  }

  .nav-app-icon,
  .nav-app-icon-dropdown {
    width: 14px;
    height: 14px;
    margin-right: 6px;
    object-fit: contain;
  }

  .nav-app-icon-default.nav-app-icon-dropdown {
    font-size: 16px;
  }
}

// 内容区域样式
.content {
  flex: 1;
  height: 100%;
  overflow: hidden;
  background: #f5f7fa;
}

.page-config-form {
  margin-top: 8px;
}

.page-config-nav-style {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  gap: 16px;
}
</style>
