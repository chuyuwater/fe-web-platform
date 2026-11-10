import assert from 'node:assert/strict'
import { test } from 'node:test'
import { effectScope, ref } from 'vue'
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

test('多租户需要选择，查询失败可以重试', async () => {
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
