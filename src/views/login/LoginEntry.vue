<script setup lang="ts">
import { provide } from 'vue'
import { useRouter } from 'vue-router'
import { loginContextKey } from '@/composables/auth/context'
import { useLogin } from '@/composables/auth/useLogin'
import { applySiteMetadata, currentSite } from '@/config/sites'
import { documentNavigating, tryOAuthAutoLogin } from '@/router/navigation'
import FirstLoginModal from './components/FirstLoginModal.vue'
import ForgotPasswordModal from './components/ForgotPasswordModal.vue'
import { loginPages } from './registry'

applySiteMetadata()
// 自动续接先于认证上下文初始化，避免跳转期间请求验证码或展示品牌表单
const autoRedirecting = tryOAuthAutoLogin(useRouter())
if (!autoRedirecting)
  provide(loginContextKey, useLogin())

const loginPage = loginPages[currentSite.loginPage] || loginPages.default
</script>

<template>
  <template v-if="!autoRedirecting && !documentNavigating">
    <component :is="loginPage" />
    <ForgotPasswordModal />
    <FirstLoginModal />
  </template>
</template>
