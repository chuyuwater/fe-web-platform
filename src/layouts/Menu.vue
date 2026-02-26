<script setup lang="ts">
import type { MenuProps } from 'ant-design-vue'
import type { PlatformKey } from '@/config/apps'
import type { MenuItem } from '@/config/menus'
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
import { platformMenus } from '@/config/menus'

const props = withDefaults(defineProps<{ platform?: PlatformKey }>(), {
  platform: 'portal',
})

const router = useRouter()
const route = useRoute()

const collapsed = ref(false)

function toggleCollapsed() {
  collapsed.value = !collapsed.value
}

const iconComponents: Record<string, any> = {
  home: HomeOutlined,
  app: AppstoreOutlined,
  setting: SettingOutlined,
  team: TeamOutlined,
  user: UserOutlined,
}

const menuData = computed(() => platformMenus[props.platform] ?? [])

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

const menuItems = computed(() => transformMenuItems(menuData.value))

function findActiveKey(items: MenuItem[], path: string): string | null {
  for (const item of items) {
    if (item.path === path)
      return item.key
    if (item.children) {
      const found = findActiveKey(item.children, path)
      if (found)
        return found
    }
  }
  return null
}

const selectedKeys = computed(() => {
  const key = findActiveKey(menuData.value, route.path)
  return key ? [key] : []
})

function findParentKeys(items: MenuItem[], path: string, parentKey?: string): string[] {
  for (const item of items) {
    if (item.path === path && parentKey)
      return [parentKey]
    if (item.children) {
      const found = findParentKeys(item.children, path, item.key)
      if (found.length > 0)
        return found
    }
  }
  return []
}

const openKeys = ref<string[]>([])

// 平台切换时重置展开状态，路由变化时自动展开对应菜单
watch(
  [() => props.platform, () => route.path],
  ([_platform, newPath], [oldPlatform]) => {
    if (_platform !== oldPlatform) {
      openKeys.value = findParentKeys(menuData.value, newPath)
      return
    }
    const parentKeys = findParentKeys(menuData.value, newPath)
    if (parentKeys.length > 0) {
      openKeys.value = [...new Set([...openKeys.value, ...parentKeys])]
    }
  },
  { immediate: true },
)

// 路径映射（随菜单数据变化自动重建）
const pathMap = computed(() => {
  const map = new Map<string, string>()
  function build(items: MenuItem[]) {
    for (const item of items) {
      if (item.path)
        map.set(item.key, item.path)
      if (item.children)
        build(item.children)
    }
  }
  build(menuData.value)
  return map
})

const handleMenuClick: MenuProps['onClick'] = ({ key }) => {
  const path = pathMap.value.get(key as string)
  if (path)
    router.push(path)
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
    .ant-menu-item{
      padding-left: 12px !important;
    }
    .ant-menu-sub{
      .ant-menu-item{
      padding-left: 24px !important;
    }
    }
    .ant-menu-submenu-title {
      padding-left: 12px !important;
    }
  }
}
</style>
