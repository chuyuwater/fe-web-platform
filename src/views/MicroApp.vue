<script setup lang="ts">
import type { Ref } from 'vue'
import type { ResTreeDTO, TreeNode } from '@/servers/client'
import { Spin } from 'ant-design-vue'
import { computed, inject, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import WujieVue from 'wujie-vue3'
import { getResFromNode } from '@/servers/client'
import { getMicroAppUrl, isLegacySsrApp } from '../config/apps'
import { clearVisualHeaders, setVisualHeaders } from '../utils/jimuHeaders'
import { getToken, getUserInfo } from '../utils/storage'

const route = useRoute()
const error = ref<string | null>(null)
/** 子应用是否正在加载（用于显示 loading） */
const subAppLoading = ref(false)
const loadingRef = ref<HTMLElement | null>(null)

/** 当前应用菜单树（由 MainLayout provide），用于按 customId 取接口返回的 routeLink，并传给子应用做 Tab 权限过滤 */
const appMenuTree = inject<Ref<TreeNode<ResTreeDTO>[]>>('appMenuTree', ref([]))
/** 侧栏菜单接口请求中：须等树加载后再用 customId 匹配 routeLink，否则有子菜单时树未就绪会误用拼接 URL */
const loadingMenu = inject<Ref<boolean>>('loadingMenu', ref(false))

const appId = computed(() => {
  const id = route.params.appId
  return typeof id === 'string' ? id : (Array.isArray(id) ? (id[0] ?? '') : '')
})

/** 当前路由的 subPath（菜单 customId） */
const subPath = computed(() => {
  const p = route.params.path
  return Array.isArray(p) ? p.filter(Boolean).join('/') : (p || '')
})

/** 从菜单树中根据 customId 查找接口返回的 routeLink */
function findRouteLinkByCustomId(nodes: TreeNode<ResTreeDTO>[], customId: string): string | null {
  for (const node of nodes) {
    const res = getResFromNode(node)
    if (res?.customId === customId && res?.routeLink)
      return res.routeLink
    const children = node.children ?? (node as any).children
    if (Array.isArray(children) && children.length > 0) {
      const found = findRouteLinkByCustomId(children, customId)
      if (found)
        return found
    }
  }
  return null
}

function hasRouteLinkQuery(): boolean {
  const q = route.query?.routeLink
  return typeof q === 'string' && !!q.trim()
}

function withMicroAppBase(routeLink: string): string {
  const base = import.meta.env.VITE_MICRO_APP_BASE?.trim()
  if (!base)
    return routeLink
  return `${base.replace(/\/+$/, '')}/${routeLink.replace(/^\/+/, '')}`
}

/** 菜单仍在拉取且无 query routeLink 时，暂不解析 URL，避免子菜单未返回时用拼接地址抢先加载 */
const menuLoadingBlocksUrl = computed(() => {
  if (hasRouteLinkQuery())
    return false
  if (!loadingMenu.value)
    return false
  return !!(appId.value && (subPath.value ?? '').length > 0)
})

/** 微应用加载地址：优先使用接口返回的 routeLink，无则回退为 /{appId}/{customId} */
const appUrl = computed(() => {
  const id = appId.value ?? ''
  const customId = subPath.value ?? ''
  const qRouteLink = route.query?.routeLink
  let url = ''
  if (typeof qRouteLink === 'string' && qRouteLink.trim()) {
    // SSR 子应用（如积木报表）走主应用代理，不拼接 VITE_MICRO_APP_BASE
    const raw = qRouteLink.trim()
    const src = isLegacySsrApp(id) ? `${window.location.origin}${raw}` : raw
    try {
      url = decodeURIComponent(src)
    }
    catch {
      url = src
    }
  }
  else if (menuLoadingBlocksUrl.value) {
    return ''
  }
  else {
    const routeLink = findRouteLinkByCustomId(appMenuTree?.value ?? [], customId)
    url = routeLink
      ? (isLegacySsrApp(id) ? `${window.location.origin}${routeLink}` : withMicroAppBase(routeLink))
      : getMicroAppUrl(id, customId)
  }
  // 网关支持从 URL 参数 ?token=xxx 读取 token 进行认证
  if (url && isLegacySsrApp(id)) {
    const token = getToken()
    if (token) {
      const separator = url.includes('?') ? '&' : '?'
      url = `${url}${separator}token=${encodeURIComponent(token)}`
      const orgId = getUserInfo()?.orgId
      if (orgId)
        url = `${url}&orgId=${encodeURIComponent(orgId)}`
    }
  }
  return url
})

/** 子应用实例名（wujie 保活用，需唯一） */
const wujieName = computed(() => `micro-${appId.value}-${subPath.value || 'index'}`)

// 传递给子应用的 props
const appProps = computed(() => {
  const token = getToken()
  return {
    userInfo: getUserInfo(),
    token,
  }
})

watch(appId, (id) => {
  if (id && (id.startsWith('visual'))) {
    const token = getToken()
    const userInfo = getUserInfo()
    setVisualHeaders(token, userInfo?.orgId, id)
    // 写 Cookie 供代理层读取，为所有请求注入鉴权 Header（包括静态资源）
    if (token) {
      document.cookie = `ssr_token=${encodeURIComponent(token)}; path=/api`
      document.cookie = `ssr_app_id=${encodeURIComponent(id)}; path=/api`
      document.cookie = `ssr_org_id=${encodeURIComponent(userInfo?.orgId || '')}; path=/api`
    }
    return
  }
  clearVisualHeaders()
  document.cookie = 'ssr_token=; path=/api; max-age=0'
  document.cookie = 'ssr_app_id=; path=/api; max-age=0'
  document.cookie = 'ssr_org_id=; path=/api; max-age=0'
}, { immediate: true })

onUnmounted(() => {
  clearVisualHeaders()
  document.cookie = 'ssr_token=; path=/api; max-age=0'
  document.cookie = 'ssr_app_id=; path=/api; max-age=0'
  document.cookie = 'ssr_org_id=; path=/api; max-age=0'
})

// 有 appUrl 时先显示 loading，避免从挂载到 beforeLoad 的短暂空白
watch(appUrl, (url) => {
  if (url)
    subAppLoading.value = true
}, { immediate: true })

watch(menuLoadingBlocksUrl, (block) => {
  if (block)
    subAppLoading.value = true
}, { immediate: true })

// 生命周期事件
function handleBeforeLoad() {
  error.value = null
  subAppLoading.value = true
  console.log(`[wujie] ${wujieName.value} 开始加载`)
}

function handleBeforeMount() {
  console.log(`[wujie] ${wujieName.value} 即将挂载`)
}

function handleAfterMount() {
  subAppLoading.value = false
  console.log(`[wujie] ${wujieName.value} 挂载完成`)
}

function handleBeforeUnmount() {
  console.log(`[wujie] ${wujieName.value} 即将卸载`)
}

function handleAfterUnmount() {
  console.log(`[wujie] ${wujieName.value} 卸载完成`)
}

function handleLoadError(e: Error) {
  subAppLoading.value = false
  error.value = `加载失败: ${e.message}`
  console.error(`[wujie] ${wujieName.value} 加载失败`, e)
}

function handleActivated() {
  console.log(`[wujie] ${wujieName.value} 已激活`)
}

function handleDeactivated() {
  console.log(`[wujie] ${wujieName.value} 已失活`)
}
</script>

<template>
  <div class="micro-app-container">
    <!-- 侧栏菜单拉取中 / 子应用加载中 -->
    <div v-show="(menuLoadingBlocksUrl || subAppLoading) && !error" ref="loadingRef" class="loading-overlay">
      <Spin size="large" :tip="menuLoadingBlocksUrl ? '菜单加载中...' : '子应用加载中...'" />
    </div>

    <!-- 错误状态 -->
    <div v-if="error" class="error-overlay">
      <div class="error-content">
        <div class="error-icon">
          ⚠️
        </div>
        <h3>应用加载失败</h3>
        <p>{{ error }}</p>
        <p class="error-hint">
          请检查子应用是否已启动：<code>{{ appUrl }}</code>
        </p>
        <button class="retry-btn" @click="error = null">
          重新加载
        </button>
      </div>
    </div>

    <!-- SSR 前后端一体应用（如积木报表）：原生 iframe，不经过 wujie 沙箱 -->
    <iframe
      v-if="appUrl && isLegacySsrApp(appId)"
      :src="appUrl"
      class="wujie-container"
      @load="subAppLoading = false"
    />
    <!-- 其他微应用：wujie 沙箱加载 -->
    <WujieVue
      v-else-if="appUrl"
      :sync="true"
      :name="wujieName"
      :url="appUrl"
      :alive="false"
      :loading="loadingRef"
      :props="appProps"
      :attrs="{ allow: 'clipboard-write' }"
      :before-load="handleBeforeLoad"
      :before-mount="handleBeforeMount"
      :after-mount="handleAfterMount"
      :before-unmount="handleBeforeUnmount"
      :after-unmount="handleAfterUnmount"
      :activated="handleActivated"
      :deactivated="handleDeactivated"
      :load-error="handleLoadError"
      class="wujie-container"
    />
  </div>
</template>

<style scoped>
.micro-app-container {
  height: 100%;
  width: 100%;
  position: relative;
}

.wujie-container {
  width: 100%;
  height: 100%;
}

/* 加载状态样式 - wujie 会控制 display */
.loading-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.8);
  z-index: 10;
}

/* 错误状态样式 */
.error-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--content-bg);
  z-index: 10;
}

.error-content {
  text-align: center;
  padding: 40px;
  background: var(--card-bg);
  border-radius: 16px;
  box-shadow: var(--card-shadow);
  max-width: 500px;
}

.error-icon {
  font-size: 4rem;
  margin-bottom: 16px;
}

.error-content h3 {
  font-size: 1.5rem;
  color: var(--text-primary);
  margin: 0 0 8px;
}

.error-content p {
  color: var(--text-secondary);
  margin: 0 0 16px;
}

.error-hint {
  font-size: 0.9rem;
  color: var(--text-tertiary);
}

.error-hint code {
  background: var(--code-bg);
  padding: 2px 8px;
  border-radius: 4px;
  font-family: 'Fira Code', monospace;
}

.retry-btn {
  margin-top: 16px;
  padding: 12px 32px;
  background: var(--accent-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.retry-btn:hover {
  background: var(--accent-color-hover);
  transform: translateY(-2px);
}
</style>
