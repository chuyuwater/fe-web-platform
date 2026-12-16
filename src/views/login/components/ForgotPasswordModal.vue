<script setup lang="ts">
import type { FormInstance } from 'ant-design-vue'
import { Button, Form, FormItem, Input, InputPassword, Modal, Select, SelectOption, Steps } from 'ant-design-vue'
import { useLoginContext } from '@/composables/auth/context'
import { forgotStepCurrent, forgotStepTitles } from '@/composables/auth/forgotSteps'

const {
  forgotCountdown,
  forgotFormData,
  forgotFormRef,
  forgotLoading,
  forgotModalOpen,
  forgotNeedTenantSelect,
  forgotPasswdPolicy,
  forgotPwdAllMet,
  forgotPwdChecks,
  forgotRules,
  forgotStep,
  forgotTenants,
  handleForgotBackToVerify,
  handleForgotCancel,
  handleForgotPasswordBack,
  handleForgotResetPassword,
  handleForgotSelectTenant,
  handleForgotSendCode,
  handleForgotVerifyCode,
} = useLoginContext()
</script>

<template>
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
    <Steps :current="forgotStepCurrent(forgotStep, forgotNeedTenantSelect)" class="forgot-steps">
      <Steps.Step
        v-for="title in forgotStepTitles(forgotNeedTenantSelect)"
        :key="title"
        :title="title"
      />
    </Steps>

    <Form :ref="instance => forgotFormRef = instance as unknown as FormInstance" :model="forgotFormData" :rules="forgotRules" layout="vertical" class="forgot-form">
      <!-- 步骤一：验证手机号（手机号 + 验证码，当步直接发码） -->
      <template v-if="forgotStep === 'verify'">
        <FormItem label="手机号" name="phone">
          <Input v-model:value="forgotFormData.phone" placeholder="请输入手机号" :maxlength="11" />
        </FormItem>
        <FormItem label="验证码" name="smsCode">
          <div class="sms-code-row">
            <Input v-model:value="forgotFormData.smsCode" placeholder="请输入6位验证码" :maxlength="6" class="sms-code-input" />
            <Button :loading="forgotLoading" :disabled="forgotCountdown > 0" @click="handleForgotSendCode">
              {{ forgotCountdown > 0 ? `${forgotCountdown}秒后重新获取` : '发送验证码' }}
            </Button>
          </div>
        </FormItem>
        <div class="modal-actions">
          <Button @click="handleForgotCancel">
            取消
          </Button>
          <Button type="primary" :loading="forgotLoading" @click="handleForgotVerifyCode">
            下一步
          </Button>
        </div>
      </template>

      <!-- 步骤二：选择租户（仅多租户） -->
      <template v-else-if="forgotStep === 'tenant'">
        <FormItem label="租户" name="tenantId">
          <Select v-model:value="forgotFormData.tenantId" placeholder="请选择租户">
            <SelectOption v-for="t in forgotTenants" :key="t.id" :value="t.id" :disabled="t.forbidden === 1">
              {{ t.forbidden === 1 ? `${t.nameCn} (已禁用)` : t.nameCn }}
            </SelectOption>
          </Select>
        </FormItem>
        <div class="modal-actions">
          <Button @click="handleForgotBackToVerify">
            上一步
          </Button>
          <Button type="primary" :loading="forgotLoading" @click="handleForgotSelectTenant">
            下一步
          </Button>
        </div>
      </template>

      <!-- 步骤三：设置密码 -->
      <template v-else-if="forgotStep === 'password'">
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
          <Button @click="handleForgotPasswordBack">
            上一步
          </Button>
          <Button type="primary" :loading="forgotLoading" :disabled="!forgotPwdAllMet" @click="handleForgotResetPassword">
            完成
          </Button>
        </div>
      </template>
    </Form>
  </Modal>
</template>

<style scoped lang="less" src="../styles/recovery.less"></style>
