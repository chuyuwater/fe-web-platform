<script setup lang="ts">
import type { Rule } from 'ant-design-vue/es/form'
import { ApartmentOutlined, LockOutlined, MessageOutlined, PhoneOutlined, SafetyOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Form, FormItem, Input, InputGroup, InputPassword, Select, SelectOption, Spin } from 'ant-design-vue'
import mapBackground from '@/assets/ylbs-login-map.png'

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
                >
                </Input>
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
                    <span v-else>验证码</span>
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
                <button class="text-action" type="button" @click="emit('firstLogin')">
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
                    <span v-else>验证码</span>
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
              <button class="text-action" type="button" @click="emit('firstLogin')">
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
.login-shell {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(410px, 31.25%);
  min-height: 100vh;
  min-height: 100svh;
  background: #fff;
  color: #172b49;
  font-family: 'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', 'Segoe UI', sans-serif;
  font-size: 14px;
  font-synthesis: none;
  font-weight: 400;
  color-scheme: light;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

.login-shell,
.login-shell * {
  box-sizing: border-box;
}

.project-panel {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 720px;
  overflow: hidden;
  color: #fff;
  background-color: #1273c6;
  background-position: center;
  background-size: cover;
}

.project-panel__shade {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(2, 41, 92, 0.78) 0%, rgba(7, 67, 129, 0.55) 47%, rgba(0, 71, 143, 0.23) 100%),
    linear-gradient(180deg, rgba(4, 54, 109, 0.17) 0%, rgba(3, 44, 98, 0.05) 50%, rgba(0, 38, 82, 0.62) 100%);
}

.project-panel__content {
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  padding: 46px clamp(38px, 5.2vw, 92px) 38px;
}

.brand-lockup {
  display: inline-flex;
  align-items: center;
  gap: 13px;
}

.brand-mark {
  display: grid;
  width: 46px;
  height: 46px;
  place-items: center;
  color: #fff;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  box-shadow: 0 5px 18px rgba(4, 42, 92, 0.14);
}

.brand-mark svg {
  width: 32px;
  height: 32px;
}

.brand-copy {
  display: flex;
  flex-direction: column;
  gap: 3px;
  letter-spacing: 0.055em;
}

.brand-copy strong {
  font-size: 15px;
  font-weight: 600;
}

.brand-copy span {
  color: rgba(239, 247, 255, 0.76);
  font-size: 11px;
  letter-spacing: 0.16em;
}

.project-intro {
  max-width: 760px;
  margin-block: auto;
  padding-block: 70px;
}

.project-kicker {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 21px;
  color: rgba(237, 247, 255, 0.83);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.19em;
}

.project-kicker span {
  width: 22px;
  height: 2px;
  border-radius: 2px;
  background: #8bd4ff;
  box-shadow: 0 0 11px rgba(139, 212, 255, 0.75);
}

.project-intro h1 {
  margin: 0 0 20px;
  color: #fff;
  font-size: clamp(38px, 4.15vw, 64px);
  font-weight: 600;
  letter-spacing: 0.025em;
  line-height: 1.24;
  text-shadow: 0 3px 22px rgba(0, 30, 68, 0.18);
}

.project-intro p {
  max-width: 700px;
  margin: 0;
  color: rgba(247, 251, 255, 0.91);
  font-size: clamp(14px, 1.22vw, 17px);
  font-weight: 400;
  letter-spacing: 0.035em;
  line-height: 2;
}

.project-credits {
  display: flex;
  width: 100%;
  justify-content: space-between;
  gap: 24px;
  color: rgba(240, 248, 255, 0.82);
  font-size: 12px;
  letter-spacing: 0.025em;
}

.login-panel {
  display: flex;
  min-width: 0;
  min-height: 720px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 54px clamp(34px, 4vw, 67px) 24px;
  background: #fff;
}

.login-card {
  width: 100%;
  max-width: 405px;
  margin: auto 0;
}

.login-heading__eyebrow {
  margin-bottom: 12px;
  color: #5592d8;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.24em;
}

.login-heading h2 {
  margin: 0 0 9px;
  color: #182e4e;
  font-size: 30px;
  font-weight: 600;
  letter-spacing: 0.025em;
  line-height: 1.35;
}

.login-heading p {
  margin: 0;
  color: #8793a4;
  font-size: 13px;
  letter-spacing: 0.01em;
}

.login-tabs {
  display: flex;
  gap: 33px;
  margin-top: 34px;
  border-bottom: 1px solid #edf0f4;
}

.login-tabs__tab {
  position: relative;
  min-width: 78px;
  padding: 0 0 14px;
  border: 0;
  background: transparent;
  color: #8b96a5;
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  transition: color 160ms ease;
}

.login-tabs__tab:hover,
.login-tabs__tab.is-active {
  color: #176cc4;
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
  padding-top: 25px;
}

.field-label {
  display: block;
  margin-bottom: 9px;
  color: #3b4c63;
  font-size: 12px;
  font-weight: 600;
}

.ylbs-form :deep(.ant-form-item) {
  margin-bottom: 16px;
}

.ylbs-form :deep(.ant-form-item-control-input) {
  min-height: 0;
}

.ylbs-form :deep(.ant-form-item-explain-error) {
  padding-top: 3px;
  font-size: 11px;
}

.account-input-group {
  display: flex;
  height: 48px;
  border: 1px solid #e4e9ef;
  border-radius: 5px;
  background: #fff;
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.account-input-group:focus-within {
  border-color: #75a9dd;
  box-shadow: 0 0 0 3px rgba(36, 120, 204, 0.08);
}

.account-type-select {
  width: 112px;
  flex: 0 0 112px;
  border-right: 1px solid #e7edf3;
}

.account-type-select :deep(.ant-select-selector),
.tenant-select :deep(.ant-select-selector) {
  height: 46px !important;
  border: 0 !important;
  box-shadow: none !important;
  background: transparent !important;
  font-size: 12px;
}

.account-type-select :deep(.ant-select-selection-item),
.tenant-select :deep(.ant-select-selection-item) {
  line-height: 46px !important;
}

.account-input {
  min-width: 0;
  height: 46px;
  flex: 1 1 auto;
  padding: 0 12px;
  border: 0;
  box-shadow: none !important;
}

.account-input :deep(.ant-input),
.ylbs-input :deep(.ant-input),
.ylbs-input :deep(.ant-input-affix-wrapper) {
  border: 0;
  box-shadow: none;
  font-size: 13px;
}

.account-input :deep(.ant-input) {
  height: 44px;
}

.tenant-control {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 10px;
  padding: 0 13px;
  border: 1px solid #e4e9ef;
  border-radius: 5px;
}

.tenant-select {
  min-width: 0;
  flex: 1;
}

.input-wrap {
  display: flex;
  min-width: 0;
  height: 48px;
  align-items: center;
  gap: 10px;
  padding: 0 13px;
  border: 1px solid #e4e9ef;
  border-radius: 5px;
  background: #fff;
  transition: border-color 160ms ease, box-shadow 160ms ease;
}

.input-wrap:focus-within {
  border-color: #75a9dd;
  box-shadow: 0 0 0 3px rgba(36, 120, 204, 0.08);
}

.field-icon {
  width: 18px;
  height: 18px;
  flex: 0 0 18px;
  color: #9aa8b8;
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
  grid-template-columns: minmax(0, 1fr) 103px;
  gap: 11px;
}

.captcha-image {
  display: grid;
  min-width: 0;
  min-height: 48px;
  place-items: center;
  overflow: hidden;
  padding: 3px;
  border: 1px solid #d9e8f6;
  border-radius: 5px;
  background: #f4f8fc;
  color: #7b91a8;
  cursor: pointer;
}

.captcha-image img {
  display: block;
  max-width: 100%;
  max-height: 42px;
  object-fit: contain;
}

.captcha-image :deep(.ant-spin-nested-loading),
.captcha-image :deep(.ant-spin-container) {
  display: grid;
  place-items: center;
}

.captcha-hint,
.sms-hint {
  margin: 7px 0 0;
  color: #a0aaba;
  font-size: 11px;
}

.form-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 4px;
}

.remember-option {
  color: #65758a;
  font-size: 12px;
}

.remember-option :deep(.ant-checkbox + span) {
  padding-inline-start: 7px;
}

.form-links {
  display: flex;
  align-items: center;
  gap: 14px;
}

.text-action {
  padding: 3px 0;
  border: 0;
  background: transparent;
  color: #477fb8;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
}

.text-action:hover {
  color: #155eaa;
}

.submit-button {
  display: flex;
  width: 100%;
  height: 48px;
  align-items: center;
  justify-content: center;
  gap: 12px;
  margin-top: 24px;
  border: 0;
  border-radius: 5px;
  background: linear-gradient(100deg, #176fc5 0%, #3289d8 100%);
  box-shadow: 0 7px 16px rgba(34, 115, 194, 0.17);
  color: #fff;
  cursor: pointer;
  font-size: 14px;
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
  font-size: 18px;
  font-weight: 400;
  line-height: 1;
}

.login-footer {
  width: 100%;
  margin-top: 28px;
  color: #a1aab6;
  font-size: 10px;
  text-align: center;
  white-space: nowrap;
}

.input-wrap--sms {
  padding-right: 5px;
}

.sms-action {
  height: 32px;
  flex: 0 0 auto;
  padding: 0 9px;
  border: 0;
  border-left: 1px solid #e7edf3;
  background: transparent;
  color: #2478c5;
  cursor: pointer;
  font-size: 11px;
  white-space: nowrap;
}

.sms-action:hover {
  color: #125a9e;
}

.sms-action:disabled {
  color: #a0aaba;
  cursor: not-allowed;
}

.sms-captcha-row {
  grid-template-columns: minmax(0, 1fr) 86px auto;
}

.captcha-confirm {
  height: 48px;
  padding-inline: 12px;
  font-size: 12px;
}

.form-options--sms {
  margin-top: 2px;
}

.submit-button--phone {
  margin-top: 31px;
}

@media (max-width: 1060px) and (min-width: 861px) {
  .login-shell {
    grid-template-columns: minmax(0, 1fr) minmax(390px, 36%);
  }

  .project-panel__content {
    padding-inline: 38px;
  }

  .project-intro h1 {
    font-size: clamp(36px, 4vw, 48px);
  }

  .project-credits {
    font-size: 10px;
  }
}

@media (max-width: 860px) {
  .login-shell {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(560px, auto);
  }

  .project-panel {
    min-height: 345px;
    background-position: center 57%;
  }

  .project-panel__content {
    padding: 27px 34px 24px;
  }

  .brand-mark {
    width: 40px;
    height: 40px;
  }

  .brand-mark svg {
    width: 28px;
    height: 28px;
  }

  .project-intro {
    margin-block: 24px;
    padding-block: 0;
  }

  .project-kicker {
    margin-bottom: 10px;
    font-size: 9px;
  }

  .project-intro h1 {
    margin-bottom: 8px;
    font-size: clamp(29px, 5.5vw, 42px);
  }

  .project-intro p {
    max-width: 680px;
    font-size: 13px;
    line-height: 1.75;
  }

  .project-credits {
    font-size: 10px;
  }

  .login-panel {
    min-height: 560px;
    padding: 48px 28px 24px;
  }

  .login-card {
    max-width: 405px;
  }

  .login-footer {
    margin-top: 30px;
  }
}

@media (max-width: 520px) {
  .login-shell {
    grid-template-rows: auto minmax(570px, auto);
  }

  .project-panel {
    min-height: 355px;
  }

  .project-panel__shade {
    background:
      linear-gradient(90deg, rgba(2, 41, 92, 0.76), rgba(7, 67, 129, 0.38)),
      linear-gradient(180deg, rgba(4, 54, 109, 0.12), rgba(0, 38, 82, 0.72));
  }

  .project-panel__content {
    padding: 22px 22px 19px;
  }

  .brand-lockup {
    gap: 10px;
  }

  .brand-mark {
    width: 37px;
    height: 37px;
  }

  .brand-mark svg {
    width: 25px;
    height: 25px;
  }

  .brand-copy strong {
    font-size: 13px;
  }

  .brand-copy span {
    font-size: 9px;
  }

  .project-intro {
    margin-block: 21px 17px;
  }

  .project-kicker {
    gap: 7px;
    font-size: 8px;
    letter-spacing: 0.14em;
  }

  .project-kicker span {
    width: 16px;
  }

  .project-intro h1 {
    font-size: clamp(25px, 7.6vw, 34px);
    letter-spacing: 0;
  }

  .project-intro p {
    font-size: 11px;
    line-height: 1.7;
  }

  .project-credits {
    flex-direction: column;
    gap: 4px;
    font-size: 9px;
  }

  .project-credits span:last-child {
    text-align: right;
  }

  .login-panel {
    min-height: 570px;
    padding: 40px 24px 22px;
  }

  .login-heading h2 {
    font-size: 27px;
  }

  .login-tabs {
    margin-top: 27px;
  }

  .login-footer {
    font-size: 9px;
  }

  .account-type-select {
    width: 102px;
    flex-basis: 102px;
  }

  .form-links {
    gap: 9px;
  }

  .sms-captcha-row {
    grid-template-columns: minmax(0, 1fr) 72px;
  }

  .sms-captcha-row .captcha-confirm {
    grid-column: 1 / -1;
    width: 100%;
  }

  .sms-hint {
    font-size: 10px;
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
