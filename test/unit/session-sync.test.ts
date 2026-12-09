import assert from 'node:assert/strict'
import { test } from 'node:test'
import { establishSessionWithSwitch } from '../../src/composables/auth/sessionSwitch.ts'
import { resolveSyncedToken } from '../../src/utils/tokenSyncPolicy.ts'

test('覆盖登录新账号且Token变化时在写入前捕获旧Org并异步注销旧Token', async () => {
  const revoked: Array<{ token: string, orgId?: string }> = []
  const savedTokens: string[] = []
  let activeOrgId: string | undefined = 'org-old'
  let resetCount = 0

  establishSessionWithSwitch(
    { token: 'token-b' },
    null,
    {
      getPreviousToken: () => 'token-a',
      getPreviousOrgId: () => activeOrgId,
      revokePreviousToken: async (token, orgId) => {
        revoked.push({ token, orgId })
      },
      saveUserInfo: (info) => {
        savedTokens.push(info.token)
        activeOrgId = 'org-new'
      },
      resetUnauthorized: () => {
        resetCount++
      },
      saveRememberAccount: () => {},
      clearRememberAccount: () => {},
    },
  )

  await Promise.resolve()
  assert.deepEqual(savedTokens, ['token-b'])
  assert.equal(resetCount, 1)
  assert.deepEqual(revoked, [{ token: 'token-a', orgId: 'org-old' }])
})

test('首次登录或Token未变化时不重复调用注销', async () => {
  const revoked: string[] = []
  for (const prev of [undefined, 'token-same']) {
    establishSessionWithSwitch(
      { token: 'token-same' },
      undefined,
      {
        getPreviousToken: () => prev,
        revokePreviousToken: (token) => {
          revoked.push(token)
        },
        saveUserInfo: () => {},
        resetUnauthorized: () => {},
        saveRememberAccount: () => {},
        clearRememberAccount: () => {},
      },
    )
  }

  await Promise.resolve()
  assert.deepEqual(revoked, [])
})

test('同主域子域Cookie更新时优先同步新Token，Cookie不可用时不误删localStorage', () => {
  assert.deepEqual(resolveSyncedToken('token-a', 'token-b', true), {
    token: 'token-b',
    syncLocal: 'token-b',
  })
  assert.deepEqual(resolveSyncedToken('token-a', 'token-a', true), {
    token: 'token-a',
  })
  assert.deepEqual(resolveSyncedToken('token-a', null, true), {
    token: 'token-a',
  })
  assert.deepEqual(resolveSyncedToken('token-a', 'token-b', false), {
    token: 'token-a',
  })
  assert.deepEqual(resolveSyncedToken(null, 'token-b', false), {
    token: 'token-b',
  })
  assert.deepEqual(resolveSyncedToken(null, null, true), {})
})
