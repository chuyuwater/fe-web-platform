import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveShareDomain } from '../../src/utils/cookieDomain.ts'

test('普通域名取末两段作为共享域', () => {
  assert.equal(resolveShareDomain('syb.hbsfjt.com'), '.hbsfjt.com')
  assert.equal(resolveShareDomain('auth.hbsfjtgs.com'), '.hbsfjtgs.com')
  assert.equal(resolveShareDomain('portal.chuyuwater.cn'), '.chuyuwater.cn')
  assert.equal(resolveShareDomain('a.b.c.example.com'), '.example.com')
})

test('二级公共后缀保留三段，避免落到 com.cn 这类后缀上', () => {
  assert.equal(resolveShareDomain('syb.example.com.cn'), '.example.com.cn')
  assert.equal(resolveShareDomain('a.b.example.gov.cn'), '.example.gov.cn')
  assert.equal(resolveShareDomain('x.example.co.uk'), '.example.co.uk')
})

test('本身就是注册域时取自身，使 Cookie 变成域 Cookie 覆盖子域', () => {
  assert.equal(resolveShareDomain('hbsfjt.com'), '.hbsfjt.com')
  assert.equal(resolveShareDomain('example.cn'), '.example.cn')
})

test('localhost、IP 与非法输入不共享，退回 host-only', () => {
  assert.equal(resolveShareDomain('localhost'), '')
  assert.equal(resolveShareDomain('127.0.0.1'), '')
  assert.equal(resolveShareDomain('192.168.1.10'), '')
  assert.equal(resolveShareDomain('::1'), '')
  assert.equal(resolveShareDomain('[::1]'), '')
  assert.equal(resolveShareDomain('com.cn'), '')
  assert.equal(resolveShareDomain(''), '')
  assert.equal(resolveShareDomain('   '), '')
})

test('大小写与末尾点归一化', () => {
  assert.equal(resolveShareDomain('SYB.HBSFJT.COM'), '.hbsfjt.com')
  assert.equal(resolveShareDomain('syb.hbsfjt.com.'), '.hbsfjt.com')
})
