import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createMemoryHistory, createRouter } from 'vue-router'
import { decideLoginNavigation, getUnauthorizedTarget, isRestorablePath, resolveOAuthRedirect } from '../../src/router/navigationPolicy.ts'

const origin = 'https://auth.hbsfjtgs.com:8443'
const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', name: 'Home', component: {} },
    { path: '/login', component: {} },
    { path: '/todo-list/detail/:id', component: {} },
    { path: '/micro/:appId/:path*', component: {} },
    { path: '/:pathMatch(.*)*', name: 'NotFound', component: {} },
  ],
})
const canRestore = (path: string) => isRestorablePath(path, path => router.resolve(path))
const base = { origin, canRestore, defaultEntry: { mode: 'document' as const, path: '/nav' } }

test('首个路由尚未就绪的401保留浏览器真实目标', () => {
  const location = { pathname: '/todo-list/detail/123', search: '?tab=history', hash: '#last' }
  assert.equal(getUnauthorizedTarget({ fullPath: '/', matched: [] }, location), '/todo-list/detail/123?tab=history#last')
  assert.equal(getUnauthorizedTarget(router.resolve('/micro/test/detail?tab=a#b'), location), '/micro/test/detail?tab=a#b')
})

test('oAuth2仅接受同源既有授权入口', () => {
  const path = '/api/portal/v1/oauth2/authorize?client_id=test&redirect_uri=https%3A%2F%2Fapp.example%2Fcallback'
  assert.equal(resolveOAuthRedirect(path, origin), origin + path)
  assert.equal(resolveOAuthRedirect(origin + path, origin), origin + path)
  for (const value of [`https://evil.example${path}`, `https://auth.hbsfjtgs.com${path}`, `//evil.example${path}`, '/api/other', '/login', 'javascript:alert(1)', ['a'], '', null])
    assert.equal(resolveOAuthRedirect(value, origin), undefined)
})

test('oAuth2优先于原页面和ylbs默认入口，并替换旧token', () => {
  const result = decideLoginNavigation({ ...base, oauthRedirect: '/api/portal/v1/oauth2/authorize?token=old#section', token: 'new+token', restorePath: '/todo-list/detail/1' })
  assert.equal(result.reason, 'oauth')
  assert.equal(result.mode, 'document')
  const target = new URL(result.path)
  assert.deepEqual(target.searchParams.getAll('token'), ['new+token'])
  assert.equal(target.hash, '#section')
})

test('恢复详情页和微应用路径时保留query与hash', () => {
  for (const path of ['/todo-list/detail/123?tab=history#last', '/micro/test/orders/1?view=detail#section']) {
    assert.equal(canRestore(path), true)
    assert.deepEqual(decideLoginNavigation({ ...base, restorePath: path }), { mode: 'router', path, reason: 'restore' })
  }
})

test('拒绝登录页、未注册页面、API路径及跨域恢复目标', () => {
  for (const path of ['/login?redirect=1', '/missing', '/api/portal/v1/user/info', 'https://evil.example', '//evil.example', '/\\evil.example']) {
    assert.equal(canRestore(path), false)
    assert.deepEqual(decideLoginNavigation({ ...base, restorePath: path }), { ...base.defaultEntry, reason: 'default' })
  }
})

test('无有效恢复目标时使用站点入口，水发仍走平台首页', () => {
  assert.deepEqual(decideLoginNavigation(base), { mode: 'document', path: '/nav', reason: 'default' })
  assert.deepEqual(decideLoginNavigation({ ...base, defaultEntry: { mode: 'router', path: '/' } }), { mode: 'router', path: '/', reason: 'default' })
})
