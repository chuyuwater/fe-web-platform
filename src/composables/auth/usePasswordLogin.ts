import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { Ref } from 'vue'
import type { CompleteLogin } from './session'
import type { AccountType, LoginMethod } from '@/config/sites/types'
import { message, Modal, Select } from 'ant-design-vue'
import { computed, h, onMounted, ref, watch } from 'vue'
import { currentSite } from '@/config/sites'
import { getCaptcha, isFirstLoginPasswordRequired, listAccountTenants, login } from '@/servers/user'
import { getRememberAccount } from '@/utils/storage'
import { isFirstLoginRequired } from './session'
import { getDefaultTenantId } from './tenantSelection'
import { useTenantQuery } from './useTenantQuery'

export function usePasswordLogin(
  activeMethod: Ref<LoginMethod>,
  completeLogin: CompleteLogin,
  onFirstLogin: (account: string) => void,
  onPasswordFirstLogin: (firstLoginToken: string) => void,
) {
// 账号类型（账号/手机号/邮箱）
  const accountType = ref<AccountType>(currentSite.accountTypes[0]!)

  // 账号输入框占位符
  const accountTypePlaceholder = computed(() => {
    const map: Record<string, string> = {
      account: '请输入账号',
      phone: '请输入手机号',
      email: '请输入邮箱',
    }
    return map[accountType.value]
  })

  // 表单实例
  const formRef = ref<FormInstance>()
  const loginLoading = ref(false)

  // 表单数据
  const formData = ref({
    username: '',
    password: '',
    captchaCode: '',
    remember: false,
  })

  const tenantQuery = useTenantQuery(() => {
    const username = formData.value.username.trim()
    if (!username || (accountType.value === 'phone' && !/^1\d{10}$/.test(username)) || (accountType.value === 'email' && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(username)))
      return ''
    return JSON.stringify({ [accountType.value]: username })
  }, value => listAccountTenants(JSON.parse(value)))
  const { tenants: loginTenants, tenantId: loginTenantId, loading: loginTenantLoading, loaded: loginTenantLoaded } = tenantQuery
  function handleUsernameBlur() {
    return tenantQuery.fetch()
  }
  watch(accountType, () => {
    formRef.value?.clearValidate('username')
  })
  // 验证码相关
  const captchaImage = ref('')
  const captchaKey = ref('')
  const captchaLoading = ref(false)

  // 表单校验规则
  const rules = computed<Record<string, Rule[]>>(() => {
    const usernameRules: Rule[] = [
      { required: true, message: accountTypePlaceholder.value, trigger: 'blur' },
    ]
    if (accountType.value === 'phone') {
      usernameRules.push({
        pattern: /^1\d{10}$/,
        message: '请输入正确的手机号',
        trigger: 'blur',
      })
    }
    else if (accountType.value === 'email') {
      usernameRules.push({
        type: 'email',
        message: '请输入正确的邮箱地址',
        trigger: 'blur',
      })
    }
    return {
      username: usernameRules,
      password: [
        { required: true, message: '请输入密码', trigger: 'blur' },
      ],
      captchaCode: [
        { required: true, message: '请输入验证码', trigger: 'blur' },
      ],
    }
  })

  // 获取验证码
  async function loadCaptcha() {
    captchaImage.value = ''
    captchaKey.value = ''
    captchaLoading.value = true
    try {
      const res = await getCaptcha()
      if (res.data?.base64) {
        captchaImage.value = res.data.base64
        captchaKey.value = res.data.id || ''
      }
    }
    catch (error) {
      console.error('获取验证码失败:', error)
      message.error('验证码加载失败，请稍后重试')
    }
    finally {
      captchaLoading.value = false
    }
  }

  // 刷新验证码
  function refreshCaptcha() {
    loadCaptcha()
    formData.value.captchaCode = ''
  }

  onMounted(() => {
    const remembered = getRememberAccount()
    if (remembered?.username && remembered.accountType && currentSite.accountTypes.includes(remembered.accountType)) {
      accountType.value = remembered.accountType
      formData.value.username = remembered.username
      formData.value.remember = true
    }
  })
  let captchaInitialized = false
  watch(activeMethod, (value) => {
    if (value === 'password' && !captchaInitialized) {
      captchaInitialized = true
      void loadCaptcha()
    }
  }, { immediate: true })
  // 处理登录
  async function handleLogin() {
    if (activeMethod.value !== 'password' || loginLoading.value)
      return
    loginLoading.value = true
    try {
      const isValid = await formRef.value?.validate().then(
        () => true,
        () => false,
      )
      if (!isValid)
        return

      const identity = `${accountType.value}:${formData.value.username}`
      await tenantQuery.fetch()
      if (identity !== `${accountType.value}:${formData.value.username}`)
        return
      const loginParams: Parameters<typeof login>[0] = {
        password: formData.value.password,
        captchaId: captchaKey.value,
        captchaCode: formData.value.captchaCode,
      }
      if (accountType.value === 'phone') {
        loginParams.phone = formData.value.username
      }
      else if (accountType.value === 'email') {
        loginParams.email = formData.value.username
      }
      else {
        loginParams.account = formData.value.username
      }
      // 携带已选租户，便于后端在登录失败时把错误日志记录到正确的租户下
      if (loginTenantId.value) {
        loginParams.tenantId = loginTenantId.value
      }
      const res = await login(loginParams)

      // 检查返回的状态码，判断是否成功
      // 通常 status === 200 或 status === 0 表示成功，具体根据后端接口定义
      if (res.status === 200 || res.status === 0) {
        if (res.data && !Array.isArray(res.data) && isFirstLoginPasswordRequired(res.data)) {
          // 密码登录已校验密码，后端直接签发首登设密凭证：跳过身份验证，从发送验证码开始
          message.info('账号首次登录，请先设置登录密码')
          refreshCaptcha()
          if (res.data.firstLoginToken) {
            onPasswordFirstLogin(res.data.firstLoginToken)
          }
          else {
            // 兼容未签发凭证的旧响应：退回身份验证流程，避免弹窗处于不可操作状态
            onFirstLogin(formData.value.username)
          }
          return
        }
        if (res.data && !Array.isArray(res.data)) {
          completeLogin(res.data, formData.value.remember ? { username: formData.value.username, accountType: accountType.value } : null)
        }
        message.success('登录成功')
      }
      else if (res.status === 100 && Array.isArray(res.data)) {
      // 多租户场景：弹出租户选择弹窗
        showTenantModal(res.data, loginParams)
      }
      else {
      // 未激活账号自动进入首次设密，由后端文案识别业务状态
      // 不受租户入口显隐配置限制，也不依赖用户手动点入口，避免未激活账号被堵死。
        if (isFirstLoginRequired(res)) {
          onFirstLogin(formData.value.username)
          refreshCaptcha()
          return
        }
        // 登录失败，显示错误信息
        let errorMsg = res.msg || '登录失败，请检查账号密码'
        // 检查是否有剩余尝试次数信息（防暴力破解，后端通过 AuthError.setData 返回）
        const remainingAttempts = (res.data as any)?.remainingAttempts
        if (remainingAttempts != null && remainingAttempts > 0) {
          errorMsg = `用户账号或密码存在错误，还剩${remainingAttempts}次机会`
        }
        else if (remainingAttempts != null && remainingAttempts <= 0) {
          errorMsg = '用户账号或密码存在错误，账号已被冻结，请联系管理员解冻'
        }
        message.error(errorMsg)
        console.error('登录失败:', res)
        // 刷新验证码
        refreshCaptcha()
      }
    }
    catch (error: any) {
      if (error?.__messageHandled) {
        refreshCaptcha()
        return
      }

      // 处理网络错误、超时等真正的异常情况
      const errorData = error?.response?.data
      let errorMsg = errorData?.msg || error?.message || '网络错误，请检查网络连接后重试'
      // 检查是否有剩余尝试次数信息（防暴力破解）
      const remainAttemptsInCatch = errorData?.data?.remainingAttempts
      if (remainAttemptsInCatch != null && remainAttemptsInCatch > 0) {
        errorMsg = `用户账号或密码存在错误，还剩${remainAttemptsInCatch}次机会`
      }
      else if (remainAttemptsInCatch != null && remainAttemptsInCatch <= 0) {
        errorMsg = '用户账号或密码存在错误，账号已被冻结，请联系管理员解冻'
      }
      message.error(errorMsg)
      console.error('登录异常:', error)
      // 刷新验证码
      refreshCaptcha()
    }
    finally {
      loginLoading.value = false
    }
  }

  // 显示租户选择弹窗
  function showTenantModal(tenants: { nameCn: string, id: string, forbidden?: number }[], loginParams: Parameters<typeof login>[0]) {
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
        style: {
          width: '100%',
          marginTop: '16px',
        },
        placeholder: '请选择租户',
      }),
      async onOk() {
        if (!selectedId.value) {
          message.error('请选择租户')
          throw new Error('请选择租户')
        }
        try {
          const res = await login({
            ...loginParams,
            tenantId: selectedId.value,
          })
          if (res.status === 200 || res.status === 0) {
            if (res.data && !Array.isArray(res.data) && isFirstLoginPasswordRequired(res.data)) {
              // 密码登录已校验密码，后端直接签发首登设密凭证：跳过身份验证，从发送验证码开始
              message.info('账号首次登录，请先设置登录密码')
              refreshCaptcha()
              if (res.data.firstLoginToken) {
                onPasswordFirstLogin(res.data.firstLoginToken)
              }
              else {
                // 兼容未签发凭证的旧响应：退回身份验证流程，避免弹窗处于不可操作状态
                onFirstLogin(formData.value.username)
              }
              return
            }
            if (res.data && !Array.isArray(res.data)) {
              completeLogin(res.data, formData.value.remember ? { username: formData.value.username, accountType: accountType.value } : null)
            }
            message.success('登录成功')
          }
          else {
            let errorMsg = res.msg || '登录失败，请检查账号密码'
            const remainingAttempts = (res.data as any)?.remainingAttempts
            if (remainingAttempts != null && remainingAttempts > 0) {
              errorMsg = `用户账号或密码存在错误，还剩${remainingAttempts}次机会`
            }
            else if (remainingAttempts != null && remainingAttempts <= 0) {
              errorMsg = '用户账号或密码存在错误，账号已被冻结，请联系管理员解冻'
            }
            message.error(errorMsg)
            refreshCaptcha()
          }
        }
        catch (error: any) {
          if (error?.__messageHandled) {
            refreshCaptcha()
            throw error
          }

          const errorData = error?.response?.data
          let errorMsg = errorData?.msg || error?.message || '网络错误，请检查网络连接后重试'
          const remainAttemptsInCatch = errorData?.data?.remainingAttempts
          if (remainAttemptsInCatch != null && remainAttemptsInCatch > 0) {
            errorMsg = `用户账号或密码存在错误，还剩${remainAttemptsInCatch}次机会`
          }
          else if (remainAttemptsInCatch != null && remainAttemptsInCatch <= 0) {
            errorMsg = '用户账号或密码存在错误，账号已被冻结，请联系管理员解冻'
          }
          message.error(errorMsg)
          refreshCaptcha()
          throw error
        }
      },
      onCancel() {
        refreshCaptcha()
      },
    })
  }

  return {
    accountType,
    accountTypePlaceholder,
    formRef,
    loginLoading,
    formData,
    handleUsernameBlur,
    captchaImage,
    captchaLoading,
    rules,
    refreshCaptcha,
    handleLogin,
    loginTenants,
    loginTenantId,
    loginTenantLoading,
    loginTenantLoaded,
  }
}
