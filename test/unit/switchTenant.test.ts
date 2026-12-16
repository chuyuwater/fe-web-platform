import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterSwitchableTenants, hasSwitchableTenant, resolveSwitchIdentity } from '../../src/composables/auth/switchTenant.ts'

const tenants = [
  { id: 'T1', nameCn: '租户一', forbidden: 0 },
  { id: 'T2', nameCn: '租户二', forbidden: 0 },
  { id: 'T3', nameCn: '租户三', forbidden: 1 },
]

test('过滤可切换租户：排除当前租户，保留其它（含禁用项供展示）', () => {
  const result = filterSwitchableTenants(tenants, 'T1')
  assert.deepEqual(result.map(t => t.id), ['T2', 'T3'])
})

test('过滤可切换租户：当前租户为空时返回全部', () => {
  assert.equal(filterSwitchableTenants(tenants, undefined).length, 3)
  assert.equal(filterSwitchableTenants(tenants, null).length, 3)
})

test('是否存在可切换租户：排除当前后还有未禁用目标才为 true', () => {
  assert.equal(hasSwitchableTenant(tenants, 'T1'), true)
  // 排除当前后仅剩禁用项 → 无可切换
  assert.equal(hasSwitchableTenant([
    { id: 'T1', nameCn: '租户一', forbidden: 0 },
    { id: 'T3', nameCn: '租户三', forbidden: 1 },
  ], 'T1'), false)
  // 只有当前租户 → 无
  assert.equal(hasSwitchableTenant([{ id: 'T1', nameCn: '租户一', forbidden: 0 }], 'T1'), false)
})

test('解析切换身份：优先手机号，其次账号，再次邮箱', () => {
  assert.deepEqual(resolveSwitchIdentity({ account: 'a', phone: 'p', email: 'e' }), { field: 'phone', value: 'p' })
  assert.deepEqual(resolveSwitchIdentity({ account: 'a', email: 'e' }), { field: 'account', value: 'a' })
  assert.deepEqual(resolveSwitchIdentity({ email: 'e' }), { field: 'email', value: 'e' })
  assert.equal(resolveSwitchIdentity({}), null)
})
