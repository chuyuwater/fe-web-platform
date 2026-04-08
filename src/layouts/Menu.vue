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
import { Menu, message } from 'ant-design-vue'
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMicroRoutePrefix, joinPath } from '@/config/apps'
import { getResFromNode, RES_TYPE_EXTERNAL_PAGE } from '@/servers/client'
import { resolveExternalAppOpenUrl } from '@/utils/externalAppNav'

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

/** 判断 icon 是否为 URL（接口可能返回图标地址） */
function isIconUrl(icon: string | undefined): boolean {
  if (!icon || typeof icon !== 'string')
    return false
  return icon.startsWith('http://') || icon.startsWith('https://') || icon.startsWith('/')
}

/** 根据接口 /api/portal/v1/client/res 返回的 icon 字段渲染图标：支持图标名（映射到组件）或图标 URL */
function renderMenuIcon(iconValue: string | undefined) {
  if (!iconValue)
    return undefined
  if (isIconUrl(iconValue)) {
    return h('img', { src: iconValue, class: 'menu-item-icon-img', alt: '' })
  }
  const Component = iconComponents[iconValue]
  if (!Component)
    return undefined
  return h(Component)
}

function isHiddenMenu(hidden: number | undefined): boolean {
  return hidden === 1
}

/** 从后端菜单树转换为 ant-design-vue Menu items，并收集 key -> path / 外部打开地址 / 需带给 MicroApp 的 routeLink（query） */
function buildMenuItemsAndPathMap(
  nodes: TreeNode<ResTreeDTO>[],
  prefix: string,
  pathMap: Map<string, string>,
  externalUrlMap: Map<string, string>,
  microRouteLinkQueryMap: Map<string, string>,
): MenuProps['items'] {
  if (!nodes?.length)
    return []

  return nodes.flatMap((node) => {
    const res = getResFromNode(node)
    if (isHiddenMenu(res?.hidden))
      return []

    const nameCn = res?.nameCn ?? ''
    /** 图标来自接口 /api/portal/v1/client/res 的 res.icon 字段 */
    const icon = renderMenuIcon(res?.icon)
    /** 用菜单的 customId 作为 subPath，无则用 routeLink */
    const subPath = res?.customId ?? res?.routeLink ?? ''
    const key = res?.id ?? subPath ?? String(Math.random())

    const children = node.children ?? (node as any).children
    const hasChildren = Array.isArray(children) && children.length > 0

    if (hasChildren) {
      const childItems = buildMenuItemsAndPathMap(children, prefix, pathMap, externalUrlMap, microRouteLinkQueryMap)
      if (!childItems?.length)
        return []
      return {
        key,
        icon,
        label: nameCn,
        children: childItems,
      }
    }

    /** resType=2 外部页面：新窗口打开，不走壳内 /micro 路由 */
    if (res?.resType === RES_TYPE_EXTERNAL_PAGE) {
      const openUrl = (res.routeLink ?? '').trim() || (res.customId ?? '').trim()
      if (openUrl)
        externalUrlMap.set(key, openUrl)
      return {
        key,
        icon,
        label: nameCn,
      }
    }

    if (subPath) {
      pathMap.set(key, joinPath(prefix, subPath))
    }
    const routeLinkTrim = (res?.routeLink ?? '').trim()
    if (routeLinkTrim)
      microRouteLinkQueryMap.set(key, routeLinkTrim)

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
  const externalUrlMap = new Map<string, string>()
  const microRouteLinkQueryMap = new Map<string, string>()
  const items = buildMenuItemsAndPathMap(
    props.menuTree,
    routePrefix.value,
    pathMap,
    externalUrlMap,
    microRouteLinkQueryMap,
  ) ?? []
  return { menuItems: items, pathMap, externalUrlMap, microRouteLinkQueryMap }
})

const pathMap = computed(() => menuState.value.pathMap)
const externalUrlMap = computed(() => menuState.value.externalUrlMap)
const microRouteLinkQueryMap = computed(() => menuState.value.microRouteLinkQueryMap)
const menuItems = computed(() => menuState.value.menuItems)

/** 从 query 取出 routeLink 字符串（微应用子路径） */
function normalizeRouteLinkQuery(raw: unknown): string {
  const s = Array.isArray(raw) ? raw[0] : raw
  if (typeof s !== 'string' || !s.trim())
    return ''
  try {
    return decodeURIComponent(s.trim())
  }
  catch {
    return s.trim()
  }
}

/** 与接口 routeLink 比对时做轻量规范化，避免仅差尾斜杠导致对不上 */
function normalizeRouteLinkForCompare(s: string): string {
  return s.trim().replace(/\/+$/, '') || '/'
}

/**
 * 用壳路径匹配菜单 key：必须取「最长」匹配前缀，否则短路径（如 /micro/portal/foo）会先命中，
 * 把 /micro/portal/foo/bar 误选成第一项。
 */
function findKeyByPathLongest(path: string): string | null {
  let bestKey: string | null = null
  let bestLen = -1
  for (const [key, p] of pathMap.value) {
    if (!p)
      continue
    if (p === path || path.startsWith(`${p}/`)) {
      if (p.length > bestLen) {
        bestLen = p.length
        bestKey = key
      }
    }
  }
  return bestKey
}

/** 按 route.query.routeLink 与侧栏收集的 microRouteLink 精确对应（子菜单加载完成后才有条目） */
function findKeyByRouteLinkQuery(wantRaw: string): string | null {
  const want = normalizeRouteLinkForCompare(wantRaw)
  if (!want || want === '/')
    return null
  for (const [key, rl] of microRouteLinkQueryMap.value) {
    const t = normalizeRouteLinkForCompare(rl ?? '')
    if (t === want)
      return key
  }
  return null
}

/**
 * 当前应对应高亮的侧栏 key：优先 routeLink（与 MicroApp query 一致），再用壳路径最长前缀匹配。
 * 若 URL 带 routeLink 但侧栏尚未拉取完（pathMap 为空），不选中任何项，避免误命中第一项。
 */
function resolveMenuSelectedKey(): string | null {
  const rlQuery = normalizeRouteLinkQuery(route.query.routeLink)
  if (rlQuery) {
    const byRl = findKeyByRouteLinkQuery(rlQuery)
    if (byRl)
      return byRl
    if (pathMap.value.size === 0)
      return null
    return findKeyByPathLongest(route.path)
  }
  return findKeyByPathLongest(route.path)
}

const selectedKeys = computed(() => {
  const key = resolveMenuSelectedKey()
  return key ? [key] : []
})

/** 展开包含目标 key 的各级父菜单 */
function findAncestorOpenKeysForKey(targetKey: string, items: MenuProps['items']): string[] {
  function walk(nodes: MenuProps['items'], stack: string[]): string[] | null {
    if (!nodes?.length)
      return null
    for (const item of nodes) {
      if (!item || typeof item !== 'object' || !('key' in item))
        continue
      const k = item.key as string
      const children = (item as any).children as MenuProps['items']
      if (k === targetKey)
        return stack
      if (children?.length) {
        const sub = walk(children, [...stack, k])
        if (sub)
          return sub
      }
    }
    return null
  }
  return walk(items, []) ?? []
}

const openKeys = ref<string[]>([])

watch(
  [() => props.appId, () => props.menuTree, () => route.path, () => route.query.routeLink],
  () => {
    const sel = resolveMenuSelectedKey()
    if (!sel) {
      return
    }
    const keys = findAncestorOpenKeysForKey(sel, menuItems.value)
    if (keys.length > 0)
      openKeys.value = [...new Set([...openKeys.value, ...keys])]
  },
  { immediate: true },
)

async function openExternalMenuLink(raw: string) {
  const hide = message.loading('正在打开…', 0)
  try {
    const url = await resolveExternalAppOpenUrl(raw.trim())
    window.open(url, '_blank', 'noopener,noreferrer')
  }
  catch (e: unknown) {
    message.error(e instanceof Error ? e.message : '打开链接失败')
  }
  finally {
    hide()
  }
}

const handleMenuClick: MenuProps['onClick'] = ({ key }) => {
  const ext = externalUrlMap.value.get(key as string)
  if (ext) {
    void openExternalMenuLink(ext)
    return
  }
  const path = pathMap.value.get(key as string)
  if (!path)
    return
  const routeLinkParam = microRouteLinkQueryMap.value.get(key as string)
  router.push({
    path,
    query: routeLinkParam ? { routeLink: routeLinkParam } : {},
  })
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
      color: var(--primary-color);
    }
  }

  :deep(.ant-menu) {
    border-inline-end: none !important;
    .menu-item-icon-img {
      width: 14px;
      height: 14px;
      object-fit: contain;
    }
    .ant-menu-item{
      padding-left: 12px !important;
    }
    /* 二级子菜单：在原有缩进基础上再缩进约两个字符宽度，层级更清晰 */
    .ant-menu-sub {
      .ant-menu-item {
        padding-left: calc(24px + 2ch) !important;
      }
    }
    .ant-menu-submenu-title {
      padding-left: 12px !important;
    }
  }
}
</style>
