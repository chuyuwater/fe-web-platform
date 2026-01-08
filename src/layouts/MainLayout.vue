<script setup lang="ts">
import { ref } from 'vue'
import headerBgImage from '../assets/header-bg-image.png'

import Menu from './Menu.vue'

const selectApplication = ref('基础平台')
</script>

<template>
  <div class="layout">
    <!-- Header 区域 -->
    <header class="header" :style="{ backgroundImage: `url(${headerBgImage})` }">
      <div class="header-content">
        <div class="logo">
          <span class="logo-text">水资源综合管理系统</span>
        </div>
        <div class="header-right">
          <div class="header-right-menu">
            <div
              class="header-right-menu-item"
              :class="{ 'header-right-menu-item-active': selectApplication === '基础平台' }"
              @click="selectApplication = '基础平台'"
            >
              基础平台
            </div>
          </div>
          <div class="header-right-user">
            <div class="header-right-user-avatar" />
            <div class="header-right-user-name">
              测试用户
            </div>
          </div>
        </div>
      </div>
    </header>
    <div class="body">
      <Menu />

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
  height: 60px;
  width: 100%;
  flex-shrink: 0;
  background-size: 100% 100%;
  background-position: center;
  background-repeat: no-repeat;
  display: flex;
  align-items: center;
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

    .logo-text {
      font-size: 20px;
      font-weight: 600;
      color: #fff;
      text-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
    }
  }

  .header-right {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;

    .header-right-menu {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;

      .header-right-menu-item {
        padding: 0 14px;
        cursor: pointer;
        transition: all 0.2s ease;
        color: rgba(255, 255, 255, 0.6);
        font-size: 16px;

        &:hover {
          color: rgba(255, 255, 255, 0.8);
        }
      }

      .header-right-menu-item-active {
        color: #fff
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
        background-color: #fff;
      }
      .header-right-user-name{
        font-size: 14px;
        color: #fff;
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
