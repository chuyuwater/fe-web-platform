import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { ForgotStep } from './forgotSteps'
import type { PasswdPolicyDTO, SmsTenantDTO } from '@/servers/user'
import { message } from 'ant-design-vue'
import { onScopeDispose, ref, watch } from 'vue'
import { forgotResetPassword, forgotSendCode, forgotVerifyCode, getPasswdPolicyByTempToken } from '@/servers/user'
import { getDefaultTenantId } from './tenantSelection'
import { usePasswordPolicy } from './usePasswordPolicy'

export function useForgotPassword() {
  const forgotModalOpen = ref(false)
  const forgotStep = ref<ForgotStep>('verify')
  const forgotLoading = ref(false)
  const forgotCountdown = ref(0)
  let forgotTimer: ReturnType<typeof setInterval> | null = null

  const forgotFormRef = ref<FormInstance>()
  const forgotFormData = ref({
    phone: '',
    smsCode: '',
    tenantId: '',
    password: '',
    confirmPassword: '',
  })

  // 验证通过后由后端返回：是否需选租户、租户列表、手机号凭证
  // 选租户为纯前端操作，phoneToken 一直有效，直到最终重置成功才由后端消费
  const forgotNeedTenantSelect = ref(false)
  const forgotTenants = ref<SmsTenantDTO[]>([])
  const forgotPhoneToken = ref('')
  const forgotPasswdPolicy = ref<PasswdPolicyDTO | null>(null)
  // 已成功加载策略的 phoneToken+tenantId，避免进入设置密码步骤时重复请求
  let forgotPolicyLoadedKey = ''

  const forgotRules: Record<string, Rule[]> = {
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

  function resetForgotState() {
    forgotStep.value = 'verify'
    forgotLoading.value = false
    forgotNeedTenantSelect.value = false
    forgotTenants.value = []
    forgotPhoneToken.value = ''
    forgotPasswdPolicy.value = null
    forgotPolicyLoadedKey = ''
    forgotFormData.value = {
      phone: '',
      smsCode: '',
      tenantId: '',
      password: '',
      confirmPassword: '',
    }
  }

  function openForgotModal() {
    stopForgotCountdown()
    resetForgotState()
    forgotModalOpen.value = true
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

  /** 第一步：仅依赖手机号发送验证码 */
  async function handleForgotSendCode() {
    const phone = forgotFormData.value.phone.trim()
    if (!phone) {
      message.warning('请输入手机号')
      return
    }
    if (!/^1\d{10}$/.test(phone)) {
      message.warning('请输入正确的手机号')
      return
    }
    if (forgotCountdown.value > 0)
      return
    forgotLoading.value = true
    try {
      const res = await forgotSendCode({ phone })
      if (res.status === 0) {
        message.success('验证码已发送')
        startForgotCountdown()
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
      forgotLoading.value = false
    }
  }

  /** 第一步：校验手机号 + 验证码；单租户自动选唯一租户，多租户进入选租户步骤 */
  async function handleForgotVerifyCode() {
    try {
      await forgotFormRef.value?.validateFields(['phone', 'smsCode'])
    }
    catch {
      return
    }
    forgotLoading.value = true
    try {
      const res = await forgotVerifyCode({
        phone: forgotFormData.value.phone.trim(),
        smsCode: forgotFormData.value.smsCode,
      })
      if (res.status === 0 && res.data) {
        const data = res.data
        forgotPhoneToken.value = data.phoneToken
        forgotTenants.value = data.tenants || []
        forgotNeedTenantSelect.value = data.needTenantSelect
        if (data.needTenantSelect) {
          // 多租户：默认选中首个可用租户，进入选租户步骤
          forgotFormData.value.tenantId = getDefaultTenantId(forgotTenants.value)
          forgotStep.value = 'tenant'
        }
        else {
          // 单租户：直接取唯一租户，跳到设置密码（策略由 forgotStep 监听统一加载）
          forgotFormData.value.tenantId = forgotTenants.value[0]?.id || ''
          forgotStep.value = 'password'
          message.success('验证码校验通过，请设置新密码')
        }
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

  /** 选租户步骤「下一步」：纯本地，仅校验已选租户并进入设置密码；不调用任何接口、不消费 phoneToken */
  function handleForgotSelectTenant() {
    if (!forgotFormData.value.tenantId) {
      message.warning('请选择租户')
      return
    }
    forgotStep.value = 'password'
  }

  /** 第三步：设置新密码（携带 phoneToken + tenantId） */
  async function handleForgotResetPassword() {
    try {
      await forgotFormRef.value?.validateFields(['password', 'confirmPassword'])
    }
    catch {
      return
    }
    if (!forgotFormData.value.tenantId) {
      message.warning('请选择租户')
      return
    }
    forgotLoading.value = true
    try {
      const res = await forgotResetPassword({
        tempToken: forgotPhoneToken.value,
        tenantId: forgotFormData.value.tenantId,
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

  /** 回到「验证手机号」步骤并重置短信态、租户与凭证 */
  function handleForgotBackToVerify() {
    forgotStep.value = 'verify'
    forgotFormData.value.smsCode = ''
    forgotFormData.value.tenantId = ''
    stopForgotCountdown()
    forgotNeedTenantSelect.value = false
    forgotTenants.value = []
    forgotPhoneToken.value = ''
    forgotPasswdPolicy.value = null
    forgotPolicyLoadedKey = ''
  }

  /** 第三步「上一步」：多租户回选租户，单租户回验证手机号 */
  function handleForgotPasswordBack() {
    if (forgotNeedTenantSelect.value)
      forgotStep.value = 'tenant'
    else
      handleForgotBackToVerify()
  }

  /** 获取密码策略（免登录，凭手机号凭证校验；忘记密码须同时传 tenantId，租户以所选为准） */
  async function fetchForgotPasswdPolicy(tempToken: string, tenantId: string) {
    if (!tempToken || !tenantId)
      return
    const loadedKey = `${tempToken}::${tenantId}`
    if (loadedKey === forgotPolicyLoadedKey)
      return
    try {
      const res = await getPasswdPolicyByTempToken(tempToken, tenantId)
      if (res.status === 0 && res.data && tempToken === forgotPhoneToken.value && tenantId === forgotFormData.value.tenantId) {
        forgotPasswdPolicy.value = res.data
        forgotPolicyLoadedKey = loadedKey
      }
    }
    catch {
      // 策略获取失败不影响流程，使用默认校验
    }
  }

  // 进入「设置密码」步骤时统一加载策略（单租户/多租户同路径），同一 token+tenantId 只加载一次
  watch(() => forgotStep.value, (step) => {
    if (step === 'password' && forgotFormData.value.tenantId) {
      void fetchForgotPasswdPolicy(forgotPhoneToken.value, forgotFormData.value.tenantId)
    }
  })

  // 手机号变更时清空验证码、倒计时、租户与凭证
  watch(() => forgotFormData.value.phone, () => {
    forgotFormData.value.smsCode = ''
    forgotFormData.value.tenantId = ''
    stopForgotCountdown()
    forgotNeedTenantSelect.value = false
    forgotTenants.value = []
    forgotPhoneToken.value = ''
    forgotPasswdPolicy.value = null
    forgotPolicyLoadedKey = ''
  })

  const { checks: forgotPwdChecks, allMet: forgotPwdAllMet } = usePasswordPolicy(() => forgotFormData.value.password, forgotPasswdPolicy)
  onScopeDispose(stopForgotCountdown)

  return {
    forgotModalOpen,
    forgotStep,
    forgotLoading,
    forgotCountdown,
    forgotFormRef,
    forgotFormData,
    forgotNeedTenantSelect,
    forgotTenants,
    forgotPhoneToken,
    forgotPasswdPolicy,
    forgotRules,
    openForgotModal,
    handleForgotSendCode,
    handleForgotVerifyCode,
    handleForgotSelectTenant,
    handleForgotResetPassword,
    handleForgotCancel,
    handleForgotBackToVerify,
    handleForgotPasswordBack,
    forgotPwdChecks,
    forgotPwdAllMet,
  }
}
