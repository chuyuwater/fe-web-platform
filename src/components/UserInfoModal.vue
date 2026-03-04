<script setup lang="ts">
import type { SelfProfile } from '@/servers/user'
import { Button, Modal, Spin } from 'ant-design-vue'
import { reactive, ref } from 'vue'
import { getUserInfo } from '@/servers/user'

const emit = defineEmits<{
  (e: 'editProfile'): void
}>()

const visible = ref(false)
const loading = ref(false)

const profile = reactive<Partial<SelfProfile>>({})

async function loadProfile() {
  loading.value = true
  try {
    const res = await getUserInfo()
    if (res.status === 0 && res.data) {
      Object.assign(profile, res.data)
    }
  }
  finally {
    loading.value = false
  }
}

function open() {
  visible.value = true
  loadProfile()
}

function handleEditProfile() {
  visible.value = false
  emit('editProfile')
}

defineExpose({
  open,
})
</script>

<template>
  <Modal
    v-model:open="visible"
    title="用户信息"
    :footer="null"
    :width="480"
  >
    <Spin :spinning="loading">
      <div class="user-info-modal">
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
            <span class="label">性别：</span>
            <span class="value">--</span>
          </div>
          <div class="info-item">
            <span class="label">创建时间：</span>
            <span class="value">{{ profile.createTime || '--' }}</span>
          </div>
        </div>

        <div class="user-info-avatar">
          <img
            :src="profile.avatar || ''"
            alt="用户头像"
            class="avatar-image"
          >
          <Button
            type="primary"
            block
            size="small"
            class="edit-button"
            @click="handleEditProfile"
          >
            修改资料
          </Button>
        </div>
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
</style>
