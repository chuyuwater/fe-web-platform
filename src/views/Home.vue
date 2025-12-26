<script setup lang="ts">
import { useRouter } from 'vue-router'
import { getMenuApps } from '../config/apps'

const router = useRouter()
const apps = getMenuApps()

function goToApp(appName: string) {
  router.push(`/${appName}`)
}
</script>

<template>
  <div class="home">
    <div class="apps-section">
      <h2 class="section-title">
        📦 已接入应用
      </h2>
      <div class="apps-grid">
        <div
          v-for="app in apps"
          :key="app.name"
          class="app-card"
          @click="goToApp(app.name)"
        >
          <div class="app-icon">
            {{ app.icon || '📦' }}
          </div>
          <div class="app-info">
            <h3 class="app-name">
              {{ app.title }}
            </h3>
            <p class="app-url">
              {{ app.url }}
            </p>
          </div>
          <div class="app-status">
            <span class="status-dot" />
            <span>就绪</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home {
  padding: 32px;
  max-width: 1400px;
  margin: 0 auto;
}

/* 欢迎区域 */
.welcome-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 48px;
  background: var(--card-bg);
  border-radius: 24px;
  margin-bottom: 40px;
  box-shadow: var(--card-shadow);
  overflow: hidden;
  position: relative;
}

.welcome-section::before {
  content: '';
  position: absolute;
  top: -50%;
  right: -20%;
  width: 600px;
  height: 600px;
  background: radial-gradient(circle, var(--accent-color-alpha) 0%, transparent 70%);
  pointer-events: none;
}

.welcome-content {
  position: relative;
  z-index: 1;
  max-width: 600px;
}

.welcome-title {
  font-size: 2.5rem;
  font-weight: 800;
  color: var(--text-primary);
  margin: 0 0 16px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.wave {
  display: inline-block;
  animation: wave 1.5s ease-in-out infinite;
}

@keyframes wave {
  0%, 100% { transform: rotate(0deg); }
  25% { transform: rotate(20deg); }
  75% { transform: rotate(-10deg); }
}

.welcome-desc {
  font-size: 1.15rem;
  color: var(--text-secondary);
  line-height: 1.8;
  margin: 0;
}

.welcome-desc strong {
  color: var(--accent-color);
}

.hero-image {
  position: relative;
  z-index: 1;
}

.orbit {
  width: 200px;
  height: 200px;
  position: relative;
  animation: rotate 20s linear infinite;
}

@keyframes rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.planet {
  position: absolute;
  font-size: 2.5rem;
  animation: counter-rotate 20s linear infinite;
}

@keyframes counter-rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(-360deg); }
}

.planet.vue { top: 0; left: 50%; transform: translateX(-50%); }
.planet.react { bottom: 20%; right: 0; }
.planet.angular { bottom: 20%; left: 0; }

/* 特性区域 */
.section-title {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 24px;
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 20px;
  margin-bottom: 40px;
}

.feature-card {
  background: var(--card-bg);
  border-radius: 16px;
  padding: 28px;
  box-shadow: var(--card-shadow);
  transition: all 0.3s ease;
}

.feature-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--card-shadow-hover);
}

.feature-icon {
  font-size: 2.5rem;
  margin-bottom: 16px;
}

.feature-card h3 {
  font-size: 1.15rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 8px;
}

.feature-card p {
  font-size: 0.95rem;
  color: var(--text-secondary);
  margin: 0;
  line-height: 1.6;
}

/* 应用列表区域 */
.apps-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: 20px;
}

.app-card {
  display: flex;
  align-items: center;
  gap: 16px;
  background: var(--card-bg);
  border-radius: 16px;
  padding: 24px;
  box-shadow: var(--card-shadow);
  cursor: pointer;
  transition: all 0.3s ease;
  border: 2px solid transparent;
}

.app-card:hover {
  border-color: var(--accent-color);
  transform: translateY(-2px);
  box-shadow: var(--card-shadow-hover);
}

.app-icon {
  font-size: 2.5rem;
  flex-shrink: 0;
}

.app-info {
  flex: 1;
  min-width: 0;
}

.app-name {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 4px;
}

.app-url {
  font-size: 0.85rem;
  color: var(--text-tertiary);
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.app-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.85rem;
  color: var(--success-color);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--success-color);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

@media (max-width: 768px) {
  .home {
    padding: 16px;
  }

  .welcome-section {
    flex-direction: column;
    text-align: center;
    padding: 32px 24px;
  }

  .welcome-title {
    font-size: 1.8rem;
    justify-content: center;
  }

  .hero-image {
    margin-top: 24px;
  }

  .orbit {
    width: 150px;
    height: 150px;
  }
}
</style>
