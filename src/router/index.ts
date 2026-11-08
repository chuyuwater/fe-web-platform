import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import MainLayout from '../layouts/MainLayout.vue'
import { getToken } from '../utils/storage'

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
    component: () => import('../views/Login.vue'),
    props: () => ({
      variant: window.location.hostname === 'ylbs-dev.chuyuwater.cn' ? 'ylbs' : 'portal',
    }),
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
