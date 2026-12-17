<script setup lang="ts">
import type { FormInstance, Rule } from 'ant-design-vue/es/form'
import type { UploadRequestOption } from 'ant-design-vue/es/vc-upload/interface'
import type { UploadResponse, UploadResult } from '@/servers/upload'
import type { SelfProfile } from '@/servers/user'
import { UserOutlined } from '@ant-design/icons-vue'
import { Button, Form, FormItem, Input, message, Modal, Spin, Upload } from 'ant-design-vue'
import { computed, inject, reactive, ref, watch } from 'vue'
import { uploadFile } from '@/servers/upload'
import { getPhoneContext, getSelfStaff, getUserInfo, updateProfile, updateSelfAvatar } from '@/servers/user'
import { maskPhone } from '@/utils/phone'
import { updateUserInfo as updateLocalUserInfo } from '@/utils/storage'
import PhoneChangeFlow from '@/views/account/PhoneChangeFlow.vue'

const visible = ref(false)
const loading = ref(false)
const editing = ref(false)
const submitting = ref(false)

const refreshUserAvatar = inject<() => Promise<void>>('refreshUserAvatar')

const profile = reactive<Partial<SelfProfile>>({})

// 手机号换绑上下文：脱敏当前号 + 是否开放自助换绑
const phoneContext = reactive({
  phoneMasked: '',
  selfServiceAllowed: false,
  loaded: false,
})

// 头像从关联的 staff 记录查询
const staffAvatar = ref('')

const formRef = ref<FormInstance>()
const formState = reactive({
  realName: '',
  email: '',
  avatar: '',
})

const phoneFlowRef = ref<InstanceType<typeof PhoneChangeFlow> | null>(null)

// 手机号脱敏展示：优先使用 context 返回值，兜底前端脱敏
const phoneDisplay = computed(() => phoneContext.phoneMasked || maskPhone(profile.phone))
// 仅当 context 明确允许时才展示「修改手机号」入口
const canChangePhone = computed(() => phoneContext.loaded && phoneContext.selfServiceAllowed)

const rules: Record<string, Rule[]> = {
  realName: [
    { required: true, message: '请输入姓名', trigger: 'blur' },
    { min: 2, max: 20, message: '姓名长度必须在2到20之间', trigger: 'blur' },
  ],
  email: [
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
  ],
}

function isUploadResponse(res: UploadResult | UploadResponse): res is UploadResponse {
  return typeof res === 'object' && res !== null && 'data' in res
}

async function loadPhoneContext() {
  try {
    const res = await getPhoneContext()
    if (res.status === 0 && res.data) {
      phoneContext.phoneMasked = res.data.phoneMasked || ''
      phoneContext.selfServiceAllowed = res.data.selfServiceAllowed === true
      phoneContext.loaded = true
      return
    }
  }
  catch {
    // 上下文获取失败时按不可换绑处理
  }
  phoneContext.phoneMasked = ''
  phoneContext.selfServiceAllowed = false
  phoneContext.loaded = false
}

async function loadProfile() {
  loading.value = true
  try {
    const [res, staffRes] = await Promise.all([
      getUserInfo(),
      getSelfStaff(),
      loadPhoneContext(),
    ])
    if (res.status === 0 && res.data) {
      Object.assign(profile, res.data)
    }
    if (staffRes.status === 0 && staffRes.data) {
      staffAvatar.value = staffRes.data.avatar || ''
    }
  }
  finally {
    loading.value = false
  }
}

function open() {
  visible.value = true
  editing.value = false
  void loadProfile()
}

function enterEdit() {
  formState.realName = profile.realName || ''
  formState.email = profile.email || ''
  formState.avatar = staffAvatar.value
  editing.value = true
}

function cancelEdit() {
  editing.value = false
  formRef.value?.resetFields()
}

function openPhoneChangeFlow() {
  if (!canChangePhone.value) {
    if (phoneContext.loaded)
      message.warning('手机号由人事主数据维护，请联系管理员')
    return
  }
  // 关闭个人信息弹窗，进入换绑流程
  visible.value = false
  phoneFlowRef.value?.open()
}

function handlePhoneFlowCancel() {
  // 取消换绑：返回个人信息弹窗
  visible.value = true
  editing.value = false
}

async function handlePhoneFlowDone(payload: { newPhoneMasked?: string }) {
  // 换绑完成（稍后登录）：回到个人信息弹窗并刷新手机号
  visible.value = true
  editing.value = false
  if (payload?.newPhoneMasked)
    phoneContext.phoneMasked = payload.newPhoneMasked
  await loadProfile()
}

async function handleSave() {
  try {
    await formRef.value?.validate()
  }
  catch {
    return
  }

  submitting.value = true
  try {
    // 更新基本资料（不含手机号与头像；手机号仅可通过换绑流程变更）
    const res = await updateProfile({
      realName: formState.realName,
      email: formState.email || undefined,
    })
    if (res.status !== 0) {
      message.error(res.msg || '修改失败')
      return
    }

    // 头像有变化时，通过 staff 接口单独更新
    if (formState.avatar !== staffAvatar.value) {
      const avatarRes = await updateSelfAvatar(formState.avatar || '')
      if (avatarRes.status !== 0) {
        message.error(avatarRes.msg || '头像更新失败')
        return
      }
      staffAvatar.value = formState.avatar
    }

    message.success('资料修改成功')
    editing.value = false
    await loadProfile()
    const latestUserInfo = {
      realName: profile.realName || formState.realName,
    }
    updateLocalUserInfo(latestUserInfo)
    // 通知 MainLayout 刷新头像
    await refreshUserAvatar?.()
  }
  finally {
    submitting.value = false
  }
}

function handleAvatarUpload(options: UploadRequestOption<any>) {
  const { file, onSuccess, onError } = options
  if (!(file instanceof File)) {
    onError?.(new Error('无效的文件类型'))
    return
  }
  uploadFile(file)
    .then((res) => {
      const uploadResult = isUploadResponse(res) ? res.data : res
      const url = uploadResult?.externalUrl || uploadResult?.url
      if (url) {
        formState.avatar = url
        onSuccess?.(url)
      }
      else {
        message.error('上传失败，未返回图片地址')
        onError?.(new Error('上传失败，未返回图片地址'))
      }
    })
    .catch((err) => {
      message.error(err?.message || '头像上传失败')
      onError?.(err instanceof Error ? err : new Error(String(err)))
    })
}

watch(visible, (val) => {
  if (!val) {
    editing.value = false
    formRef.value?.resetFields()
  }
})

defineExpose({
  open,
})
</script>

<template>
  <Modal
    v-model:open="visible"
    :title="editing ? '修改个人信息' : '个人信息'"
    :footer="null"
    :width="480"
  >
    <Spin :spinning="loading">
      <!-- 查看模式（默认只读） -->
      <div v-if="!editing" class="user-info-modal">
        <div class="user-info-content">
          <div class="info-item">
            <span class="label">姓名：</span>
            <span class="value">{{ profile.realName || '--' }}</span>
          </div>
          <div class="info-item">
            <span class="label">用户账号：</span>
            <span class="value">{{ profile.account || '--' }}</span>
          </div>
          <div class="info-item phone-item">
            <span class="label">手机号码：</span>
            <span class="value">{{ phoneDisplay || '--' }}</span>
            <a
              v-if="canChangePhone"
              href="#"
              class="change-phone-link"
              @click.prevent="openPhoneChangeFlow"
            >
              修改手机号
            </a>
            <span
              v-else-if="phoneContext.loaded"
              class="phone-disabled-hint"
            >
              手机号由人事主数据维护，请联系管理员
            </span>
          </div>
          <div class="info-item">
            <span class="label">邮箱：</span>
            <span class="value">{{ profile.email || '--' }}</span>
          </div>
          <div class="info-item">
            <span class="label">创建时间：</span>
            <span class="value">{{ profile.createTime || '--' }}</span>
          </div>
        </div>

        <div class="user-info-avatar">
          <img
            :src="staffAvatar || ''"
            alt="用户头像"
            class="avatar-image"
          >
          <Button
            type="primary"
            block
            size="small"
            class="edit-button"
            @click="enterEdit"
          >
            修改个人信息
          </Button>
        </div>
      </div>

      <!-- 编辑模式：姓名/邮箱/头像可改，手机号只读（仅可通过换绑流程变更） -->
      <div v-else class="user-edit-form">
        <Form
          ref="formRef"
          :model="formState"
          :rules="rules"
          :label-col="{ span: 6 }"
          :wrapper-col="{ span: 16 }"
        >
          <FormItem label="头像" name="avatar">
            <div class="avatar-upload-wrap">
              <div class="avatar-preview">
                <img
                  v-if="formState.avatar"
                  :src="formState.avatar"
                  alt="头像预览"
                  class="avatar-preview-img"
                >
                <div v-else class="avatar-placeholder">
                  <UserOutlined />
                </div>
              </div>
              <Upload
                name="avatar"
                :show-upload-list="false"
                accept="image/*"
                :max-count="1"
                :custom-request="handleAvatarUpload"
              >
                <Button size="small">
                  更换头像
                </Button>
              </Upload>
            </div>
          </FormItem>
          <FormItem label="姓名" name="realName">
            <Input v-model:value="formState.realName" placeholder="请输入姓名" />
          </FormItem>
          <FormItem label="手机号码">
            <div class="phone-edit-row">
              <Input
                :value="phoneDisplay || '--'"
                readonly
                class="phone-readonly-input"
              />
              <a
                v-if="canChangePhone"
                href="#"
                class="change-phone-link"
                @click.prevent="openPhoneChangeFlow"
              >
                修改手机号
              </a>
            </div>
            <div
              v-if="phoneContext.loaded && !phoneContext.selfServiceAllowed"
              class="phone-disabled-hint phone-disabled-hint-block"
            >
              手机号由人事主数据维护，请联系管理员
            </div>
          </FormItem>
          <FormItem label="邮箱" name="email">
            <Input v-model:value="formState.email" placeholder="请输入邮箱（选填）" />
          </FormItem>
          <FormItem :wrapper-col="{ span: 16, offset: 6 }">
            <div class="form-actions">
              <Button @click="cancelEdit">
                取消
              </Button>
              <Button type="primary" :loading="submitting" @click="handleSave">
                保存
              </Button>
            </div>
          </FormItem>
        </Form>
      </div>
    </Spin>
  </Modal>

  <!-- 修改手机号换绑流程（由手机号行右侧「修改手机号」触发） -->
  <PhoneChangeFlow
    ref="phoneFlowRef"
    @cancel="handlePhoneFlowCancel"
    @done="handlePhoneFlowDone"
  />
</template>

<style scoped lang="less">
.user-info-modal {
  display: flex;
  align-items: flex-start;
  gap: 24px;
  padding-top: 8px;
}

.user-info-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.info-item {
  display: flex;
  font-size: 14px;
  line-height: 22px;

  .label {
    width: 80px;
    color: #666;
    flex-shrink: 0;
    text-align: right;
    margin-right: 8px;
  }

  .value {
    color: #212529;
    word-break: break-all;
  }

  &.phone-item {
    align-items: center;
    flex-wrap: wrap;
  }
}

.change-phone-link {
  margin-left: 12px;
  color: var(--primary-color, #2a66c2);
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  text-decoration: none;

  &:hover {
    color: #1a4a8a;
    text-decoration: underline;
  }
}

.phone-disabled-hint {
  margin-left: 8px;
  color: #8c8c8c;
  font-size: 12px;
  line-height: 20px;

  &.phone-disabled-hint-block {
    display: block;
    margin-left: 0;
    margin-top: 4px;
  }
}

.phone-edit-row {
  display: flex;
  align-items: center;
  gap: 12px;

  .change-phone-link {
    margin-left: 0;
    flex-shrink: 0;
  }
}

.phone-readonly-input {
  flex: 1;
  color: #595959;
  background: #f5f5f5;
  cursor: default;
}

.user-info-avatar {
  width: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.avatar-image {
  width: 80px;
  height: 80px;
  border-radius: 50%;
  object-fit: cover;
  background: #f5f5f5;
}

.edit-button {
  margin-top: 4px;
}

.user-edit-form {
  padding-top: 16px;
}

.form-actions {
  display: flex;
  gap: 12px;
  justify-content: flex-end;
}

.avatar-upload-wrap {
  display: flex;
  align-items: center;
  gap: 16px;
}

.avatar-preview {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  overflow: hidden;
  background: #f5f5f5;
  flex-shrink: 0;
}

.avatar-preview-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #bfbfbf;
  font-size: 28px;
}
</style>
