<script setup lang="ts">
import type { Rule } from 'ant-design-vue/es/form'
import { ApartmentOutlined, LockOutlined, MessageOutlined, PhoneOutlined, SafetyOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Form, FormItem, Input, InputGroup, InputPassword, Select, SelectOption, Spin } from 'ant-design-vue'
import mapBackground from '@/assets/ylbs-login-map.webp'

type LoginType = 'password' | 'sms'
type AccountType = 'account' | 'phone' | 'email'
interface Tenant {
  id: string
  nameCn: string
  forbidden: number
}

const props = defineProps<{
  loginType: LoginType
  accountType: AccountType
  accountTypePlaceholder: string
  rules: Record<string, Rule[]>
  loginTenants: Tenant[]
  loginTenantLoading: boolean
  loginTenantLoaded: boolean
  loginTenantId: string
  captchaImage: string
  captchaLoading: boolean
  loginLoading: boolean
  showFirstLogin: boolean
  smsRules: Record<string, Rule[]>
  smsTenantId: string
  smsTenants: Tenant[]
  smsTenantLoading: boolean
  smsTenantLoaded: boolean
  smsLoading: boolean
  smsCodeSending: boolean
  smsCountdown: number
  smsCaptchaRequired: boolean
  smsCaptchaVerified: boolean
  smsCaptchaImage: string
  smsCaptchaCode: string
  smsCaptchaLoading: boolean
  smsCaptchaChecking: boolean
}>()

const emit = defineEmits<{
  (event: 'update:loginType', value: LoginType): void
  (event: 'update:accountType', value: AccountType): void
  (event: 'update:loginTenantId', value: string): void
  (event: 'update:smsTenantId', value: string): void
  (event: 'update:smsCaptchaCode', value: string): void
  (event: 'formRef', mode: LoginType, instance: unknown): void
  (event: 'usernameBlur'): void
  (event: 'phoneBlur'): void
  (event: 'refreshCaptcha'): void
  (event: 'loadSmsCaptcha'): void
  (event: 'confirmSmsCaptcha'): void
  (event: 'sendSmsCode'): void
  (event: 'login'): void
  (event: 'smsLogin'): void
  (event: 'firstLogin'): void
  (event: 'forgotPassword'): void
}>()

const formData = defineModel<{ username: string, password: string, captchaCode: string, remember: boolean }>('formData', { required: true })
const smsFormData = defineModel<{ phone: string, smsCode: string }>('smsFormData', { required: true })

function registerForm(mode: LoginType, instance: unknown) {
  emit('formRef', mode, instance)
}

function updateAccountType(value: unknown) {
  if (value === 'account' || value === 'phone' || value === 'email')
    emit('update:accountType', value)
}

function updateTenantId(mode: 'password' | 'sms', value: unknown) {
  const tenantId = typeof value === 'string' ? value : ''
  if (mode === 'password')
    emit('update:loginTenantId', tenantId)
  else
    emit('update:smsTenantId', tenantId)
}
</script>

<template>
  <main class="login-shell" :style="{ backgroundImage: `url(${mapBackground})` }">
    <section class="login-card" aria-labelledby="login-title">
      <div class="login-heading">
        <h2 id="login-title">
          欢迎登录
        </h2>
        <h1 data-text="引隆补水数字孪生系统">
          引隆补水数字孪生系统
        </h1>
      </div>

      <div class="login-tabs" role="tablist" aria-label="登录方式">
        <button
          id="account-tab"
          class="login-tabs__tab"
          :class="{ 'is-active': props.loginType === 'password' }"
          type="button"
          role="tab"
          :aria-selected="props.loginType === 'password'"
          aria-controls="account-form"
          @click="emit('update:loginType', 'password')"
        >
          账号登录
        </button>
        <button
          id="phone-tab"
          class="login-tabs__tab"
          :class="{ 'is-active': props.loginType === 'sms' }"
          type="button"
          role="tab"
          :aria-selected="props.loginType === 'sms'"
          aria-controls="phone-form"
          @click="emit('update:loginType', 'sms')"
        >
          手机验证
        </button>
      </div>

      <template v-if="props.loginType === 'password'">
        <Form
          id="account-form"
          :ref="instance => registerForm('password', instance)"
          :model="formData"
          :rules="props.rules"
          class="login-form ylbs-form"
          layout="vertical"
          role="tabpanel"
          aria-labelledby="account-tab"
          @keydown.enter.prevent="emit('login')"
        >
          <label class="field-label" for="ylbs-username">账号</label>
          <FormItem name="username" class="ylbs-form-item">
            <InputGroup compact class="account-input-group">
              <Select
                :value="props.accountType"
                class="account-type-select"
                aria-label="账号类型"
                @update:value="updateAccountType"
              >
                <SelectOption value="account">
                  用户账号
                </SelectOption>
                <SelectOption value="phone">
                  手机号
                </SelectOption>
                <SelectOption value="email">
                  邮箱
                </SelectOption>
              </Select>
              <Input
                id="ylbs-username"
                :value="formData.username"
                class="account-input"
                :placeholder="props.accountTypePlaceholder"
                autocomplete="username"
                @update:value="formData = { ...formData, username: $event }"
                @blur="emit('usernameBlur')"
              />
            </InputGroup>
          </FormItem>

          <FormItem v-if="props.loginTenantLoaded && props.loginTenants.length > 1" class="ylbs-form-item">
            <div class="tenant-control">
              <ApartmentOutlined class="field-icon" />
              <Select
                :value="props.loginTenantId"
                class="tenant-select"
                placeholder="请选择租户"
                :loading="props.loginTenantLoading"
                :options="props.loginTenants.map(tenant => ({
                  label: tenant.forbidden === 1 ? `${tenant.nameCn} (已禁用)` : tenant.nameCn,
                  value: tenant.id,
                  disabled: tenant.forbidden === 1,
                }))"
                @update:value="updateTenantId('password', $event)"
              />
            </div>
          </FormItem>

          <label class="field-label" for="ylbs-password">密码</label>
          <FormItem name="password" class="ylbs-form-item">
            <div class="input-wrap">
              <LockOutlined class="field-icon" />
              <InputPassword
                id="ylbs-password"
                :value="formData.password"
                class="ylbs-input"
                placeholder="请输入密码"
                autocomplete="current-password"
                @update:value="formData = { ...formData, password: $event }"
              />
            </div>
          </FormItem>

          <label class="field-label" for="ylbs-captcha">验证码</label>
          <FormItem name="captchaCode" class="ylbs-form-item">
            <div class="captcha-row">
              <div class="input-wrap">
                <SafetyOutlined class="field-icon" />
                <Input
                  id="ylbs-captcha"
                  :value="formData.captchaCode"
                  class="ylbs-input"
                  placeholder="请输入验证码"
                  autocomplete="off"
                  @update:value="formData = { ...formData, captchaCode: $event }"
                />
              </div>
              <button class="captcha-image" type="button" title="点击刷新验证码" aria-label="刷新验证码" @click="emit('refreshCaptcha')">
                <Spin :spinning="props.captchaLoading" size="small">
                  <img v-if="props.captchaImage" :src="props.captchaImage" alt="图形验证码">
                  <span v-else>{{ props.captchaLoading ? '加载中…' : '点击重试' }}</span>
                </Spin>
              </button>
            </div>
            <p class="captcha-hint">
              点击验证码图片可刷新
            </p>
          </FormItem>

          <div class="form-options">
            <Checkbox :checked="formData.remember" class="remember-option" @update:checked="formData = { ...formData, remember: $event }">
              记住账号
            </Checkbox>
            <div class="form-links">
              <button v-if="props.showFirstLogin" class="text-action" type="button" @click="emit('firstLogin')">
                首次登录
              </button>
              <button class="text-action" type="button" @click="emit('forgotPassword')">
                忘记密码？
              </button>
            </div>
          </div>
        </Form>

        <Button type="primary" class="submit-button" size="large" :loading="props.loginLoading" @click="emit('login')">
          登 录 <span aria-hidden="true">→</span>
        </Button>
      </template>

      <template v-else>
        <Form
          id="phone-form"
          :ref="instance => registerForm('sms', instance)"
          :model="smsFormData"
          :rules="props.smsRules"
          class="login-form ylbs-form"
          layout="vertical"
          role="tabpanel"
          aria-labelledby="phone-tab"
          @keydown.enter.prevent="emit('smsLogin')"
        >
          <label class="field-label" for="ylbs-phone">手机号</label>
          <FormItem name="phone" class="ylbs-form-item">
            <div class="input-wrap">
              <PhoneOutlined class="field-icon" />
              <Input
                id="ylbs-phone"
                :value="smsFormData.phone"
                class="ylbs-input"
                placeholder="请输入绑定的手机号码"
                autocomplete="tel"
                inputmode="numeric"
                :maxlength="11"
                @update:value="smsFormData = { ...smsFormData, phone: $event }"
                @blur="emit('phoneBlur')"
              />
            </div>
          </FormItem>

          <FormItem v-if="props.smsTenantLoaded && props.smsTenants.length > 1" class="ylbs-form-item">
            <div class="tenant-control">
              <ApartmentOutlined class="field-icon" />
              <Select
                :value="props.smsTenantId"
                class="tenant-select"
                placeholder="请选择租户"
                :loading="props.smsTenantLoading"
                :options="props.smsTenants.map(tenant => ({
                  label: tenant.forbidden === 1 ? `${tenant.nameCn} (已禁用)` : tenant.nameCn,
                  value: tenant.id,
                  disabled: tenant.forbidden === 1,
                }))"
                @update:value="updateTenantId('sms', $event)"
              />
            </div>
          </FormItem>

          <FormItem v-if="props.smsCaptchaRequired" class="ylbs-form-item">
            <label class="field-label" for="ylbs-sms-captcha">图形验证码</label>
            <div class="captcha-row sms-captcha-row">
              <div class="input-wrap">
                <SafetyOutlined class="field-icon" />
                <Input
                  id="ylbs-sms-captcha"
                  :value="props.smsCaptchaCode"
                  class="ylbs-input"
                  placeholder="请输入图形验证码"
                  :disabled="props.smsCaptchaVerified"
                  @update:value="emit('update:smsCaptchaCode', $event)"
                />
              </div>
              <button class="captcha-image" type="button" title="点击刷新验证码" aria-label="刷新验证码" @click="emit('loadSmsCaptcha')">
                <Spin :spinning="props.smsCaptchaLoading" size="small">
                  <img v-if="props.smsCaptchaImage" :src="props.smsCaptchaImage" alt="图形验证码">
                  <span v-else>{{ props.smsCaptchaLoading ? '加载中…' : '点击重试' }}</span>
                </Spin>
              </button>
              <Button
                class="captcha-confirm"
                type="primary"
                :disabled="props.smsCaptchaVerified || !props.smsCaptchaCode"
                :loading="props.smsCaptchaChecking"
                @click="emit('confirmSmsCaptcha')"
              >
                {{ props.smsCaptchaVerified ? '已确认' : '确认' }}
              </Button>
            </div>
          </FormItem>

          <label class="field-label" for="ylbs-sms-code">验证码</label>
          <FormItem name="smsCode" class="ylbs-form-item">
            <div class="input-wrap input-wrap--sms">
              <MessageOutlined class="field-icon" />
              <Input
                id="ylbs-sms-code"
                :value="smsFormData.smsCode"
                class="ylbs-input"
                placeholder="请输入短信验证码"
                autocomplete="one-time-code"
                inputmode="numeric"
                :maxlength="6"
                @update:value="smsFormData = { ...smsFormData, smsCode: $event }"
              />
              <Button
                class="sms-action"
                type="text"
                :disabled="(props.smsCaptchaRequired && !props.smsCaptchaVerified) || props.smsCodeSending"
                :loading="props.smsCodeSending && props.smsCountdown === 0"
                @click="emit('sendSmsCode')"
              >
                {{ props.smsCountdown > 0 ? `${props.smsCountdown}s后重新获取` : props.smsCodeSending ? '正在发送' : '获取验证码' }}
              </Button>
            </div>
          </FormItem>

          <div class="form-options form-options--sms">
            <span class="sms-hint">收不到验证码？请联系管理员</span>
            <button v-if="props.showFirstLogin" class="text-action" type="button" @click="emit('firstLogin')">
              首次登录
            </button>
          </div>
        </Form>

        <Button type="primary" class="submit-button submit-button--phone" size="large" :loading="props.smsLoading" @click="emit('smsLogin')">
          登 录 <span aria-hidden="true">→</span>
        </Button>
      </template>
    </section>
  </main>
</template>

<style scoped lang="less">
.login-shell,
.login-shell * {
  box-sizing: border-box;
}

.login-shell {
  position: relative;
  display: flex;
  width: 100%;
  min-height: 100vh;
  min-height: 100svh;
  align-items: flex-start;
  justify-content: flex-end;
  overflow: auto;
  padding: 14.68vh 5.36vw 32px;
  background-color: #d7ebf8;
  background-position: center;
  background-repeat: no-repeat;
  background-size: cover;
  color: #233b57;
  font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'Segoe UI', sans-serif;
  font-size: 14px;
  font-synthesis: none;
  font-weight: 400;
  color-scheme: light;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

.login-card {
  width: clamp(340px, 27.68vw, 535px);
  min-height: 61.9vh;
  min-width: 0;
  padding: 48px 22px 26px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  border-radius: 20px;
  background: rgba(242, 249, 255, 0.84);
  box-shadow: 0 14px 42px rgba(41, 98, 145, 0.14);
  backdrop-filter: blur(12px);
}

.login-heading h2 {
  margin: 0 0 6px;
  color: #5c7792;
  font-size: clamp(20px, 1.5vw, 28px);
  font-weight: 500;
  line-height: 1.35;
}

.login-heading h1 {
  margin: 0;
  color: #1674c8;
  font-size: clamp(17px, 1.55vw, 24px);
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.45;
}

.login-tabs {
  display: flex;
  gap: 18px;
  margin-top: 37px;
  border-bottom: 1px solid rgba(93, 145, 190, 0.23);
}

.login-tabs__tab {
  position: relative;
  min-width: 53px;
  padding: 0 0 9px;
  border: 0;
  background: transparent;
  color: #7991a8;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  transition: color 160ms ease;
}

.login-tabs__tab:hover,
.login-tabs__tab.is-active {
  color: #1674c8;
}

.login-tabs__tab.is-active {
  font-weight: 600;
}

.login-tabs__tab.is-active::after {
  position: absolute;
  right: 0;
  bottom: -1px;
  left: 0;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: #2478cc;
  content: '';
}

.login-form {
  display: grid;
  grid-template-columns: 35px minmax(0, 1fr);
  align-items: center;
  column-gap: 8px;
  padding-top: 15px;
}

.field-label {
  display: block;
  margin: 0;
  color: #58718b;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.ylbs-form :deep(.ant-form-item) {
  min-width: 0;
  margin-bottom: 9px;
}

.ylbs-form :deep(.ant-form-item-control-input) {
  min-height: 0;
}

.ylbs-form :deep(.ant-form-item-explain-error) {
  padding-top: 2px;
  font-size: 10px;
}

.account-input-group,
.input-wrap,
.tenant-control {
  display: flex;
  min-width: 0;
  height: 38px;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border: 1px solid rgba(119, 161, 197, 0.32);
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.87);
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.account-input-group:focus-within,
.input-wrap:focus-within {
  border-color: #75a9dd;
  box-shadow: 0 0 0 3px rgba(36, 120, 204, 0.08);
}

.account-type-select {
  width: 95px;
  flex: 0 0 95px;
  margin-left: -8px;
  border-right: 1px solid #e1ebf3;
}

.account-type-select :deep(.ant-select-selector),
.tenant-select :deep(.ant-select-selector) {
  height: 36px !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  font-size: 11px;
}

.account-type-select :deep(.ant-select-selection-item),
.tenant-select :deep(.ant-select-selection-item) {
  line-height: 36px !important;
}

.account-input {
  min-width: 0;
  height: 36px;
  flex: 1 1 auto;
  padding: 0 8px;
  border: 0;
  box-shadow: none !important;
}

.account-input :deep(.ant-input),
.ylbs-input :deep(.ant-input),
.ylbs-input :deep(.ant-input-affix-wrapper) {
  border: 0;
  box-shadow: none;
  font-size: 12px;
}

.account-input :deep(.ant-input) {
  height: 34px;
}

.tenant-control {
  width: 100%;
  padding-inline: 10px;
}

.tenant-select {
  min-width: 0;
  flex: 1;
}

.field-icon {
  width: 16px;
  height: 16px;
  flex: 0 0 16px;
  color: #83a0b9;
}

.ylbs-input {
  min-width: 0;
  flex: 1 1 auto;
  padding: 0;
  border: 0;
  box-shadow: none !important;
}

.ylbs-input :deep(.ant-input),
.ylbs-input :deep(.ant-input-affix-wrapper) {
  padding: 0;
  background: transparent;
  color: #253a55;
}

.captcha-row {
  display: grid;
  min-width: 0;
  grid-template-columns: minmax(0, 1fr) 76px;
  gap: 7px;
}

.captcha-image {
  display: grid;
  min-width: 0;
  min-height: 38px;
  place-items: center;
  overflow: hidden;
  padding: 3px;
  border: 1px solid #d2e4f4;
  border-radius: 6px;
  background: #f4f8fc;
  color: #7b91a8;
  cursor: pointer;
}

.captcha-image img {
  display: block;
  max-width: 100%;
  max-height: 32px;
  object-fit: contain;
}

.captcha-image :deep(.ant-spin-nested-loading),
.captcha-image :deep(.ant-spin-container) {
  display: grid;
  place-items: center;
}

.captcha-hint,
.sms-hint {
  margin: 4px 0 0;
  color: #8299ae;
  font-size: 10px;
}

.form-options {
  display: flex;
  grid-column: 1 / -1;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 0;
}

.remember-option {
  color: #65758a;
  font-size: 11px;
  white-space: nowrap;
}

.remember-option :deep(.ant-checkbox + span) {
  padding-inline-start: 5px;
}

.form-links {
  display: flex;
  align-items: center;
  gap: 10px;
}

.text-action {
  padding: 3px 0;
  border: 0;
  background: transparent;
  color: #477fb8;
  cursor: pointer;
  font: inherit;
  font-size: 11px;
  white-space: nowrap;
}

.text-action:hover {
  color: #155eaa;
}

.submit-button {
  display: flex;
  width: 100%;
  height: 35px;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-top: 14px;
  border: 0;
  border-radius: 7px;
  background: linear-gradient(100deg, #176fc5 0%, #3289d8 100%);
  box-shadow: 0 7px 16px rgba(34, 115, 194, 0.17);
  color: #fff;
  cursor: pointer;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.12em;
  transition: transform 150ms ease, box-shadow 150ms ease, filter 150ms ease;
}

.submit-button:hover {
  transform: translateY(-1px);
  box-shadow: 0 9px 21px rgba(34, 115, 194, 0.24);
  filter: brightness(1.04);
}

.submit-button span {
  font-size: 17px;
  font-weight: 400;
  line-height: 1;
}

.input-wrap--sms {
  padding-right: 4px;
}

.sms-action {
  height: 28px;
  flex: 0 0 auto;
  padding: 0 7px;
  border: 0;
  border-left: 1px solid #e7edf3;
  background: transparent;
  color: #2478c5;
  cursor: pointer;
  font-size: 10px;
  white-space: nowrap;
}

.sms-action:disabled {
  color: #a0aaba;
  cursor: not-allowed;
}

.sms-captcha-row {
  grid-template-columns: minmax(0, 1fr) 62px auto;
}

.captcha-confirm {
  height: 38px;
  padding-inline: 8px;
  font-size: 11px;
}

.form-options--sms {
  margin-top: 0;
}

.submit-button--phone {
  margin-top: 14px;
}

/* Tenant and other conditional controls span the compact label/input grid. */
.ylbs-form :deep(.ant-form-item):has(.tenant-control) {
  grid-column: 1 / -1;
}

.ylbs-form :deep(.ant-form-item):has(.sms-captcha-row) {
  grid-column: 1 / -1;
}

@media (max-width: 760px) {
  .login-shell {
    min-height: 100vh;
    min-height: 100svh;
    justify-content: center;
    padding: 24px 16px;
    background-position: center;
  }

  .login-card {
    width: min(100%, 430px);
    min-height: 0;
    padding: 25px clamp(20px, 6vw, 32px);
    border-radius: 18px;
  }

  .login-heading h2 {
    font-size: 23px;
  }

  .login-heading h1 {
    font-size: 19px;
  }

  .login-tabs {
    margin-top: 17px;
  }

  .login-tabs__tab {
    min-width: 53px;
  }
}

@media (max-width: 420px) {
  .login-shell {
    align-items: flex-start;
    padding: 14px 10px;
  }

  .login-card {
    width: 100%;
    padding: 20px 16px;
  }

  .login-form {
    grid-template-columns: 52px minmax(0, 1fr);
    column-gap: 6px;
  }

  .account-type-select {
    width: 82px;
    flex-basis: 82px;
  }

  .form-options {
    flex-wrap: wrap;
  }

  .form-links {
    gap: 7px;
  }

  .sms-captcha-row {
    grid-template-columns: minmax(0, 1fr) 60px;
  }

  .sms-captcha-row .captcha-confirm {
    grid-column: 1 / -1;
    width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-shell *,
  .login-shell *::before,
  .login-shell *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
