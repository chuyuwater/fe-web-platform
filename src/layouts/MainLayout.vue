<script setup lang="ts">
import type { AppCardDTO, ResTreeDTO, TreeNode } from '@/servers/client'
import { Menu as AntMenu, Badge, Dropdown, MenuItem, Modal } from 'ant-design-vue'
import { storeToRefs } from 'pinia'
import { computed, nextTick, onMounted, provide, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import defaultAvatar from '@/assets/default-avatar.png'
import ChangePasswordModal from '@/components/ChangePasswordModal.vue'
import UserInfoModal from '@/components/UserInfoModal.vue'
import { getMicroRoutePrefix, joinPath } from '@/config/apps'
import { getResFromNode, listAppMenuTree, listApps } from '@/servers/client'
import { logout } from '@/servers/user'
import useGlobalStore from '@/store/global'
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
    const activeItem = target || document.querySelector('.header-right-menu-item-active') as HTMLElement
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
  updateIndicator(event.currentTarget as HTMLElement)
  router.push('/')
}

async function handleNavApp(app: AppCardDTO, event: MouseEvent) {
  selectApplication.value = app.appId
  updateIndicator(event.currentTarget as HTMLElement)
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

onMounted(() => {
  fetchAppList()
  updateIndicator()
})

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

function handleEditProfile() {
  const id = userInfo.value?.userId
  if (!id)
    return
  router.push(`/micro/portal/user-list/user/${id}`)
}
</script>

<template>
  <div class="layout">
    <!-- Header 区域 -->
    <header class="header">
      <div class="header-content">
        <div class="logo">
          <img src="/logo.png" alt="logo" class="logo-image">
          <span class="logo-text">楚禹数字平台</span>
        </div>
        <div class="header-right">
          <div class="header-right-menu">
            <div
              class="header-right-menu-item"
              :class="{ 'header-right-menu-item-active': selectApplication === 'home' }"
              @click="handleNavHome($event)"
            >
              首页
            </div>
            <template v-for="app in appList" :key="app.appId">
              <div
                class="header-right-menu-item"
                :class="{ 'header-right-menu-item-active': selectApplication === app.appId }"
                @click="handleNavApp(app, $event)"
              >
                {{ app.nameCn }}
              </div>
            </template>
            <!-- 滑动指示器 -->
            <div class="menu-indicator" :style="indicatorStyle" />
          </div>
          <div class="header-right-information">
            <div class="header-right-tree">
              测试用组织树
            </div>
            <Badge count="0" show-zero style="margin-top: 2px;">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path fill-rule="evenodd" clip-rule="evenodd" d="M12 4C8.68628 4.00001 6 6.6863 6 10V13.7224C6 14.1654 5.82404 14.5902 5.51082 14.9034L4.81612 14.2087L5.51082 14.9034L5 15.4142L5 16H19V15.4142L18.4892 14.9034C18.176 14.5901 18 14.1653 18 13.7224V10C18 6.68629 15.3137 3.99999 12 4ZM4 10C4 5.58173 7.58171 2.00001 12 2C16.4183 1.99999 20 5.58172 20 10V13.5858L20.4142 14C20.7893 14.3751 21 14.8838 21 15.4142V16C21 17.1046 20.1046 18 19 18H16V18C16 20.2092 14.2091 22 12 22C9.79086 22 8 20.2092 8 18V18H5C3.89543 18 3 17.1046 3 16V15.4142C3 14.8838 3.21071 14.3751 3.58579 14L4.22555 14.6398L3.58579 14L4 13.5858V10ZM10 18C10 19.1046 10.8954 20 12 20C13.1046 20 14 19.1046 14 18H10Z" fill="#212529" />
              </svg>
            </Badge>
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
    <UserInfoModal ref="userInfoModalRef" @edit-profile="handleEditProfile" />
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
      height: 36px;
      width:36px;
    }
    .logo-text {
      font-size: 24px;
      font-weight: 600;
      color: #212529;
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
      .header-right-tree{
        color:#212529;
        font-size: 14px;
        font-weight: 700;
      }
    }
    .header-right-menu {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      position: relative;
      gap:12px;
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
          color: #0080FF;
          background: rgba(0, 128, 255, 0.04);
        }
      }

      .header-right-menu-item-active {
        color: #0080FF;
        background: rgba(0, 128, 255, 0.08);
        font-weight: 500;
      }

      // 滑动指示器
      .menu-indicator {
        position: absolute;
        bottom: 0;
        height: 3px;
        background: #0080FF;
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

// 内容区域样式
.content {
  flex: 1;
  height: 100%;
  overflow: hidden;
  background: #f5f7fa;
}
</style>
