<script setup lang="ts">
import { Spin } from 'ant-design-vue'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import WujieVue from 'wujie-vue3'
import { getAppByName } from '../config/apps'
import { getToken, getUserInfo } from '../utils/storage'

const route = useRoute()
const error = ref<string | null>(null)
const loadingRef = ref<HTMLElement | null>(null)
// 获取当前微应用配置
const appConfig = computed(() => {
  const appName = route.meta.appName as string
  return getAppByName(appName)
})

// 微应用实际访问的 URL (保持子应用内部路由)；本地开发时可用 VITE_MICRO_APP_BASE 指向子应用端口
const appUrl = computed(() => {
  if (!appConfig.value)
    return ''
  const subPath = route.params.path
  const pathStr = Array.isArray(subPath) ? subPath.join('/') : (subPath || '')
  const baseUrl = appConfig.value.url.endsWith('/') ? appConfig.value.url.slice(0, -1) : appConfig.value.url
  let url = pathStr ? `${baseUrl}/${pathStr}` : appConfig.value.url
  const devBase = import.meta.env.VITE_MICRO_APP_BASE
  if (devBase && url.startsWith('/')) {
    // 本地子应用 dev 时 base 为 '/'，没有 /portal-basic-platform 前缀，需去掉该前缀否则子应用路由匹配不到
    let pathForDev = url
    if (pathForDev.startsWith('/portal-basic-platform'))
      pathForDev = pathForDev.replace(/^\/portal-basic-platform/, '') || '/'
    url = devBase.replace(/\/$/, '') + pathForDev
  }
  return url
})

// 传递给子应用的 props
const appProps = computed(() => ({
  ...appConfig.value?.props,
  // 传递用户信息和 token 给子应用
  userInfo: getUserInfo(),
  token: getToken(),
}))

// 生命周期事件
function handleBeforeLoad() {
  error.value = null
  console.log(`[wujie] ${appConfig.value?.name} 开始加载`)
}

function handleBeforeMount() {
  console.log(`[wujie] ${appConfig.value?.name} 即将挂载`)
}

function handleAfterMount() {
  console.log(`[wujie] ${appConfig.value?.name} 挂载完成`)
}

function handleBeforeUnmount() {
  console.log(`[wujie] ${appConfig.value?.name} 即将卸载`)
}

function handleAfterUnmount() {
  console.log(`[wujie] ${appConfig.value?.name} 卸载完成`)
}

function handleLoadError(e: Error) {
  error.value = `加载失败: ${e.message}`
  console.error(`[wujie] ${appConfig.value?.name} 加载失败`, e)
}

// 子应用激活时触发（alive 模式专用，兼容子应用可能使用保活）
function handleActivated() {
  console.log(`[wujie] ${appConfig.value?.name} 已激活`)
}

// 子应用失活时触发（alive 模式专用）
function handleDeactivated() {
  console.log(`[wujie] ${appConfig.value?.name} 已失活`)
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
          请检查子应用是否已启动：<code>{{ appConfig?.url }}</code>
        </p>
        <button class="retry-btn" @click="error = null">
          重新加载
        </button>
      </div>
    </div>

    <!-- 微应用容器 - 重建模式，开启路由同步，使用 wujie 内置 loading -->
    <WujieVue
      v-if="appConfig"
      :sync="true"
      :name="appConfig.name"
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
