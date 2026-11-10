import { defineAsyncComponent } from 'vue'
import PageLoading from '@/components/PageLoading.vue'

export const loginPages = {
  default: defineAsyncComponent({ loader: () => import('./DefaultLogin.vue'), loadingComponent: PageLoading, delay: 0 }),
  shuifa: defineAsyncComponent({ loader: () => import('./ShuifaLogin.vue'), loadingComponent: PageLoading, delay: 0 }),
  ylbs: defineAsyncComponent({ loader: () => import('./YlbsLogin.vue'), loadingComponent: PageLoading, delay: 0 }),
}
