<script setup lang="ts">
import type { Rule } from 'ant-design-vue/es/form'
import { ApartmentOutlined, LockOutlined, MessageOutlined, PhoneOutlined, SafetyOutlined, UserOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Form, FormItem, Input, InputGroup, InputPassword, message, Modal, Select, SelectOption, Spin } from 'ant-design-vue'
import { computed, h, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getCaptcha, listSmsTenants, login, loginBySms, sendSmsCode } from '@/servers/user'
import useGlobalStore from '@/store/global'
import { getRememberAccount, removeRememberAccount, setRememberAccount, setUserInfo } from '@/utils/storage'

const router = useRouter()
const globalStore = useGlobalStore()
// 账号类型（账号/手机号/邮箱）
const accountType = ref<'account' | 'phone' | 'email'>('account')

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
const formRef = ref()
const smsFormRef = ref()

// 登录方式：password | sms
const loginType = ref<'password' | 'sms'>('password')

// 表单数据
const formData = ref({
  username: '',
  password: '',
  captchaCode: '',
  remember: false,
})

// 切换账号类型时清除 username 校验
watch(accountType, () => {
  formRef.value?.clearValidate('username')
})

// ===== 短信验证码登录相关状态 =====
const smsFormData = ref({
  phone: '',
  smsCode: '',
})
// 租户选择
const smsTenantId = ref('')
const smsTenants = ref<{ id: string, nameCn: string, forbidden: number }[]>([])
const smsTenantLoading = ref(false)
const smsTenantLoaded = ref(false) // 是否已加载过租户列表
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

onUnmounted(() => {
  stopSmsCountdown()
})

// 加载防刷图形验证码
async function loadSmsCaptcha() {
  smsCaptchaVerified.value = false
  smsCaptchaCode.value = ''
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
  // 校验手机号
  if (!smsFormData.value.phone) {
    message.warning('请输入手机号')
    return
  }
  if (!/^1\d{10}$/.test(smsFormData.value.phone)) {
    message.warning('请输入正确的手机号')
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

// 手机号失焦时查询可选租户
async function handlePhoneBlur() {
  const phone = smsFormData.value.phone?.trim()
  if (!phone || !/^1\d{10}$/.test(phone)) {
    return
  }
  smsTenantLoading.value = true
  smsTenantLoaded.value = false
  try {
    const res = await listSmsTenants(phone)
    if (res.status === 0 && res.data) {
      smsTenants.value = res.data
      smsTenantLoaded.value = true
      if (res.data.length === 1) {
        // 仅一个租户时自动选中，已禁用的也选中（后端登录时会提示）
        smsTenantId.value = res.data[0]!.id
      }
      else if (res.data.length === 0) {
        smsTenantId.value = ''
      }
      else {
        // 多租户时保持之前的选择或清空
        const exists = res.data.find(t => t.id === smsTenantId.value)
        if (!exists)
          smsTenantId.value = ''
      }
    }
  }
  catch {
    smsTenants.value = []
    smsTenantId.value = ''
  }
  finally {
    smsTenantLoading.value = false
  }
}

// 手机号变更时重置租户选择及图形验证码
watch(() => smsFormData.value.phone, () => {
  smsTenants.value = []
  smsTenantId.value = ''
  smsTenantLoaded.value = false
  smsCaptchaRequired.value = false
  smsCaptchaVerified.value = false
})

// 短信验证码登录
async function handleSmsLogin() {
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
      console.log('短信登录成功', res)
      if (res.data && !Array.isArray(res.data)) {
        setUserInfo(res.data)
        globalStore.setUserInfo(res.data as any)
      }
      message.success('登录成功')
      // 登录成功，重置图形验证码状态
      smsCaptchaRequired.value = false
      smsCaptchaVerified.value = false
      router.push('/')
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

// 短信登录多租户弹窗
async function showSmsTenantModal(tenants: { nameCn: string, id: string, forbidden?: number }[]) {
  const selectedId = ref(tenants[0]?.id || '')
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
          if (res.data && !Array.isArray(res.data)) {
            setUserInfo(res.data)
            globalStore.setUserInfo(res.data as any)
            globalStore.setToken(res.data.token)
          }
          message.success('登录成功')
          router.push('/')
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
  loadCaptcha()
  // 回填记住的账号和类型
  const rememberedAccount = getRememberAccount()
  if (rememberedAccount?.username) {
    formData.value.username = rememberedAccount.username
    formData.value.remember = true
    if (rememberedAccount.accountType) {
      accountType.value = rememberedAccount.accountType
    }
  }
})

// 处理登录
async function handleLogin() {
  try {
    // 表单校验
    await formRef.value.validate()
  }
  catch {
    // 校验失败，不执行登录
    return
  }

  try {
    // 根据账号类型传递对应字段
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
    const res = await login(loginParams)

    // 检查返回的状态码，判断是否成功
    // 通常 status === 200 或 status === 0 表示成功，具体根据后端接口定义
    if (res.status === 200 || res.status === 0) {
      console.log('登录成功', res)

      // 存储登录信息到localStorage
      if (res.data && !Array.isArray(res.data)) {
        setUserInfo(res.data)
        globalStore.setUserInfo(res.data as any)
      }

      // 处理记住账号
      if (formData.value.remember) {
        // 如果勾选了记住账号，存储账号信息和类型
        setRememberAccount({
          username: formData.value.username,
          accountType: accountType.value,
        })
      }
      else {
        // 如果没有勾选，清除存储的账号信息
        removeRememberAccount()
      }
      // 显示登录成功提示
      message.success('登录成功')

      // 跳转到首页
      router.push('/')
    }
    else if (res.status === 100 && Array.isArray(res.data)) {
      // 多租户场景：弹出租户选择弹窗
      showTenantModal(res.data, loginParams)
    }
    else {
      // 登录失败，显示错误信息
      const errorMsg = res.msg || '登录失败，请检查账号密码'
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
    const errorMsg = error?.response?.data?.msg || error?.message || '网络错误，请检查网络连接后重试'
    message.error(errorMsg)
    console.error('登录异常:', error)
    // 刷新验证码
    refreshCaptcha()
  }
}

// 显示租户选择弹窗
function showTenantModal(tenants: { nameCn: string, id: string, forbidden?: number }[], loginParams: Parameters<typeof login>[0]) {
  const selectedId = ref(tenants[0]?.id || '')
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
          if (res.data && !Array.isArray(res.data)) {
            setUserInfo(res.data)
            globalStore.setUserInfo(res.data as any)
            globalStore.setToken(res.data.token)
          }
          if (formData.value.remember) {
            setRememberAccount({
              username: formData.value.username,
              accountType: accountType.value,
            })
          }
          else {
            removeRememberAccount()
          }
          message.success('登录成功')
          router.push('/')
        }
        else {
          const errorMsg = res.msg || '登录失败，请检查账号密码'
          message.error(errorMsg)
          refreshCaptcha()
        }
      }
      catch (error: any) {
        if (error?.__messageHandled) {
          refreshCaptcha()
          throw error
        }

        const errorMsg = error?.message || '网络错误，请检查网络连接后重试'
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
</script>

<template>
  <div class="login-page">
    <!-- 背景图片 -->
    <img src="/login-bg.png" class="login-bg">

    <!-- 左上角公司Logo -->
    <div class="company-logo">
      <img src="/logo-badge.png" alt="logo" class="logo-box">
    </div>

    <!-- 右侧登录表单 -->
    <div class="login-form-panel">
      <div class="login-form-content">
        <!-- 标题区域 -->
        <div class="title-section">
          <div class="title">
            <h3 class="welcome-text">
              欢迎登录
            </h3>
            <h2 class="system-title">
              <img src="/login-banner.png" alt="楚禹数字平台" class="logo-box">
            </h2>
          </div>
        </div>

        <!-- 登录方式切换 -->
        <div class="login-type-tabs">
          <div class="tab-item" :class="{ active: loginType === 'password' }" @click="loginType = 'password'">
            账号登录
          </div>
          <div class="tab-item" :class="{ active: loginType === 'sms' }" @click="loginType = 'sms'">
            短信登录
          </div>
        </div>

        <!-- 账号密码登录表单 -->
        <template v-if="loginType === 'password'">
          <!-- 表单输入区域 -->
          <Form ref="formRef" :model="formData" :rules="rules" layout="vertical" class="login-form" @keydown.enter.prevent="handleLogin">
            <div class="form-inputs">
              <!-- 账号输入框 -->
              <FormItem name="username" class="form-item-no-margin">
                <InputGroup compact class="account-input-group">
                  <Select v-model:value="accountType" class="account-type-select" size="large">
                    <SelectOption value="phone">
                      手机号
                    </SelectOption>
                    <SelectOption value="account">
                      用户账号
                    </SelectOption>
                    <SelectOption value="email">
                      邮箱
                    </SelectOption>
                  </Select>
                  <Input v-model:value="formData.username" class="login-input account-input" :placeholder="accountTypePlaceholder" size="large">
                    <template #prefix>
                      <UserOutlined />
                    </template>
                  </Input>
                </InputGroup>
              </FormItem>

              <!-- 密码输入框 -->
              <FormItem name="password" class="form-item-no-margin">
                <InputPassword
                  v-model:value="formData.password" class="login-input" placeholder="请输入密码"
                  size="large"
                  :visibility-toggle="true"
                >
                  <template #prefix>
                    <LockOutlined />
                  </template>
                </InputPassword>
              </FormItem>

              <!-- 图形验证码 -->
              <FormItem name="captchaCode" class="form-item-no-margin">
                <div class="captcha-section">
                  <Input v-model:value="formData.captchaCode" class="captcha-input" placeholder="请输入验证码" size="large">
                    <template #prefix>
                      <SafetyOutlined />
                    </template>
                  </Input>
                  <div class="captcha-image-wrapper" @click="refreshCaptcha">
                    <Spin :spinning="captchaLoading" size="small">
                      <img v-if="captchaImage" :src="captchaImage" alt="验证码" class="captcha-image">
                    </Spin>
                    <div class="captcha-refresh-hint">
                      点击刷新
                    </div>
                  </div>
                </div>
              </FormItem>

              <!-- 记住账号和忘记密码 -->
              <div class="form-options">
                <Checkbox v-model:checked="formData.remember">
                  记住账号
                </Checkbox>
                <a class="forgot-password" href="#">忘记密码 ?</a>
              </div>
            </div>
          </Form>

          <!-- 登录按钮 -->
          <Button type="primary" class="login-button" size="large" @click="handleLogin">
            登录
          </Button>
        </template>

        <!-- 短信验证码登录表单 -->
        <template v-if="loginType === 'sms'">
          <Form ref="smsFormRef" :model="smsFormData" :rules="smsRules" layout="vertical" class="login-form" @keydown.enter.prevent="handleSmsLogin">
            <div class="form-inputs">
              <!-- 手机号输入框 -->
              <FormItem name="phone" class="form-item-no-margin">
                <Input v-model:value="smsFormData.phone" class="login-input" placeholder="请输入手机号" size="large" @blur="handlePhoneBlur">
                  <template #prefix>
                    <PhoneOutlined />
                  </template>
                </Input>
              </FormItem>

              <!-- 租户选择（输入手机号后自动查询） -->
              <FormItem v-if="smsTenantLoaded && smsTenants.length > 1" class="form-item-no-margin">
                <div class="select-prefix-wrapper">
                  <ApartmentOutlined class="select-prefix-icon" />
                  <Select
                    v-model:value="smsTenantId"
                    class="login-input select-with-prefix"
                    placeholder="请选择租户"
                    size="large"
                    :loading="smsTenantLoading"
                    :options="smsTenants.map(t => ({
                      label: t.forbidden === 1 ? `${t.nameCn} (已禁用)` : t.nameCn,
                      value: t.id,
                      disabled: t.forbidden === 1,
                    }))"
                  />
                </div>
              </FormItem>

              <!-- 图形验证码（防刷，连续输错3次短信验证码后出现） -->
              <FormItem v-if="smsCaptchaRequired" class="form-item-no-margin">
                <div class="sms-captcha-section">
                  <Input
                    v-model:value="smsCaptchaCode"
                    placeholder="请输入图形验证码"
                    size="large"
                    :disabled="smsCaptchaVerified"
                  >
                    <template #prefix>
                      <SafetyOutlined />
                    </template>
                  </Input>
                  <div class="captcha-image-wrapper" @click="loadSmsCaptcha">
                    <Spin :spinning="smsCaptchaLoading" size="small">
                      <img v-if="smsCaptchaImage" :src="smsCaptchaImage" alt="验证码" class="captcha-image">
                    </Spin>
                  </div>
                  <Button
                    type="primary"
                    size="large"
                    :disabled="smsCaptchaVerified || !smsCaptchaCode"
                    :loading="smsCaptchaChecking"
                    @click="confirmSmsCaptcha"
                  >
                    {{ smsCaptchaVerified ? '已确认' : '确认' }}
                  </Button>
                </div>
              </FormItem>

              <!-- 短信验证码输入框 -->
              <FormItem name="smsCode" class="form-item-no-margin">
                <div class="sms-code-section">
                  <Input v-model:value="smsFormData.smsCode" class="captcha-input" placeholder="请输入验证码" size="large" :maxlength="6">
                    <template #prefix>
                      <MessageOutlined />
                    </template>
                  </Input>
                  <Button
                    class="sms-code-btn"
                    size="large"
                    :disabled="(smsCaptchaRequired && !smsCaptchaVerified) || smsCodeSending"
                    @click="handleSendSmsCode"
                  >
                    {{ smsCodeSending ? `${smsCountdown}s后重新获取` : '获取验证码' }}
                  </Button>
                </div>
              </FormItem>

              <!-- 收不到验证码提示 -->
              <div class="form-options">
                <span class="sms-hint">收不到验证码？请联系管理员</span>
              </div>
            </div>
          </Form>

          <!-- 短信登录按钮 -->
          <Button type="primary" class="login-button" size="large" :loading="smsLoading" @click="handleSmsLogin">
            登录
          </Button>
        </template>

        <!-- 版权信息 -->
        <!-- <div class="copyright">
          Copyright © 2023 楚禹数字平台 All Rights Reserved
        </div> -->
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
.login-page {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  height: 100vh;
  width: 100%;
  overflow: hidden;

  .login-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    z-index: 0;
    background-color: #eaebf7;
  }

  .company-logo {
    position: absolute;
    right: 48px;
    top: 32px;
    display: flex;
    align-items: center;
    gap: 16px;
    z-index: 2;

    .logo-box {
      height: 50px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 2px;

      img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }

    .company-name {
      height: 40px;
      display: flex;
      align-items: center;

      img {
        height: 100%;
        width: auto;
      }
    }
  }

  .login-form-panel {
    position: relative;
    width: 480px;
    height: 100vh;
    flex-shrink: 0;
    background: linear-gradient(180deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.1) 100%);
    backdrop-filter: blur(12px) saturate(120%);
    -webkit-backdrop-filter: blur(12px) saturate(120%);
    padding: 120px 48px 48px;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    overflow: hidden;

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.04) 55%, rgba(255, 255, 255, 0.12) 100%);
      pointer-events: none;
    }

    .login-form-content {
      position: relative;
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 40px;
      flex: 1;
      z-index: 1;

      .title-section {
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: 100%;

        .title {
          display: flex;
          flex-direction: column;
          gap: 0;

          .welcome-text {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 24px;
            font-weight: 400;
            line-height: normal;
            color: #212529;
            margin: 0;
          }

          .system-title {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 32px;
            font-weight: 700;
            line-height: normal;
            color: #212529;
            margin: 0;
          }
        }

        .title-underline {
          width: 64px;
          height: 4px;
          background-color: var(--primary-color);
        }
      }

      .login-type-tabs {
        display: flex;
        gap: 40px;
        width: 100%;

        .tab-item {
          font-family: 'Microsoft YaHei', sans-serif;
          font-size: 16px;
          line-height: 24px;
          color: #737687;
          cursor: pointer;
          padding-bottom: 4px;
          transition: color 0.3s;

          &.active {
            color: #212529;
            font-weight: 700;
          }

          &:hover {
            color: #212529;
          }
        }
      }

      .login-form {
        width: 100%;

        :deep(.ant-form-item) {
          margin-bottom: 0;
        }
      }

      .form-item-no-margin {
        position: relative;

        :deep(.ant-form-item-control) {
          position: static;
        }

        :deep(.ant-form-item-control-input) {
          min-height: auto;
        }

        :deep(.ant-form-item-explain) {
          position: absolute;
          top: 100%;
          left: 0;
          min-height: 0;
          margin-top: 2px;
        }

        :deep(.ant-form-item-explain-error) {
          font-family: 'Microsoft YaHei', sans-serif;
          font-size: 12px;
          line-height: 20px;
          color: #ff4d4f;
        }
      }

      .form-inputs {
        display: flex;
        flex-direction: column;
        gap: 24px;
        width: 100%;

        :deep(.ant-form-item) {
          margin-bottom: 0;
        }

        .login-input {
          height: 40px;
          border-radius: 3px;
          font-size: 16px;
          line-height: 24px;

          :deep(.ant-input) {
            font-family: 'Microsoft YaHei', sans-serif;

            // 覆盖浏览器自动填充的背景颜色
            &:-webkit-autofill,
            &:-webkit-autofill:hover,
            &:-webkit-autofill:focus,
            &:-webkit-autofill:active {
              -webkit-box-shadow: 0 0 0 1000px white inset !important;
              box-shadow: 0 0 0 1000px white inset !important;
              -webkit-text-fill-color: inherit !important;
              transition: background-color 5000s ease-in-out 0s;
            }
          }

          :deep(.ant-input-prefix) {
            color: #b7c4cc;
          }

          :deep(.ant-select-selector) {
            height: 40px;
            border-radius: 3px;
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 16px;
            line-height: 24px;
          }
        }

        .select-prefix-wrapper {
          position: relative;

          .select-prefix-icon {
            position: absolute;
            left: 12px;
            top: 50%;
            transform: translateY(-50%);
            z-index: 1;
            color: #b7c4cc;
            font-size: 16px;
          }

          .select-with-prefix {
            :deep(.ant-select-selector) {
              padding-left: 36px;
            }
          }
        }

        .account-input-group {
          display: flex !important;
          width: 100%;

          .account-type-select {
            width: 105px;
            flex-shrink: 0;

            :deep(.ant-select-selector) {
              height: 40px;
              border-radius: 3px 0 0 3px;
              font-family: 'Microsoft YaHei', sans-serif;
              font-size: 14px;
              color: #212529;
              display: flex;
              align-items: center;
            }

            :deep(.ant-select-arrow) {
              color: #b7c4cc;
            }
          }

          .account-input {
            flex: 1;
            width: 0;
            height: 40px;

            :deep(.ant-input) {
              border-radius: 0 3px 3px 0;
            }
          }
        }

        .captcha-section {
          display: flex;
          gap: 12px;
          width: 100%;
          align-items: flex-start;

          .captcha-input {
            flex: 1;
            height: 40px;
            border-radius: 3px;
            font-size: 16px;
            line-height: 24px;

            :deep(.ant-input) {
              font-family: 'Microsoft YaHei', sans-serif;

              // 覆盖浏览器自动填充的背景颜色
              &:-webkit-autofill,
              &:-webkit-autofill:hover,
              &:-webkit-autofill:focus,
              &:-webkit-autofill:active {
                -webkit-box-shadow: 0 0 0 1000px white inset !important;
                box-shadow: 0 0 0 1000px white inset !important;
                -webkit-text-fill-color: inherit !important;
                transition: background-color 5000s ease-in-out 0s;
              }
            }

            :deep(.ant-input-prefix) {
              color: #b7c4cc;
            }
          }

          .captcha-image-wrapper {
            position: relative;
            width: 120px;
            height: 40px;
            flex-shrink: 0;
            border: 1px solid #dee1e3;
            border-radius: 3px;
            overflow: hidden;
            cursor: pointer;
            background: white;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: border-color 0.3s;

            &:hover {
              border-color: var(--primary-color);
            }

            :deep(.ant-spin-container) {
              width: 100%;
              height: 100%;
              display: flex;
              align-items: center;
              justify-content: center;
            }

            .captcha-image {
              width: 100%;
              height: 100%;
              object-fit: cover;
            }

            .captcha-refresh-hint {
              position: absolute;
              bottom: 0;
              left: 0;
              right: 0;
              background: rgba(0, 0, 0, 0.5);
              color: white;
              font-family: 'Microsoft YaHei', sans-serif;
              font-size: 10px;
              line-height: 16px;
              text-align: center;
              opacity: 0;
              transition: opacity 0.3s;
              pointer-events: none;
            }

            &:hover .captcha-refresh-hint {
              opacity: 1;
            }
          }
        }

        // 短信验证码行（验证码输入框 + 获取按钮）
        .sms-code-section {
          display: flex;
          gap: 12px;
          width: 100%;
          align-items: flex-start;

          .captcha-input {
            flex: 1;
            height: 40px;
            border-radius: 3px;
            font-size: 16px;
            line-height: 24px;

            :deep(.ant-input) {
              font-family: 'Microsoft YaHei', sans-serif;
            }

            :deep(.ant-input-prefix) {
              color: #b7c4cc;
            }
          }

          .sms-code-btn {
            width: 130px;
            height: 40px;
            flex-shrink: 0;
            border-radius: 3px;
            font-size: 13px;
            white-space: nowrap;
          }
        }

        .form-options {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;

          :deep(.ant-checkbox-wrapper) {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 14px;
            line-height: 22px;
            color: #212529;
          }

          .forgot-password {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 14px;
            line-height: 22px;
            color: var(--primary-color);
            text-decoration: none;

            &:hover {
              text-decoration: underline;
            }
          }

          .sms-hint {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 14px;
            line-height: 22px;
            color: #737687;
          }
        }
      }

      .login-button {
        width: 100%;
        height: 40px;
        border-radius: 3px;
        font-family: 'Microsoft YaHei', sans-serif;
        font-size: 16px;
        line-height: 24px;
        font-weight: 400;
      }

      .copyright {
        font-family: Arial, sans-serif;
        font-size: 14px;
        line-height: 22px;
        color: #737687;
        text-align: center;
        white-space: nowrap;
      }
    }
  }
}

// 短信图形验证码（防刷）内联样式
.sms-captcha-section {
  display: flex;
  gap: 12px;
  width: 100%;
  align-items: flex-start;

  :deep(.ant-input-affix-wrapper) {
    flex: 1;
    height: 40px;
    border-radius: 3px;
    font-size: 16px;
    line-height: 24px;

    .ant-input {
      font-family: 'Microsoft YaHei', sans-serif;
    }

    .ant-input-prefix {
      color: #b7c4cc;
    }
  }

  .captcha-image-wrapper {
    width: 120px;
    height: 40px;
    flex-shrink: 0;
    border: 1px solid #dee1e3;
    border-radius: 3px;
    overflow: hidden;
    cursor: pointer;
    background: white;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: border-color 0.3s;

    &:hover {
      border-color: var(--primary-color);
    }

    :deep(.ant-spin-nested-loading) {
      width: 100%;
      height: 100%;
    }

    :deep(.ant-spin-container) {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .captcha-image {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  :deep(.ant-btn) {
    height: 40px;
    flex-shrink: 0;
    border-radius: 3px;
    font-size: 14px;
  }
}

::global(.ant-modal-confirm-content) {
  max-width: 100% !important;
  width: 100%;
  margin-bottom: 16px;
}
</style>
