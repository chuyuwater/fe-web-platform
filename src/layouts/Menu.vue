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
import { Menu, message, Modal } from 'ant-design-vue'
import { computed, h, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WujieVue from 'wujie-vue3'
import { getMicroRoutePrefix, joinPath } from '@/config/apps'
import { getResFromNode, RES_TYPE_EXTERNAL_PAGE } from '@/servers/client'
import { isAbsoluteHttpUrl, resolveExternalAppOpenUrl } from '@/utils/externalAppNav'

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

/** 无 icon 时用带 data-first 的 label；折叠靠 CSS 只露首字，避免造假 icon 出现「租 租户列表」 */
function renderMenuLabel(nameCn: string, useFirstCharFallback: boolean) {
  if (!useFirstCharFallback)
    return nameCn
  const ch = nameCn.trim().charAt(0)
  if (!ch)
    return nameCn
  return h('span', { 'class': 'menu-item-label-fallback', 'data-first': ch }, nameCn)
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
  /** 仅顶层无图标做首字；子级进悬浮层不加 */
  allowFirstCharFallback: boolean,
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
    const label = renderMenuLabel(nameCn, allowFirstCharFallback && !icon)
    /** 用菜单的 customId 作为 subPath，无则用 routeLink */
    const subPath = res?.customId ?? res?.routeLink ?? ''
    const key = res?.id ?? subPath ?? String(Math.random())

    const children = node.children ?? (node as any).children
    const hasChildren = Array.isArray(children) && children.length > 0

    if (hasChildren) {
      const childItems = buildMenuItemsAndPathMap(
        children,
        prefix,
        pathMap,
        externalUrlMap,
        microRouteLinkQueryMap,
        false,
      )
      if (!childItems?.length)
        return []
      return {
        key,
        label,
        children: childItems,
        ...(icon ? { icon } : {}),
      }
    }
    /** 外部页面：resType=2，或 routeLink/customId 为 http(s) 绝对地址（与顶栏外链应用行为一致，不走 wujie） */
    const openUrlRaw = (res?.routeLink ?? '').trim() || (res?.customId ?? '').trim()
    const treatAsExternal = res?.resType === RES_TYPE_EXTERNAL_PAGE
      || (openUrlRaw.length > 0 && isAbsoluteHttpUrl(openUrlRaw))
    if (treatAsExternal && openUrlRaw) {
      externalUrlMap.set(key, openUrlRaw)
      return {
        key,
        label,
        ...(icon ? { icon } : {}),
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
      label,
      ...(icon ? { icon } : {}),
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
    true,
  ) ?? []
  return { menuItems: items, pathMap, externalUrlMap, microRouteLinkQueryMap }
})

const pathMap = computed(() => menuState.value.pathMap)
const externalUrlMap = computed(() => menuState.value.externalUrlMap)
const microRouteLinkQueryMap = computed(() => menuState.value.microRouteLinkQueryMap)
const menuItems = computed(() => menuState.value.menuItems)

function findKeyByPath(path: string): string | null {
  for (const [key, p] of pathMap.value) {
    if (p === path || path.startsWith(`${p || ''}/`))
      return key
  }
  return null
}

const MENU_SELECTION_STORAGE_KEY = 'menu-selection'

const selectedMenuKey = ref(localStorage.getItem(MENU_SELECTION_STORAGE_KEY) ?? '')

function keyMatchesCurrentRoute(key: string): boolean {
  const p = pathMap.value.get(key)
  return !!(p && (p === route.path || route.path.startsWith(`${p}/`)))
}

const selectedKeys = computed(() => {
  // 优先使用“最近一次点击”的响应式 key（同一路径不同 query 的菜单项可正确切换）
  if (selectedMenuKey.value && pathMap.value.has(selectedMenuKey.value) && keyMatchesCurrentRoute(selectedMenuKey.value))
    return [selectedMenuKey.value]
  // 回退按路径匹配
  const key = findKeyByPath(route.path)
  return key ? [key] : []
})

function findParentKeysForPath(path: string, items: MenuProps['items'], ancestors: string[] = []): string[] {
  if (!items)
    return []
  for (const item of items) {
    if (item && typeof item === 'object' && 'key' in item) {
      const key = item.key as string
      const p = pathMap.value.get(key)
      if (p === path || (p && path.startsWith(`${p || ''}/`)))
        return ancestors
      const children = (item as any).children
      if (children?.length) {
        const found = findParentKeysForPath(path, children, [...ancestors, key])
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

    // 菜单结构变更时，检查保存的状态是否有效
    if (selectedMenuKey.value && !pathMap.value.has(selectedMenuKey.value))
      selectedMenuKey.value = ''
  },
  { immediate: true },
)

watch(selectedMenuKey, (key) => {
  if (key)
    localStorage.setItem(MENU_SELECTION_STORAGE_KEY, key)
  else
    localStorage.removeItem(MENU_SELECTION_STORAGE_KEY)
})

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

const RULE_DESIGN_LEAVE_CONFIRM_CONTENT
  = '请确认当前设计是否已保存，确定要离开吗？'

async function confirmRuleDesignLeave(): Promise<boolean> {
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const status = await new Promise<'allow' | 'needs-confirm' | 'timeout'>((resolve) => {
    const timeout = setTimeout(() => resolve('timeout'), 800)
    const onResponse = (id: unknown, payload: unknown) => {
      if (id !== requestId)
        return
      clearTimeout(timeout)
      WujieVue.bus.$off('ruleDesignCanLeaveResponse', onResponse)
      resolve(payload === 'needs-confirm' ? 'needs-confirm' : 'allow')
    }
    WujieVue.bus.$on('ruleDesignCanLeaveResponse', onResponse)
    WujieVue.bus.$emit('ruleDesignCanLeave', requestId)
  })

  if (status !== 'needs-confirm')
    return true

  return new Promise<boolean>((resolve) => {
    Modal.confirm({
      title: '提示',
      content: RULE_DESIGN_LEAVE_CONFIRM_CONTENT,
      okText: '确定',
      cancelText: '取消',
      centered: true,
      onOk: () => new Promise<void>((modalResolve) => {
        WujieVue.bus.$emit('ruleDesignFinalizeLeave')
        window.setTimeout(() => {
          modalResolve()
          resolve(true)
        }, 80)
      }),
      onCancel: () => {
        WujieVue.bus.$emit('ruleDesignCancelLeave')
        resolve(false)
      },
    })
  })
}

const handleMenuClick: MenuProps['onClick'] = async ({ key }) => {
  const ext = externalUrlMap.value.get(key as string)
  if (ext) {
    void openExternalMenuLink(ext)
    return
  }
  const path = pathMap.value.get(key as string)
  if (!path)
    return
  const allowed = await confirmRuleDesignLeave()
  if (!allowed)
    return
  // 保存选中状态（响应式 + localStorage）
  selectedMenuKey.value = key as string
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

    /* 折叠宽与侧栏 50px 对齐，悬浮窗/ tooltip 才会贴着侧栏（ant 默认按 80px 算位置） */
    :deep(.ant-menu-inline-collapsed) {
      width: 100% !important;
    }

    /* 仅菜单风格无 icon：折叠只显示首字加粗 */
    :deep(.menu-item-label-fallback) {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 16px;
      height: 16px;
      overflow: hidden;
      font-size: 0;
      line-height: 1;
      vertical-align: middle;

      &::before {
        content: attr(data-first);
        font-size: 15px;
        font-weight: 600;
        line-height: 1;
        color: inherit;
      }
    }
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
    /*
     * 一级有 icon，二/三级无 icon。
     * 缩进 = 一级文字起点 + n * 级距，保证二相对一、三相对二边距一致，且整体不偏右。
     */
    --menu-pad: 12px;
    --menu-icon-slot: 18px; /* 一级 icon 区域，用于对齐一级文字起点 */
    --menu-step: 10px; /* 每一级相对上一级文字的缩进 */

    border-inline-end: none !important;

    .menu-item-icon-img {
      width: 14px;
      height: 14px;
      object-fit: contain;
    }

    .ant-menu-item,
    .ant-menu-submenu-title {
      padding-left: var(--menu-pad) !important;
    }

    /* 二级：一级文字起点 + 1 级距 → 约 40px */
    .ant-menu-sub > .ant-menu-item,
    .ant-menu-sub > .ant-menu-submenu > .ant-menu-submenu-title {
      padding-left: calc(var(--menu-pad) + var(--menu-icon-slot) + var(--menu-step)) !important;
    }

    /* 三级：一级文字起点 + 2 级距 → 约 50px */
    .ant-menu-sub .ant-menu-sub > .ant-menu-item,
    .ant-menu-sub .ant-menu-sub > .ant-menu-submenu > .ant-menu-submenu-title {
      padding-left: calc(var(--menu-pad) + var(--menu-icon-slot) + var(--menu-step) * 2) !important;
    }
  }
}
</style>
