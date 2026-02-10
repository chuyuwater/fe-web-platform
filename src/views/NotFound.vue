<script setup lang="ts">
import { Button } from 'ant-design-vue'
import WujieVue from 'wujie-vue3'

function goHome() {
  // 通过 wujie bus 通知主应用跳转到首页
  WujieVue.bus.$emit('navigateToHome')
}
</script>

<template>
  <div class="not-found">
    <div class="content">
      <img src="@/assets/404.png" alt="404">
      <h1>404</h1>
      <p style="color: #666;font-size: 14px;">
        很抱歉，当前页面找不到了...
      </p>
      <Button type="primary" @click="goHome">
        返回首页
      </Button>
    </div>
  </div>
</template>

<style scoped>
.not-found {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-primary);
}

.content {display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.error-code {
  font-size: 8rem;
  font-weight: 900;
  background: linear-gradient(135deg, var(--accent-color), #f472b6);
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  line-height: 1;
  margin-bottom: 16px;
}

h1 {
  font-size: 2rem;
  color: var(--text-primary);
  margin: 0 0 8px;
}

p {
  font-size: 1.1rem;
  color: var(--text-secondary);
  margin: 0 0 32px;
}

.home-btn {
  padding: 14px 36px;
  background: var(--accent-color);
  color: white;
  border: none;
  border-radius: 10px;
  font-size: 1.1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
}

.home-btn:hover {
  background: var(--accent-color-hover);
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(99, 102, 241, 0.3);
}
</style>
