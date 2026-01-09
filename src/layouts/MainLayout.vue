<script setup lang="ts">
import { Badge, Dropdown } from 'ant-design-vue'
import { ref } from 'vue'
import Menu from './Menu.vue'

const selectApplication = ref('基础平台')
</script>

<template>
  <div class="layout">
    <!-- Header 区域 -->
    <header class="header">
      <div class="header-content">
        <div class="logo">
          <img src="/logo.png" alt="logo" class="logo-image">
          <span class="logo-text">水资源综合管理系统</span>
        </div>
        <div class="header-right">
          <div class="header-right-menu">
            <div
              class="header-right-menu-item"
              :class="{ 'header-right-menu-item-active': selectApplication === '首页' }"
              @click="selectApplication = '首页'"
            >
              首页
            </div>
            <div
              class="header-right-menu-item"
              :class="{ 'header-right-menu-item-active': selectApplication === '基础平台' }"
              @click="selectApplication = '基础平台'"
            >
              基础平台
            </div>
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
                <div class="header-right-user-avatar" />
                <div class="header-right-user-name">
                  测试用户
                </div>
              </div>
            </Dropdown>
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

      .header-right-menu-item {
        padding: 0 14px;
        cursor: pointer;
        transition: all 0.2s ease;
        color: #212529;
        font-size: 16px;

        &:hover {
          color: #0080FF
        }
      }

      .header-right-menu-item-active {
        color: #0080FF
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
