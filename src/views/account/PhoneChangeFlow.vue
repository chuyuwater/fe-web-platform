<script setup lang="ts">
import type { PhoneChangeResultDTO, PhoneSyncCandidateDTO, PhoneSyncTenantDTO } from '@/servers/user'
import { Button, Checkbox, CheckboxGroup, Input, InputPassword, message, Modal, Spin, Steps } from 'ant-design-vue'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { clearLoginTarget } from '@/router/navigation'
import {
  cancelPhoneChange,
  changePhone,
  getPhoneContext,
  getUserInfo,
  logout,
  sendPhoneChangeCode,
  verifyPhonePassword,
} from '@/servers/user'
import { clearVisualHeaders } from '@/utils/jimuHeaders'
import { maskPhone, PHONE_PATTERN } from '@/utils/phone'
import { removeToken, removeUserInfo } from '@/utils/storage'

interface DefineEmits {
  (e: 'done', payload: { newPhoneMasked: string }): void
  (e: 'cancel'): void
}

const emit = defineEmits<DefineEmits>()

const visible = ref(false)
const loadingContext = ref(false)
/** 0=身份验证 1=输入新号码 2=验证完成 */
const step = ref<0 | 1 | 2>(0)

const phoneMasked = ref('')
/** 当前绑定号明文，仅用于前端校验「新号不得与当前号相同」 */
const currentPhone = ref('')

// 步骤一：身份验证
const pwdInput = ref('')
const passwordError = ref('')
const verifying = ref(false)
const passwordToken = ref('')

// 步骤二：新号验证
const newPhone = ref('')
const newPhoneError = ref('')
const smsCode = ref('')
const smsCodeError = ref('')
const smsCodeInputRef = ref<{ focus?: () => void } | null>(null)
const codeExpanded = ref(false)
const sendingCode = ref(false)
const submitting = ref(false)
const countdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

// 跨租户同步换绑
const syncCandidates = ref<PhoneSyncCandidateDTO[]>([])
const selectedTenantIds = ref<string[]>([])

// 步骤三：结果
const changeResult = ref<PhoneChangeResultDTO | null>(null)

/** 用于丢弃关闭/重置后返回的过期响应 */
let flowSession = 0

const sendCodeText = computed(() => {
  if (countdown.value > 0)
    return `${countdown.value}s后重发`
  return codeExpanded.value ? '重新发送' : '发送验证码'
})

const newPhoneMaskedDisplay = computed(() => changeResult.value?.newPhoneMasked || maskPhone(newPhone.value))

// unsyncedTenants 与 failedTenants 均为未同步账号，合并去重展示；
// 并补充发码预检阶段已不可同步的候选（占用/中台维护）及本次未勾选的候选
const unsyncedTenants = computed<PhoneSyncTenantDTO[]>(() => {
  const map = new Map<string, PhoneSyncTenantDTO>()
  const result = changeResult.value
  if (!result)
    return []
  for (const item of [...(result.unsyncedTenants || []), ...(result.failedTenants || [])]) {
    if (item?.tenantId && !map.has(item.tenantId))
      map.set(item.tenantId, item)
  }
  const syncedIds = new Set((result.syncedTenants || []).map(item => item.tenantId))
  for (const candidate of syncCandidates.value) {
    if (!candidate?.tenantId || syncedIds.has(candidate.tenantId) || map.has(candidate.tenantId))
      continue
    const reason = candidate.reason
      || (candidate.occupied || candidate.syncAllowed === false
        ? '该租户下新号已被占用，无法同步'
        : '本次未勾选同步')
    map.set(candidate.tenantId, {
      tenantId: candidate.tenantId,
      tenantName: candidate.tenantName,
      reason,
    })
  }
  return [...map.values()]
})

function isCandidateSelectable(item: PhoneSyncCandidateDTO): boolean {
  return item.syncAllowed !== false && !item.occupied
}

function candidateBlockedReason(item: PhoneSyncCandidateDTO): string {
  return item.reason || '该租户下新号已被占用，无法同步'
}

const unsyncedTenantNames = computed(() => unsyncedTenants.value.map(item => item.tenantName).join('、'))
const unsyncedReasonItems = computed(() => unsyncedTenants.value.filter(item => !!item.reason))

function resolveErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const data = (error as { response?: { data?: { msg?: string } } }).response?.data
    if (data?.msg)
      return data.msg
  }
  return fallback
}

function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
  countdown.value = 0
}

function startCountdown(seconds: number) {
  stopCountdown()
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60
  countdown.value = total
  countdownTimer = setInterval(() => {
    if (countdown.value <= 1) {
      countdown.value = 0
      stopCountdown()
    }
    else {
      countdown.value -= 1
    }
  }, 1000)
}

function clearCodeArea() {
  codeExpanded.value = false
  smsCode.value = ''
  smsCodeError.value = ''
  syncCandidates.value = []
  selectedTenantIds.value = []
  stopCountdown()
}

function clearStep2State() {
  newPhone.value = ''
  newPhoneError.value = ''
  clearCodeArea()
}
function resetState() {
  stopCountdown()
  flowSession += 1
  loadingContext.value = false
  step.value = 0
  phoneMasked.value = ''
  currentPhone.value = ''
  pwdInput.value = ''
  passwordError.value = ''
  verifying.value = false
  passwordToken.value = ''
  newPhoneError.value = ''
  smsCodeError.value = ''
  sendingCode.value = false
  submitting.value = false
  changeResult.value = null
  clearStep2State()
}

async function open() {
  resetState()
  const session = flowSession
  visible.value = true
  loadingContext.value = true
  try {
    const [ctxRes, userRes] = await Promise.all([
      getPhoneContext(),
      getUserInfo().catch(() => null),
    ])
    if (session !== flowSession)
      return
    if (ctxRes.status !== 0 || !ctxRes.data) {
      message.error(ctxRes.msg || '获取换绑信息失败')
      visible.value = false
      emit('cancel')
      return
    }
    if (!ctxRes.data.selfServiceAllowed) {
      message.warning('手机号由人事主数据维护，请联系管理员')
      visible.value = false
      emit('cancel')
      return
    }
    phoneMasked.value = ctxRes.data.phoneMasked || maskPhone(userRes?.data?.phone)
    currentPhone.value = userRes?.data?.phone || ''
  }
  catch (error) {
    if (session !== flowSession)
      return
    message.error(resolveErrorMessage(error, '获取换绑信息失败，请稍后重试'))
    visible.value = false
    emit('cancel')
  }
  finally {
    if (session === flowSession)
      loadingContext.value = false
  }
}

// ═══════════════════════════════════════════════════════════
// 步骤一：身份验证
// ═══════════════════════════════════════════════════════════

async function handleVerifyPassword() {
  if (verifying.value || loadingContext.value)
    return
  passwordError.value = ''
  if (!pwdInput.value) {
    passwordError.value = '请输入密码'
    return
  }
  verifying.value = true
  const session = flowSession
  try {
    const res = await verifyPhonePassword({ password: pwdInput.value })
    if (session !== flowSession)
      return
    if (res.status === 0 && res.data) {
      passwordToken.value = res.data.passwordToken
      passwordError.value = ''
      step.value = 1
    }
    else {
      const msg = res.msg || '密码错误，请重新输入'
      passwordError.value = msg
      message.error(msg)
    }
  }
  catch (error) {
    if (session !== flowSession)
      return
    message.error(resolveErrorMessage(error, '网络请求失败，请稍后重试'))
  }
  finally {
    if (session === flowSession)
      verifying.value = false
  }
}

function handleForgotPassword() {
  Modal.info({
    title: '忘记密码',
    content: '请退出登录后，在登录页点击「忘记密码」重置登录密码；重置成功后重新登录，再返回此处修改手机号。',
    okText: '我知道了',
  })
}

// ═══════════════════════════════════════════════════════════
// 步骤二：新号验证
// ═══════════════════════════════════════════════════════════

function validateNewPhone(): string {
  const phone = newPhone.value.trim()
  if (!phone) {
    newPhoneError.value = '请输入正确的11位手机号码'
    return ''
  }
  if (!PHONE_PATTERN.test(phone)) {
    newPhoneError.value = '请输入正确的11位手机号码'
    return ''
  }
  if (currentPhone.value && phone === currentPhone.value) {
    newPhoneError.value = '新手机号不能与当前手机号相同'
    return ''
  }
  newPhoneError.value = ''
  return phone
}

function collapseCodeArea() {
  if (!codeExpanded.value && !countdown.value && !syncCandidates.value.length)
    return
  clearCodeArea()
}

// 修改新号输入：已发验证码作废，收起验证码输入区并清空
watch(newPhone, () => {
  newPhoneError.value = ''
  collapseCodeArea()
})

watch(pwdInput, () => {
  passwordError.value = ''
})

watch(smsCode, () => {
  smsCodeError.value = ''
})

async function handleSendCode() {
  if (sendingCode.value || countdown.value > 0 || submitting.value)
    return
  const phone = validateNewPhone()
  if (!phone)
    return
  sendingCode.value = true
  const session = flowSession
  try {
    const res = await sendPhoneChangeCode({
      passwordToken: passwordToken.value,
      newPhone: phone,
    })
    if (session !== flowSession)
      return
    // 发码期间用户已修改新号输入：该验证码作废，不再展开验证码区
    if (newPhone.value.trim() !== phone)
      return
    if (res.status === 0 && res.data) {
      const candidates = res.data.syncCandidates || []
      syncCandidates.value = candidates
      // 默认全选可同步的候选账号；已冲突或被中台主数据维护的行置灰不可选
      selectedTenantIds.value = candidates.filter(isCandidateSelectable).map(item => item.tenantId)
      smsCode.value = ''
      smsCodeError.value = ''
      codeExpanded.value = true
      startCountdown(res.data.resendAfterSeconds)
      await nextTick()
      smsCodeInputRef.value?.focus?.()
    }
    else {
      message.error(res.msg || '验证码发送失败')
    }
  }
  catch (error) {
    if (session !== flowSession)
      return
    message.error(resolveErrorMessage(error, '网络请求失败，请稍后重试'))
  }
  finally {
    if (session === flowSession)
      sendingCode.value = false
  }
}

async function handleConfirmChange() {
  if (submitting.value || sendingCode.value)
    return
  const phone = validateNewPhone()
  const code = smsCode.value.trim()
  let hasError = !phone
  if (!/^\d{6}$/.test(code)) {
    smsCodeError.value = '请输入6位数字验证码'
    hasError = true
  }
  else {
    smsCodeError.value = ''
  }
  if (hasError)
    return

  submitting.value = true
  const session = flowSession
  try {
    const res = await changePhone({
      passwordToken: passwordToken.value,
      newPhone: phone,
      smsCode: code,
      syncTenantIds: selectedTenantIds.value,
      oldPhone: currentPhone.value || undefined,
    })
    if (session !== flowSession)
      return
    if (res.status === 0 && res.data) {
      changeResult.value = res.data
      stopCountdown()
      codeExpanded.value = false
      step.value = 2
    }
    else {
      message.error(res.msg || '修改失败，请重试')
    }
  }
  catch (error) {
    if (session !== flowSession)
      return
    message.error(resolveErrorMessage(error, '网络请求失败，请稍后重试'))
  }
  finally {
    if (session === flowSession)
      submitting.value = false
  }
}

async function invalidatePasswordToken(token: string) {
  if (!token)
    return
  try {
    const res = await cancelPhoneChange(token)
    if (res.status !== 0)
      message.error(res.msg || '操作失败，请重试')
  }
  catch (error) {
    message.error(resolveErrorMessage(error, '网络请求失败，请稍后重试'))
  }
}

function handleBackToStep1() {
  if (submitting.value || sendingCode.value)
    return
  const token = passwordToken.value
  // 回退即作废验证态：丢弃前端凭证并通知后端清理，同时忽略此前遗留的过期响应
  flowSession += 1
  passwordToken.value = ''
  pwdInput.value = ''
  passwordError.value = ''
  sendingCode.value = false
  submitting.value = false
  verifying.value = false
  clearStep2State()
  step.value = 0
  if (token)
    void invalidatePasswordToken(token)
}

// ═══════════════════════════════════════════════════════════
// 步骤三：成功页 / 取消 / 重新登录
// ═══════════════════════════════════════════════════════════

function handleLaterLogin() {
  const masked = newPhoneMaskedDisplay.value
  stopCountdown()
  flowSession += 1
  visible.value = false
  emit('done', { newPhoneMasked: masked })
}

async function handleRelogin() {
  stopCountdown()
  flowSession += 1
  visible.value = false
  try {
    await logout()
  }
  catch {
    // 后端登出失败不阻塞跳转登录页
  }
  removeUserInfo()
  clearLoginTarget()
  removeToken()
  clearVisualHeaders()
  window.location.href = '/login'
}

function doCancelFlow() {
  stopCountdown()
  flowSession += 1
  loadingContext.value = false
  const token = passwordToken.value
  passwordToken.value = ''
  visible.value = false
  if (token)
    void invalidatePasswordToken(token)
  emit('cancel')
}

function requestCancel() {
  if (step.value === 2) {
    // 已修改成功，直接返回个人信息弹窗并刷新手机号
    void handleLaterLogin()
    return
  }
  Modal.confirm({
    title: '确定要取消修改手机号吗？',
    okText: '确定',
    cancelText: '继续修改',
    onOk: () => {
      doCancelFlow()
    },
  })
}

onBeforeUnmount(() => {
  stopCountdown()
  flowSession += 1
})

defineExpose({
  open,
})
</script>

<template>
  <Modal
    :open="visible"
    title="修改手机号"
    :footer="null"
    :width="520"
    :mask-closable="false"
    @cancel="requestCancel"
  >
    <Spin :spinning="loadingContext">
      <div class="phone-flow">
        <div class="flow-intro">
          为了保障您的账号安全，修改手机号需要进行身份验证
        </div>

        <!-- 当前绑定手机号（脱敏展示） -->
        <div class="current-phone">
          <span class="current-phone-label">当前绑定手机号</span>
          <span class="current-phone-value">{{ phoneMasked || '--' }}</span>
        </div>

        <Steps :current="step" class="phone-steps">
          <Steps.Step title="身份验证" />
          <Steps.Step title="输入新号码" />
          <Steps.Step title="验证完成" />
        </Steps>

        <!-- 步骤一：身份验证 -->
        <div v-if="step === 0" class="step-panel">
          <div class="field-block">
            <label class="field-label">
              当前登录密码<span class="required">*</span>
            </label>
            <InputPassword
              v-model:value="pwdInput"
              placeholder="请输入当前登录密码"
              :status="passwordError ? 'error' : ''"
              autocomplete="off"
            />
            <div v-if="passwordError" class="field-error">
              {{ passwordError }}
            </div>
            <div class="field-hint">
              请输入您当前使用的登录密码以验证身份
              <a href="#" class="forgot-link" @click.prevent="handleForgotPassword">忘记密码？</a>
            </div>
          </div>
          <div class="flow-actions">
            <Button @click="requestCancel">
              取消
            </Button>
            <Button type="primary" :loading="verifying" @click="handleVerifyPassword">
              下一步
            </Button>
          </div>
        </div>

        <!-- 步骤二：输入新号码与验证 -->
        <div v-else-if="step === 1" class="step-panel">
          <div class="field-block">
            <label class="field-label">
              新手机号码<span class="required">*</span>
            </label>
            <div class="phone-input-row">
              <Input
                v-model:value="newPhone"
                placeholder="请输入新的手机号码"
                :maxlength="11"
                :status="newPhoneError ? 'error' : ''"
                :disabled="submitting"
                inputmode="numeric"
                class="phone-input"
              />
              <Button
                :loading="sendingCode"
                :disabled="countdown > 0"
                @click="handleSendCode"
              >
                {{ sendCodeText }}
              </Button>
            </div>
            <div v-if="newPhoneError" class="field-error">
              {{ newPhoneError }}
            </div>
          </div>

          <!-- 验证码输入区：发送成功后原地展开 -->
          <div class="code-collapse" :class="{ open: codeExpanded }">
            <div class="field-block">
              <label class="field-label">
                短信验证码<span class="required">*</span>
              </label>
              <Input
                ref="smsCodeInputRef"
                v-model:value="smsCode"
                placeholder="请输入6位验证码"
                :maxlength="6"
                :status="smsCodeError ? 'error' : ''"
                :disabled="!codeExpanded || submitting"
                inputmode="numeric"
              />
              <div v-if="smsCodeError" class="field-error">
                {{ smsCodeError }}
              </div>
              <div class="field-hint">
                验证码已发送至新手机号，请注意查收
              </div>
            </div>
          </div>

          <!-- 跨租户同步换绑面板：默认全选可取消，冲突行置灰 -->
          <div v-if="codeExpanded && syncCandidates.length > 0" class="sync-panel">
            <div class="sync-title">
              检测到以下账号也绑定了原手机号
            </div>
            <CheckboxGroup v-model:value="selectedTenantIds" class="sync-list">
              <div
                v-for="item in syncCandidates"
                :key="item.tenantId"
                class="sync-item"
                :class="{ occupied: !isCandidateSelectable(item) }"
              >
                <Checkbox :value="item.tenantId" :disabled="!isCandidateSelectable(item)">
                  {{ item.tenantName }}（账号 {{ item.accountMasked }}）
                </Checkbox>
                <div v-if="!isCandidateSelectable(item)" class="sync-item-hint">
                  {{ candidateBlockedReason(item) }}
                </div>
              </div>
            </CheckboxGroup>
            <div class="sync-hint">
              勾选后将一并更换为新手机号；取消勾选的账号仍绑定原手机号。
            </div>
          </div>

          <div class="flow-actions">
            <Button :disabled="submitting || sendingCode" @click="handleBackToStep1">
              上一步
            </Button>
            <Button type="primary" :loading="submitting" :disabled="sendingCode" @click="handleConfirmChange">
              确认修改
            </Button>
          </div>
        </div>

        <!-- 步骤三：完成 -->
        <div v-else class="success-page">
          <div class="success-icon">
            ✓
          </div>
          <h2>手机号更换成功</h2>
          <p class="success-desc">
            您的手机号已成功更新为 <strong>{{ newPhoneMaskedDisplay || '--' }}</strong>
          </p>

          <div v-if="unsyncedTenants.length > 0" class="unsynced-notice">
            <div class="notice-title">
              部分账号未同步
            </div>
            <p class="notice-text">
              以下账号仍绑定原手机号，登录或找回密码时仍需使用原手机号：{{ unsyncedTenantNames }}。
            </p>
            <ul v-if="unsyncedReasonItems.length > 0" class="notice-reasons">
              <li v-for="item in unsyncedReasonItems" :key="item.tenantId">
                {{ item.tenantName }}：{{ item.reason }}
              </li>
            </ul>
          </div>

          <p class="relogin-hint">
            为保障账号安全，建议您重新登录。
          </p>

          <div class="flow-actions success-actions">
            <Button @click="handleRelogin">
              立即重新登录
            </Button>
            <Button type="primary" @click="handleLaterLogin">
              稍后登录
            </Button>
          </div>
        </div>
      </div>
    </Spin>
  </Modal>
</template>

<style scoped lang="less">
.phone-flow {
  padding-top: 4px;
}

.flow-intro {
  color: #8c8c8c;
  font-size: 13px;
  line-height: 22px;
  margin-bottom: 16px;
}

.current-phone {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #fafafa;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  padding: 10px 14px;
  margin-bottom: 20px;
  font-size: 14px;

  .current-phone-label {
    color: #8c8c8c;
  }

  .current-phone-value {
    color: #262626;
    font-weight: 500;
    letter-spacing: 1px;
  }
}

.phone-steps {
  margin-bottom: 24px;

  :deep(.ant-steps-item-title) {
    font-size: 14px;
  }
}

.step-panel {
  min-height: 200px;
}

.field-block {
  margin-bottom: 16px;
}

.field-label {
  display: block;
  margin-bottom: 8px;
  color: #262626;
  font-size: 14px;
  font-weight: 500;

  .required {
    color: #ff4d4f;
    margin-left: 4px;
  }
}

.field-error {
  margin-top: 6px;
  color: #ff4d4f;
  font-size: 12px;
  line-height: 18px;
}

.field-hint {
  margin-top: 6px;
  color: #8c8c8c;
  font-size: 12px;
  line-height: 18px;

  .forgot-link {
    margin-left: 8px;
    color: var(--primary-color, #2a66c2);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}

.phone-input-row {
  display: flex;
  align-items: center;
  gap: 12px;

  .phone-input {
    flex: 1;
  }
}

// 验证码输入区：发送成功后原地展开（参考忘记密码引导页交互）
.code-collapse {
  overflow: hidden;
  max-height: 0;
  opacity: 0;
  transition: max-height 0.35s ease, opacity 0.35s ease;

  &.open {
    max-height: 220px;
    opacity: 1;
  }
}

.sync-panel {
  background: #f0f5ff;
  border: 1px solid #adc6ff;
  border-radius: 8px;
  padding: 14px 16px;
  margin-bottom: 16px;

  .sync-title {
    color: var(--primary-color, #2a66c2);
    font-size: 14px;
    font-weight: 500;
    margin-bottom: 8px;
  }

  .sync-list {
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  .sync-item {
    display: flex;
    flex-direction: column;
    padding: 4px 0;
    font-size: 13px;
    color: #262626;

    &.occupied {
      :deep(.ant-checkbox-wrapper) {
        color: #bfbfbf;
        cursor: not-allowed;
      }
    }

    .sync-item-hint {
      margin-left: 24px;
      margin-top: 2px;
      color: #ff4d4f;
      font-size: 12px;
      line-height: 18px;
    }
  }

  .sync-hint {
    margin-top: 8px;
    color: #8c8c8c;
    font-size: 12px;
    line-height: 18px;
  }
}

.flow-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 24px;

  :deep(.ant-btn) {
    min-width: 88px;
  }
}

.success-page {
  text-align: center;
  padding: 12px 0 4px;

  .success-icon {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    margin: 0 auto 16px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f6ffed;
    border: 1px solid #b7eb8f;
    color: #52c41a;
    font-size: 36px;
    font-weight: 600;
    line-height: 1;
  }

  h2 {
    color: #262626;
    font-size: 20px;
    font-weight: 600;
    margin-bottom: 12px;
  }

  .success-desc {
    color: #595959;
    font-size: 14px;
    line-height: 22px;
    margin-bottom: 20px;

    strong {
      color: #262626;
    }
  }

  .unsynced-notice {
    text-align: left;
    background: #fffbe6;
    border: 1px solid #ffe58f;
    border-radius: 8px;
    padding: 14px 16px;
    margin-bottom: 16px;

    .notice-title {
      color: #d48806;
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 6px;
    }

    .notice-text {
      margin: 0;
      color: #595959;
      font-size: 13px;
      line-height: 20px;
    }

    .notice-reasons {
      margin: 6px 0 0 18px;
      padding: 0;
      color: #8c8c8c;
      font-size: 12px;
      line-height: 18px;
    }
  }

  .relogin-hint {
    color: #8c8c8c;
    font-size: 13px;
    margin-bottom: 0;
  }

  .success-actions {
    justify-content: center;
    margin-top: 24px;
  }
}
</style>
