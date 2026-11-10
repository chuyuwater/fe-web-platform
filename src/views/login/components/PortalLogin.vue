<script setup lang="ts">
import type { FormInstance } from 'ant-design-vue'
import { ApartmentOutlined, LockOutlined, MessageOutlined, PhoneOutlined, SafetyOutlined, UserOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Form, FormItem, Input, InputGroup, InputPassword, Select, SelectOption, Spin, Tooltip } from 'ant-design-vue'
import { useLoginContext } from '@/composables/auth/context'

defineProps<{ skin?: 'shuifa' }>()
const {
  accountType,
  accountTypePlaceholder,
  accountTypes,
  captchaImage,
  captchaLoading,
  confirmSmsCaptcha,
  formData,
  formRef,
  handleLogin,
  handlePhoneBlur,
  handleSendSmsCode,
  handleSmsLogin,
  handleUsernameBlur,
  loadSmsCaptcha,
  loginLoading,
  loginMethods,
  loginTenantId,
  loginTenantLoaded,
  loginTenantLoading,
  loginTenants,
  loginType,
  openFirstLoginModal,
  openForgotModal,
  refreshCaptcha,
  rules,
  showFirstLogin,
  site,
  smsCaptchaChecking,
  smsCaptchaCode,
  smsCaptchaImage,
  smsCaptchaLoading,
  smsCaptchaRequired,
  smsCaptchaVerified,
  smsCodeSending,
  smsCountdown,
  smsFormData,
  smsFormRef,
  smsLoading,
  smsRules,
  smsTenantId,
  smsTenantLoaded,
  smsTenantLoading,
  smsTenants,
} = useLoginContext()
</script>

<template>
  <div class="login-page" :data-skin="skin || 'default'">
    <!-- 背景图片 -->
    <img :src="site.background" class="login-bg">

    <!-- 右侧登录表单 -->
    <div class="login-form-panel">
      <!-- 品牌 Logo：默认皮肤绝对定位于页面右上角，卡片式皮肤随文档流排在卡片顶部 -->
      <div class="company-logo">
        <img :src="site.logo" :alt="site.title" class="logo-box">
      </div>

      <div class="login-form-content">
        <!-- 标题区域 -->
        <div class="title-section">
          <div class="title">
            <h3 class="welcome-text">
              欢迎登录
            </h3>
            <h2 class="system-title">
              <img :src="site.banner" :alt="site.title" class="logo-box">
            </h2>
          </div>
        </div>

        <!-- 登录方式切换 -->
        <div v-if="loginMethods.length > 1" class="login-type-tabs">
          <div v-for="method in loginMethods" :key="method" class="tab-item" :class="{ active: loginType === method }" @click="loginType = method">
            {{ method === 'password' ? '账号登录' : '短信登录' }}
          </div>
        </div>

        <!-- 账号密码登录表单 -->
        <template v-if="loginType === 'password'">
          <!-- 表单输入区域 -->
          <Form :ref="instance => formRef = instance as unknown as FormInstance" :model="formData" :rules="rules" layout="vertical" class="login-form" @keydown.enter.prevent="handleLogin">
            <div class="form-inputs">
              <!-- 账号输入框 -->
              <FormItem name="username" class="form-item-no-margin">
                <InputGroup compact class="account-input-group">
                  <Select v-if="accountTypes.length > 1" v-model:value="accountType" class="account-type-select" size="large">
                    <SelectOption v-for="item in accountTypes" :key="item.value" :value="item.value">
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
          <Button type="primary" class="login-button" size="large" :loading="loginLoading" @click="handleLogin">
            登录
          </Button>
        </template>

        <!-- 短信验证码登录表单 -->
        <template v-if="loginType === 'sms'">
          <Form :ref="instance => smsFormRef = instance as unknown as FormInstance" :model="smsFormData" :rules="smsRules" layout="vertical" class="login-form" @keydown.enter.prevent="handleSmsLogin">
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
  </div>
</template>

<style scoped lang="less" src="../styles/portal.less"></style>

<style scoped lang="less" src="../styles/shuifa.less"></style>
