import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sites } from '../../src/config/sites/definitions.ts'
import { matchSite, resolveSite } from '../../src/config/sites/resolveSite.ts'

const location = (hostname: string, port = '', protocol = 'https:') => ({ hostname, port, protocol })

test('通用、水发和引隆补水使用同一注册表', () => {
  assert.equal(resolveSite(location('portal.chuyuwater.cn')).flag, 'default')
  for (const port of ['', '80', '443', '8443']) {
    assert.equal(resolveSite(location('auth.hbsfjtgs.com', port)).flag, 'shuifa')
    assert.equal(resolveSite(location('ylbs-dev.chuyuwater.cn', port)).flag, 'ylbs')
  }
  assert.deepEqual(sites.shuifa.defaultEntry, { mode: 'router', path: '/' })
  assert.deepEqual(sites.ylbs.defaultEntry, { mode: 'document', path: '/nav' })
  assert.deepEqual(sites.shuifa.accountTypes, ['phone', 'account'])
})

test('nGINX标识优先于域名，支持显式default', () => {
  assert.equal(resolveSite(location('auth.hbsfjtgs.com'), { siteFlag: 'ylbs' }).flag, 'ylbs')
  assert.equal(resolveSite(location('auth.hbsfjtgs.com'), { siteFlag: 'default' }).flag, 'default')
  assert.equal(resolveSite(location('auth.hbsfjtgs.com'), {}).flag, 'shuifa')
})

test('未知注入值展示配置错误', () => {
  for (const injected of [{ siteFlag: 'unknown' }, { siteFlag: 'constructor' }, { siteFlag: 1 }, 'shuifa', []])
    assert.throws(() => resolveSite(location('localhost'), injected))
})

test('精确域名规范化大小写和尾点', () => {
  assert.equal(matchSite(location('AUTH.HBSFJTGS.COM.')), 'shuifa')
})

test('通配域名覆盖多级子域名，与根域名及相似后缀区分', () => {
  const rules = [{ hostname: '*.example.com', siteFlag: 'shuifa' as const }]
  for (const host of ['a.example.com', 'a.b.example.com'])
    assert.equal(matchSite(location(host), rules), 'shuifa')
  for (const host of ['example.com', 'badexample.com', 'a.example.com.evil.test'])
    assert.equal(matchSite(location(host), rules), 'default')
})

test('精确域名优先于指定端口的通配规则', () => {
  assert.equal(matchSite(location('a.example.com'), [
    { hostname: '*.example.com', port: 443, siteFlag: 'ylbs' },
    { hostname: 'a.example.com', siteFlag: 'shuifa' },
  ]), 'shuifa')
})

test('同类匹配中指定端口优先，同类通配中最长后缀优先', () => {
  assert.equal(matchSite(location('192.0.2.10', '8081'), [
    { hostname: '192.0.2.10', siteFlag: 'default' },
    { hostname: '192.0.2.10', port: 8080, siteFlag: 'shuifa' },
    { hostname: '192.0.2.10', port: 8081, siteFlag: 'ylbs' },
  ]), 'ylbs')
  assert.equal(matchSite(location('a.b.example.com'), [
    { hostname: '*.example.com', siteFlag: 'ylbs' },
    { hostname: '*.b.example.com', siteFlag: 'shuifa' },
  ]), 'shuifa')
})

test('省略端口使用协议默认端口', () => {
  const rules = [
    { hostname: 'example.com', port: 80, siteFlag: 'shuifa' as const },
    { hostname: 'example.com', port: 443, siteFlag: 'ylbs' as const },
  ]
  assert.equal(matchSite(location('example.com', '', 'http:'), rules), 'shuifa')
  assert.equal(matchSite(location('example.com'), rules), 'ylbs')
})

test('uRL标准化国际域名、IPv4和IPv6', () => {
  assert.equal(matchSite(location('xn--fsqu00a.xn--0zwm56d'), [{ hostname: '例子.测试', siteFlag: 'shuifa' }]), 'shuifa')
  assert.equal(matchSite(location('192.0.2.10'), [{ hostname: '192.0.2.012', siteFlag: 'ylbs' }]), 'ylbs')
  assert.equal(matchSite(location('[::1]'), [{ hostname: '[0:0:0:0:0:0:0:1]', siteFlag: 'shuifa' }]), 'shuifa')
})

test('等精度冲突报错，同标识重复规则有效', () => {
  const rules = [
    { hostname: 'example.com', siteFlag: 'shuifa' as const },
    { hostname: 'EXAMPLE.COM.', siteFlag: 'ylbs' as const },
  ]
  assert.throws(() => matchSite(location('example.com'), rules), /冲突/)
  assert.equal(resolveSite(location('example.com'), { siteFlag: 'default' }, rules).flag, 'default')
  assert.equal(matchSite(location('example.com'), [rules[0]!, rules[0]!]), 'shuifa')
})
