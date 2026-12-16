import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forgotStepCurrent, forgotStepTitles } from '../../src/composables/auth/forgotSteps.ts'

test('步骤标题：单租户为「验证手机号 / 设置密码」两步', () => {
  assert.deepEqual(forgotStepTitles(false), ['验证手机号', '设置密码'])
})

test('步骤标题：多租户为「验证手机号 / 选择租户 / 设置密码」三步', () => {
  assert.deepEqual(forgotStepTitles(true), ['验证手机号', '选择租户', '设置密码'])
})

test('当前步骤索引：单租户 verify=0、password=1', () => {
  assert.equal(forgotStepCurrent('verify', false), 0)
  assert.equal(forgotStepCurrent('password', false), 1)
})

test('当前步骤索引：多租户 verify=0、tenant=1、password=2', () => {
  assert.equal(forgotStepCurrent('verify', true), 0)
  assert.equal(forgotStepCurrent('tenant', true), 1)
  assert.equal(forgotStepCurrent('password', true), 2)
})
