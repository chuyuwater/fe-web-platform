<script setup lang="ts">
import type { Ref } from 'vue'
import type { ResTreeDTO, TreeNode } from '@/servers/client'
import { Spin } from 'ant-design-vue'
import { computed, inject, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import WujieVue from 'wujie-vue3'
import { getResFromNode, resourceShellSubPath } from '@/servers/client'
import { getMicroAppUrl } from '../config/apps'
import { getToken, getUserInfo } from '../utils/storage'

const route = useRoute()
const error = ref<string | null>(null)
/** 子应用是否正在加载（用于显示 loading） */
const subAppLoading = ref(false)
const loadingRef = ref<HTMLElement | null>(null)

/** 当前应用菜单树（由 MainLayout provide），用于按 customId 取接口返回的 routeLink，并传给子应用做 Tab 权限过滤 */
const appMenuTree = inject<Ref<TreeNode<ResTreeDTO>[]>>('appMenuTree', ref([]))

const appId = computed(() => {
  const id = route.params.appId
  return typeof id === 'string' ? id : (Array.isArray(id) ? id[0] : '')
})

/** 当前路由的 subPath（与 resourceShellSubPath 一致：优先来自 routeLink 段，否则 customId） */
const subPath = computed(() => {
  const p = route.params.path
  return Array.isArray(p) ? p.filter(Boolean).join('/') : (p || '')
})

function normalizeShellSubCompare(s: string): string {
  return s.trim().replace(/^\/+/g, '').replace(/\/+$/g, '')
}

/** 壳 path 与菜单节点 resourceShellSubPath 一致时，取该节点 routeLink（或回退拼接） */
function findWujieUrlByShellSubPath(
  nodes: TreeNode<ResTreeDTO>[],
  shellSub: string,
  fallbackAppId: string,
): string | null {
  const t = normalizeShellSubCompare(shellSub)
  if (!t)
    return null

  function dfs(list: TreeNode<ResTreeDTO>[]): string | null {
    for (const node of list) {
      const res = getResFromNode(node)
      if (!res || res.hidden === 1)
        continue
      const seg = resourceShellSubPath(res)
      if (seg && seg === t) {
        const link = res.routeLink?.trim()
        if (link)
          return link
        return getMicroAppUrl(res.appId || fallbackAppId, res.customId ?? shellSub)
      }
      const children = node.children ?? (node as any).children
      if (Array.isArray(children) && children.length > 0) {
        const found = dfs(children)
        if (found)
          return found
      }
    }
    return null
  }
  return dfs(nodes)
}

/** 从菜单树中根据 customId 查找接口返回的 routeLink（兼容壳上仍用 customId 段） */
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

/** 微应用加载地址：壳段与 resourceShellSubPath 匹配优先；否则按 customId 查 routeLink；最后 /{appId}/{subPath} */
const appUrl = computed(() => {
  const id = appId.value ?? ''
  const sp = subPath.value ?? ''
  const byShell = findWujieUrlByShellSubPath(appMenuTree?.value ?? [], sp, id)
  if (byShell)
    return byShell
  const byCustom = findRouteLinkByCustomId(appMenuTree?.value ?? [], sp)
  if (byCustom)
    return byCustom
  return getMicroAppUrl(id, sp)
})

/** 子应用实例名（wujie 保活用，需唯一） */
const wujieName = computed(() => `micro-${appId.value}-${subPath.value || 'index'}`)

// 传递给子应用的 props
const appProps = computed(() => ({
  userInfo: getUserInfo(),
  token: getToken(),
}))

// 有 appUrl 时先显示 loading，避免从挂载到 beforeLoad 的短暂空白
watch(appUrl, (url) => {
  if (url)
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
    <!-- 子应用加载中时显示 loading -->
    <div v-show="subAppLoading && !error" ref="loadingRef" class="loading-overlay">
      <Spin size="large" tip="子应用加载中..." />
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

    <!-- 微应用容器 - 使用接口返回的 routeLink 作为加载地址 -->
    <WujieVue
      v-if="appUrl"
      :sync="true"
      :name="wujieName"
      :url="appUrl"
      :loading="loadingRef"
      :props="appProps"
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
