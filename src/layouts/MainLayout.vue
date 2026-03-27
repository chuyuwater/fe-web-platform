<script setup lang="ts">
import type { AppCardDTO, ResTreeDTO, TreeNode } from '@/servers/client'
import { Menu as AntMenu, Dropdown, MenuItem, message, Modal } from 'ant-design-vue'
import { storeToRefs } from 'pinia'
import { computed, nextTick, onMounted, onUnmounted, provide, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import defaultAppIcon from '@/assets/app.png'
import defaultAvatar from '@/assets/default-avatar.png'
import ChangePasswordModal from '@/components/ChangePasswordModal.vue'
import OrgSwitcher from '@/components/OrgSwitcher.vue'
import UserInfoModal from '@/components/UserInfoModal.vue'
import { getMicroRoutePrefix, joinPath } from '@/config/apps'
import { getResFromNode, listAppMenuTree, listApps } from '@/servers/client'
import { logout } from '@/servers/user'
import useGlobalStore from '@/store/global'
import { resolveExternalAppOpenUrl } from '@/utils/externalAppNav'
import { removeToken, removeUserInfo } from '../utils/storage'
import Menu from './Menu.vue'

const router = useRouter()
const route = useRoute()
const globalStore = useGlobalStore()
const { userInfo } = storeToRefs(globalStore)

const userInfoModalRef = ref<InstanceType<typeof UserInfoModal> | null>(null)
const changePasswordModalRef = ref<InstanceType<typeof ChangePasswordModal> | null>(null)

/** 当前用户授权的应用列表（导航栏） */
const appList = ref<AppCardDTO[]>([])
const loadingApps = ref(false)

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

/** 根据导航栏可用宽度计算能展示的应用数量 */
function updateVisibleCount() {
  nextTick(() => {
    const container = menuContainerRef.value
    const measure = measureRef.value
    if (!container || !measure) {
      visibleCount.value = appList.value.length
      return
    }
    if (appList.value.length === 0) {
      visibleCount.value = 0
      return
    }
    const containerWidth = container.getBoundingClientRect().width
    const children = measure.children
    if (!children.length) {
      visibleCount.value = appList.value.length
      return
    }
    // children[0] 为「首页」，children[1..n] 为应用项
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

/** 当前选中的导航项：'home' 表示首页，否则为 appId */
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

/** 拉取指定应用下的菜单树（带缓存，同一 appId 不重复请求） */
async function fetchAppMenu(appId: string) {
  if (!appId) {
    appMenuTree.value = []
    return
  }
  if (menuTreeCache.value[appId]) {
    appMenuTree.value = menuTreeCache.value[appId]
    return
  }
  appMenuTree.value = []
  loadingMenu.value = true
  try {
    const tree = await listAppMenuTree(appId)
    const list = tree || []
    menuTreeCache.value[appId] = list
    appMenuTree.value = list
  }
  finally {
    loadingMenu.value = false
  }
}

function updateIndicator(target?: HTMLElement) {
  nextTick(() => {
    // 若当前选中的是「更多」里的应用，指示器指向「...」按钮
    const isActiveInOverflow = overflowApps.value.some(
      app => selectApplication.value === app.appId,
    )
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

watch(() => route.path, (path) => {
  if (path === '/') {
    selectApplication.value = 'home'
  }
  else if (path.startsWith('/micro/')) {
    selectApplication.value = currentAppId.value ?? 'home'
  }
  updateIndicator()
}, { immediate: true })

watch(currentAppId, (appId) => {
  if (appId)
    fetchAppMenu(appId)
  else
    appMenuTree.value = []
}, { immediate: true })

let resizeObserver: ResizeObserver | null = null
onMounted(() => {
  fetchAppList()
  updateIndicator()
  // 根据容器宽度动态计算可见项数
  visibleCount.value = appList.value.length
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
  () => appList.value.length,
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
          <span class="logo-text">楚禹数字平台</span>
        </div>
        <div class="header-right">
          <div ref="menuContainerRef" class="header-right-menu">
            <!-- 测量层：与菜单项同款样式，用于根据容器宽度计算可见数量 -->
            <div ref="measureRef" class="header-right-menu-measure" aria-hidden="true">
              <div class="header-right-menu-item header-right-menu-item-nowrap">
                首页
              </div>
              <div
                v-for="app in appList"
                :key="app.appId"
                class="header-right-menu-item header-right-menu-item-nowrap header-right-menu-item-with-icon"
              >
                <img :src="getAppIconSrc(app.icon)" class="nav-app-icon" alt="">
                {{ app.nameCn }}
              </div>
            </div>
            <div
              class="header-right-menu-item header-right-menu-item-nowrap"
              :class="{ 'header-right-menu-item-active': selectApplication === 'home' }"
              @click="handleNavHome($event)"
            >
              首页
            </div>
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
            <Dropdown
              v-if="overflowApps.length > 0"
              v-model:open="moreDropdownVisible"
              trigger="click"
              placement="bottomLeft"
            >
              <div
                ref="moreTriggerRef"
                class="header-right-menu-item header-right-menu-item-more"
                :class="{ 'header-right-menu-item-active': overflowApps.some(a => selectApplication === a.appId) }"
              >
                ...
              </div>
              <template #overlay>
                <AntMenu
                  selectable
                  :selected-keys="selectApplication !== 'home' && overflowApps.some(a => a.appId === selectApplication) ? [selectApplication] : []"
                  @click="({ key }) => { const app = overflowApps.find(a => a.appId === key); app && handleNavAppFromMore(app) }"
                >
                  <MenuItem v-for="app in overflowApps" :key="app.appId" class="nav-dropdown-item-with-icon">
                    <img :src="getAppIconSrc(app.icon)" class="nav-app-icon nav-app-icon-dropdown" alt="">
                    <span>{{ app.nameCn }}</span>
                  </MenuItem>
                </AntMenu>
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
        padding: 12px 20px;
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

// 导航栏「更多」下拉中的应用项图标
:deep(.nav-dropdown-item-with-icon) {
  display: flex;
  align-items: center;
  gap: 8px;

  .nav-app-icon,
  .nav-app-icon-default {
    flex-shrink: 0;
  }

  .nav-app-icon,
  .nav-app-icon-dropdown {
    width: 18px;
    height: 18px;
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
</style>
