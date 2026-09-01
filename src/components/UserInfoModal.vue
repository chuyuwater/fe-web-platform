<script setup lang="ts">
import type { FormInstance, Rule } from 'ant-design-vue/es/form'
import type { UploadRequestOption } from 'ant-design-vue/es/vc-upload/interface'
import type { UploadResponse, UploadResult } from '@/servers/upload'
import type { SelfProfile } from '@/servers/user'
import { UserOutlined } from '@ant-design/icons-vue'
import { Button, Form, FormItem, Input, message, Modal, Spin, Upload } from 'ant-design-vue'
import { inject, reactive, ref, watch } from 'vue'
import { uploadFile } from '@/servers/upload'
import { getSelfStaff, getUserInfo, updateProfile, updateSelfAvatar } from '@/servers/user'
import useGlobalStore from '@/store/global'
import { updateUserInfo as updateLocalUserInfo } from '@/utils/storage'

const visible = ref(false)
const loading = ref(false)
const editing = ref(false)
const submitting = ref(false)
const globalStore = useGlobalStore()

const refreshUserAvatar = inject<() => Promise<void>>('refreshUserAvatar')

const profile = reactive<Partial<SelfProfile>>({})

// 头像从关联的 staff 记录查询
const staffAvatar = ref('')

const formRef = ref<FormInstance>()
const formState = reactive({
  realName: '',
  phone: '',
  email: '',
  avatar: '',
})

const phonePattern = /^1[3-9]\d{9}$/

const rules: Record<string, Rule[]> = {
  realName: [
    { required: true, message: '请输入姓名', trigger: 'blur' },
    { min: 2, max: 20, message: '姓名长度必须在2到20之间', trigger: 'blur' },
  ],
  phone: [
    { required: true, message: '请输入手机号码', trigger: 'blur' },
    { pattern: phonePattern, message: '手机号格式不正确', trigger: 'blur' },
  ],
  email: [
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' },
  ],
}

function isUploadResponse(res: UploadResult | UploadResponse): res is UploadResponse {
  return typeof res === 'object' && res !== null && 'data' in res
}

async function loadProfile() {
  loading.value = true
  try {
    const [res, staffRes] = await Promise.all([
      getUserInfo(),
      getSelfStaff(),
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
  loadProfile()
}

function enterEdit() {
  formState.realName = profile.realName || ''
  formState.phone = profile.phone || ''
  formState.email = profile.email || ''
  formState.avatar = staffAvatar.value
  editing.value = true
}

function cancelEdit() {
  editing.value = false
  formRef.value?.resetFields()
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
    // 更新基本资料（不含头像）
    const res = await updateProfile({
      realName: formState.realName,
      phone: formState.phone,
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
    globalStore.updateUserInfo(latestUserInfo)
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
    :title="editing ? '修改资料' : '用户信息'"
    :footer="null"
    :width="480"
  >
    <Spin :spinning="loading">
      <!-- 查看模式 -->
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
          <div class="info-item">
            <span class="label">手机号码：</span>
            <span class="value">{{ profile.phone || '--' }}</span>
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
            修改资料
          </Button>
        </div>
      </div>

      <!-- 编辑模式 -->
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
          <FormItem label="手机号码" name="phone">
            <Input v-model:value="formState.phone" placeholder="请输入手机号码" />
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
