<script setup lang="ts">
import { ConfigProvider } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import dayjs from 'dayjs'
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { getUserInfo } from '@/servers/user'
// 主应用根组件
import { getToken, updateUserInfo } from './utils/storage'
import 'dayjs/locale/zh-cn'

dayjs.locale('zh-cn')

const route = useRoute()
const antdTheme = {
  token: {
    colorPrimary: '#1F4C9C',
    colorLink: '#1F4C9C',
  },
}

onMounted(() => {
  const token = getToken()
  if (route.path !== '/login' && token) {
    getUserInfo().then((res) => {
      if (res.status === 0 && res.data) {
        const { realName } = res.data
        const userInfo = {
          realName,
        }
        updateUserInfo(userInfo)
      }
    })
  }
})
</script>

<template>
  <ConfigProvider :locale="zhCN" :theme="antdTheme">
    <router-view />
  </ConfigProvider>
</template>

<style>
/* 全局样式在 style.css 中定义 */
</style>
