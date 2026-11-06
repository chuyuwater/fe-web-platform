<script setup lang="ts">
import type { Rule } from 'ant-design-vue/es/form'
import type { PasswdPolicyDTO } from '@/servers/user'
import { ApartmentOutlined, LockOutlined, MessageOutlined, PhoneOutlined, SafetyOutlined, UserOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Form, FormItem, Input, InputGroup, InputPassword, message, Modal, Select, SelectOption, Spin, Steps, Tooltip } from 'ant-design-vue'
import { computed, h, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { APP_TITLE, LOGIN_ACCOUNT_TYPES, LOGIN_BANNER, LOGIN_BG, LOGIN_LOGO, LOGIN_SHOW_FIRST_LOGIN, LOGIN_SKIN } from '@/config/site'
import {
  firstLoginSendCode,
  firstLoginSetPassword,
  firstLoginVerifyAccount,
  forgotResetPassword,
  forgotSendCode,
  forgotVerifyAccount,
  forgotVerifyCode,
  getCaptcha,
  getPasswdPolicyByTempToken,
  getSiteInfo,
  listAccountTenants,
  listSmsTenants,
  login,
  loginBySms,
  sendSmsCode,
} from '@/servers/user'
import { getRememberAccount, getToken, removeRememberAccount, setRememberAccount, setUserInfo } from '@/utils/storage'
import YlbsLoginView from './ylbs/YlbsLoginView.vue'

const props = withDefaults(defineProps<{ variant?: 'portal' | 'ylbs' }>(), {
  variant: 'portal',
})
const router = useRouter()

// ===== 租户皮肤 =====
// 版式由构建 mode 决定（VITE_LOGIN_SKIN），样式统一收敛在 src/styles/tenants/<skin>.less

// 整页回跳 redirect 期间置为 true：此时不渲染登录表单，只展示 loading，避免登录页闪现
const redirecting = ref(false)

// 第三方 OAuth2 授权流程的回跳地址只存在于 URL query（?redirect=），登录过程中任何
// 跳回 /login 的导航（如请求 401 拦截器、子应用登出事件、路由守卫）都会把 query 洗掉，
// 导致第二次登录成功后读不到 redirect、无法继续第三方授权流程。
// 因此进入登录页时把 redirect 备份到 sessionStorage（标签页级），query 丢失时恢复；
// 成功回跳授权页后清除备份，避免同一标签页后续的普通登录误用旧地址。
const OAUTH2_REDIRECT_KEY = 'oauth2_login_redirect'

// 本次登录最终要回跳的地址：优先取 URL query，query 被洗掉时回落到 sessionStorage 备份
let loginRedirect: string | undefined

// 登录成功后跳转：若存在 redirect 参数（OAuth2 授权流程未登录时由后端写入），
// 则整页回跳到该地址以继续授权；否则回首页
function goAfterLogin() {
  const queryRedirect = router.currentRoute.value.query.redirect as string | undefined
  const redirect = loginRedirect ?? queryRedirect
  if (redirect) {
    redirecting.value = true
    sessionStorage.removeItem(OAUTH2_REDIRECT_KEY)
    // redirect 为完整 URL（同域，如 /api/portal/v1/oauth2/authorize?...），
    // 需整页跳转交由后端继续处理授权流程，vue-router 无法匹配该后端路径。
    // 浏览器整页跳转无法携带 Authorization 头，故把 token 拼到 URL 上，
    // 由后端 OAuth2Controller 通过 token 参数 loginByToken 恢复登录态
    const token = getToken()
    if (token) {
      const sep = redirect.includes('?') ? '&' : '?'
      window.location.href = `${redirect}${sep}token=${encodeURIComponent(token)}`
    }
    else {
      window.location.href = redirect
    }
    return
  }
  router.push('/')
}

// OAuth2 免登回跳场景：URL 带 redirect（授权页地址）且 localStorage 已有有效 token 时，
// 说明用户在本平台已经登录过，无需再输用户名/密码，直接携带 token 回跳授权页由后端恢复登录态。
// 判定放在 setup 阶段同步执行（而非 onMounted），这样首帧就是 loading，不会先闪一下登录页。
// 用 sessionStorage 标记拦截“token 失效仍被后端退回 /login”的死循环：标记的值存本次 redirect，
// 只有同一条 redirect（如 A 系统免登回跳失败被退回）再次落到本页时才拦截并展示登录表单。
// 不同应用的授权流程（如 A 系统 iframe 嵌 B 系统，B 发起自己的 authorize）redirect 不同，
// 不会被 A 留下的标记误拦（sessionStorage 作用域是「标签页 × 源」，多个授权流程会共享同一份）。
const queryRedirect = router.currentRoute.value.query.redirect as string | undefined
if (queryRedirect) {
  // URL 上带 redirect：备份到 sessionStorage，防止后续导航洗掉 query 后丢失
  sessionStorage.setItem(OAUTH2_REDIRECT_KEY, queryRedirect)
  loginRedirect = queryRedirect
}
else {
  // URL 上不带 redirect（如登录失败后被 401 拦截器/路由守卫 push('/login') 洗掉 query）：
  // 从 sessionStorage 恢复备份，并同步写回 URL，保证登录成功后仍能回跳授权页
  const storedRedirect = sessionStorage.getItem(OAUTH2_REDIRECT_KEY)
  if (storedRedirect) {
    loginRedirect = storedRedirect
    router.replace({ query: { redirect: storedRedirect } })
  }
}

if (loginRedirect) {
  const autoLoginTriedKey = 'oauth2_auto_login_tried'
  const existingToken = getToken()
  if (existingToken && sessionStorage.getItem(autoLoginTriedKey) !== loginRedirect) {
    sessionStorage.setItem(autoLoginTriedKey, loginRedirect)
    goAfterLogin()
  }
  else {
    // 无 token，或同一条 redirect 已自动回跳过一次（token 失效被退回）：清标记并展示登录表单
    sessionStorage.removeItem(autoLoginTriedKey)
  }
}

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
const loginLoading = ref(false)

function handleLoginFormRef(mode: 'password' | 'sms', instance: unknown) {
  if (mode === 'password')
    formRef.value = instance
  else
    smsFormRef.value = instance
}

// 登录方式：password | sms
const loginType = ref<'password' | 'sms'>('password')

// 表单数据
const formData = ref({
  username: '',
  password: '',
  captchaCode: '',
  remember: false,
})

// ===== 密码登录租户选择相关状态 =====
// 用户输入账号/手机号/邮箱后查询其关联的租户，登录时一并提交 tenantId，
// 便于登录失败时后端把错误日志记录到正确的租户下
const loginTenantId = ref('')
const loginTenants = ref<{ id: string, nameCn: string, forbidden: number }[]>([])
const loginTenantLoading = ref(false)
const loginTenantLoaded = ref(false) // 是否已加载过租户列表

// 重置密码登录的租户选择
function resetLoginTenants() {
  loginTenants.value = []
  loginTenantId.value = ''
  loginTenantLoaded.value = false
}

// 校验当前输入的账号是否达到可查询租户的条件
function isUsernameQueryable(username: string) {
  if (!username)
    return false
  if (accountType.value === 'phone')
    return /^1\d{10}$/.test(username)
  if (accountType.value === 'email')
    return /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(username)
  return true
}

// 账号输入框失焦时查询可选租户
async function fetchLoginTenantsByUsername() {
  const username = formData.value.username?.trim()
  if (!isUsernameQueryable(username)) {
    resetLoginTenants()
    return
  }
  const params
    = accountType.value === 'phone'
      ? { phone: username }
      : accountType.value === 'email'
        ? { email: username }
        : { account: username }

  loginTenantLoading.value = true
  loginTenantLoaded.value = false
  try {
    const res = await listAccountTenants(params)
    if (res.status === 0 && res.data) {
      loginTenants.value = res.data
      loginTenantLoaded.value = true
      if (res.data.length === 1) {
        // 仅一个租户时自动选中，已禁用的也选中（后端登录时会提示）
        loginTenantId.value = res.data[0]!.id
      }
      else if (res.data.length === 0) {
        loginTenantId.value = ''
      }
      else {
        // 多租户时保持之前的选择或清空
        const exists = res.data.find(t => t.id === loginTenantId.value)
        if (!exists)
          loginTenantId.value = ''
      }
    }
  }
  catch {
    loginTenants.value = []
    loginTenantId.value = ''
  }
  finally {
    loginTenantLoading.value = false
  }
}

// 失焦时触发（保留显式交互入口）
function handleUsernameBlur() {
  void fetchLoginTenantsByUsername()
}

// 浏览器自动填充/回填记住账号时不会触发 input/blur 事件，
// 通过监听 username 变化（含程序赋值）来兜底查询租户，避免漏查
let usernameQueryTimer: ReturnType<typeof setTimeout> | undefined
watch(
  () => formData.value.username,
  () => {
    if (usernameQueryTimer)
      clearTimeout(usernameQueryTimer)
    usernameQueryTimer = setTimeout(() => {
      void fetchLoginTenantsByUsername()
    }, 300)
  },
)

// 切换账号类型时清除 username 校验，并重置租户选择
watch(accountType, () => {
  formRef.value?.clearValidate('username')
  resetLoginTenants()
  // 同一账号切换类型后需按新类型重新查询租户
  void fetchLoginTenantsByUsername()
})

// 账号变更时重置租户选择
watch(() => formData.value.username, () => {
  resetLoginTenants()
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
      }
      message.success('登录成功')
      // 登录成功，重置图形验证码状态
      smsCaptchaRequired.value = false
      smsCaptchaVerified.value = false
      goAfterLogin()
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
      // 检测账号未激活，跳转首次登录流程（沿用存量行为：短信登录始终由后端错误驱动）
      if (isFirstLoginRequired(res)) {
        openFirstLoginModal(smsFormData.value.phone)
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
          }
          message.success('登录成功')
          goAfterLogin()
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

// ═══════════════════════════════════════════════════════════
// 忘记密码流程（3 步）
// ═══════════════════════════════════════════════════════════
const forgotModalOpen = ref(false)
const forgotStep = ref(0)
const forgotLoading = ref(false)
const forgotTempToken = ref('')
const forgotExpireSeconds = ref(300)
const forgotCountdown = ref(0)
let forgotTimer: ReturnType<typeof setInterval> | null = null

const forgotFormRef = ref()
const forgotFormData = ref({
  account: '',
  phone: '',
  tenantId: '',
  smsCode: '',
  password: '',
  confirmPassword: '',
})
const forgotTenants = ref<{ id: string, nameCn: string, forbidden: number }[]>([])
const forgotTenantLoading = ref(false)
const forgotTenantLoaded = ref(false)
const forgotPasswdPolicy = ref<PasswdPolicyDTO | null>(null)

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
  forgotTenants.value = []
  forgotTenantLoaded.value = false
  forgotPasswdPolicy.value = null
}

async function handleForgotVerifyAccount() {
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
    if (res.status === 0 && res.data) {
      forgotPasswdPolicy.value = res.data
    }
  }
  catch {
    // 策略获取失败不影响流程，使用默认校验
  }
}

// ═══════════════════════════════════════════════════════════
// 密码策略实时校验
// ═══════════════════════════════════════════════════════════
/** 转义正则关键字；额外转义 -，避免其位于字符类 [...] 内时被当作范围运算符 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')
}

const forgotPwdChecks = computed(() => {
  const pwd = forgotFormData.value.password
  const policy = forgotPasswdPolicy.value
  const minLen = policy?.minLength ?? 8
  return {
    length: { label: `${minLen}-20位字符`, met: pwd.length >= minLen && pwd.length <= 20 },
    upper: { label: '包含大写字母（A-Z）', met: /[A-Z]/.test(pwd) },
    lower: { label: '包含小写字母（a-z）', met: /[a-z]/.test(pwd) },
    digit: { label: '包含数字（0-9）', met: /\d/.test(pwd) },
    special: { label: policy?.specialEnabled && policy?.specialChars ? `包含特殊字符（${policy.specialChars}）` : '包含特殊字符', met: policy?.specialEnabled ? new RegExp(`[${escapeRegExp(policy.specialChars)}]`).test(pwd) : true },
  }
})

const forgotPwdAllMet = computed(() => {
  const checks = forgotPwdChecks.value
  const policy = forgotPasswdPolicy.value
  return checks.length.met
    && (policy?.upperEnabled ? checks.upper.met : true)
    && (policy?.lowerEnabled ? checks.lower.met : true)
    && (policy?.digitEnabled ? checks.digit.met : true)
    && checks.special.met
})

// 手机号失焦时查询可选租户（忘记密码）
async function handleForgotPhoneBlur() {
  const phone = forgotFormData.value.phone?.trim()
  if (!phone || !/^1\d{10}$/.test(phone)) {
    return
  }
  forgotTenantLoading.value = true
  forgotTenantLoaded.value = false
  try {
    const res = await listSmsTenants(phone)
    if (res.status === 0 && res.data) {
      forgotTenants.value = res.data
      forgotTenantLoaded.value = true
      if (res.data.length === 1) {
        forgotFormData.value.tenantId = res.data[0]!.id
      }
      else if (res.data.length === 0) {
        forgotFormData.value.tenantId = ''
      }
      else {
        const exists = res.data.find(t => t.id === forgotFormData.value.tenantId)
        if (!exists)
          forgotFormData.value.tenantId = ''
      }
    }
  }
  catch {
    forgotTenants.value = []
    forgotFormData.value.tenantId = ''
  }
  finally {
    forgotTenantLoading.value = false
  }
}

// ═══════════════════════════════════════════════════════════
// 首次登录流程（3 步）
// ══════════════════════════════════════════════════════════
const firstLoginModalOpen = ref(false)
const firstLoginStep = ref(0)
const firstLoginLoading = ref(false)
const firstLoginTempToken = ref('')
const firstLoginCountdown = ref(0)
let firstLoginTimer: ReturnType<typeof setInterval> | null = null

const firstLoginFormRef = ref()
const firstLoginFormData = ref({
  account: '',
  phone: '',
  tenantId: '',
  smsCode: '',
  password: '',
  confirmPassword: '',
})
const firstLoginTenants = ref<{ id: string, nameCn: string, forbidden: number }[]>([])
const firstLoginTenantLoading = ref(false)
const firstLoginTenantLoaded = ref(false)
const firstLoginPasswdPolicy = ref<PasswdPolicyDTO | null>(null)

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
  firstLoginTenants.value = []
  firstLoginTenantLoaded.value = false
  firstLoginPasswdPolicy.value = null
}

async function handleFirstLoginVerifyAccount() {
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
    message.warning('请先验证身份')
    return
  }
  firstLoginLoading.value = true
  try {
    const res = await firstLoginSendCode(firstLoginTempToken.value, firstLoginFormData.value.phone)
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

async function handleFirstLoginSetPassword() {
  try {
    await firstLoginFormRef.value?.validateFields(['password', 'confirmPassword'])
  }
  catch {
    return
  }
  firstLoginLoading.value = true
  try {
    const res = await firstLoginSetPassword(
      firstLoginTempToken.value,
      firstLoginFormData.value.smsCode,
      firstLoginFormData.value.password,
    )
    if (res.status === 200 || res.status === 0) {
      if (res.data && !Array.isArray(res.data)) {
        setUserInfo(res.data)
      }
      message.success('密码设置成功，已自动登录')
      firstLoginModalOpen.value = false
      stopFirstLoginCountdown()
      goAfterLogin()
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
}

// 手机号失焦时查询可选租户（首次登录）
async function handleFirstLoginPhoneBlur() {
  const phone = firstLoginFormData.value.phone?.trim()
  if (!phone || !/^1\d{10}$/.test(phone)) {
    return
  }
  firstLoginTenantLoading.value = true
  firstLoginTenantLoaded.value = false
  try {
    const res = await listSmsTenants(phone)
    if (res.status === 0 && res.data) {
      firstLoginTenants.value = res.data
      firstLoginTenantLoaded.value = true
      if (res.data.length === 1) {
        firstLoginFormData.value.tenantId = res.data[0]!.id
      }
      else if (res.data.length === 0) {
        firstLoginFormData.value.tenantId = ''
      }
      else {
        const exists = res.data.find(t => t.id === firstLoginFormData.value.tenantId)
        if (!exists)
          firstLoginFormData.value.tenantId = ''
      }
    }
  }
  catch {
    firstLoginTenants.value = []
    firstLoginFormData.value.tenantId = ''
  }
  finally {
    firstLoginTenantLoading.value = false
  }
}

/** 获取密码策略（首次登录，凭临时凭证校验，租户以凭证绑定为准） */
async function fetchFirstLoginPasswdPolicy() {
  const tempToken = firstLoginTempToken.value
  if (!tempToken)
    return
  try {
    const res = await getPasswdPolicyByTempToken(tempToken)
    if (res.status === 0 && res.data) {
      firstLoginPasswdPolicy.value = res.data
    }
  }
  catch {
    // 策略获取失败不影响流程，使用默认校验
  }
}

const firstLoginPwdChecks = computed(() => {
  const pwd = firstLoginFormData.value.password
  const policy = firstLoginPasswdPolicy.value
  const minLen = policy?.minLength ?? 8
  return {
    length: { label: `${minLen}-20位字符`, met: pwd.length >= minLen && pwd.length <= 20 },
    upper: { label: '包含大写字母（A-Z）', met: /[A-Z]/.test(pwd) },
    lower: { label: '包含小写字母（a-z）', met: /[a-z]/.test(pwd) },
    digit: { label: '包含数字（0-9）', met: /\d/.test(pwd) },
    special: { label: policy?.specialEnabled && policy?.specialChars ? `包含特殊字符（${policy.specialChars}）` : '包含特殊字符', met: policy?.specialEnabled ? new RegExp(`[${escapeRegExp(policy.specialChars)}]`).test(pwd) : true },
  }
})

const firstLoginPwdAllMet = computed(() => {
  const checks = firstLoginPwdChecks.value
  const policy = firstLoginPasswdPolicy.value
  return checks.length.met
    && (policy?.upperEnabled ? checks.upper.met : true)
    && (policy?.lowerEnabled ? checks.lower.met : true)
    && (policy?.digitEnabled ? checks.digit.met : true)
    && checks.special.met
})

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
    // 回填的账号不会触发 input/blur，主动查询其关联租户
    void fetchLoginTenantsByUsername()
  }
})

// 处理登录
async function handleLogin() {
  if (loginLoading.value)
    return
  loginLoading.value = true
  try {
    const isValid = await formRef.value.validate().then(
      () => true,
      () => false,
    )
    if (!isValid)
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
      console.log('登录成功', res)

      // 存储登录信息到localStorage
      if (res.data && !Array.isArray(res.data)) {
        setUserInfo(res.data)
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

      // 跳转到首页 / 回跳授权页
      goAfterLogin()
    }
    else if (res.status === 100 && Array.isArray(res.data)) {
      // 多租户场景：弹出租户选择弹窗
      showTenantModal(res.data, loginParams)
    }
    else {
      // 租户隐藏「首次登录」入口时，由登录接口的「账号未激活」错误驱动弹出首登弹窗，
      // 避免未激活账号被完全堵死；入口可见时保持原行为（用户手动点入口）。
      if (shouldAutoOpenFirstLoginModal(res)) {
        openFirstLoginModal(formData.value.username)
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
          goAfterLogin()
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

// ===== 首次登录入口开关（租户级配置） =====
// 后端「账号未激活，请先完成首次登录密码设置」的业务错误码
const FIRST_LOGIN_REQUIRED_STATUS = 14

/** 登录接口是否明确要求走首次登录设密流程（优先按业务状态码，兼容文案变化） */
function isFirstLoginRequired(res: { status?: number, msg?: string }) {
  if (res?.status === FIRST_LOGIN_REQUIRED_STATUS)
    return true
  const msg = res?.msg || ''
  return msg.includes('未激活') || msg.includes('首次登录')
}

// 决策：接口成功以后端 showFirstLogin 为权威值；接口失败 / 异常 / 租户未确定时保持 env 兜底值，
// 不弹错误提示、不抛未处理异常。仅当后端明确返回 0 时隐藏，1 / null / 字段缺失均显示（兼容旧后端）。
// LOGIN_SHOW_FIRST_LOGIN 保留作首屏与兜底：env=false 时首屏仍隐藏。
const showFirstLogin = ref<boolean>(LOGIN_SHOW_FIRST_LOGIN)

/** 入口被租户配置隐藏时，是否应由「账号未激活」错误自动拉起首登弹窗 */
function shouldAutoOpenFirstLoginModal(res: { status?: number, msg?: string }) {
  return !showFirstLogin.value && isFirstLoginRequired(res)
}

// 按 tenantId 缓存「最近一次成功拉取」的显隐结果：同一租户（含切回已访问过的租户）
// 直接复用，不再发请求、不复位开关；失败不缓存，下次解析到该租户仍可重试。
const firstLoginCache = new Map<string, boolean>()
// 当前正在请求的租户，用于同一租户去重与丢弃已切换租户的旧响应
let requestingTenantId = ''

async function fetchFirstLoginVisibility(tenantId: string) {
  // 租户暂为空（切换登录方式、账号编辑导致 tenantId 短暂清空）：不做任何改变，
  // 保留已拉取到的后端结果与缓存，避免入口被错误复位为 env 默认值
  if (!tenantId)
    return

  // 缓存命中：直接复用成功结果，不发请求、不复位
  const cached = firstLoginCache.get(tenantId)
  if (cached !== undefined) {
    showFirstLogin.value = cached
    return
  }
  // 同一租户的请求正在进行中：跳过，避免重复 GET
  if (requestingTenantId === tenantId)
    return

  requestingTenantId = tenantId
  // 切换到未缓存的新租户：后端值到达前先回退 env 兜底值，接口成功再以后端为权威值覆盖
  showFirstLogin.value = LOGIN_SHOW_FIRST_LOGIN
  try {
    const res = await getSiteInfo(tenantId)
    // 请求返回时目标租户可能已切换，丢弃旧响应，避免覆盖新租户的判定
    if (requestingTenantId !== tenantId)
      return
    if (res.status === 0 && res.data) {
      const visible = res.data.showFirstLogin !== 0
      firstLoginCache.set(tenantId, visible)
      showFirstLogin.value = visible
    }
  }
  catch {
    // 免登录接口失败或异常：保持 env 兜底值，不弹错误提示、不抛未处理异常
  }
  finally {
    // 仅当本次仍是最新请求时释放去重标记，允许失败后重试
    if (requestingTenantId === tenantId)
      requestingTenantId = ''
  }
}

// 账号 / 手机号解析出租户后拉取免登录配置：只监听两个 tenantId，
// 不监听 loginType（切换登录方式不改变租户，不应触发复位或重复请求）；
// 回调内按当前登录方式读取对应 tenantId，覆盖所有需重新判定的场景。
watch(
  [loginTenantId, smsTenantId],
  () => {
    const tenantId = loginType.value === 'sms' ? smsTenantId.value : loginTenantId.value
    void fetchFirstLoginVisibility(tenantId)
  },
)
</script>

<template>
  <!-- 带 redirect 的整页回跳期间（含免登回跳）：只展示 loading，不渲染登录表单 -->
  <div v-if="redirecting" class="login-redirecting">
    <Spin size="large" />
    <p class="login-redirecting-tip">
      正在跳转，请稍候…
    </p>
  </div>
  <div v-else :class="props.variant === 'ylbs' ? 'ylbs-login-host' : 'login-page'" :data-skin="LOGIN_SKIN">
    <template v-if="props.variant !== 'ylbs'">
      <!-- 背景图片 -->
      <img :src="LOGIN_BG" class="login-bg">

      <!-- 右侧登录表单 -->
      <div class="login-form-panel">
        <!-- 品牌 Logo：默认皮肤绝对定位于页面右上角，卡片式皮肤随文档流排在卡片顶部 -->
        <div class="company-logo">
          <img :src="LOGIN_LOGO" :alt="APP_TITLE" class="logo-box">
        </div>

        <div class="login-form-content">
          <!-- 标题区域 -->
          <div class="title-section">
            <div class="title">
              <h3 class="welcome-text">
                欢迎登录
              </h3>
              <h2 class="system-title">
                <img :src="LOGIN_BANNER" :alt="APP_TITLE" class="logo-box">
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
                      <SelectOption v-for="item in LOGIN_ACCOUNT_TYPES" :key="item.value" :value="item.value">
                        {{ item.label }}
                      </SelectOption>
                    </Select>
                    <Input v-model:value="formData.username" class="login-input account-input" :placeholder="accountTypePlaceholder" size="large" @blur="handleUsernameBlur">
                      <template #prefix>
                        <UserOutlined />
                      </template>
                    </Input>
                  </InputGroup>
                </FormItem>

                <!-- 租户选择（输入账号/手机号/邮箱后自动查询） -->
                <FormItem v-if="loginTenantLoaded && loginTenants.length > 1" class="form-item-no-margin">
                  <div class="select-prefix-wrapper">
                    <ApartmentOutlined class="select-prefix-icon" />
                    <Select
                      v-model:value="loginTenantId"
                      class="login-input select-with-prefix"
                      placeholder="请选择租户"
                      size="large"
                      :loading="loginTenantLoading"
                      :options="loginTenants.map(t => ({
                        label: t.forbidden === 1 ? `${t.nameCn} (已禁用)` : t.nameCn,
                        value: t.id,
                        disabled: t.forbidden === 1,
                      }))"
                    />
                  </div>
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
                  <div class="form-links">
                    <a v-if="showFirstLogin" class="forgot-password" @click.prevent="openFirstLoginModal('')">首次登录</a>
                    <a class="forgot-password" @click.prevent="openForgotModal">忘记密码 ?</a>
                  </div>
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
                  <span class="sms-hint">收不到验证码？请联系<Tooltip title="管理员电话：18720232389"><span class="sms-hint-link">管理员</span></Tooltip></span>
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
    </template>

    <YlbsLoginView
      v-else
      v-model:form-data="formData"
      v-model:sms-form-data="smsFormData"
      :login-type="loginType"
      :account-type="accountType"
      :account-type-placeholder="accountTypePlaceholder || '请输入账号'"
      :rules="rules"
      :login-tenants="loginTenants"
      :login-tenant-loading="loginTenantLoading"
      :login-tenant-loaded="loginTenantLoaded"
      :login-tenant-id="loginTenantId"
      :captcha-image="captchaImage"
      :captcha-loading="captchaLoading"
      :login-loading="loginLoading"
      :show-first-login="showFirstLogin"
      :sms-rules="smsRules"
      :sms-tenant-id="smsTenantId"
      :sms-tenants="smsTenants"
      :sms-tenant-loading="smsTenantLoading"
      :sms-tenant-loaded="smsTenantLoaded"
      :sms-loading="smsLoading"
      :sms-code-sending="smsCodeSending"
      :sms-countdown="smsCountdown"
      :sms-captcha-required="smsCaptchaRequired"
      :sms-captcha-verified="smsCaptchaVerified"
      :sms-captcha-image="smsCaptchaImage"
      :sms-captcha-code="smsCaptchaCode"
      :sms-captcha-loading="smsCaptchaLoading"
      :sms-captcha-checking="smsCaptchaChecking"
      @update:login-type="loginType = $event"
      @update:account-type="accountType = $event"
      @update:login-tenant-id="loginTenantId = $event"
      @update:sms-tenant-id="smsTenantId = $event"
      @update:sms-captcha-code="smsCaptchaCode = $event"
      @form-ref="handleLoginFormRef"
      @username-blur="handleUsernameBlur"
      @phone-blur="handlePhoneBlur"
      @refresh-captcha="refreshCaptcha"
      @load-sms-captcha="loadSmsCaptcha"
      @confirm-sms-captcha="confirmSmsCaptcha"
      @send-sms-code="handleSendSmsCode"
      @login="handleLogin"
      @sms-login="handleSmsLogin"
      @first-login="openFirstLoginModal('')"
      @forgot-password="openForgotModal"
    />

    <!-- 忘记密码弹窗 -->
    <Modal
      v-model:open="forgotModalOpen"
      title="忘记密码"
      :footer="null"
      :closable="true"
      :mask-closable="false"
      width="520px"
      @cancel="handleForgotCancel"
    >
      <Steps :current="forgotStep" class="forgot-steps">
        <Steps.Step title="验证账号" />
        <Steps.Step title="验证码" />
        <Steps.Step title="设置密码" />
      </Steps>

      <Form ref="forgotFormRef" :model="forgotFormData" :rules="forgotRules" layout="vertical" class="forgot-form">
        <!-- 步骤0：验证账号 -->
        <template v-if="forgotStep === 0">
          <FormItem label="账号" name="account">
            <Input v-model:value="forgotFormData.account" placeholder="请输入账号" />
          </FormItem>
          <FormItem label="手机号" name="phone">
            <Input v-model:value="forgotFormData.phone" placeholder="请输入手机号" @blur="handleForgotPhoneBlur" />
          </FormItem>
          <FormItem v-if="forgotTenantLoaded && forgotTenants.length > 1" label="租户" name="tenantId">
            <Select v-model:value="forgotFormData.tenantId" placeholder="请选择租户" :loading="forgotTenantLoading">
              <SelectOption v-for="t in forgotTenants" :key="t.id" :value="t.id" :disabled="t.forbidden === 1">
                {{ t.forbidden === 1 ? `${t.nameCn} (已禁用)` : t.nameCn }}
              </SelectOption>
            </Select>
          </FormItem>
          <div class="modal-actions">
            <Button @click="handleForgotCancel">
              取消
            </Button>
            <Button type="primary" :loading="forgotLoading" @click="handleForgotVerifyAccount">
              下一步
            </Button>
          </div>
        </template>

        <!-- 步骤1：发送验证码 + 校验验证码 -->
        <template v-else-if="forgotStep === 1">
          <div class="step-info">
            已向手机号 <strong>{{ forgotFormData.phone }}</strong> 发送验证码
          </div>
          <FormItem label="验证码" name="smsCode">
            <div class="sms-code-row">
              <Input v-model:value="forgotFormData.smsCode" placeholder="请输入6位验证码" :maxlength="6" class="sms-code-input" />
              <Button :loading="forgotLoading" :disabled="forgotCountdown > 0" @click="handleForgotSendCode">
                {{ forgotCountdown > 0 ? `${forgotCountdown}s后重新获取` : '重新发送验证码' }}
              </Button>
            </div>
          </FormItem>
          <div class="modal-actions">
            <Button @click="forgotStep = 0">
              上一步
            </Button>
            <Button type="primary" :loading="forgotLoading" @click="handleForgotVerifyCode">
              下一步
            </Button>
          </div>
        </template>

        <!-- 步骤2：设置密码 -->
        <template v-else-if="forgotStep === 2">
          <FormItem label="新密码" name="password">
            <InputPassword v-model:value="forgotFormData.password" placeholder="请输入新密码" />
          </FormItem>
          <!-- 密码要求实时校验 -->
          <div v-if="forgotPasswdPolicy" class="pwd-requirements">
            <div class="pwd-req-title">
              密码需满足以下要求：
            </div>
            <div class="pwd-req-list">
              <div class="pwd-req-item" :class="{ met: forgotPwdChecks.length.met }">
                <span class="pwd-req-icon">{{ forgotPwdChecks.length.met ? '✓' : '○' }}</span>
                {{ forgotPwdChecks.length.label }}
              </div>
              <div v-if="forgotPasswdPolicy.upperEnabled" class="pwd-req-item" :class="{ met: forgotPwdChecks.upper.met }">
                <span class="pwd-req-icon">{{ forgotPwdChecks.upper.met ? '✓' : '○' }}</span>
                {{ forgotPwdChecks.upper.label }}
              </div>
              <div v-if="forgotPasswdPolicy.lowerEnabled" class="pwd-req-item" :class="{ met: forgotPwdChecks.lower.met }">
                <span class="pwd-req-icon">{{ forgotPwdChecks.lower.met ? '✓' : '○' }}</span>
                {{ forgotPwdChecks.lower.label }}
              </div>
              <div v-if="forgotPasswdPolicy.digitEnabled" class="pwd-req-item" :class="{ met: forgotPwdChecks.digit.met }">
                <span class="pwd-req-icon">{{ forgotPwdChecks.digit.met ? '✓' : '○' }}</span>
                {{ forgotPwdChecks.digit.label }}
              </div>
              <div v-if="forgotPasswdPolicy.specialEnabled" class="pwd-req-item" :class="{ met: forgotPwdChecks.special.met }">
                <span class="pwd-req-icon">{{ forgotPwdChecks.special.met ? '✓' : '○' }}</span>
                {{ forgotPwdChecks.special.label }}
              </div>
            </div>
          </div>
          <FormItem label="确认密码" name="confirmPassword">
            <InputPassword v-model:value="forgotFormData.confirmPassword" placeholder="请再次输入新密码" />
          </FormItem>
          <div class="modal-actions">
            <Button @click="forgotStep = 1">
              上一步
            </Button>
            <Button type="primary" :loading="forgotLoading" :disabled="!forgotPwdAllMet" @click="handleForgotResetPassword">
              完成
            </Button>
          </div>
        </template>
      </Form>
    </Modal>

    <!-- 首次登录弹窗 -->
    <Modal
      v-model:open="firstLoginModalOpen"
      title="首次登录 - 设置密码"
      :footer="null"
      :closable="true"
      :mask-closable="false"
      width="520px"
      @cancel="handleFirstLoginCancel"
    >
      <Steps :current="firstLoginStep" class="first-login-steps">
        <Steps.Step title="身份验证" />
        <Steps.Step title="发送验证码" />
        <Steps.Step title="设置密码" />
      </Steps>

      <Form ref="firstLoginFormRef" :model="firstLoginFormData" :rules="firstLoginRules" layout="vertical" class="first-login-form">
        <!-- 步骤0：身份验证 -->
        <template v-if="firstLoginStep === 0">
          <FormItem label="账号" name="account">
            <Input v-model:value="firstLoginFormData.account" placeholder="请输入账号" />
          </FormItem>
          <FormItem label="手机号" name="phone">
            <Input v-model:value="firstLoginFormData.phone" placeholder="请输入手机号" @blur="handleFirstLoginPhoneBlur" />
          </FormItem>
          <FormItem v-if="firstLoginTenantLoaded && firstLoginTenants.length > 1" label="租户" name="tenantId">
            <Select v-model:value="firstLoginFormData.tenantId" placeholder="请选择租户" :loading="firstLoginTenantLoading">
              <SelectOption v-for="t in firstLoginTenants" :key="t.id" :value="t.id" :disabled="t.forbidden === 1">
                {{ t.forbidden === 1 ? `${t.nameCn} (已禁用)` : t.nameCn }}
              </SelectOption>
            </Select>
          </FormItem>
          <div class="modal-actions">
            <Button @click="handleFirstLoginCancel">
              取消
            </Button>
            <Button type="primary" :loading="firstLoginLoading" @click="handleFirstLoginVerifyAccount">
              下一步
            </Button>
          </div>
        </template>

        <!-- 步骤1：发送验证码 -->
        <template v-else-if="firstLoginStep === 1">
          <div class="step-info">
            已向手机号 <strong>{{ firstLoginFormData.phone }}</strong> 发送验证码
          </div>
          <FormItem label="验证码" name="smsCode">
            <div style="display: flex; gap: 8px; align-items: flex-start;">
              <Input v-model:value="firstLoginFormData.smsCode" placeholder="请输入6位验证码" :maxlength="6" style="flex: 1;" />
              <Button :loading="firstLoginLoading" :disabled="firstLoginCountdown > 0" @click="handleFirstLoginSendCode">
                {{ firstLoginCountdown > 0 ? `${firstLoginCountdown}s后重新获取` : '发送验证码' }}
              </Button>
            </div>
          </FormItem>
          <div class="modal-actions">
            <Button @click="firstLoginStep = 0">
              上一步
            </Button>
            <Button type="primary" @click="handleFirstLoginNext">
              下一步
            </Button>
          </div>
        </template>

        <!-- 步骤2：设置密码 -->
        <template v-else-if="firstLoginStep === 2">
          <FormItem label="密码" name="password">
            <InputPassword v-model:value="firstLoginFormData.password" placeholder="请输入密码" />
          </FormItem>
          <!-- 密码要求实时校验 -->
          <div v-if="firstLoginPasswdPolicy" class="pwd-requirements">
            <div class="pwd-req-title">
              密码需满足以下要求：
            </div>
            <div class="pwd-req-list">
              <div class="pwd-req-item" :class="{ met: firstLoginPwdChecks.length.met }">
                <span class="pwd-req-icon">{{ firstLoginPwdChecks.length.met ? '✓' : '○' }}</span>
                {{ firstLoginPwdChecks.length.label }}
              </div>
              <div v-if="firstLoginPasswdPolicy.upperEnabled" class="pwd-req-item" :class="{ met: firstLoginPwdChecks.upper.met }">
                <span class="pwd-req-icon">{{ firstLoginPwdChecks.upper.met ? '✓' : '○' }}</span>
                {{ firstLoginPwdChecks.upper.label }}
              </div>
              <div v-if="firstLoginPasswdPolicy.lowerEnabled" class="pwd-req-item" :class="{ met: firstLoginPwdChecks.lower.met }">
                <span class="pwd-req-icon">{{ firstLoginPwdChecks.lower.met ? '✓' : '○' }}</span>
                {{ firstLoginPwdChecks.lower.label }}
              </div>
              <div v-if="firstLoginPasswdPolicy.digitEnabled" class="pwd-req-item" :class="{ met: firstLoginPwdChecks.digit.met }">
                <span class="pwd-req-icon">{{ firstLoginPwdChecks.digit.met ? '✓' : '○' }}</span>
                {{ firstLoginPwdChecks.digit.label }}
              </div>
              <div v-if="firstLoginPasswdPolicy.specialEnabled" class="pwd-req-item" :class="{ met: firstLoginPwdChecks.special.met }">
                <span class="pwd-req-icon">{{ firstLoginPwdChecks.special.met ? '✓' : '○' }}</span>
                {{ firstLoginPwdChecks.special.label }}
              </div>
            </div>
          </div>
          <FormItem label="确认密码" name="confirmPassword">
            <InputPassword v-model:value="firstLoginFormData.confirmPassword" placeholder="请再次输入密码" />
          </FormItem>
          <div class="modal-actions">
            <Button @click="firstLoginStep = 1">
              上一步
            </Button>
            <Button type="primary" :loading="firstLoginLoading" :disabled="firstLoginPasswdPolicy !== null && !firstLoginPwdAllMet" @click="handleFirstLoginSetPassword">
              完成
            </Button>
          </div>
        </template>
      </Form>
    </Modal>
  </div>
</template>

<style scoped lang="less">
.ylbs-login-host {
  display: block;
  width: 100%;
  height: 100vh;
  height: 100svh;
  overflow: hidden;
}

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

          .form-links {
            display: flex;
            gap: 12px;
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

            .sms-hint-link {
              color: #1677ff;
              cursor: pointer;

              &:hover {
                text-decoration: underline;
              }
            }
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

// 忘记密码 / 首次登录弹窗样式
.forgot-steps,
.first-login-steps {
  margin-bottom: 24px;

  :deep(.ant-steps-item-title) {
    font-size: 14px;
  }
}

.forgot-form,
.first-login-form {
  :deep(.ant-form-item) {
    margin-bottom: 16px;
  }
}

.step-info {
  padding: 12px 16px;
  background: #f5f5f5;
  border-radius: 4px;
  margin-bottom: 16px;
  font-size: 14px;
  color: #333;
}

.pwd-requirements {
  background: #f5f7fa;
  border-radius: 6px;
  padding: 16px;
  margin-bottom: 16px;

  .pwd-req-title {
    font-size: 14px;
    font-weight: 600;
    color: #333;
    margin-bottom: 12px;
  }

  .pwd-req-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .pwd-req-item {
    font-size: 13px;
    color: #999;
    display: flex;
    align-items: center;
    gap: 8px;
    transition: color 0.2s;

    &.met {
      color: #52c41a;
    }

    .pwd-req-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      font-size: 11px;
      flex-shrink: 0;
    }
  }
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 24px;

  .ant-btn {
    min-width: 80px;
  }
}

.sms-code-row {
  display: flex;
  gap: 12px;
  align-items: center;

  .sms-code-input {
    flex: 1;
  }
}

.login-redirecting {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  width: 100vw;
  height: 100vh;
  background-color: #f0f2f5;

  .login-redirecting-tip {
    margin: 0;
    color: #00000073;
    font-size: 14px;
  }
}
</style>

<!-- 租户皮肤样式，作用域限定在 .login-page[data-skin='<skin>'] 内 -->
<style scoped lang="less" src="../styles/tenants/shuifa.less"></style>
