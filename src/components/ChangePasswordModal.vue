<script setup lang="ts">
import type { FormInstance } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { PasswdPolicyDTO } from '@/servers/user'
import { Form, FormItem, InputPassword, message, Modal } from 'ant-design-vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { clearLoginTarget } from '@/router/navigation'
import { getUserPasswdPolicy, updatePassword } from '@/servers/user'
import { clearVisualHeaders } from '@/utils/jimuHeaders'
import { removeToken, removeUserInfo } from '@/utils/storage'
import { checkWeakPassword } from '@/utils/weakPassword'

interface PasswordFormData {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

const router = useRouter()
const visible = ref(false)
const formRef = ref<FormInstance>()
const formState = reactive<PasswordFormData>({
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
})

const submitting = ref(false)
const passwdPolicy = ref<PasswdPolicyDTO | null>(null)

/** 转义正则关键字；额外转义 -，避免其位于字符类 [...] 内时被当作范围运算符 */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&')
}

// ═══════════════════════════════════════════════════════════
// 获取密码策略
// ═══════════════════════════════════════════════════════════
async function fetchPasswdPolicy() {
  try {
    const res = await getUserPasswdPolicy()
    if (res.status === 0 && res.data) {
      passwdPolicy.value = res.data
    }
  }
  catch {
    // 策略获取失败不影响流程，使用默认校验
  }
}

// ═══════════════════════════════════════════════════════════
// 密码策略实时校验
// ═══════════════════════════════════════════════════════════
const pwdChecks = computed(() => {
  const pwd = formState.newPassword
  const policy = passwdPolicy.value
  const minLen = policy?.minLength ?? 8
  return {
    length: { label: `${minLen}-20位字符`, met: pwd.length >= minLen && pwd.length <= 20 },
    upper: { label: '包含大写字母（A-Z）', met: /[A-Z]/.test(pwd) },
    lower: { label: '包含小写字母（a-z）', met: /[a-z]/.test(pwd) },
    digit: { label: '包含数字（0-9）', met: /\d/.test(pwd) },
    special: {
      label: policy?.specialEnabled && policy?.specialChars
        ? `包含特殊字符（${policy.specialChars}）`
        : '包含特殊字符',
      met: policy?.specialEnabled
        ? new RegExp(`[${escapeRegExp(policy.specialChars)}]`).test(pwd)
        : true,
    },
  }
})

const pwdAllMet = computed(() => {
  const checks = pwdChecks.value
  const policy = passwdPolicy.value
  return checks.length.met
    && (policy?.upperEnabled ? checks.upper.met : true)
    && (policy?.lowerEnabled ? checks.lower.met : true)
    && (policy?.digitEnabled ? checks.digit.met : true)
    && checks.special.met
})

function validateNewPassword(_rule: Rule, value: string) {
  if (!value) {
    return Promise.reject(new Error('请输入新密码'))
  }
  if (!pwdAllMet.value) {
    return Promise.reject(new Error('密码不满足安全策略要求'))
  }
  const weakMsg = checkWeakPassword(value)
  if (weakMsg) {
    return Promise.reject(new Error(weakMsg))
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
  passwdPolicy.value = null
}

function open() {
  visible.value = true
  void fetchPasswdPolicy()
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
      message.success('密码修改成功，请重新登录')
      visible.value = false
      removeUserInfo()
      clearLoginTarget()
      removeToken()
      clearVisualHeaders()
      await router.replace('/login')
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
      layout="vertical"
      :model="formState"
      :rules="rules"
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
      <!-- 密码要求实时校验 -->
      <div v-if="passwdPolicy" class="pwd-requirements">
        <div class="pwd-req-title">
          密码需满足以下要求：
        </div>
        <div class="pwd-req-list">
          <div class="pwd-req-item" :class="{ met: pwdChecks.length.met }">
            <span class="pwd-req-icon">{{ pwdChecks.length.met ? '✓' : '○' }}</span>
            {{ pwdChecks.length.label }}
          </div>
          <div v-if="passwdPolicy.upperEnabled" class="pwd-req-item" :class="{ met: pwdChecks.upper.met }">
            <span class="pwd-req-icon">{{ pwdChecks.upper.met ? '✓' : '○' }}</span>
            {{ pwdChecks.upper.label }}
          </div>
          <div v-if="passwdPolicy.lowerEnabled" class="pwd-req-item" :class="{ met: pwdChecks.lower.met }">
            <span class="pwd-req-icon">{{ pwdChecks.lower.met ? '✓' : '○' }}</span>
            {{ pwdChecks.lower.label }}
          </div>
          <div v-if="passwdPolicy.digitEnabled" class="pwd-req-item" :class="{ met: pwdChecks.digit.met }">
            <span class="pwd-req-icon">{{ pwdChecks.digit.met ? '✓' : '○' }}</span>
            {{ pwdChecks.digit.label }}
          </div>
          <div v-if="passwdPolicy.specialEnabled" class="pwd-req-item" :class="{ met: pwdChecks.special.met }">
            <span class="pwd-req-icon">{{ pwdChecks.special.met ? '✓' : '○' }}</span>
            {{ pwdChecks.special.label }}
          </div>
        </div>
      </div>
      <FormItem label="确认新密码" name="confirmPassword">
        <InputPassword
          v-model:value="formState.confirmPassword"
          placeholder="请再次输入新密码"
          autocomplete="off"
        />
      </FormItem>
    </Form>
  </Modal>
</template>

<style scoped lang="less">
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
      font-size: 14px;
    }
  }
}
</style>
