import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, ref } from 'vue'
import { getDefaultTenantId, isPhoneUnregistered } from '../../src/composables/auth/tenantSelection.ts'
import { usePasswordPolicy } from '../../src/composables/auth/usePasswordPolicy.ts'
import { useTenantQuery } from '../../src/composables/auth/useTenantQuery.ts'

const tenant = (id: string) => ({ id, nameCn: id, forbidden: 0 })

test('失焦和防抖合并查询，同身份已加载后复用结果', async () => {
  const scope = effectScope()
  const identity = ref('')
  let calls = 0
  const state = scope.run(() => useTenantQuery(() => identity.value, async () => {
    calls++
    return { status: 0, msg: '', data: [tenant('one')] }
  }))!
  identity.value = 'account:a'
  await Promise.all([state.fetch(), state.fetch()])
  await state.fetch()
  assert.equal(calls, 1)
  assert.equal(state.tenantId.value, 'one')
  assert.equal(state.loaded.value, true)
  scope.stop()
})

test('身份变化立即清理租户，旧响应不覆盖新身份', async () => {
  const scope = effectScope()
  const identity = ref('')
  const pending = new Map<string, (result: { status: number, msg: string, data: ReturnType<typeof tenant>[] }) => void>()
  const state = scope.run(() => useTenantQuery(() => identity.value, key => new Promise(resolve => pending.set(key, resolve))))!
  identity.value = 'old'
  const old = state.fetch()
  identity.value = 'new'
  assert.equal(state.tenantId.value, '')
  const current = state.fetch()
  pending.get('new')!({ status: 0, msg: '', data: [tenant('new')] })
  await current
  pending.get('old')!({ status: 0, msg: '', data: [tenant('old')] })
  await old
  assert.equal(state.tenantId.value, 'new')
  assert.equal(state.loading.value, false)
  scope.stop()
})

test('多租户默认选择首个可用租户，查询失败可以重试', async () => {
  const scope = effectScope()
  let failed = true
  const state = scope.run(() => useTenantQuery(() => 'account', async () => {
    if (failed)
      throw new Error('network')
    return { status: 0, msg: '', data: [tenant('one'), tenant('two')] }
  }))!
  await state.fetch()
  assert.equal(state.loaded.value, false)
  failed = false
  await state.fetch()
  assert.equal(state.tenants.value.length, 2)
  assert.equal(state.tenantId.value, 'one')
  // 同一身份再次查询时保留用户手动选择的租户
  state.tenantId.value = 'two'
  await state.fetch()
  assert.equal(state.tenantId.value, 'two')
  scope.stop()
})

test('默认租户按返回顺序跳过禁用项，兼容缺省禁用状态', () => {
  const disabled = { ...tenant('disabled'), forbidden: 1 }
  assert.equal(getDefaultTenantId([disabled, tenant('two'), tenant('one')]), 'two')
  assert.equal(getDefaultTenantId([disabled, { id: 'legacy' }]), 'legacy')
  assert.equal(getDefaultTenantId([disabled]), '')
  assert.equal(getDefaultTenantId([]), '')
})

test('仅当查询成功且无关联租户时才判定手机号未注册', () => {
  // 查询成功且返回空 → 未注册
  assert.equal(isPhoneUnregistered(true, []), true)
  // 查询成功但有租户 → 已注册
  assert.equal(isPhoneUnregistered(true, [tenant('one')]), false)
  // 查询失败（loaded=false）即便列表为空也不能误判为未注册
  assert.equal(isPhoneUnregistered(false, []), false)
})

test('租户查询自动选中首个未禁用项，全部禁用时保持未选中', async () => {
  const scope = effectScope()
  const identity = ref('available')
  const disabled = { ...tenant('disabled'), forbidden: 1 }
  const state = scope.run(() => useTenantQuery(() => identity.value, async value => ({
    status: 0,
    msg: '',
    data: value === 'available' ? [disabled, tenant('enabled')] : [disabled],
  })))!
  await state.fetch()
  assert.equal(state.tenantId.value, 'enabled')
  identity.value = 'disabled'
  await state.fetch()
  assert.equal(state.tenantId.value, '')
  scope.stop()
})

test('作用域结束后丢弃未完成响应并清理计时任务', async () => {
  const scope = effectScope()
  let complete!: (value: { status: number, msg: string, data: ReturnType<typeof tenant>[] }) => void
  const state = scope.run(() => useTenantQuery(() => 'account', () => new Promise((resolve) => {
    complete = resolve
  })))!
  const request = state.fetch()
  scope.stop()
  complete({ status: 0, msg: '', data: [tenant('late')] })
  await request
  assert.equal(state.tenants.value.length, 0)
  assert.equal(state.loading.value, false)
})

test('首次设密和找回密码共享密码策略，特殊字符安全转义', () => {
  const password = ref('Abcd123-')
  const policy = ref({ digitEnabled: true, upperEnabled: true, lowerEnabled: true, specialEnabled: true, specialChars: '-[]', minLength: 8, genStrategy: 0 })
  const checks = usePasswordPolicy(() => password.value, policy)
  assert.equal(checks.allMet.value, true)
  password.value = 'Abcd1234'
  assert.equal(checks.allMet.value, false)
  password.value = 'abcd123-'
  assert.equal(checks.allMet.value, false)
  password.value = 'Abcd123]'
  assert.equal(checks.allMet.value, true)
})
