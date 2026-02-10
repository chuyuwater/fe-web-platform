<script setup lang="ts">
import type { MenuProps } from 'ant-design-vue'
import {
  AppstoreOutlined,
  HomeOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons-vue'
import { Menu } from 'ant-design-vue'
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

// 菜单项接口
interface MenuItem {
  key: string
  title: string
  icon?: string
  path?: string
  children?: MenuItem[]
}

// 菜单数据配置
const menuData: MenuItem[] = [
  {
    key: 'home',
    title: '应用管理',
    icon: 'home',
    path: '/',
    children: [
      {
        key: 'application-store',
        title: '应用列表',
        icon: 'app',
        path: '/application-store',
      },
      {
        key: 'my-application',
        title: '我的应用',
        icon: 'app',
        path: '/my-application',
      },
    ],
  },
  {
    key: 'tenant-management',
    title: '租户管理',
    icon: 'team',
    children: [
      {
        key: 'tenant-list',
        title: '租户列表',
        icon: 'setting',
        path: '/tenant-list',
      },
    ],
  },
  {
    key: 'organization-management',
    title: '组织管理',
    icon: 'setting',
    children: [
      {
        key: 'organization-list',
        title: '组织列表',
        icon: 'setting',
        path: '/organization-list',
      },
    ],
  },
  {
    key: 'user-management',
    title: '用户管理',
    icon: 'user',
    children: [
      {
        key: 'user-list',
        title: '用户列表',
        icon: 'setting',
        path: '/user-list',
      },
    ],
  },
  {
    key: 'role',
    title: '权限管理',
    icon: 'setting',
    children: [
      {
        key: 'role-management',
        title: '角色管理',
        icon: 'setting',
        path: '/role-management',
      },
    ],
  },
]

const router = useRouter()
const route = useRoute()

// 菜单收起状态
const collapsed = ref(false)

function toggleCollapsed() {
  collapsed.value = !collapsed.value
}

// 图标映射
const iconComponents: Record<string, any> = {
  home: HomeOutlined,
  app: AppstoreOutlined,
  setting: SettingOutlined,
  team: TeamOutlined,
  user: UserOutlined,
}

// 转换菜单数据为 antd 格式
function transformMenuItems(items: MenuItem[]): MenuProps['items'] {
  return items.map((item) => {
    const icon = item.icon ? h(iconComponents[item.icon] || SettingOutlined) : undefined

    if (item.children && item.children.length > 0) {
      return {
        key: item.key,
        icon,
        label: item.title,
        children: transformMenuItems(item.children),
      }
    }

    return {
      key: item.key,
      icon,
      label: item.title,
    }
  })
}

const menuItems = computed(() => transformMenuItems(menuData))

// 当前激活的菜单项
const selectedKeys = computed(() => {
  const path = route.path
  // 递归查找匹配的菜单项
  const findActiveKey = (items: MenuItem[]): string | null => {
    for (const item of items) {
      if (item.path === path)
        return item.key
      if (item.children) {
        const found = findActiveKey(item.children)
        if (found)
          return found
      }
    }
    return null
  }
  const key = findActiveKey(menuData)
  return key ? [key] : []
})

// 查找包含当前路径的父级菜单
function findParentKeys(items: MenuItem[], path: string, parentKey?: string): string[] {
  for (const item of items) {
    if (item.path === path && parentKey) {
      return [parentKey]
    }
    if (item.children) {
      const found = findParentKeys(item.children, path, item.key)
      if (found.length > 0)
        return found
    }
  }
  return []
}

// 展开的菜单 - 使用 ref 以便响应式更新
const openKeys = ref<string[]>(findParentKeys(menuData, route.path))

// 监听路由变化，自动展开对应菜单
watch(
  () => route.path,
  (newPath) => {
    const parentKeys = findParentKeys(menuData, newPath)
    if (parentKeys.length > 0) {
      // 合并新的父级 key，避免关闭已展开的菜单
      const newOpenKeys = [...new Set([...openKeys.value, ...parentKeys])]
      openKeys.value = newOpenKeys
    }
  },
  { immediate: true },
)

// 创建路径映射
const pathMap = new Map<string, string>()
function buildPathMap(items: MenuItem[]) {
  for (const item of items) {
    if (item.path) {
      pathMap.set(item.key, item.path)
    }
    if (item.children) {
      buildPathMap(item.children)
    }
  }
}
buildPathMap(menuData)

// 点击菜单项
const handleMenuClick: MenuProps['onClick'] = ({ key }) => {
  const path = pathMap.get(key as string)
  if (path) {
    router.push(path)
  }
}
</script>

<template>
  <div class="menu" :class="{ 'menu-collapsed': collapsed }">
    <div class="collapse-btn" @click="toggleCollapsed">
      <div class="collapse-btn-icon">
        <MenuUnfoldOutlined v-if="collapsed" />
        <MenuFoldOutlined v-else />
      </div>
    </div>
    <Menu
      v-model:open-keys="openKeys"
      mode="inline"
      :inline-collapsed="collapsed"
      :items="menuItems"
      :selected-keys="selectedKeys"
      @click="handleMenuClick"
    />
  </div>
</template>

<style scoped lang="less">
.menu {
  width: 200px;
  height: 100%;
  background: #fff;
  overflow-y: auto;
  transition: width 0.2s;
  border-right: 1px solid #f0f0f0;

  &.menu-collapsed {
    width: 50px;
  }

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(0, 0, 0, 0.1);
    border-radius: 2px;
  }

  .collapse-btn {
    padding: 12px 16px 0px;
    cursor: pointer;

    .collapse-btn-icon {
      width: 20px;
      height: 20px;
    }

    &:hover {
      color: #0080FF;
    }
  }

  :deep(.ant-menu) {
    border-inline-end: none !important;

    .ant-menu-submenu-title {
      padding-left: 12px !important;
    }
  }
}
</style>
