<script setup lang="ts">
import { Form, FormItem, Input, message, Modal } from 'ant-design-vue'
import { ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  open: boolean
  /** 是否必填撤回意见（开始节点 actionPerms.recall.opinionRequired） */
  opinionRequired?: boolean
  confirmLoading?: boolean
}>(), {
  opinionRequired: false,
  confirmLoading: false,
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  /** 与审批操作一致：字段名为 opinion */
  'confirm': [payload: { opinion: string }]
  'cancel': []
}>()

const comment = ref('')

watch(() => props.open, (open) => {
  if (open)
    comment.value = ''
})

function close() {
  emit('update:open', false)
  emit('cancel')
}

function handleOk() {
  const opinion = comment.value.trim()
  if (props.opinionRequired && !opinion) {
    message.warning('请填写撤回意见')
    return
  }
  emit('confirm', { opinion })
}
</script>

<template>
  <Modal
    :open="open"
    title="确认撤回"
    :confirm-loading="confirmLoading"
    ok-text="确认"
    cancel-text="取消"
    width="560px"
    destroy-on-close
    wrap-class-name="recall-action-modal-wrap"
    @ok="handleOk"
    @cancel="close"
  >
    <Form
      layout="horizontal"
      :label-col="{ flex: '110px' }"
      :wrapper-col="{ flex: '1' }"
      class="recall-form"
      :colon="true"
    >
      <FormItem :required="opinionRequired">
        <template #label>
          撤回意见
        </template>
        <Input.TextArea
          v-model:value="comment"
          :rows="4"
          :maxlength="200"
          show-count
          placeholder="请输入"
        />
      </FormItem>
    </Form>
  </Modal>
</template>

<style scoped lang="less">
.recall-form {
  padding-top: 16px;

  :deep(.ant-form-item) {
    margin-bottom: 0;
  }

  :deep(.ant-form-item-label) {
    width: 110px;
    text-align: right;

    > label {
      height: auto;
      white-space: normal;
    }
  }
}
</style>
