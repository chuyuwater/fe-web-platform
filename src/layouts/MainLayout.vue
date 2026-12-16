<script setup lang="ts">
import type { AppCardDTO, ResourceTreeRes, ResTreeDTO, TreeNode } from '@/servers/client'
import { Menu as AntMenu, Dropdown, Form, FormItem, Input, MenuItem, message, Modal, Radio } from 'ant-design-vue'
import { computed, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import defaultAvatar from '@/assets/default-avatar.png'
import defaultAppIcon from '@/assets/svg/default-menu.svg'
import homeNavIcon from '@/assets/svg/home.svg'
import ChangePasswordModal from '@/components/ChangePasswordModal.vue'
import OrgSwitcher from '@/components/OrgSwitcher.vue'
import SwitchTenantModal from '@/components/SwitchTenantModal.vue'
import UserInfoModal from '@/components/UserInfoModal.vue'
import { getMicroRoutePrefix, isLegacySsrApp, joinPath } from '@/config/apps'
import { currentSite } from '@/config/sites'
import { clearLoginTarget, navigateToHome } from '@/router/navigation'
import { getResFromNode, listAppMenuTree, listApps, listClientEntry, RES_TYPE_EXTERNAL_PAGE } from '@/servers/client'
import { getSelfStaff, getSiteInfo, logout } from '@/servers/user'
import { isAbsoluteHttpUrl, resolveExternalAppOpenUrl } from '@/utils/externalAppNav'
import { clearVisualHeaders } from '@/utils/jimuHeaders'
import { CHUYU_PLATFORM_TOKEN, removeToken, removeUserInfo, userInfo } from '../utils/storage'
import Menu from './Menu.vue'

/** 导航布局：按应用（顶栏应用 + /client/res 侧栏）| 菜单（顶栏 /client/entry + 侧栏 /client/res 且可带 parentCustomId） */
const NAV_MODE_STORAGE_KEY = 'fe-web-platform-nav-mode'
type NavLayoutMode = 'app' | 'entry'

function readNavMode(): NavLayoutMode {
  try {
    return localStorage.getItem(NAV_MODE_STORAGE_KEY) === 'entry' ? 'entry' : 'app'
  }
  catch {
    return 'app'
  }
}

const router = useRouter()
const route = useRoute()

/** 顶栏展示用姓名（响应式读取 storage 中的用户信息镜像） */
const displayName = computed(() => userInfo.value?.realName ?? '')

// 用户头像（从 staff 接口获取）
const userAvatar = ref('')
async function loadUserAvatar() {
  try {
    const res = await getSelfStaff()
    if (res.status === 0 && res.data?.avatar) {
      userAvatar.value = res.data.avatar
    }
    else {
      userAvatar.value = ''
    }
  }
  catch {
    userAvatar.value = ''
  }
}
// 供 UserInfoModal 保存头像后刷新
provide('refreshUserAvatar', loadUserAvatar)

const userInfoModalRef = ref<InstanceType<typeof UserInfoModal> | null>(null)
const changePasswordModalRef = ref<InstanceType<typeof ChangePasswordModal> | null>(null)
const switchTenantModalRef = ref<InstanceType<typeof SwitchTenantModal> | null>(null)

// 页面配置（平台名称 & Logo）
const siteName = ref(currentSite.title)
const siteLogo = ref(currentSite.logo)
const siteShowHomepage = ref(0)

async function fetchSiteInfo() {
  const tenantId = userInfo.value?.tenantId
  if (!tenantId) {
    return
  }
  try {
    const res = await getSiteInfo(tenantId)
    if (res.status === 0 && res.data) {
      siteName.value = res.data.platformName || currentSite.title
      siteLogo.value = res.data.platformLogo || currentSite.logo
      siteShowHomepage.value = res.data.showHomepage ?? 0
      document.title = siteName.value
    }
  }
  catch {
    // 获取失败使用默认值
  }
}

const navMode = ref<NavLayoutMode>(readNavMode())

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
    // siteShowHomepage 不为 0 时 children[0] 为「首页」，否则 children[0..n] 均为应用项或入口根节点
    const hasHome = siteShowHomepage.value !== 0
    let used = MORE_BUTTON_WIDTH
    let startIdx = 0
    if (hasHome && children.length > 0) {
      const homeWidth = (children[0] as HTMLElement).offsetWidth
      used += homeWidth + MENU_GAP
      startIdx = 1
    }
    let count = 0
    for (let i = startIdx; i < children.length; i++) {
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

function resolveAppIdFromPath(path: string): string {
  const match = path.match(/^\/micro\/([^/]+)/)
  if (!match?.[1])
    return ''
  try {
    return decodeURIComponent(match[1])
  }
  catch {
    return match[1]
  }
}

/** 当前路由对应的 appId（在 /micro/:appId 下时） */
const currentAppId = computed(() => {
  const id = route.params.appId
  const fromParams = typeof id === 'string' ? id : (Array.isArray(id) ? id[0] : '')
  if (fromParams)
    return fromParams
  // 刷新阶段 params 偶发尚未就绪时，回退从 path 解析，避免菜单模式路由同步丢失
  return resolveAppIdFromPath(route.path)
})

const showHostMenu = computed(() => !isHomePage.value && !!currentAppId.value && !isLegacySsrApp(currentAppId.value))

/** 供 MicroApp 根据 customId 查找接口返回的 routeLink */
provide('appMenuTree', appMenuTree)
/** 侧栏菜单请求中：MicroApp 需等树就绪再解析 routeLink，避免抢先拼接错误 URL */
provide('loadingMenu', loadingMenu)

const indicatorStyle = reactive({
  left: '0px',
  width: '0px',
})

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
    // 子节点无有效叶子，但当前节点自身有 subPath（如文件夹本身配置了路由地址）
    if (subPath)
      return subPath
  }
  return null
}

/** 菜单资源是否应按外链新窗口打开（resType=外部页，或 routeLink/customId 为 http(s) 绝对地址） */
function getResourceExternalOpenRaw(res: ResourceTreeRes | undefined): string | null {
  if (!res)
    return null
  const fromLink = (res.routeLink ?? '').trim()
  const fromCustom = (res.customId ?? '').trim()
  const combined = fromLink || fromCustom
  if (res.resType === RES_TYPE_EXTERNAL_PAGE && combined)
    return combined
  if (fromLink && isAbsoluteHttpUrl(fromLink))
    return fromLink
  if (fromCustom && isAbsoluteHttpUrl(fromCustom))
    return fromCustom
  return null
}

/** 侧栏子树中第一个可跳转叶子（含 appId + subPath；若有 routeLink 一并返回，供 MicroApp query；外链时带 openExternalRaw） */
function getFirstLeafAppIdAndSubPath(nodes: TreeNode<ResTreeDTO>[]): { appId: string, subPath: string, routeLink?: string, openExternalRaw?: string } | null {
  for (const node of nodes) {
    const res = getResFromNode(node)
    if (res?.hidden === 1)
      continue
    const children = node.children ?? (node as any).children
    const subPath = res?.customId ?? res?.routeLink
    if (subPath && res?.appId && !(Array.isArray(children) && children.length > 0)) {
      const extRaw = getResourceExternalOpenRaw(res)
      if (extRaw) {
        const rl = (res.routeLink ?? '').trim()
        return { appId: res.appId, subPath, routeLink: rl || undefined, openExternalRaw: extRaw }
      }
      const rl = (res.routeLink ?? '').trim()
      return rl ? { appId: res.appId, subPath, routeLink: rl } : { appId: res.appId, subPath }
    }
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
  const prefix = getMicroRoutePrefix(res.appId)
  // 未配置 subPath 时仅匹配应用根路径，避免误命中同 appId 下其他入口
  if (!sub)
    return path === prefix
  const full = joinPath(prefix, sub)
  return path === full || path.startsWith(`${full}/`)
}

function normalizeRouteLikePath(raw: string): string {
  const text = raw.trim()
  if (!text)
    return ''
  const withoutHash = text.split('#')[0] || ''
  const withoutQuery = withoutHash.split('?')[0] || ''
  if (!withoutQuery)
    return ''
  if (/^https?:\/\//i.test(withoutQuery)) {
    try {
      const u = new URL(withoutQuery)
      return (u.pathname || '/').replace(/\/+$/, '') || '/'
    }
    catch {}
  }
  const withSlash = withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`
  return withSlash.replace(/\/+$/, '') || '/'
}

function getRouteLinkQueryPath(): string {
  const q = route.query?.routeLink
  const raw = typeof q === 'string' ? q : (Array.isArray(q) ? q[0] : '')
  if (!raw)
    return ''
  try {
    return normalizeRouteLikePath(decodeURIComponent(raw))
  }
  catch {
    return normalizeRouteLikePath(raw)
  }
}

function nodeMayMatchRouteLink(node: TreeNode<ResTreeDTO>, targetPath: string): boolean {
  const res = getResFromNode(node)
  if (!res || !targetPath)
    return false
  const routeLinkPath = normalizeRouteLikePath(res.routeLink ?? '')
  const customIdPath = normalizeRouteLikePath(res.customId ?? '')
  const candidates = [routeLinkPath, customIdPath].filter(Boolean)
  return candidates.some(c => targetPath === c || targetPath.startsWith(`${c}/`))
}

function subtreeContainsRouteLink(node: TreeNode<ResTreeDTO>, targetPath: string): boolean {
  if (nodeMayMatchRouteLink(node, targetPath))
    return true
  for (const c of node.children ?? []) {
    if (subtreeContainsRouteLink(c, targetPath))
      return true
  }
  return false
}

function findEntryRootForRouteLink(
  roots: TreeNode<ResTreeDTO>[],
  routeLinkPath: string,
  preferredAppId?: string,
): TreeNode<ResTreeDTO> | null {
  if (!routeLinkPath)
    return null
  let fallback: TreeNode<ResTreeDTO> | null = null
  for (const r of roots) {
    if (!subtreeContainsRouteLink(r, routeLinkPath))
      continue
    if (preferredAppId && subtreeContainsAppId(r, preferredAppId))
      return r
    fallback = fallback ?? r
  }
  return fallback
}

function subtreeContainsMicroRoute(node: TreeNode<ResTreeDTO>, path: string): boolean {
  // 仅按菜单真实 path 命中，避免 appId 前缀过宽导致误匹配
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

/** 按应用 id 匹配 entry 一级根（刷新后 selectApplication 仍为 home 时的兜底） */
function findEntryRootByAppId(roots: TreeNode<ResTreeDTO>[], appId: string): TreeNode<ResTreeDTO> | null {
  if (!appId)
    return null
  for (const r of roots) {
    if (getResFromNode(r)?.appId === appId)
      return r
  }
  return null
}

/** 判断节点或其子树中是否包含指定的 appId */
function subtreeContainsAppId(node: TreeNode<ResTreeDTO>, appId: string): boolean {
  const res = getResFromNode(node)
  if (res?.appId === appId)
    return true
  for (const c of node.children ?? []) {
    if (subtreeContainsAppId(c, appId))
      return true
  }
  return false
}

/** 从节点及其子树中提取第一个有效 appId（用于入口根节点不带 appId 的兜底） */
function findFirstAppIdInSubtree(node: TreeNode<ResTreeDTO>): string {
  const current = getResFromNode(node)?.appId?.trim() || ''
  if (current)
    return current
  for (const c of node.children ?? []) {
    const found = findFirstAppIdInSubtree(c)
    if (found)
      return found
  }
  return ''
}

/** 在入口树中查找包含指定 appId 的根节点（用于刷新时兜底匹配） */
function findEntryRootBySubtreeAppId(roots: TreeNode<ResTreeDTO>[], appId: string): TreeNode<ResTreeDTO> | null {
  if (!appId)
    return null
  for (const r of roots) {
    if (subtreeContainsAppId(r, appId))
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
  const resolvedAppId = res?.appId?.trim() || findFirstAppIdInSubtree(root) || currentAppId.value
  if (!resolvedAppId) {
    appMenuTree.value = []
    return
  }
  if (isSingleEntryRootWithoutChildren(root)) {
    await fetchAppMenu(resolvedAppId)
    return
  }
  const parentCustomId = res?.customId?.trim() || undefined
  await fetchAppMenu(resolvedAppId, parentCustomId)
}

async function syncEntryLayoutFromRoute() {
  if (route.path === '/' || !route.path.startsWith('/micro/')) {
    selectApplication.value = 'home'
    appMenuTree.value = []
    return
  }
  // entry 尚未加载时，避免 immediate watch 用空树误判并清空侧栏、把顶栏选成首页（刷新后应留在当前 /micro 页）
  if (entryTree.value.length === 0)
    return
  // routeLink 信息比 path 更精确，优先用于刷新恢复
  const routeLinkPath = getRouteLinkQueryPath()
  const preferredAppId = currentAppId.value || undefined
  let root = routeLinkPath ? findEntryRootForRouteLink(entryTree.value, routeLinkPath, preferredAppId) : null
  if (!root)
    root = findEntryRootForMicroPath(entryTree.value, route.path)
  if (!root && selectApplication.value !== 'home') {
    root = findEntryRootByResourceId(entryTree.value, selectApplication.value)
  }
  if (!root) {
    const aid = currentAppId.value
    if (aid)
      root = findEntryRootByAppId(entryTree.value, aid)
  }
  // 兜底：通过子树中的 appId 匹配（解决入口根节点无 appId，但子节点有 appId 的情况）
  if (!root) {
    const aid = currentAppId.value
    if (aid)
      root = findEntryRootBySubtreeAppId(entryTree.value, aid)
  }
  if (root) {
    const rootId = getResFromNode(root)?.id?.trim()
    selectApplication.value = rootId || 'home'
    await fetchEntrySideMenuForRoot(root)
  }
  else {
    selectApplication.value = 'home'
    appMenuTree.value = []
  }
}

function syncNavSelectionFromRoute() {
  if (navMode.value === 'entry') {
    void syncEntryLayoutFromRoute()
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
  navMode.value = mode
  try {
    localStorage.setItem(NAV_MODE_STORAGE_KEY, mode)
  }
  catch {}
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
  // 确保数据加载完成后再同步导航选择
  await nextTick()
  syncNavSelectionFromRoute()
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
  void navigateToHome(router)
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

async function openExternalResourceByRaw(raw: string): Promise<void> {
  const hide = message.loading('正在获取跳转地址…', 0)
  try {
    const openUrl = await resolveExternalAppOpenUrl(raw)
    window.open(openUrl, '_blank', 'noopener,noreferrer')
  }
  catch (e: unknown) {
    const msg = e instanceof Error ? e.message : '获取跳转地址失败'
    message.error(msg)
  }
  finally {
    hide()
  }
}

async function tryOpenExternalFromRes(res: ResourceTreeRes | undefined): Promise<boolean> {
  const raw = getResourceExternalOpenRaw(res)
  if (!raw)
    return false
  await openExternalResourceByRaw(raw)
  return true
}

async function handleNavApp(app: AppCardDTO, event: MouseEvent) {
  moreDropdownVisible.value = false
  if (await openExternalAppUrl(app))
    return
  selectApplication.value = app.appId
  updateIndicator(event.currentTarget as HTMLElement)
  // 如果已经在当前应用下，只刷新菜单不跳转路由
  if (currentAppId.value === app.appId) {
    await fetchAppMenu(app.appId)
    return
  }
  await fetchAppMenu(app.appId)
  const leaf = getFirstLeafAppIdAndSubPath(appMenuTree.value)
  if (leaf) {
    if (leaf.openExternalRaw) {
      await openExternalResourceByRaw(leaf.openExternalRaw)
      return
    }
    router.push({
      path: joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath),
      query: leaf.routeLink ? { routeLink: leaf.routeLink } : {},
    })
    return
  }
  const firstPath = getFirstLeafPath(appMenuTree.value)
  const path = firstPath ? joinPath(getMicroRoutePrefix(app.appId), firstPath) : getMicroRoutePrefix(app.appId)
  router.push(path)
}

/** 点击菜单模式顶栏根节点：侧栏走 /client/res（带 parentCustomId），并跳入第一个叶子页 */
async function handleNavEntryRoot(root: TreeNode<ResTreeDTO>, event: MouseEvent) {
  moreDropdownVisible.value = false
  const rootRes = getResFromNode(root)
  if (await tryOpenExternalFromRes(rootRes))
    return
  // 必须在覆盖 selectApplication 之前判断是否「已是当前选中的入口」，
  // 否则判断退化为「只要 appId 相同就算已在当前入口」，导致同一应用下的其他一级菜单点击后不切换路由/子应用
  const wasActive = selectApplication.value === (rootRes?.id ?? '')
  selectApplication.value = rootRes?.id ?? ''
  updateIndicator(event.currentTarget as HTMLElement)
  if (!rootRes?.appId) {
    message.warning('该入口未配置应用')
    return
  }
  // 仅当点击的就是当前已激活入口时才只刷新菜单；同一应用下切换其他入口需正常跳转
  if (wasActive && currentAppId.value === rootRes.appId) {
    if (isSingleEntryRootWithoutChildren(root)) {
      await fetchAppMenu(rootRes.appId)
    }
    else {
      const parentCustomId = rootRes.customId?.trim() || undefined
      await fetchAppMenu(rootRes.appId, parentCustomId)
    }
    return
  }
  if (isSingleEntryRootWithoutChildren(root)) {
    await fetchAppMenu(rootRes.appId)
    const seg = (rootRes.customId ?? '').trim()
    router.push({
      path: seg ? joinPath(getMicroRoutePrefix(rootRes.appId), seg) : getMicroRoutePrefix(rootRes.appId),
      query: rootRes.routeLink ? { routeLink: rootRes.routeLink } : {},
    })
    return
  }
  const parentCustomId = rootRes.customId?.trim() || undefined
  await fetchAppMenu(rootRes.appId, parentCustomId)
  const leaf = getFirstLeafAppIdAndSubPath(appMenuTree.value)
  if (leaf) {
    if (leaf.openExternalRaw) {
      await openExternalResourceByRaw(leaf.openExternalRaw)
      return
    }
    router.push({
      path: joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath),
      query: leaf.routeLink ? { routeLink: leaf.routeLink } : {},
    })
    return
  }
  const seg = (rootRes.customId ?? '').trim()
  if (seg) {
    router.push({
      path: joinPath(getMicroRoutePrefix(rootRes.appId), seg),
      query: rootRes.routeLink ? { routeLink: rootRes.routeLink } : {},
    })
    return
  }
  message.warning('该菜单下暂无可打开页面')
}

async function handleNavEntryRootFromMore(root: TreeNode<ResTreeDTO>) {
  moreDropdownVisible.value = false
  const rootRes = getResFromNode(root)
  if (await tryOpenExternalFromRes(rootRes))
    return
  // 同 handleNavEntryRoot：须在覆盖 selectApplication 前判断是否已激活入口
  const wasActive = selectApplication.value === (rootRes?.id ?? '')
  selectApplication.value = rootRes?.id ?? ''
  updateIndicator()
  if (!rootRes?.appId) {
    message.warning('该入口未配置应用')
    return
  }
  // 仅当点击的就是当前已激活入口时才只刷新菜单；同一应用下切换其他入口需正常跳转
  if (wasActive && currentAppId.value === rootRes.appId) {
    if (isSingleEntryRootWithoutChildren(root)) {
      await fetchAppMenu(rootRes.appId)
    }
    else {
      const parentCustomId = rootRes.customId?.trim() || undefined
      await fetchAppMenu(rootRes.appId, parentCustomId)
    }
    return
  }
  if (isSingleEntryRootWithoutChildren(root)) {
    await fetchAppMenu(rootRes.appId)
    const seg = (rootRes.customId ?? '').trim()
    router.push({
      path: seg ? joinPath(getMicroRoutePrefix(rootRes.appId), seg) : getMicroRoutePrefix(rootRes.appId),
      query: rootRes.routeLink ? { routeLink: rootRes.routeLink } : {},
    })
    return
  }
  const parentCustomId = rootRes.customId?.trim() || undefined
  await fetchAppMenu(rootRes.appId, parentCustomId)
  const leaf = getFirstLeafAppIdAndSubPath(appMenuTree.value)
  if (leaf) {
    if (leaf.openExternalRaw) {
      await openExternalResourceByRaw(leaf.openExternalRaw)
      return
    }
    router.push({
      path: joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath),
      query: leaf.routeLink ? { routeLink: leaf.routeLink } : {},
    })
    return
  }
  const seg = (rootRes.customId ?? '').trim()
  if (seg) {
    router.push({
      path: joinPath(getMicroRoutePrefix(rootRes.appId), seg),
      query: rootRes.routeLink ? { routeLink: rootRes.routeLink } : {},
    })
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
  // 如果已经在当前应用下，只刷新菜单不跳转路由
  if (currentAppId.value === app.appId) {
    await fetchAppMenu(app.appId)
    return
  }
  await fetchAppMenu(app.appId)
  const leaf = getFirstLeafAppIdAndSubPath(appMenuTree.value)
  if (leaf) {
    if (leaf.openExternalRaw) {
      await openExternalResourceByRaw(leaf.openExternalRaw)
      return
    }
    router.push({
      path: joinPath(getMicroRoutePrefix(leaf.appId), leaf.subPath),
      query: leaf.routeLink ? { routeLink: leaf.routeLink } : {},
    })
    return
  }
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
function handleStorageChange(event: StorageEvent) {
  if (event.key === null) {
    if (!localStorage.getItem(CHUYU_PLATFORM_TOKEN)) {
      removeUserInfo()
      clearLoginTarget()
      clearVisualHeaders()
      void router.replace('/login')
    }
    return
  }
  if (event.key !== CHUYU_PLATFORM_TOKEN)
    return
  if (!event.newValue) {
    // 同源其他标签页退出登录，同步清理当前页并跳转登录页
    removeUserInfo()
    clearLoginTarget()
    clearVisualHeaders()
    void router.replace('/login')
    return
  }
  if (event.newValue !== event.oldValue) {
    // 同源其他标签页切换账号，刷新重建新账号上下文
    window.location.reload()
  }
}

onMounted(async () => {
  window.addEventListener('storage', handleStorageChange)
  fetchSiteInfo()
  loadUserAvatar()
  if (navMode.value === 'entry')
    await fetchEntryTree()
  else
    await fetchAppList()
  // 先同步路由选择状态
  syncNavSelectionFromRoute()
  // 计算可见数量（影响 visibleApps/visibleEntryRoots 渲染）
  visibleCount.value = navScrollItemCount.value
  // 等待 DOM 更新完成后再更新指示器位置
  await nextTick()
  updateIndicator()
  resizeObserver = new ResizeObserver(() => updateVisibleCount())
  nextTick(() => {
    if (menuContainerRef.value)
      resizeObserver?.observe(menuContainerRef.value)
  })
})
onUnmounted(() => {
  window.removeEventListener('storage', handleStorageChange)
  if (resizeObserver && menuContainerRef.value)
    resizeObserver.unobserve(menuContainerRef.value)
  resizeObserver?.disconnect()
  resizeObserver = null
})
watch(
  () => [appList.value.length, entryTree.value.length, navMode.value],
  async () => {
    updateVisibleCount()
    // 数据加载完成后，重新同步路由选择并更新指示器位置
    await nextTick()
    syncNavSelectionFromRoute()
    await nextTick()
    updateIndicator()
  },
)

// 退出登录
async function handleLogout() {
  await logout()
  removeUserInfo()
  clearLoginTarget()
  removeToken()
  clearVisualHeaders()
  // 清除菜单选中状态
  localStorage.removeItem('menu-selection')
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
  if (key === 'switchTenant') {
    switchTenantModalRef.value?.open()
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
          <img :src="siteLogo" alt="logo" class="logo-image">
          <span class="logo-text">{{ siteName }}</span>
        </div>
        <div class="header-right">
          <div ref="menuContainerRef" class="header-right-menu">
            <!-- 测量层：与菜单项同款样式，用于根据容器宽度计算可见数量 -->
            <div ref="measureRef" class="header-right-menu-measure" aria-hidden="true">
              <div v-if="siteShowHomepage" class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon">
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
              v-if="siteShowHomepage"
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
                  :src="userAvatar || defaultAvatar"
                  alt="用户头像"
                  class="header-right-user-avatar"
                  draggable="false"
                >
                <div class="header-right-user-name">
                  {{ displayName }}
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
                  <MenuItem key="switchTenant">
                    切换租户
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
        v-if="showHostMenu"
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
    <SwitchTenantModal ref="switchTenantModalRef" />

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
          width: 25px;
          height: 25px;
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
  min-height: 0;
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
  min-height: 0;
  height: 100%;
  overflow: hidden;
  background: #f5f7fa;

  // 子页面铺满内容区，由页面自行决定内部滚动（如列表页只滚表格）
  > * {
    height: 100%;
    min-height: 0;
  }
}

.page-config-form {
  margin-top: 8px;
}

.page-config-nav-style {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
