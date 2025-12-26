<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import WujieVue from 'wujie-vue3'
import { getAppByName } from '../config/apps'

const route = useRoute()
const loading = ref(true)
const error = ref<string | null>(null)

// 获取当前微应用配置
const appConfig = computed(() => {
  const appName = route.meta.appName as string
  return getAppByName(appName)
})

// 微应用实际访问的 URL (保持子应用内部路由)
const appUrl = computed(() => {
  if (!appConfig.value)
    return ''
  const subPath = route.params.path
  const pathStr = Array.isArray(subPath) ? subPath.join('/') : (subPath || '')
  return pathStr ? `${appConfig.value.url}${pathStr}` : appConfig.value.url
})

// 传递给子应用的 props
const appProps = computed(() => ({
  ...appConfig.value?.props,
  // 可以传递主应用的数据给子应用
  mainAppData: {
    theme: 'dark',
    user: { name: '管理员' },
  },
}))

// 隐藏加载状态的通用方法
function hideLoading() {
  loading.value = false
}

// 生命周期事件
function handleBeforeLoad() {
  loading.value = true
  error.value = null
  console.log(`[wujie] ${appConfig.value?.name} 开始加载`)
}

function handleBeforeMount() {
  console.log(`[wujie] ${appConfig.value?.name} 即将挂载`)
  // alive 模式下，子应用已缓存时会触发 beforeMount 但不触发 afterMount
  // 所以在这里也隐藏加载状态
  hideLoading()
}

function handleAfterMount() {
  hideLoading()
  console.log(`[wujie] ${appConfig.value?.name} 挂载完成`)
}

function handleBeforeUnmount() {
  console.log(`[wujie] ${appConfig.value?.name} 即将卸载`)
}

function handleAfterUnmount() {
  console.log(`[wujie] ${appConfig.value?.name} 卸载完成`)
}

// 子应用激活时触发（alive 模式专用）
function handleActivated() {
  hideLoading()
  console.log(`[wujie] ${appConfig.value?.name} 已激活`)
}

// 子应用失活时触发（alive 模式专用）
function handleDeactivated() {
  console.log(`[wujie] ${appConfig.value?.name} 已失活`)
}

function handleLoadError(e: Error) {
  loading.value = false
  error.value = `加载失败: ${e.message}`
  console.error(`[wujie] ${appConfig.value?.name} 加载失败`, e)
}

// 监听路由变化
watch(
  () => route.meta.appName,
  () => {
    loading.value = true
    error.value = null
  },
)
</script>

<template>
  <div class="micro-app-container">
    <!-- 加载状态 -->
    <div v-if="loading" class="loading-overlay">
      <div class="loading-spinner">
        <div class="spinner" />
        <p>正在加载 {{ appConfig?.title }}...</p>
      </div>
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
        <button class="retry-btn" @click="loading = true; error = null">
          重新加载
        </button>
      </div>
    </div>

    <!-- 微应用容器 -->
    <WujieVue
      v-if="appConfig"
      :sync="true"
      :name="appConfig.name"
      :url="appUrl"
      :exec="appConfig.exec === 'umd'"
      :alive="appConfig.exec === 'alive'"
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

/* 加载状态样式 */
.loading-overlay {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--content-bg);
  z-index: 10;
}

.loading-spinner {
  text-align: center;
}

.spinner {
  width: 48px;
  height: 48px;
  border: 4px solid var(--border-color);
  border-top-color: var(--accent-color);
  border-radius: 50%;
  animation: spin 1s linear infinite;
  margin: 0 auto 16px;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.loading-spinner p {
  color: var(--text-secondary);
  font-size: 1rem;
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
