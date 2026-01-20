<script setup lang="ts">
import { LockOutlined, UserOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Input } from 'ant-design-vue'
import { ref } from 'vue'
// import loginBackground from '@/assets/login-bg.png'
// 登录方式
const loginType = ref<'account' | 'scan' | 'sms' | 'email'>('account')

// 表单数据
const formData = ref({
  username: '',
  password: '',
  remember: false,
})

// 密码可见性
const passwordVisible = ref(false)

// 验证码相关
const captchaCode = ref('')
const captchaImage = ref('')
const captchaKey = ref('')

// 使用 Canvas 生成验证码图片
function generateCaptchaImage(code: string): string {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx)
    return ''

  canvas.width = 120
  canvas.height = 40

  // 填充背景
  ctx.fillStyle = '#f5f5f5'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // 绘制干扰线
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = `rgb(${Math.floor(Math.random() * 200)}, ${Math.floor(Math.random() * 200)}, ${Math.floor(Math.random() * 200)})`
    ctx.beginPath()
    ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height)
    ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height)
    ctx.stroke()
  }

  // 绘制验证码文字
  ctx.font = 'bold 20px Arial'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'

  for (let i = 0; i < code.length; i++) {
    const char = code[i]
    if (!char)
      continue
    const x = (canvas.width / (code.length + 1)) * (i + 1)
    const y = canvas.height / 2
    const angle = (Math.random() - 0.5) * 0.4 // 随机旋转角度

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.fillStyle = `rgb(${Math.floor(Math.random() * 100)}, ${Math.floor(Math.random() * 100)}, ${Math.floor(Math.random() * 100)})`
    ctx.fillText(char, 0, 0)
    ctx.restore()
  }

  // 绘制干扰点
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgb(${Math.floor(Math.random() * 200)}, ${Math.floor(Math.random() * 200)}, ${Math.floor(Math.random() * 200)})`
    ctx.beginPath()
    ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, Math.PI * 2)
    ctx.fill()
  }

  return canvas.toDataURL('image/png')
}

// 生成验证码
function generateCaptcha() {
  // 生成随机验证码（4位数字字母组合）
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  captchaKey.value = code
  // 使用 canvas 生成验证码图片
  const imageData = generateCaptchaImage(code)
  if (imageData) {
    captchaImage.value = imageData
  }
}

// 刷新验证码
function refreshCaptcha() {
  generateCaptcha()
  captchaCode.value = ''
}

// 验证验证码
function validateCaptcha() {
  return captchaCode.value.toUpperCase() === captchaKey.value.toUpperCase()
}

// 处理登录方式切换
function handleLoginTypeChange(type: 'account' | 'scan' | 'sms' | 'email') {
  loginType.value = type
}

// 处理登录
function handleLogin() {
  if (!validateCaptcha()) {
    // 可以在这里添加提示信息
    return
  }
  // 登录逻辑
  console.log('登录', formData.value)
}

// 初始化时生成验证码
generateCaptcha()
</script>

<template>
  <div class="login-page">
    <!-- 背景图片 -->
    <img
      class="login-bg"
    >

    <!-- 左上角公司Logo -->
    <div class="company-logo">
      <img src="/logo.png" alt="logo" class="logo-box">
      <!-- <div class="logo-box">
        <img
          src="https://www.figma.com/api/mcp/asset/441d6d43-2220-42e2-9d5e-d1731d0cbcfe"
          alt="CSCEC"
        >
      </div>
      <div class="company-name">
        <img
          src="https://www.figma.com/api/mcp/asset/2212ba15-d0c7-4d6a-93f5-40aa85a51ff5"
          alt="中建三局信息科技有限公司"
        >
      </div> -->
    </div>

    <!-- 右侧登录表单 -->
    <div class="login-form-panel">
      <div class="login-form-content">
        <!-- 标题区域 -->
        <div class="title-section">
          <div class="title">
            <h3 class="welcome-text">
              欢迎登录
            </h3>
            <h2 class="system-title">
              楚禹数字平台
            </h2>
          </div>
          <div class="title-underline" />
        </div>

        <!-- 登录方式切换 -->
        <div class="login-type-tabs">
          <div
            class="tab-item"
            :class="{ active: loginType === 'account' }"
            @click="handleLoginTypeChange('account')"
          >
            账号登录
          </div>
          <!-- <div
            class="tab-item"
            :class="{ active: loginType === 'scan' }"
            @click="handleLoginTypeChange('scan')"
          >
            扫码登录
          </div>
          <div
            class="tab-item"
            :class="{ active: loginType === 'sms' }"
            @click="handleLoginTypeChange('sms')"
          >
            短信登录
          </div>
          <div
            class="tab-item"
            :class="{ active: loginType === 'email' }"
            @click="handleLoginTypeChange('email')"
          >
            邮箱登录
          </div> -->
        </div>

        <!-- 表单输入区域 -->
        <div class="form-inputs">
          <!-- 账号输入框 -->
          <Input
            v-model:value="formData.username"
            class="login-input"
            placeholder="请输入账号"
            size="large"
          >
            <template #prefix>
              <UserOutlined />
            </template>
          </Input>

          <!-- 密码输入框 -->
          <Input
            v-model:value="formData.password"
            class="login-input"
            type="password"
            placeholder="请输入密码"
            size="large"
            :visibility-toggle="{ visible: passwordVisible, onVisibleChange: (v: boolean) => { passwordVisible = v } }"
          >
            <template #prefix>
              <LockOutlined />
            </template>
          </Input>

          <!-- 图形验证码 -->
          <div class="captcha-section">
            <Input
              v-model:value="captchaCode"
              class="captcha-input"
              placeholder="请输入验证码"
              size="large"
            />
            <div class="captcha-image-wrapper" @click="refreshCaptcha">
              <img
                :src="captchaImage"
                alt="验证码"
                class="captcha-image"
              >
              <div class="captcha-refresh-hint">
                点击刷新
              </div>
            </div>
          </div>

          <!-- 记住账号和忘记密码 -->
          <div class="form-options">
            <Checkbox v-model:checked="formData.remember">
              记住账号
            </Checkbox>
            <a class="forgot-password" href="#">忘记密码 ?</a>
          </div>
        </div>

        <!-- 登录按钮 -->
        <Button
          type="primary"
          class="login-button"
          size="large"
          :disabled="!validateCaptcha()"
          @click="handleLogin"
        >
          登录
        </Button>

        <!-- 版权信息 -->
        <!-- <div class="copyright">
          Copyright © 2023 楚禹数字平台 All Rights Reserved
        </div> -->
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
.login-page {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  height: 100vh;
  width: 100%;
  overflow: hidden;

  .login-bg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
    z-index: 0;
    background-color: #0081cc;
  }

  .company-logo {
    position: absolute;
    left: 48px;
    top: 32px;
    display: flex;
    align-items: center;
    gap: 16px;
    z-index: 1;

    .logo-box {
      width: 120px;
      height: 120px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 2px;

      img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    }

    .company-name {
      height: 40px;
      display: flex;
      align-items: center;

      img {
        height: 100%;
        width: auto;
      }
    }
  }

  .login-form-panel {
    position: relative;
    width: 480px;
    height: 100vh;
    flex-shrink: 0;
    background: rgba(255, 255, 255, 0.7);
    backdrop-filter: blur(10px);
    padding: 120px 48px 48px;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: flex-end;

    .login-form-content {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 40px;
      flex: 1;

      .title-section {
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: 100%;

        .title {
          display: flex;
          flex-direction: column;
          gap: 0;

          .welcome-text {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 24px;
            font-weight: 400;
            line-height: normal;
            color: #212529;
            margin: 0;
          }

          .system-title {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 32px;
            font-weight: 700;
            line-height: normal;
            color: #212529;
            margin: 0;
          }
        }

        .title-underline {
          width: 64px;
          height: 4px;
          background-color: #0080ff;
        }
      }

      .login-type-tabs {
        display: flex;
        gap: 40px;
        width: 100%;

        .tab-item {
          font-family: 'Microsoft YaHei', sans-serif;
          font-size: 16px;
          line-height: 24px;
          color: #737687;
          cursor: pointer;
          padding-bottom: 4px;
          transition: color 0.3s;

          &.active {
            color: #212529;
            font-weight: 700;
          }

          &:hover {
            color: #212529;
          }
        }
      }

      .form-inputs {
        display: flex;
        flex-direction: column;
        gap: 24px;
        width: 100%;

        .login-input {
          height: 40px;
          border-radius: 3px;
          font-size: 16px;
          line-height: 24px;

          :deep(.ant-input) {
            font-family: 'Microsoft YaHei', sans-serif;
          }

          :deep(.ant-input-prefix) {
            color: #b7c4cc;
          }
        }

        .captcha-section {
          display: flex;
          gap: 12px;
          width: 100%;
          align-items: flex-start;

          .captcha-input {
            flex: 1;
            height: 40px;
            border-radius: 3px;
            font-size: 16px;
            line-height: 24px;

            :deep(.ant-input) {
              font-family: 'Microsoft YaHei', sans-serif;
            }
          }

          .captcha-image-wrapper {
            position: relative;
            width: 120px;
            height: 40px;
            flex-shrink: 0;
            border: 1px solid #dee1e3;
            border-radius: 3px;
            overflow: hidden;
            cursor: pointer;
            background: white;
            display: flex;
            align-items: center;
            justify-content: center;
            transition: border-color 0.3s;

            &:hover {
              border-color: #0080ff;
            }

            .captcha-image {
              width: 100%;
              height: 100%;
              object-fit: cover;
            }

            .captcha-refresh-hint {
              position: absolute;
              bottom: 0;
              left: 0;
              right: 0;
              background: rgba(0, 0, 0, 0.5);
              color: white;
              font-family: 'Microsoft YaHei', sans-serif;
              font-size: 10px;
              line-height: 16px;
              text-align: center;
              opacity: 0;
              transition: opacity 0.3s;
            }

            &:hover .captcha-refresh-hint {
              opacity: 1;
            }
          }
        }

        .form-options {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;

          :deep(.ant-checkbox-wrapper) {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 14px;
            line-height: 22px;
            color: #212529;
          }

          .forgot-password {
            font-family: 'Microsoft YaHei', sans-serif;
            font-size: 14px;
            line-height: 22px;
            color: #0080ff;
            text-decoration: none;

            &:hover {
              text-decoration: underline;
            }
          }
        }
      }

      .login-button {
        width: 100%;
        height: 40px;
        background-color: #0080ff;
        border-color: #0080ff;
        border-radius: 3px;
        font-family: 'Microsoft YaHei', sans-serif;
        font-size: 16px;
        line-height: 24px;
        font-weight: 400;
        color:#fff;
        &:hover {
          background-color: #0066cc;
          border-color: #0066cc;
        }
      }

      .copyright {
        font-family: Arial, sans-serif;
        font-size: 14px;
        line-height: 22px;
        color: #737687;
        text-align: center;
        white-space: nowrap;
      }
    }
  }
}
</style>
