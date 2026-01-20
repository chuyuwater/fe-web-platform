<script setup lang="ts">
import { Badge, Dropdown } from 'ant-design-vue'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getUserInfo } from '../utils/storage'
import Menu from './Menu.vue'

const selectApplication = ref('首页')
const router = useRouter()
const route = useRoute()

const userInfo = computed(() => getUserInfo())

// 判断是否是首页
const isHomePage = computed(() => route.path === '/')

// 指示器样式
const indicatorStyle = reactive({
  left: '0px',
  width: '0px',
})

// 更新指示器位置
function updateIndicator(target?: HTMLElement) {
  nextTick(() => {
    const activeItem = target || document.querySelector('.header-right-menu-item-active') as HTMLElement
    if (activeItem) {
      const menuContainer = document.querySelector('.header-right-menu') as HTMLElement
      if (menuContainer) {
        const containerRect = menuContainer.getBoundingClientRect()
        const itemRect = activeItem.getBoundingClientRect()
        indicatorStyle.left = `${itemRect.left - containerRect.left}px`
        indicatorStyle.width = `${itemRect.width}px`
      }
    }
  })
}

function handleMenuClick(menu: string, path: string, event: MouseEvent) {
  selectApplication.value = menu
  updateIndicator(event.currentTarget as HTMLElement)
  router.push(path)
}

// 监听路由变化，同步选中状态
watch(() => route.path, (path) => {
  if (path === '/') {
    selectApplication.value = '首页'
  }
  else {
    selectApplication.value = '基础平台'
  }
  updateIndicator()
}, { immediate: true })

onMounted(() => {
  updateIndicator()
})
</script>

<template>
  <div class="layout">
    <!-- Header 区域 -->
    <header class="header">
      <div class="header-content">
        <div class="logo">
          <img src="/logo.png" alt="logo" class="logo-image">
          <span class="logo-text">楚禹数字平台</span>
        </div>
        <div class="header-right">
          <div class="header-right-menu">
            <div
              class="header-right-menu-item"
              :class="{ 'header-right-menu-item-active': selectApplication === '首页' }"
              @click="handleMenuClick('首页', '/', $event)"
            >
              首页
            </div>
            <div
              class="header-right-menu-item"
              :class="{ 'header-right-menu-item-active': selectApplication === '基础平台' }"
              @click="handleMenuClick('基础平台', '/application-store', $event)"
            >
              基础平台
            </div>
            <!-- 滑动指示器 -->
            <div class="menu-indicator" :style="indicatorStyle" />
          </div>
          <div class="header-right-information">
            <div class="header-right-tree">
              测试用组织树
            </div>
            <Badge count="0" show-zero style="margin-top: 2px;">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path fill-rule="evenodd" clip-rule="evenodd" d="M12 4C8.68628 4.00001 6 6.6863 6 10V13.7224C6 14.1654 5.82404 14.5902 5.51082 14.9034L4.81612 14.2087L5.51082 14.9034L5 15.4142L5 16H19V15.4142L18.4892 14.9034C18.176 14.5901 18 14.1653 18 13.7224V10C18 6.68629 15.3137 3.99999 12 4ZM4 10C4 5.58173 7.58171 2.00001 12 2C16.4183 1.99999 20 5.58172 20 10V13.5858L20.4142 14C20.7893 14.3751 21 14.8838 21 15.4142V16C21 17.1046 20.1046 18 19 18H16V18C16 20.2092 14.2091 22 12 22C9.79086 22 8 20.2092 8 18V18H5C3.89543 18 3 17.1046 3 16V15.4142C3 14.8838 3.21071 14.3751 3.58579 14L4.22555 14.6398L3.58579 14L4 13.5858V10ZM10 18C10 19.1046 10.8954 20 12 20C13.1046 20 14 19.1046 14 18H10Z" fill="#212529" />
              </svg>
            </Badge>
            <Dropdown>
              <div class="header-right-user">
                <div class="header-right-user-avatar" :style="{ backgroundImage: `url(${userInfo?.avatar})` }" />
                <div class="header-right-user-name">
                  {{ userInfo?.realName }}
                </div>
              </div>
            </Dropdown>
          </div>
        </div>
      </div>
    </header>
    <div class="body">
      <!-- 左侧菜单 - 首页不显示 -->
      <Menu v-if="!isHomePage" />

      <!-- 右侧内容区域 -->
      <main class="content">
        <router-view />
      </main>
    </div>
  </div>
</template>

<style scoped lang="less">
.layout {
  min-height: 100vh;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

// Header 样式
.header {
  height: 55px;
  width: 100%;
  flex-shrink: 0;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  display: flex;
  align-items: center;
  position: relative;
  z-index: 10;
  box-shadow: 0 4px 4px 0 rgba(0, 0, 0, 0.03);
}

.header-content {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  padding: 0 16px;

  .logo {
    width: max-content;
    display: flex;
    align-items: center;
    gap: 12px;
    padding-right: 16px;
    flex-shrink: 0;
    .logo-image{
      height: 36px;
      width:36px;
    }
    .logo-text {
      font-size: 24px;
      font-weight: 600;
      color: #212529;
    }
  }

  .header-right {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    height: 100%;
    .header-right-information{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 20px;
      flex-shrink: 0;
      .header-right-tree{
        color:#212529;
        font-size: 14px;
        font-weight: 700;
      }
    }
    .header-right-menu {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      position: relative;
      gap:12px;
      .header-right-menu-item {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        padding: 12px 20px;
        cursor: pointer;
        transition: all 0.3s ease;
        color: #212529;
        font-size: 16px;
        position: relative;

        &:hover {
          color: #0080FF;
          background: rgba(0, 128, 255, 0.04);
        }
      }

      .header-right-menu-item-active {
        color: #0080FF;
        background: rgba(0, 128, 255, 0.08);
        font-weight: 500;
      }

      // 滑动指示器
      .menu-indicator {
        position: absolute;
        bottom: 0;
        height: 3px;
        background: #0080FF;
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
      }
    }
    .header-right-user{
      display: flex;
      align-items: center;
      gap: 12px;
      flex-shrink: 0;
      .header-right-user-avatar{
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background-color: #0080FF;
      }
      .header-right-user-name{
        font-size: 14px;
        color: #212529;
      }
    }
  }
}

// Body 区域样式
.body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

// 内容区域样式
.content {
  flex: 1;
  height: 100%;
  overflow: hidden;
  background: #f5f7fa;
}
</style>
