import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { microApps } from '../config/apps'
import MainLayout from '../layouts/MainLayout.vue'
import { getToken } from '../utils/storage'

// 动态生成微应用路由（支持 routePath 自定义路由路径）
const microAppRoutes: RouteRecordRaw[] = microApps.map(app => ({
  path: `${app.routePath ?? `/${app.name}`}/:path*`,
  name: app.name,
  component: () => import('../views/MicroApp.vue'),
  meta: {
    title: app.title,
    appName: app.name,
  },
}))

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    component: () => import('../views/Login.vue'),
  },
  {
    path: '/',
    component: MainLayout,
    redirect: '/',
    children: [
      {
        path: '/',
        name: 'Home',
        component: () => import('../views/Home.vue'),
        meta: { title: '首页' },
      },
      ...microAppRoutes,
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
    next('/login')
    return
  }

  // 如果有token且访问登录页，重定向到首页
  // if (token && isLoginPage) {
  //   next('/')
  //   return
  // }

  // 其他情况正常放行
  next()
})

export default router
