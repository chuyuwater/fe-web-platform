<script setup lang="ts">
import { Spin } from 'ant-design-vue'

withDefaults(defineProps<{ text?: string }>(), { text: '正在加载，请稍候…' })
</script>

<template>
  <div class="page-loading" role="status" aria-live="polite">
    <Spin size="large" />
    <p>{{ text }}</p>
  </div>
</template>

<style scoped>
.page-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  height: 100vh;
  background: #f0f2f5;
  color: #00000073;
}
</style>
