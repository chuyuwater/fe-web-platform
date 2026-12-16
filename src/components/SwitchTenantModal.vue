<script setup lang="ts">
import type { SmsTenantDTO } from '@/servers/user'
import { Form, FormItem, Input, message, Modal, Select, Spin } from 'ant-design-vue'
import { computed, reactive, ref } from 'vue'
import { establishSession } from '@/composables/auth/session'
import { filterSwitchableTenants, hasSwitchableTenant, resolveSwitchIdentity } from '@/composables/auth/switchTenant'
import { getUserInfo as fetchSelfProfile, getCaptcha, isFirstLoginPasswordRequired, listAccountTenants, login } from '@/servers/user'
import { userInfo } from '@/utils/storage'

const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)

const allTenants = ref<SmsTenantDTO[]>([])
const formState = reactive({
  tenantId: '',
  password: '',
  captchaCode: '',
})

const captchaImage = ref('')
const captchaKey = ref('')
const captchaLoading = ref(false)

/** 可切换的目标租户（已排除当前所在租户，禁用项保留以便展示并禁选） */
const switchOptions = computed(() =>
  filterSwitchableTenants(allTenants.value, userInfo.value?.tenantId).map(tenant => ({
    label: (tenant.forbidden ?? 0) === 1 ? `${tenant.nameCn} (已禁用)` : tenant.nameCn,
    value: tenant.id,
    disabled: (tenant.forbidden ?? 0) === 1,
  })),
)

const hasTargets = computed(() => hasSwitchableTenant(allTenants.value, userInfo.value?.tenantId))

function resetForm() {
  formState.tenantId = ''
  formState.password = ''
  formState.captchaCode = ''
}

async function loadCaptcha() {
  captchaImage.value = ''
  captchaKey.value = ''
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
    message.error('验证码加载失败，请稍后重试')
  }
  finally {
    captchaLoading.value = false
  }
}

/** 查询当前用户身份，解析出用于租户查询与登录的单一身份字段（后端按 AND 匹配，不可多传） */
async function loadIdentity() {
  const res = await fetchSelfProfile()
  return resolveSwitchIdentity(res.data || {})
}

async function loadTenants() {
  loading.value = true
  try {
    const identity = await loadIdentity()
    if (!identity) {
      allTenants.value = []
      return
    }
    const params: { account?: string, phone?: string, email?: string } = {}
    params[identity.field] = identity.value
    const res = await listAccountTenants(params)
    allTenants.value = res.status === 0 && res.data ? res.data : []
  }
  catch (error) {
    console.error('加载可切换租户失败:', error)
    allTenants.value = []
    message.error('加载可切换租户失败，请稍后重试')
  }
  finally {
    loading.value = false
  }
}

async function open() {
  visible.value = true
  resetForm()
  void loadCaptcha()
  await loadTenants()
}

function close() {
  visible.value = false
  submitting.value = false
}

async function handleSubmit() {
  if (submitting.value)
    return
  if (!formState.tenantId) {
    message.warning('请选择要切换的租户')
    return
  }
  if (!formState.password) {
    message.warning('请输入该租户下的密码')
    return
  }
  if (!formState.captchaCode) {
    message.warning('请输入图形验证码')
    return
  }

  submitting.value = true
  try {
    const identity = await loadIdentity()
    if (!identity) {
      message.error('无法获取当前用户身份，请稍后重试')
      return
    }
    const params: Parameters<typeof login>[0] = {
      password: formState.password,
      tenantId: formState.tenantId,
      captchaId: captchaKey.value,
      captchaCode: formState.captchaCode,
    }
    params[identity.field] = identity.value

    const res = await login(params)

    if ((res.status === 200 || res.status === 0) && res.data && !Array.isArray(res.data)) {
      if (isFirstLoginPasswordRequired(res.data)) {
        message.warning('该租户下的账号尚未激活，请先完成首次登录后再切换')
        void loadCaptcha()
        formState.captchaCode = ''
        return
      }
      message.success('租户切换成功，正在重新加载…')
      establishSession(res.data)
      // 切换租户后需按新租户重建菜单/权限，整页重载最稳妥
      window.location.assign('/')
      return
    }

    if (res.status === 100) {
      // 理论上已带 tenantId，不应出现多租户选择；兜底提示
      message.error('登录信息有误，请重新选择租户')
    }
    else {
      message.error(res.msg || '切换失败，请检查密码或验证码')
    }
    void loadCaptcha()
    formState.captchaCode = ''
  }
  catch (error: any) {
    if (error?.__messageHandled)
      return
    const errorMsg = error?.response?.data?.msg || error?.message || '切换失败，请稍后重试'
    message.error(errorMsg)
    void loadCaptcha()
    formState.captchaCode = ''
  }
  finally {
    submitting.value = false
  }
}

function handleCancel() {
  close()
}

defineExpose({ open })
</script>

<template>
  <Modal
    v-model:open="visible"
    title="切换租户"
    :width="440"
    :mask-closable="false"
    :confirm-loading="submitting"
    :ok-button-props="{ disabled: !hasTargets }"
    ok-text="切换"
    cancel-text="取消"
    @ok="handleSubmit"
    @cancel="handleCancel"
  >
    <Spin :spinning="loading">
      <Form v-if="hasTargets" layout="vertical" @keydown.enter.prevent="handleSubmit">
        <FormItem label="目标租户" required>
          <Select
            v-model:value="formState.tenantId"
            placeholder="请选择要切换到的租户"
            :options="switchOptions"
          />
        </FormItem>
        <FormItem label="该租户下的登录密码" required>
          <Input.Password
            v-model:value="formState.password"
            placeholder="请输入该租户下的密码"
            autocomplete="current-password"
          />
        </FormItem>
        <FormItem label="图形验证码" required>
          <div class="switch-captcha-row">
            <Input v-model:value="formState.captchaCode" placeholder="请输入图形验证码" />
            <div class="switch-captcha-image" title="点击刷新" @click="loadCaptcha">
              <Spin :spinning="captchaLoading" size="small">
                <img v-if="captchaImage" :src="captchaImage" alt="验证码">
              </Spin>
            </div>
          </div>
        </FormItem>
      </Form>
      <div v-else class="switch-tenant-empty">
        当前账号暂无可切换的租户
      </div>
    </Spin>
  </Modal>
</template>

<style scoped lang="less">
.switch-captcha-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.switch-captcha-image {
  width: 120px;
  height: 40px;
  flex-shrink: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f5f5f5;
  border-radius: 4px;
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.switch-tenant-empty {
  padding: 24px 0;
  text-align: center;
  color: #999;
}
</style>
