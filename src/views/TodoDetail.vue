<script setup lang="ts">
import { Button } from 'ant-design-vue'
import { useRoute, useRouter } from 'vue-router'

const route = useRoute()
const router = useRouter()
const id = route.params.id as string

function goBack() {
  router.push('/todo-list')
}
</script>

<template>
  <div class="todo-detail-page">
    <div class="page-header">
      <h1 class="page-title">
        待办详情
      </h1>
      <Button @click="goBack">
        返回
      </Button>
    </div>
    <div class="todo-detail-placeholder">
      <p>待办 ID：{{ id }}</p>
      <p class="tip">
        暂无详情链接，可通过待办列表中的「待办标题」跳转至业务系统处理。
      </p>
    </div>
  </div>
</template>

<style scoped lang="less">
.todo-detail-page {
  padding: 16px;
  background: #f5f7fa;
  min-height: 100%;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.todo-detail-placeholder {
  padding: 24px;
  background: #fff;
  border-radius: 6px;

  .tip {
    margin-top: 12px;
    color: #666;
  }
}
</style>
