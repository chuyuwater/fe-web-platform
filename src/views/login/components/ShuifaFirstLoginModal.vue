<script setup lang="ts">
import type { FormInstance } from 'ant-design-vue'
import { Button, Form, FormItem, Input, InputPassword, Modal, Steps } from 'ant-design-vue'
import { useLoginContext } from '@/composables/auth/context'

const {
  firstLoginCountdown,
  firstLoginFormData,
  firstLoginFormRef,
  firstLoginLoading,
  firstLoginModalOpen,
  firstLoginMode,
  firstLoginPasswdPolicy,
  firstLoginPwdAllMet,
  firstLoginPwdChecks,
  firstLoginRules,
  firstLoginStep,
  handleFirstLoginCancel,
  handleFirstLoginNext,
  handleFirstLoginSendCode,
  handleFirstLoginSetPassword,
} = useLoginContext()
</script>

<template>
  <!-- 首次登录弹窗（水发皮肤） -->
  <Modal
    v-model:open="firstLoginModalOpen"
    title="首次登录 - 设置密码"
    :footer="null"
    :closable="true"
    :mask-closable="false"
    width="520px"
    @cancel="handleFirstLoginCancel"
  >
    <Steps v-if="firstLoginMode === 'full'" :current="firstLoginStep" class="first-login-steps">
      <Steps.Step title="身份验证" />
      <Steps.Step title="发送验证码" />
      <Steps.Step title="设置密码" />
    </Steps>

    <!-- 密码登录已校验密码：跳过身份验证，只剩「发送验证码 → 设置密码」两步 -->
    <Steps v-else-if="firstLoginMode === 'password'" :current="firstLoginStep - 1" class="first-login-steps">
      <Steps.Step title="发送验证码" />
      <Steps.Step title="设置密码" />
    </Steps>

    <!-- 短信登录已验证手机号：直接设置密码，不再展示身份验证与发码步骤 -->
    <div v-else class="step-info">
      短信验证已通过，请为账号 <strong>{{ firstLoginFormData.phone }}</strong> 设置登录密码
    </div>

    <!-- 兜底：后端未返回设密凭证时不应把用户困在空弹窗里 -->
    <div v-if="firstLoginMode === 'full'">
      <div class="step-info">
        当前登录服务版本暂不支持在此设置密码，请稍后重试或联系管理员重置密码
      </div>
      <div class="modal-actions">
        <Button @click="handleFirstLoginCancel">
          关闭
        </Button>
      </div>
    </div>
    <Form v-else :ref="instance => firstLoginFormRef = instance as unknown as FormInstance" :model="firstLoginFormData" :rules="firstLoginRules" layout="vertical" class="first-login-form">
      <!-- 步骤1：发送验证码 -->
      <template v-if="firstLoginStep === 1">
        <div class="step-info">
          <template v-if="firstLoginMode === 'password'">
            验证码将发送到账号绑定的手机号
          </template>
          <template v-else>
            已向手机号 <strong>{{ firstLoginFormData.phone }}</strong> 发送验证码
          </template>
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
          <!-- 水发页已去掉身份验证步骤，此处无需「上一步」 -->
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
          <Button v-if="firstLoginMode !== 'sms'" @click="firstLoginStep = 1">
            上一步
          </Button>
          <Button type="primary" :loading="firstLoginLoading" :disabled="firstLoginPasswdPolicy !== null && !firstLoginPwdAllMet" @click="handleFirstLoginSetPassword">
            完成
          </Button>
        </div>
      </template>
    </Form>
  </Modal>
</template>

<style scoped lang="less" src="../styles/recovery.less"></style>
