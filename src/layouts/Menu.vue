<script setup lang="ts">
import type { MenuProps } from 'ant-design-vue'
import type { ResTreeDTO, TreeNode } from '@/servers/client'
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
import { getMicroRoutePrefix } from '@/config/apps'

const props = withDefaults(
  defineProps<{
    appId?: string
    menuTree?: TreeNode<ResTreeDTO>[]
  }>(),
  {
    appId: '',
    menuTree: () => [],
  },
)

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

function getRes(node: TreeNode<ResTreeDTO>): { nameCn: string, icon?: string, routeLink?: string, customId?: string, id?: string } | undefined {
  const d = node.data ?? (node as any).data
  const res = d?.res ?? (node as any).res
  return res
}

/** 从后端菜单树转换为 ant-design-vue Menu items，并收集 key -> path 映射 */
function buildMenuItemsAndPathMap(
  nodes: TreeNode<ResTreeDTO>[],
  prefix: string,
  pathMap: Map<string, string>,
): MenuProps['items'] {
  if (!nodes?.length)
    return []

  return nodes.map((node) => {
    const res = getRes(node)
    const nameCn = res?.nameCn ?? ''
    const iconName = (res?.icon ?? 'setting') as string
    const icon = h(iconComponents[iconName] || SettingOutlined)
    const routeLink = res?.routeLink ?? res?.customId ?? ''
    const key = res?.id ?? routeLink ?? String(Math.random())

    const children = node.children ?? (node as any).children
    const hasChildren = Array.isArray(children) && children.length > 0

    if (hasChildren) {
      const childItems = buildMenuItemsAndPathMap(children, prefix, pathMap)
      return {
        key,
        icon,
        label: nameCn,
        children: childItems,
      }
    }

    if (routeLink) {
      const fullPath = (routeLink.startsWith('/') ? `${prefix}${routeLink}` : `${prefix}/${routeLink}`).replace(/\/+/g, '/')
      pathMap.set(key, fullPath)
    }

    return {
      key,
      icon,
      label: nameCn,
    }
  })
}

const routePrefix = computed(() => getMicroRoutePrefix(props.appId))

const menuState = computed(() => {
  const pathMap = new Map<string, string>()
  const items = buildMenuItemsAndPathMap(props.menuTree, routePrefix.value, pathMap) ?? []
  return { menuItems: items, pathMap }
})

const pathMap = computed(() => menuState.value.pathMap)
const menuItems = computed(() => menuState.value.menuItems)

function findKeyByPath(path: string): string | null {
  for (const [key, p] of pathMap.value) {
    if (p === path || path.startsWith(`${p || ''}/`))
      return key
  }
  return null
}

const selectedKeys = computed(() => {
  const key = findKeyByPath(route.path)
  return key ? [key] : []
})

function findParentKeysForPath(path: string, items: MenuProps['items'], parentKey?: string): string[] {
  if (!items)
    return []
  for (const item of items) {
    if (item && typeof item === 'object' && 'key' in item) {
      const key = item.key as string
      const p = pathMap.value.get(key)
      if (p === path || (p && path.startsWith(`${p || ''}/`)))
        return parentKey ? [parentKey] : []
      const children = (item as any).children
      if (children?.length) {
        const found = findParentKeysForPath(path, children, key)
        if (found.length > 0)
          return found
      }
    }
  }
  return []
}

const openKeys = ref<string[]>([])

watch(
  [() => props.appId, () => props.menuTree, () => route.path],
  () => {
    const keys = findParentKeysForPath(route.path, menuItems.value)
    if (keys.length > 0)
      openKeys.value = [...new Set([...openKeys.value, ...keys])]
  },
  { immediate: true },
)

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
