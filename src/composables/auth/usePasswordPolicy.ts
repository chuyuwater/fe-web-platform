import type { Ref } from 'vue'
import type { PasswdPolicyDTO } from '@/servers/user'
import { computed } from 'vue'

/** 首次设密和找回密码共用实时密码策略校验 */
export function usePasswordPolicy(password: () => string, policy: Ref<PasswdPolicyDTO | null>) {
  const checks = computed(() => {
    const pwd = password()
    const config = policy.value
    const minLength = config?.minLength ?? 8
    const specialChars = (config?.specialChars || '').replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')
    return {
      length: { label: `${minLength}-20位字符`, met: pwd.length >= minLength && pwd.length <= 20 },
      upper: { label: '包含大写字母（A-Z）', met: /[A-Z]/.test(pwd) },
      lower: { label: '包含小写字母（a-z）', met: /[a-z]/.test(pwd) },
      digit: { label: '包含数字（0-9）', met: /\d/.test(pwd) },
      special: {
        label: config?.specialEnabled && config.specialChars ? `包含特殊字符（${config.specialChars}）` : '包含特殊字符',
        met: config?.specialEnabled ? !!specialChars && new RegExp(`[${specialChars}]`).test(pwd) : true,
      },
    }
  })
  const allMet = computed(() => checks.value.length.met
    && (!policy.value?.upperEnabled || checks.value.upper.met)
    && (!policy.value?.lowerEnabled || checks.value.lower.met)
    && (!policy.value?.digitEnabled || checks.value.digit.met)
    && checks.value.special.met)
  return { checks, allMet }
}
