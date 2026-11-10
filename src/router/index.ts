import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { currentSite, siteConfigError } from '@/config/sites'
import MainLayout from '../layouts/MainLayout.vue'
import { getToken } from '../utils/storage'
import { documentNavigating, navigateToHome, saveLoginTarget } from './navigation'

/** 动态微应用路由：导航由后端应用列表驱动，菜单由后端资源树驱动 */
const microAppRoute: RouteRecordRaw = {
  path: '/micro/:appId/:path*',
  name: 'MicroApp',
  component: () => import('../views/MicroApp.vue'),
  meta: {
    title: '子应用',
  },
}

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('../views/login/LoginEntry.vue'),
  },
  {
    path: '/',
    component: MainLayout,
    children: [
      {
        path: '/',
        name: 'Home',
        component: () => import('../views/Home.vue'),
        meta: { title: '首页' },
      },
      {
        path: '/todo-list',
        name: 'TodoList',
        component: () => import('../views/TodoList.vue'),
        meta: { title: '任务中心' },
      },
      {
        path: '/todo-list/detail/:id',
        name: 'TodoDetail',
        component: () => import('../views/TodoDetail.vue'),
        meta: { title: '任务详情' },
      },
      {
        path: '/message-list',
        name: 'MessageList',
        component: () => import('../views/MessageList.vue'),
        meta: { title: '消息中心' },
      },
      {
        path: '/message-list/details/:id',
        name: 'MessageDetail',
        component: () => import('../views/MessageDetail.vue'),
        meta: { title: '消息详情' },
      },
      microAppRoute,
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'NotFound',
    component: () => import('../views/NotFound.vue'),
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

// 路由守卫：校验token
router.beforeEach((to, _from, next) => {
  const token = getToken()
  const isLoginPage = to.path === '/login'

  // 如果没有token且不是访问登录页，重定向到登录页
  if (!token && !isLoginPage) {
    saveLoginTarget(router, to.fullPath)
    next('/login')
    return
  }

  if (siteConfigError) {
    next()
    return
  }
  // 整页默认入口在布局挂载前跳转，避免先加载平台首页的数据与品牌
  if (token && to.path === '/' && currentSite.defaultEntry.mode === 'document') {
    void navigateToHome(router, true)
    next(false)
    return
  }
  documentNavigating.value = false

  // 其他情况正常放行
  next()
})

export default router
