<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import menuBgImage from '../assets/menu-bg-image.png'

// 菜单项接口
interface MenuItem {
  key: string
  title: string
  icon?: string
  path?: string
  children?: MenuItem[]
}

// 菜单数据配置
const menuData: MenuItem[] = [
  {
    key: 'home',
    title: '应用管理',
    icon: 'home',
    path: '/',
    children: [
      {
        key: 'application-store',
        title: '应用列表',
        icon: 'app',
        path: '/application-store',
      },
      {
        key: 'my-application',
        title: '我的应用',
        icon: 'app',
        path: '/my-application',
      },
    ],
  },
  {
    key: 'tenant-management',
    title: '租户管理',
    icon: 'setting',
    children: [
      {
        key: 'tenant-list',
        title: '租户列表',
        icon: 'setting',
        path: '/tenant-list',
      },
    ],
  },
  {
    key: 'organization-management',
    title: '组织管理',
    icon: 'setting',
    children: [
      {
        key: 'organization-list',
        title: '组织列表',
        icon: 'setting',
        path: '/organization-list',
      },
    ],
  },
  {
    key: 'user-management',
    title: '用户管理',
    icon: 'setting',
    children: [
      {
        key: 'user-list',
        title: '组织列表',
        icon: 'setting',
        path: '/user-list',
      },
    ],
  },
  {
    key: 'role',
    title: '权限管理',
    icon: 'setting',
    children: [
      {
        key: 'role-management',
        title: '角色管理',
        icon: 'setting',
        path: '/role-management',
      },
    ],
  },
]

const router = useRouter()
const route = useRoute()

// 展开的菜单key集合
const expandedKeys = ref<Set<string>>(new Set())

// 当前激活的菜单项
const activeKey = computed(() => {
  const path = route.path
  // 递归查找匹配的菜单项
  const findActiveKey = (items: MenuItem[]): string | null => {
    for (const item of items) {
      if (item.path === path)
        return item.key
      if (item.children) {
        const found = findActiveKey(item.children)
        if (found)
          return found
      }
    }
    return null
  }
  return findActiveKey(menuData)
})

// 切换展开状态
function toggleExpand(key: string) {
  if (expandedKeys.value.has(key)) {
    expandedKeys.value.delete(key)
  }
  else {
    expandedKeys.value.add(key)
  }
}

// 判断是否展开
function isExpanded(key: string): boolean {
  return expandedKeys.value.has(key)
}

// 点击菜单项
function handleMenuClick(item: MenuItem) {
  if (item.children && item.children.length > 0) {
    toggleExpand(item.key)
  }
  else if (item.path) {
    router.push(item.path)
  }
}

// 判断菜单项或其子项是否激活
function isItemActive(item: MenuItem): boolean {
  if (item.key === activeKey.value)
    return true
  if (item.children) {
    return item.children.some(child => child.key === activeKey.value)
  }
  return false
}

// 图标映射
const iconMap: Record<string, string> = {
  home: '🏠',
  water: '💧',
  setting: '⚙️',
  app: '📱',
}

function getIcon(iconName?: string): string {
  return iconName ? iconMap[iconName] || '📄' : '📄'
}
</script>

<template>
  <div class="menu" :style="{ backgroundImage: `url(${menuBgImage})` }">
    <div class="menu-list">
      <template v-for="item in menuData" :key="item.key">
        <!-- 一级菜单 -->
        <div
          class="menu-item" :class="{
            'menu-item-active': isItemActive(item) && !item.children,
            'menu-item-expanded': isExpanded(item.key),
          }" @click="handleMenuClick(item)"
        >
          <span class="menu-item-icon">{{ getIcon(item.icon) }}</span>
          <span class="menu-item-text">{{ item.title }}</span>
          <span v-if="item.children" class="menu-item-arrow" :class="{ 'arrow-expanded': isExpanded(item.key) }">
            ▸
          </span>
        </div>

        <!-- 二级菜单 -->
        <div v-if="item.children" class="sub-menu" :class="{ 'sub-menu-open': isExpanded(item.key) }">
          <div
            v-for="child in item.children" :key="child.key" class="menu-item sub-menu-item"
            :class="{ 'menu-item-active': child.key === activeKey }" @click.stop="handleMenuClick(child)"
          >
            <span class="menu-item-text">{{ child.title }}</span>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped lang="less">
.menu {
  width: 255px;
  height: 100%;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  padding: 16px 12px;
  box-sizing: border-box;
  overflow-y: auto;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: transparent;
  }

  &::-webkit-scrollbar-thumb {
    background: rgba(255, 255, 255, 0.2);
    border-radius: 2px;
  }
}

.menu-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.menu-item {
  height: 40px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  color: rgba(255, 255, 255, 0.75);
  user-select: none;

  &:hover {
    background: rgba(255, 255, 255, 0.1);
    color: #fff;
  }

  &.menu-item-active {
    background: linear-gradient(90deg, rgba(64, 158, 255, 0.6) 0%, rgba(64, 158, 255, 0.2) 100%);
    color: #fff;

    &::before {
      content: '';
      position: absolute;
      left: 0;
      top: 50%;
      transform: translateY(-50%);
      width: 3px;
      height: 20px;
      background: #409eff;
      border-radius: 0 2px 2px 0;
    }
  }

  &.menu-item-expanded {
    color: #fff;
  }

  position: relative;
}

.menu-item-icon {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  flex-shrink: 0;
}

.menu-item-text {
  flex: 1;
  font-size: 14px;
  margin-left: 8px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.menu-item-arrow {
  font-size: 12px;
  transition: transform 0.2s ease;
  opacity: 0.6;

  &.arrow-expanded {
    transform: rotate(90deg);
  }
}

.sub-menu {
  max-height: 0;
  overflow: hidden;
  transition: max-height 0.25s ease;

  &.sub-menu-open {
    max-height: 200px;
  }
}

.sub-menu-item {
  padding-left: 24px;
  height: 40px;

  .sub-icon {
    font-size: 12px;
    color: rgba(255, 255, 255, 0.5);
  }
}
</style>
