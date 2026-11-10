import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { PasswdPolicyDTO } from '@/servers/user'
import { message } from 'ant-design-vue'
import { onScopeDispose, ref, watch } from 'vue'
import { forgotResetPassword, forgotSendCode, forgotVerifyAccount, forgotVerifyCode, getPasswdPolicyByTempToken, listSmsTenants } from '@/servers/user'
import { usePasswordPolicy } from './usePasswordPolicy'
import { useTenantQuery } from './useTenantQuery'

export function useForgotPassword() {
  const forgotModalOpen = ref(false)
  const forgotStep = ref(0)
  const forgotLoading = ref(false)
  const forgotTempToken = ref('')
  const forgotExpireSeconds = ref(300)
  const forgotCountdown = ref(0)
  let forgotTimer: ReturnType<typeof setInterval> | null = null

  const forgotFormRef = ref<FormInstance>()
  const forgotFormData = ref({
    account: '',
    phone: '',
    tenantId: '',
    smsCode: '',
    password: '',
    confirmPassword: '',
  })
  const forgotPasswdPolicy = ref<PasswdPolicyDTO | null>(null)

  const tenantQuery = useTenantQuery(() => /^1\d{10}$/.test(forgotFormData.value.phone.trim()) ? forgotFormData.value.phone.trim() : '', listSmsTenants)
  const { tenants: forgotTenants, loading: forgotTenantLoading, loaded: forgotTenantLoaded } = tenantQuery
  watch(tenantQuery.tenantId, (value) => {
    forgotFormData.value.tenantId = value
  }, { flush: 'sync' })

  const forgotRules: Record<string, Rule[]> = {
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
      { required: true, message: '请输入新密码', trigger: 'blur' },
    ],
    confirmPassword: [
      { required: true, message: '请确认新密码', trigger: 'blur' },
      { validator: (_rule: Rule, value: string) => {
        if (value !== forgotFormData.value.password) {
          return Promise.reject(new Error('两次输入的密码不一致'))
        }
        return Promise.resolve()
      }, trigger: 'blur' },
    ],
  }

  function openForgotModal() {
    stopForgotCountdown()
    forgotModalOpen.value = true
    forgotStep.value = 0
    forgotTempToken.value = ''
    forgotFormData.value = {
      account: '',
      phone: '',
      tenantId: '',
      smsCode: '',
      password: '',
      confirmPassword: '',
    }
    tenantQuery.reset()
    forgotPasswdPolicy.value = null
  }

  async function handleForgotVerifyAccount() {
    await tenantQuery.fetch()
    try {
      await forgotFormRef.value?.validateFields(['account', 'phone', 'tenantId'])
    }
    catch {
      return
    }
    forgotLoading.value = true
    try {
      const res = await forgotVerifyAccount({
        account: forgotFormData.value.account,
        phone: forgotFormData.value.phone,
        tenantId: forgotFormData.value.tenantId,
      })
      if (res.status === 0 && res.data) {
        forgotTempToken.value = res.data.tempToken
        forgotExpireSeconds.value = res.data.expireSeconds || 300
        forgotStep.value = 1
        message.success('账号验证通过，正在发送验证码...')
        // 凭临时凭证获取密码策略（设置密码步骤实时校验）
        void fetchForgotPasswdPolicy()
        // 自动发送验证码
        await autoSendForgotCode()
      }
      else {
        message.error(res.msg || '账号验证失败')
      }
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '账号验证失败'
      message.error(errorMsg)
    }
    finally {
      forgotLoading.value = false
    }
  }

  async function handleForgotSendCode() {
    if (!forgotTempToken.value) {
      message.warning('请先验证账号')
      return
    }
    forgotLoading.value = true
    try {
      await doSendForgotCode()
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '发送失败'
      message.error(errorMsg)
    }
    finally {
      forgotLoading.value = false
    }
  }

  /** 内部发送验证码方法（不控制 loading） */
  async function doSendForgotCode() {
    const res = await forgotSendCode({
      tempToken: forgotTempToken.value,
      phone: forgotFormData.value.phone,
    })
    if (res.status === 0) {
      message.success('验证码已发送')
      startForgotCountdown()
    }
    else {
      message.error(res.msg || '发送失败')
    }
  }

  /** 验证账号后自动发送验证码 */
  async function autoSendForgotCode() {
    try {
      await doSendForgotCode()
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '验证码发送失败'
      message.error(errorMsg)
    }
  }

  function startForgotCountdown() {
    stopForgotCountdown()
    forgotCountdown.value = 60
    forgotTimer = setInterval(() => {
      forgotCountdown.value--
      if (forgotCountdown.value <= 0) {
        stopForgotCountdown()
      }
    }, 1000)
  }

  function stopForgotCountdown() {
    forgotCountdown.value = 0
    if (forgotTimer) {
      clearInterval(forgotTimer)
      forgotTimer = null
    }
  }

  async function handleForgotVerifyCode() {
    try {
      await forgotFormRef.value?.validateFields(['smsCode'])
    }
    catch {
      return
    }
    forgotLoading.value = true
    try {
      const res = await forgotVerifyCode({
        tempToken: forgotTempToken.value,
        smsCode: forgotFormData.value.smsCode,
      })
      if (res.status === 0) {
        forgotStep.value = 2
        message.success('验证码校验通过，请设置新密码')
      }
      else {
        message.error(res.msg || '验证码校验失败')
      }
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '验证码校验失败'
      message.error(errorMsg)
    }
    finally {
      forgotLoading.value = false
    }
  }

  async function handleForgotResetPassword() {
    try {
      await forgotFormRef.value?.validateFields(['password', 'confirmPassword'])
    }
    catch {
      return
    }
    forgotLoading.value = true
    try {
      const res = await forgotResetPassword({
        tempToken: forgotTempToken.value,
        password: forgotFormData.value.password,
        confirmPassword: forgotFormData.value.confirmPassword,
      })
      if (res.status === 0) {
        message.success('密码重置成功，请使用新密码登录')
        forgotModalOpen.value = false
        stopForgotCountdown()
      }
      else {
        message.error(res.msg || '密码重置失败')
      }
    }
    catch (error: any) {
      const errorMsg = error?.response?.data?.msg || error?.message || '密码重置失败'
      message.error(errorMsg)
    }
    finally {
      forgotLoading.value = false
    }
  }

  function handleForgotCancel() {
    forgotModalOpen.value = false
    stopForgotCountdown()
  }

  /** 获取密码策略（免登录，凭临时凭证校验，租户以凭证绑定为准） */
  async function fetchForgotPasswdPolicy() {
    const tempToken = forgotTempToken.value
    if (!tempToken)
      return
    try {
      const res = await getPasswdPolicyByTempToken(tempToken)
      if (res.status === 0 && res.data && tempToken === forgotTempToken.value) {
        forgotPasswdPolicy.value = res.data
      }
    }
    catch {
    // 策略获取失败不影响流程，使用默认校验
    }
  }

  function handleForgotPhoneBlur() {
    return tenantQuery.fetch()
  }
  const { checks: forgotPwdChecks, allMet: forgotPwdAllMet } = usePasswordPolicy(() => forgotFormData.value.password, forgotPasswdPolicy)
  onScopeDispose(stopForgotCountdown)

  return {
    forgotModalOpen,
    forgotStep,
    forgotLoading,
    forgotCountdown,
    forgotFormRef,
    forgotFormData,
    forgotPasswdPolicy,
    forgotRules,
    openForgotModal,
    handleForgotVerifyAccount,
    handleForgotSendCode,
    handleForgotVerifyCode,
    handleForgotResetPassword,
    handleForgotCancel,
    handleForgotPhoneBlur,
    forgotTenants,
    forgotTenantLoading,
    forgotTenantLoaded,
    forgotPwdChecks,
    forgotPwdAllMet,
  }
}
