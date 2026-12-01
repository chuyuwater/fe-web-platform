import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { Ref } from 'vue'
import type { CompleteLogin } from './session'
import type { LoginMethod } from '@/config/sites/types'
import { message, Modal, Select } from 'ant-design-vue'
import { h, onScopeDispose, ref, watch } from 'vue'
import { getCaptcha, isFirstLoginPasswordRequired, listSmsTenants, loginBySms, sendSmsCode } from '@/servers/user'
import { isFirstLoginRequired } from './session'
import { getDefaultTenantId, isPhoneUnregistered } from './tenantSelection'
import { useTenantQuery } from './useTenantQuery'

export function useSmsLogin(
  activeMethod: Ref<LoginMethod>,
  completeLogin: CompleteLogin,
  onFirstLogin: (account: string) => void,
  onFirstLoginSetPassword: (firstLoginToken: string, phone: string) => void,
) {
// ===== 短信验证码登录相关状态 =====
  const smsFormData = ref({
    phone: '',
    smsCode: '',
  })
  const smsFormRef = ref<FormInstance>()
  const tenantQuery = useTenantQuery(() => activeMethod.value === 'sms' && /^1\d{10}$/.test(smsFormData.value.phone.trim()) ? smsFormData.value.phone.trim() : '', listSmsTenants)
  const { tenants: smsTenants, tenantId: smsTenantId, loading: smsTenantLoading, loaded: smsTenantLoaded } = tenantQuery
  const smsLoading = ref(false)
  const smsCodeSending = ref(false)
  const smsCountdown = ref(0)
  let smsTimer: ReturnType<typeof setInterval> | null = null

  // 图形验证码防刷（由后端 needCaptcha 信号控制）
  const smsCaptchaRequired = ref(false) // 是否需要图形验证码
  const smsCaptchaVerified = ref(false)
  const smsCaptchaImage = ref('')
  const smsCaptchaKey = ref('')
  const smsCaptchaCode = ref('')
  const smsCaptchaLoading = ref(false)
  const smsCaptchaChecking = ref(false)

  const smsRules: Record<string, Rule[]> = {
    phone: [
      { required: true, message: '请输入手机号', trigger: 'blur' },
      { pattern: /^1\d{10}$/, message: '请输入正确的手机号', trigger: 'blur' },
    ],
    smsCode: [
      { required: true, message: '请输入短信验证码', trigger: 'blur' },
      { len: 6, message: '验证码为6位数字', trigger: 'blur' },
    ],
  }

  // 倒计时逻辑
  function startSmsCountdown() {
    smsCountdown.value = 60
    smsCodeSending.value = true
    smsTimer = setInterval(() => {
      smsCountdown.value--
      if (smsCountdown.value <= 0) {
        stopSmsCountdown()
      }
    }, 1000)
  }

  function stopSmsCountdown() {
    smsCodeSending.value = false
    smsCountdown.value = 0
    if (smsTimer) {
      clearInterval(smsTimer)
      smsTimer = null
    }
  }

  onScopeDispose(() => {
    stopSmsCountdown()
  })

  // 加载防刷图形验证码
  async function loadSmsCaptcha() {
    smsCaptchaVerified.value = false
    smsCaptchaCode.value = ''
    smsCaptchaImage.value = ''
    smsCaptchaKey.value = ''
    smsCaptchaLoading.value = true
    try {
      const res = await getCaptcha()
      if (res.data?.base64) {
        smsCaptchaImage.value = res.data.base64
        smsCaptchaKey.value = res.data.id || ''
      }
    }
    catch (error) {
      console.error('获取防刷验证码失败:', error)
      message.error('图形验证码加载失败，请稍后重试')
    }
    finally {
      smsCaptchaLoading.value = false
    }
  }

  // 确认图形验证码
  async function confirmSmsCaptcha() {
    if (!smsCaptchaCode.value) {
      message.warning('请输入图形验证码')
      return
    }
    smsCaptchaChecking.value = true
    try {
      smsCaptchaVerified.value = true
    }
    finally {
      smsCaptchaChecking.value = false
    }
  }

  // 获取短信验证码
  async function handleSendSmsCode() {
    if (activeMethod.value !== 'sms' || smsCodeSending.value)
      return
    await tenantQuery.fetch()
    // 校验手机号
    if (!smsFormData.value.phone) {
      message.warning('请输入手机号')
      return
    }
    if (!/^1\d{10}$/.test(smsFormData.value.phone)) {
      message.warning('请输入正确的手机号')
      return
    }
    // 手机号未注册（查询已完成且无任何关联租户）
    if (isPhoneUnregisteredNow()) {
      message.warning('该手机号未注册')
      return
    }
    // 校验是否已选择租户
    if (!smsTenantId.value) {
      message.warning('请先选择租户')
      return
    }
    // 如果需要图形验证码但未确认
    if (smsCaptchaRequired.value && !smsCaptchaVerified.value) {
      message.warning('请先完成图形验证码确认')
      return
    }
    try {
      smsCodeSending.value = true
      const captchaKey = smsCaptchaRequired.value ? smsCaptchaKey.value : ''
      const captchaCode = smsCaptchaRequired.value ? smsCaptchaCode.value : ''
      const res = await sendSmsCode(smsFormData.value.phone, smsTenantId.value, captchaKey, captchaCode)
      if (res.status !== 0) {
        smsCodeSending.value = false
        // 后端返回需要图形验证码
        if (res.needCaptcha && !smsCaptchaRequired.value) {
          smsCaptchaRequired.value = true
          loadSmsCaptcha()
        }
        message.error(res.msg || '发送失败，请稍后再试')
        return
      }
      message.success('验证码已发送')
      // 发送成功，重置图形验证码状态
      if (smsCaptchaRequired.value) {
        smsCaptchaVerified.value = false
        loadSmsCaptcha()
      }
      startSmsCountdown()
    }
    catch (error: any) {
      smsCodeSending.value = false
      // 异常响应也可能携带 needCaptcha 信号
      if (error?.response?.data?.needCaptcha && !smsCaptchaRequired.value) {
        smsCaptchaRequired.value = true
      }
      if (smsCaptchaRequired.value) {
        smsCaptchaVerified.value = false
        loadSmsCaptcha()
      }
      if (!error?.__messageHandled) {
        const errorMsg = error?.msg || error?.message || '发送失败，请稍后再试'
        message.error(errorMsg)
      }
    }
  }

  // 该手机号未注册：租户查询已完成且没有任何关联租户
  // 注意 loaded 仅在查询成功时置位，查询失败（网络异常等）不会误报未注册
  function isPhoneUnregisteredNow() {
    return isPhoneUnregistered(smsTenantLoaded.value, smsTenants.value)
  }

  function handlePhoneBlur() {
    return tenantQuery.fetch()
  }

  // 手机号变更时重置租户选择及图形验证码
  watch(() => smsFormData.value.phone, () => {
    smsCaptchaRequired.value = false
    smsCaptchaVerified.value = false
    smsFormData.value.smsCode = ''
    stopSmsCountdown()
  })
  // 短信验证码登录
  async function handleSmsLogin() {
    if (activeMethod.value !== 'sms' || smsLoading.value)
      return
    await tenantQuery.fetch()
    // 手机号未注册（查询已完成且无任何关联租户），避免把空租户提交给后端再报「该手机号未注册」
    if (isPhoneUnregisteredNow()) {
      message.warning('该手机号未注册')
      return
    }
    try {
      await smsFormRef.value?.validate()
    }
    catch {
      return
    }

    try {
      smsLoading.value = true
      const res = await loginBySms(smsFormData.value.phone, smsFormData.value.smsCode, smsTenantId.value)

      if (res.status === 200 || res.status === 0) {
        // 首登账号：短信已验证手机号，直接弹窗设置密码，无需重发验证码
        if (applySmsLoginResult(res) === 'set-password') {
          message.info('账号首次登录，请先设置登录密码')
          return
        }
        message.success('登录成功')
        // 登录成功，重置图形验证码状态
        smsCaptchaRequired.value = false
        smsCaptchaVerified.value = false
      }
      else if (res.status === 100 && Array.isArray(res.data)) {
      // 多租户场景
        showSmsTenantModal(res.data)
      }
      else {
      // 登录失败，后端可能返回 needCaptcha 信号
        if (res.needCaptcha && !smsCaptchaRequired.value) {
          smsCaptchaRequired.value = true
          loadSmsCaptcha()
        }
        const errorMsg = res.msg || '登录失败，请检查验证码'
        // 旧版后端仍以「账号未激活」错误引导首登，保留兜底以免发版期间卡死
        if (isFirstLoginRequired(res)) {
          onFirstLogin(smsFormData.value.phone)
          return
        }
        message.error(errorMsg)
      }
    }
    catch (error: any) {
      if (error?.__messageHandled) {
        return
      }
      const errorMsg = error?.response?.data?.msg || error?.message || '网络错误，请检查网络连接后重试'
      message.error(errorMsg)
    }
    finally {
      smsLoading.value = false
    }
  }

  /**
   * 处理短信登录成功响应
   * @return 'set-password' 首登需先设置密码；'login' 已完成登录
   */
  function applySmsLoginResult(res: Awaited<ReturnType<typeof loginBySms>>): 'set-password' | 'login' {
    if (res.data && !Array.isArray(res.data)) {
      if (isFirstLoginPasswordRequired(res.data)) {
        onFirstLoginSetPassword(res.data.firstLoginToken, smsFormData.value.phone)
        return 'set-password'
      }
      completeLogin(res.data)
    }
    return 'login'
  }

  // 短信登录多租户弹窗
  async function showSmsTenantModal(tenants: { nameCn: string, id: string, forbidden?: number }[]) {
    const selectedId = ref(getDefaultTenantId(tenants))
    Modal.confirm({
      title: '请选择租户',
      icon: null,
      maskClosable: false,
      okText: '确认',
      cancelText: '取消',
      content: () => h(Select as any, {
        value: selectedId.value,
        onChange: (value: string) => {
          selectedId.value = value
        },
        options: tenants.map((tenant) => {
          const disabled = (tenant.forbidden ?? 0) === 1
          return {
            label: disabled ? `${tenant.nameCn} (已禁用)` : tenant.nameCn,
            value: tenant.id,
            disabled,
          }
        }),
        style: { width: '100%', marginTop: '16px' },
        placeholder: '请选择租户',
      }),
      async onOk() {
        if (!selectedId.value) {
          message.error('请选择租户')
          throw new Error('请选择租户')
        }
        try {
          const res = await loginBySms(smsFormData.value.phone, smsFormData.value.smsCode, selectedId.value)
          if (res.status === 200 || res.status === 0) {
            if (applySmsLoginResult(res) === 'set-password') {
              message.info('账号首次登录，请先设置登录密码')
              return
            }
            message.success('登录成功')
          }
          else {
            message.error(res.msg || '登录失败')
          }
        }
        catch (error: any) {
          if (error?.__messageHandled)
            throw error
          message.error(error?.message || '网络错误')
          throw error
        }
      },
    })
  }

  return {
    smsFormData,
    smsFormRef,
    smsLoading,
    smsCodeSending,
    smsCountdown,
    smsCaptchaRequired,
    smsCaptchaVerified,
    smsCaptchaImage,
    smsCaptchaCode,
    smsCaptchaLoading,
    smsCaptchaChecking,
    smsRules,
    loadSmsCaptcha,
    confirmSmsCaptcha,
    handleSendSmsCode,
    handlePhoneBlur,
    handleSmsLogin,
    smsTenants,
    smsTenantId,
    smsTenantLoading,
    smsTenantLoaded,
  }
}
