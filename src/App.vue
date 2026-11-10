<script setup lang="ts">
import { Button, ConfigProvider, Result } from 'ant-design-vue'
import zhCN from 'ant-design-vue/es/locale/zh_CN'
import dayjs from 'dayjs'
import { onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageLoading from '@/components/PageLoading.vue'
import { siteConfigError } from '@/config/sites'
import { documentNavigating } from '@/router/navigation'
import { getUserInfo } from '@/servers/user'
// 主应用根组件
import { getToken, updateUserInfo } from './utils/storage'
import 'dayjs/locale/zh-cn'

dayjs.locale('zh-cn')

const route = useRoute()
const router = useRouter()
const antdTheme = {
  token: {
    colorPrimary: '#1F4C9C',
    colorLink: '#1F4C9C',
  },
}

function reloadSite() {
  window.location.reload()
}

onMounted(async () => {
  // 首个路由确认后再同步会话，401才能保留真实的页面目标和OAuth2参数
  try {
    await router.isReady()
  }
  catch {
    return
  }
  if (siteConfigError || documentNavigating.value)
    return
  const token = getToken()
  if (route.path !== '/login' && token) {
    try {
      const res = await getUserInfo()
      if (res.status === 0 && res.data) {
        updateUserInfo({ realName: res.data.realName })
      }
    }
    catch {
      // 会话失效由统一请求拦截器完成提示和导航
    }
  }
})
</script>

<template>
  <ConfigProvider :locale="zhCN" :theme="antdTheme">
    <Result v-if="siteConfigError" status="error" title="站点配置错误" :sub-title="siteConfigError">
      <template #extra>
        <Button @click="reloadSite">
          重新加载
        </Button>
      </template>
    </Result>
    <PageLoading v-else-if="documentNavigating" text="正在跳转，请稍候…" />
    <router-view v-else />
  </ConfigProvider>
</template>
