<script setup lang="ts">
import { Spin } from 'ant-design-vue'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import WujieVue from 'wujie-vue3'
import { appIdToBaseUrl, getMicroAppUrl } from '../config/apps'
import { getToken, getUserInfo } from '../utils/storage'

const route = useRoute()
const error = ref<string | null>(null)
const loadingRef = ref<HTMLElement | null>(null)

const appId = computed(() => {
  const id = route.params.appId
  return typeof id === 'string' ? id : (Array.isArray(id) ? id[0] : '')
})

const subPath = computed(() => {
  const p = route.params.path
  return Array.isArray(p) ? p.filter(Boolean).join('/') : (p || '')
})

/** 当前微应用在 wujie 下的加载地址（由 appId + 菜单 path 映射） */
const appUrl = computed(() => {
  const id = appId.value
  const path = subPath.value
  if (!id)
    return ''
  if (path)
    return getMicroAppUrl(id, path)
  const base = appIdToBaseUrl[id]
  return base ? (base.endsWith('/') ? base.slice(0, -1) : base) : ''
})

/** 子应用实例名（wujie 保活用，需唯一） */
const wujieName = computed(() => `micro-${appId.value}-${subPath.value || 'index'}`)

// 传递给子应用的 props
const appProps = computed(() => ({
  userInfo: getUserInfo(),
  token: getToken(),
}))

// 生命周期事件
function handleBeforeLoad() {
  error.value = null
  console.log(`[wujie] ${wujieName.value} 开始加载`)
}

function handleBeforeMount() {
  console.log(`[wujie] ${wujieName.value} 即将挂载`)
}

function handleAfterMount() {
  console.log(`[wujie] ${wujieName.value} 挂载完成`)
}

function handleBeforeUnmount() {
  console.log(`[wujie] ${wujieName.value} 即将卸载`)
}

function handleAfterUnmount() {
  console.log(`[wujie] ${wujieName.value} 卸载完成`)
}

function handleLoadError(e: Error) {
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
    <!-- Loading 元素 - 传递给 wujie，由 wujie 控制显示/隐藏 -->
    <div ref="loadingRef" class="loading-overlay">
      <Spin size="large" />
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

    <!-- 微应用容器 - 由 appId + path 解析的 url 加载子应用 -->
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
