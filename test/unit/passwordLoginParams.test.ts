import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildPasswordLoginParams } from '../../src/composables/auth/passwordLoginParams.ts'

test('密码登录参数：identifier 去空格，且不再携带 account/phone/email/tenantId', () => {
  const params = buildPasswordLoginParams('  alice ', 'p@ss', 'cid', 'code')
  assert.deepEqual(params, {
    identifier: 'alice',
    password: 'p@ss',
    captchaId: 'cid',
    captchaCode: 'code',
  })
  for (const key of ['account', 'phone', 'email', 'tenantId'])
    assert.equal(key in params, false, `不应包含 ${key} 键`)
})

test('密码登录参数：tenantId 有值时包含该键，无值时不包含', () => {
  const withTenant = buildPasswordLoginParams('alice', 'p@ss', 'cid', 'code', 't1')
  assert.equal(withTenant.tenantId, 't1')
  assert.equal('tenantId' in withTenant, true)

  const withoutTenant = buildPasswordLoginParams('alice', 'p@ss', 'cid', 'code')
  assert.equal('tenantId' in withoutTenant, false)

  const emptyTenant = buildPasswordLoginParams('alice', 'p@ss', 'cid', 'code', '')
  assert.equal('tenantId' in emptyTenant, false)
})

test('密码登录参数：手机号/邮箱不做格式拦截，仅去空格原样作为 identifier', () => {
  assert.equal(buildPasswordLoginParams('  13800138000 ', 'p@ss', 'cid', 'code').identifier, '13800138000')
  assert.equal(buildPasswordLoginParams(' alice@example.com ', 'p@ss', 'cid', 'code').identifier, 'alice@example.com')
  assert.equal(buildPasswordLoginParams('0123_abc', 'p@ss', 'cid', 'code').identifier, '0123_abc')
})
