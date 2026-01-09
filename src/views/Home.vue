<script setup lang="ts">
</script>

<template>
  <div class="home">
    <div class="dashboard-grid">
      <!-- 第一行：左侧大盒子 + 右侧盒子 -->
      <div class="box box-left-top" />
      <div class="box box-right-top" />
      <!-- 第二行：左侧盒子 + 右侧盒子 -->
      <div class="box box-left-middle" />
      <div class="box box-right-middle" />
      <!-- 第三行：左侧盒子 + 右侧盒子 -->
      <div class="box box-left-bottom" />
      <div class="box box-right-bottom" />
    </div>
  </div>
</template>

<style scoped lang="less">
.home {
  height: 100%;
  padding: 16px;
  box-sizing: border-box;
  background: #f5f7fa;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: repeat(3, 1fr);
  gap: 16px;
  height: 100%;
}

.box {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  transition: box-shadow 0.3s ease;

  &:hover {
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
  }
}

/* 响应式布局 */
@media (max-width: 768px) {
  .dashboard-grid {
    grid-template-columns: 1fr;
    grid-template-rows: auto;
  }

  .box {
    min-height: 200px;
  }
}
</style>
