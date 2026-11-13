import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { CompleteLogin } from './session'
import type { PasswdPolicyDTO } from '@/servers/user'
import { message } from 'ant-design-vue'
import { onScopeDispose, ref, watch } from 'vue'
import { firstLoginPwdSendCode, firstLoginPwdSetPassword, firstLoginSendCode, firstLoginSetPassword, firstLoginSetPasswordBySms, firstLoginVerifyAccount, getPasswdPolicyByTempToken, listSmsTenants } from '@/servers/user'
import { usePasswordPolicy } from './usePasswordPolicy'
import { useTenantQuery } from './useTenantQuery'

/**
 * full-登录页「首次登录」三步流程；
 * sms-短信登录已验证手机号，直接设置密码；
 * password-密码登录已验证密码，跳过身份验证，从发送验证码开始
 */
export type FirstLoginMode = 'full' | 'sms' | 'password'

export function useFirstLogin(completeLogin: CompleteLogin) {
  const firstLoginModalOpen = ref(false)
  const firstLoginMode = ref<FirstLoginMode>('full')
  const firstLoginStep = ref(0)
  const firstLoginLoading = ref(false)
  const firstLoginTempToken = ref('')
  const firstLoginCountdown = ref(0)
  let firstLoginTimer: ReturnType<typeof setInterval> | null = null

  const firstLoginFormRef = ref<FormInstance>()
  const firstLoginFormData = ref({
    account: '',
    phone: '',
    tenantId: '',
    smsCode: '',
    password: '',
    confirmPassword: '',
  })
  const firstLoginPasswdPolicy = ref<PasswdPolicyDTO | null>(null)

  const tenantQuery = useTenantQuery(() => /^1\d{10}$/.test(firstLoginFormData.value.phone.trim()) ? firstLoginFormData.value.phone.trim() : '', listSmsTenants)
  const { tenants: firstLoginTenants, loading: firstLoginTenantLoading, loaded: firstLoginTenantLoaded } = tenantQuery
  watch(tenantQuery.tenantId, (value) => {
    firstLoginFormData.value.tenantId = value
  }, { flush: 'sync' })

  const firstLoginRules: Record<string, Rule[]> = {
    account: [{ required: true, message: '请输入账号', trigger: 'blur' }],
    phone: [
      { required: true, message: '请输入手机号', trigger: 'blur' },
      { pattern: /^1\d{10}$/, message: '请输入正确的手机号', trigger: 'blur' },
    ],
    tenantId: [{ required: true, message: '请选择租户', trigger: 'change' }],
    smsCode: [
      { required: true, message: '请输入验证码', trigger: 'blur' },
      { len: 6, message: '验证码为6位数字', trigger: 'blur' },
    ],
    password: [
      { required: true, message: '请输入密码', trigger: 'blur' },
    ],
    confirmPassword: [
      { required: true, message: '请确认密码', trigger: 'blur' },
      { validator: (_rule: Rule, value: string) => {
        if (value !== firstLoginFormData.value.password) {
          return Promise.reject(new Error('两次输入的密码不一致'))
        }
        return Promise.resolve()
      }, trigger: 'blur' },
    ],
  }

  function openFirstLoginModal(account: string) {
    stopFirstLoginCountdown()
    firstLoginMode.value = 'full'
    firstLoginModalOpen.value = true
    firstLoginStep.value = 0
    firstLoginTempToken.value = ''
    firstLoginFormData.value = {
      account,
      phone: '',
      tenantId: '',
      smsCode: '',
      password: '',
      confirmPassword: '',
    }
    tenantQuery.reset()
    firstLoginPasswdPolicy.value = null
  }

  /**
   * 密码登录成功后账号未激活：跳过身份验证，从「发送验证码」开始。
   * 密码已由登录接口校验，手机号由后端凭证绑定，前端不再要求输入账号/手机号/租户。
   */
  function openFirstLoginSetPasswordByLogin(firstLoginToken: string) {
    stopFirstLoginCountdown()
    firstLoginMode.value = 'password'
    firstLoginModalOpen.value = true
    firstLoginStep.value = 1
    firstLoginTempToken.value = firstLoginToken
    firstLoginFormData.value = {
      account: '',
      phone: '',
      tenantId: '',
      smsCode: '',
      password: '',
      confirmPassword: '',
    }
    tenantQuery.reset()
    firstLoginPasswdPolicy.value = null
    void fetchFirstLoginPasswdPolicy()
  }

  /**
   * 短信登录成功后账号未激活：直接弹窗设置密码
   * 手机号归属已由短信登录验证码校验，跳过身份验证与二次发码
   */
  function openFirstLoginSetPassword(firstLoginToken: string, phone: string) {
    stopFirstLoginCountdown()
    firstLoginMode.value = 'sms'
    firstLoginModalOpen.value = true
    firstLoginStep.value = 2
    firstLoginTempToken.value = firstLoginToken
    firstLoginFormData.value = {
      account: '',
      phone,
      tenantId: '',
      smsCode: '',
      password: '',
      confirmPassword: '',
    }
    tenantQuery.reset()
    firstLoginPasswdPolicy.value = null
    void fetchFirstLoginPasswdPolicy()
  }

  async function handleFirstLoginVerifyAccount() {
    await tenantQuery.fetch()
    try {
      await firstLoginFormRef.value?.validateFields(['account', 'phone', 'tenantId'])
    }
    catch {
      return
    }
    // 没有可用租户时不直接提交，提示账号未注册
    if (firstLoginTenantLoaded.value && firstLoginTenants.value.length === 0) {
      message.error('账号未注册')
      return
    }
    firstLoginLoading.value = true
    try {
      const res = await firstLoginVerifyAccount({
        account: firstLoginFormData.value.account,
        phone: firstLoginFormData.value.phone,
        tenantId: firstLoginFormData.value.tenantId,
      })
      if (res.status === 0 && res.data) {
        firstLoginTempToken.value = res.data.tempToken
        firstLoginStep.value = 1
        message.success('身份验证通过，请发送短信验证码')
        // 凭临时凭证获取密码策略（设置密码步骤实时校验）
        void fetchFirstLoginPasswdPolicy()
      }
      else {
        message.error(res.msg || '身份验证失败')
      }
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '身份验证失败'
      message.error(errorMsg)
    }
    finally {
      firstLoginLoading.value = false
    }
  }

  async function handleFirstLoginSendCode() {
    if (!firstLoginTempToken.value) {
      message.warning(firstLoginMode.value === 'password'
        ? '设密凭证已失效，请重新登录后再试'
        : '请先验证身份')
      return
    }
    firstLoginLoading.value = true
    try {
      const res = firstLoginMode.value === 'password'
        ? await firstLoginPwdSendCode(firstLoginTempToken.value)
        : await firstLoginSendCode(firstLoginTempToken.value, firstLoginFormData.value.phone)
      if (res.status === 0) {
        message.success('验证码已发送')
        startFirstLoginCountdown()
      }
      else {
        message.error(res.msg || '发送失败')
      }
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '发送失败'
      message.error(errorMsg)
    }
    finally {
      firstLoginLoading.value = false
    }
  }

  function startFirstLoginCountdown() {
    stopFirstLoginCountdown()
    firstLoginCountdown.value = 60
    firstLoginTimer = setInterval(() => {
      firstLoginCountdown.value--
      if (firstLoginCountdown.value <= 0) {
        stopFirstLoginCountdown()
      }
    }, 1000)
  }

  function stopFirstLoginCountdown() {
    firstLoginCountdown.value = 0
    if (firstLoginTimer) {
      clearInterval(firstLoginTimer)
      firstLoginTimer = null
    }
  }

  async function handleFirstLoginNext() {
    try {
      await firstLoginFormRef.value?.validateFields(['smsCode'])
    }
    catch {
      return
    }
    firstLoginStep.value = 2
  }

  /** 按当前首登来源选择设密接口：短信登录免验证码、密码登录校验验证码、登录页三步流程 */
  async function requestSetPassword() {
    if (firstLoginMode.value === 'sms')
      return firstLoginSetPasswordBySms(firstLoginTempToken.value, firstLoginFormData.value.password)
    if (firstLoginMode.value === 'password')
      return firstLoginPwdSetPassword(firstLoginTempToken.value, firstLoginFormData.value.smsCode, firstLoginFormData.value.password)
    return firstLoginSetPassword(firstLoginTempToken.value, firstLoginFormData.value.smsCode, firstLoginFormData.value.password)
  }

  async function handleFirstLoginSetPassword() {
    try {
      await firstLoginFormRef.value?.validateFields(['password', 'confirmPassword'])
    }
    catch {
      return
    }
    firstLoginLoading.value = true
    try {
      const res = await requestSetPassword()
      if (res.status === 200 || res.status === 0) {
        if (res.data && !Array.isArray(res.data) && 'token' in res.data) {
          completeLogin(res.data)
        }
        message.success('密码设置成功，已自动登录')
        firstLoginModalOpen.value = false
        stopFirstLoginCountdown()
        resetFirstLoginState()
      }
      else {
        message.error(res.msg || '密码设置失败')
      }
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '密码设置失败'
      message.error(errorMsg)
    }
    finally {
      firstLoginLoading.value = false
    }
  }

  function handleFirstLoginCancel() {
    firstLoginModalOpen.value = false
    stopFirstLoginCountdown()
    if (firstLoginMode.value === 'full')
      return
    // 凭证只在本次弹窗内有效：关闭即丢弃引用并将密码清空，避免残留被再次提交
    const fromPasswordLogin = firstLoginMode.value === 'password'
    resetFirstLoginState()
    message.warning(fromPasswordLogin
      ? '首次登录需先设置登录密码，请重新登录后再试'
      : '首次登录需先设置登录密码，请重新获取验证码后登录')
  }

  /** 重置首登弹窗状态：凭证、密码与模式一并清理，避免下一次打开残留上次数据 */
  function resetFirstLoginState() {
    firstLoginTempToken.value = ''
    firstLoginFormData.value.password = ''
    firstLoginFormData.value.confirmPassword = ''
    firstLoginMode.value = 'full'
    firstLoginStep.value = 0
  }

  /** 获取密码策略（首次登录，凭临时凭证校验，租户以凭证绑定为准） */
  async function fetchFirstLoginPasswdPolicy() {
    const tempToken = firstLoginTempToken.value
    if (!tempToken)
      return
    try {
      const res = await getPasswdPolicyByTempToken(tempToken)
      if (res.status === 0 && res.data && tempToken === firstLoginTempToken.value) {
        firstLoginPasswdPolicy.value = res.data
      }
    }
    catch {
    // 策略获取失败不影响流程，使用默认校验
    }
  }

  function handleFirstLoginPhoneBlur() {
    return tenantQuery.fetch()
  }
  const { checks: firstLoginPwdChecks, allMet: firstLoginPwdAllMet } = usePasswordPolicy(() => firstLoginFormData.value.password, firstLoginPasswdPolicy)
  onScopeDispose(stopFirstLoginCountdown)

  return {
    firstLoginModalOpen,
    firstLoginMode,
    firstLoginStep,
    firstLoginLoading,
    firstLoginCountdown,
    firstLoginFormRef,
    firstLoginFormData,
    firstLoginPasswdPolicy,
    firstLoginRules,
    openFirstLoginModal,
    openFirstLoginSetPassword,
    openFirstLoginSetPasswordByLogin,
    handleFirstLoginVerifyAccount,
    handleFirstLoginSendCode,
    handleFirstLoginNext,
    handleFirstLoginSetPassword,
    handleFirstLoginCancel,
    handleFirstLoginPhoneBlur,
    firstLoginTenants,
    firstLoginTenantLoading,
    firstLoginTenantLoaded,
    firstLoginPwdChecks,
    firstLoginPwdAllMet,
  }
}
