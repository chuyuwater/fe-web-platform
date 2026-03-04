<script setup lang="ts">
import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import { Form, FormItem, InputPassword, message, Modal } from 'ant-design-vue'
import { reactive, ref, watch } from 'vue'
import { updatePassword } from '@/servers/user'

interface PasswordFormData {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

const visible = ref(false)
const formRef = ref<FormInstance>()
const formState = reactive<PasswordFormData>({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const submitting = ref(false)

// 密码正则：大小写字母 + 数字 + 特殊符号，长度不低于8位
const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+=])[\w!@#$%^&*()+=]{8,}$/

function validateNewPassword(_rule: Rule, value: string) {
  if (!value) {
    return Promise.reject(new Error('请输入新密码'))
  }
  if (value.length < 8) {
    return Promise.reject(new Error('密码长度不能小于8位'))
  }
  if (!passwordPattern.test(value)) {
    return Promise.reject(new Error('密码必须包含大小写字母、数字和特殊符号!@#$%^&*()_+-='))
  }
  if (formState.confirmPassword) {
    formRef.value?.validateFields(['confirmPassword'])
  }
  return Promise.resolve()
}

function validateConfirmPassword(_rule: Rule, value: string) {
  if (!value) {
    return Promise.reject(new Error('请再次输入新密码'))
  }
  if (value !== formState.newPassword) {
    return Promise.reject(new Error('两次输入的密码不一致'))
  }
  return Promise.resolve()
}

const rules: Record<string, Rule[]> = {
  oldPassword: [{ required: true, message: '请输入原密码', trigger: 'blur' }],
  newPassword: [{ required: true, validator: validateNewPassword, trigger: 'blur' }],
  confirmPassword: [{ required: true, validator: validateConfirmPassword, trigger: 'blur' }],
}

function resetForm() {
  formState.oldPassword = ''
  formState.newPassword = ''
  formState.confirmPassword = ''
}

function open() {
  visible.value = true
}

async function handleOk() {
  try {
    await formRef.value?.validate()
  }
  catch {
    return
  }

  submitting.value = true
  try {
    const res = await updatePassword({
      oldPasswd: formState.oldPassword,
      password: formState.newPassword,
    })
    if (res.status === 0) {
      message.success('密码修改成功')
      visible.value = false
    }
    else {
      message.error(res.msg || '密码修改失败')
    }
  }
  finally {
    submitting.value = false
  }
}

function handleCancel() {
  visible.value = false
}

watch(visible, (val) => {
  if (!val) {
    formRef.value?.resetFields()
    resetForm()
  }
})

defineExpose({
  open,
})
</script>

<template>
  <Modal
    v-model:open="visible"
    title="修改密码"
    :width="520"
    :confirm-loading="submitting"
    ok-text="确定"
    cancel-text="取消"
    @ok="handleOk"
    @cancel="handleCancel"
  >
    <Form
      ref="formRef"
      :model="formState"
      :rules="rules"
      :label-col="{ span: 6 }"
      :wrapper-col="{ span: 16 }"
    >
      <FormItem label="原密码" name="oldPassword">
        <InputPassword
          v-model:value="formState.oldPassword"
          placeholder="请输入旧密码"
          autocomplete="off"
        />
      </FormItem>
      <FormItem label="新密码" name="newPassword">
        <InputPassword
          v-model:value="formState.newPassword"
          placeholder="请输入新密码"
          autocomplete="off"
        />
      </FormItem>
      <FormItem label="确认新密码" name="confirmPassword">
        <InputPassword
          v-model:value="formState.confirmPassword"
          placeholder="请再次输入新密码"
          autocomplete="off"
        />
      </FormItem>
      <FormItem :wrapper-col="{ span: 16, offset: 6 }">
        <div class="password-tip">
          密码需包含大/小写字母、数字、特殊符号（!@#$%^&*()_+-=），长度不少于8位
        </div>
      </FormItem>
    </Form>
  </Modal>
</template>

<style scoped lang="less">
.password-tip {
  font-size: 12px;
  color: #999;
}
</style>
