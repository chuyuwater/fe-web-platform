/**
 * 忘记密码步骤条（纯函数，便于单测）
 *
 * 流程：验证手机号 → (多租户时才出现)选择租户 → 设置密码
 * 单租户时隐藏「选择租户」，步骤条只剩两步。
 */
export type ForgotStep = 'verify' | 'tenant' | 'password'

/** 步骤标题：单租户 2 步，多租户 3 步 */
export function forgotStepTitles(needTenantSelect: boolean): string[] {
  return needTenantSelect
    ? ['验证手机号', '选择租户', '设置密码']
    : ['验证手机号', '设置密码']
}

/** 当前步骤在步骤条中的索引：单租户 verify=0、password=1；多租户 verify=0、tenant=1、password=2 */
export function forgotStepCurrent(step: ForgotStep, needTenantSelect: boolean): number {
  if (step === 'verify')
    return 0
  if (step === 'tenant')
    return 1
  return needTenantSelect ? 2 : 1
}
