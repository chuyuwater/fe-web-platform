import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import { microApps } from '../config/apps'
import MainLayout from '../layouts/MainLayout.vue'

// 动态生成微应用路由
const microAppRoutes: RouteRecordRaw[] = microApps.map(app => ({
  path: `/${app.name}/:path*`,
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

export default router
