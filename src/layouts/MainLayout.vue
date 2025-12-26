<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMenuApps } from '../config/apps'

const router = useRouter()
const route = useRoute()

const isCollapsed = ref(false)
const menuApps = getMenuApps()

// 当前激活的菜单项
const activeMenu = computed(() => {
  const appName = route.meta.appName as string
  if (appName)
    return appName
  return route.name as string
})

// 导航到指定路由
function navigateTo(path: string) {
  router.push(path)
}

// 切换侧边栏折叠状态
function toggleSidebar() {
  isCollapsed.value = !isCollapsed.value
}
</script>

<template>
  <div class="layout">
    <!-- 侧边栏 -->
    <aside class="sidebar" :class="{ collapsed: isCollapsed }">
      <div class="logo">
        <span class="logo-icon">🚀</span>
        <span v-show="!isCollapsed" class="logo-text">微前端平台</span>
      </div>

      <nav class="menu">
        <!-- 首页 -->
        <div
          class="menu-item"
          :class="{ active: activeMenu === 'Home' }"
          @click="navigateTo('/home')"
        >
          <span class="menu-icon">🏠</span>
          <span v-show="!isCollapsed" class="menu-text">首页</span>
        </div>

        <!-- 微应用菜单 -->
        <div
          v-for="app in menuApps"
          :key="app.name"
          class="menu-item"
          :class="{ active: activeMenu === app.name }"
          @click="navigateTo(`/${app.name}`)"
        >
          <span class="menu-icon">{{ app.icon || '📦' }}</span>
          <span v-show="!isCollapsed" class="menu-text">{{ app.title }}</span>
        </div>
      </nav>

      <!-- 折叠按钮 -->
      <div class="sidebar-toggle" @click="toggleSidebar">
        <span>{{ isCollapsed ? '→' : '←' }}</span>
      </div>
    </aside>

    <!-- 主内容区 -->
    <div class="main-container">
      <!-- 头部 -->
      <header class="header">
        <div class="header-left">
          <h1 class="page-title">
            {{ route.meta.title || '微前端平台' }}
          </h1>
        </div>
        <div class="header-right">
          <div class="user-info">
            <span class="avatar">👤</span>
            <span class="username">管理员</span>
          </div>
        </div>
      </header>

      <!-- 内容区 -->
      <main class="content">
        <router-view v-slot="{ Component }">
          <keep-alive>
            <component :is="Component" />
          </keep-alive>
        </router-view>
      </main>
    </div>
  </div>
</template>

<style scoped>
.layout {
  display: flex;
  min-height: 100vh;
  background: var(--bg-primary);
}

/* 侧边栏样式 */
.sidebar {
  width: 240px;
  background: var(--sidebar-bg);
  display: flex;
  flex-direction: column;
  transition: width 0.3s ease;
  box-shadow: 2px 0 8px rgba(0, 0, 0, 0.15);
  position: relative;
  z-index: 100;
}

.sidebar.collapsed {
  width: 70px;
}

.logo {
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-bottom: 1px solid var(--border-color);
  background: var(--sidebar-header-bg);
}

.logo-icon {
  font-size: 1.8rem;
}

.logo-text {
  font-size: 1.2rem;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  letter-spacing: 1px;
}

.menu {
  flex: 1;
  padding: 16px 8px;
  overflow-y: auto;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  margin: 4px 0;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: var(--text-secondary);
}

.sidebar.collapsed .menu-item {
  justify-content: center;
  padding: 14px 8px;
}

.menu-item:hover {
  background: var(--menu-hover-bg);
  color: var(--text-primary);
}

.menu-item.active {
  background: var(--menu-active-bg);
  color: var(--accent-color);
  font-weight: 600;
  box-shadow: 0 2px 8px rgba(99, 102, 241, 0.2);
}

.menu-icon {
  font-size: 1.3rem;
  flex-shrink: 0;
}

.menu-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sidebar-toggle {
  padding: 16px;
  text-align: center;
  cursor: pointer;
  border-top: 1px solid var(--border-color);
  color: var(--text-secondary);
  transition: all 0.2s ease;
}

.sidebar-toggle:hover {
  background: var(--menu-hover-bg);
  color: var(--text-primary);
}

/* 主容器样式 */
.main-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 头部样式 */
.header {
  height: 64px;
  background: var(--header-bg);
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  backdrop-filter: blur(8px);
}

.header-left {
  display: flex;
  align-items: center;
}

.page-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.user-info {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: 20px;
  background: var(--user-info-bg);
  cursor: pointer;
  transition: all 0.2s ease;
}

.user-info:hover {
  background: var(--menu-hover-bg);
}

.avatar {
  font-size: 1.4rem;
}

.username {
  color: var(--text-primary);
  font-weight: 500;
}

/* 内容区样式 */
.content {
  flex: 1;
  overflow: auto;
  background: var(--content-bg);
}
</style>
