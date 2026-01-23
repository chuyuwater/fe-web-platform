<script setup lang="ts">
import type { Rule } from 'ant-design-vue/es/form'
import { LockOutlined, SafetyOutlined, UserOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, Form, FormItem, Input, message, Spin } from 'ant-design-vue'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getCaptcha, login } from '@/servers/user'
import { getRememberAccount, removeRememberAccount, setRememberAccount, setUserInfo } from '@/utils/storage'
// import loginBackground from '@/assets/login-bg.png'

const router = useRouter()

// 登录方式
const loginType = ref<'account' | 'scan' | 'sms' | 'email'>('account')

// 表单实例
const formRef = ref()

// 表单数据
const formData = ref({
  username: '',
  password: '',
  captchaCode: '',
  remember: false,
})

// 密码可见性
const passwordVisible = ref(false)

// 验证码相关
const captchaImage = ref('')
const captchaKey = ref('')
const captchaLoading = ref(false)

// 表单校验规则
const rules: Record<string, Rule[]> = {
  username: [
    { required: true, message: '请输入账号', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
  ],
  captchaCode: [
    { required: true, message: '请输入验证码', trigger: 'blur' },
  ],
}

// 获取验证码
async function loadCaptcha() {
  captchaLoading.value = true
  try {
    const res = await getCaptcha()
    if (res.data?.base64) {
      captchaImage.value = res.data.base64
      captchaKey.value = res.data.id || ''
    }
  }
  catch (error) {
    console.error('获取验证码失败:', error)
  }
  finally {
    captchaLoading.value = false
  }
}

// 刷新验证码
function refreshCaptcha() {
  loadCaptcha()
  formData.value.captchaCode = ''
}

onMounted(() => {
  loadCaptcha()
  // 回填记住的账号
  const rememberedAccount = getRememberAccount()
  if (rememberedAccount?.username) {
    formData.value.username = rememberedAccount.username
    formData.value.remember = true
  }
})

// 处理登录方式切换
function handleLoginTypeChange(type: 'account' | 'scan' | 'sms' | 'email') {
  loginType.value = type
}

// 处理登录
async function handleLogin() {
  try {
    // 表单校验
    await formRef.value.validate()
  }
  catch {
    // 校验失败，不执行登录
    return
  }

  try {
    const res = await login({
      account: formData.value.username,
      password: formData.value.password,
      captchaId: captchaKey.value,
      captchaCode: formData.value.captchaCode,
    })

    // 检查返回的状态码，判断是否成功
    // 通常 status === 200 或 status === 0 表示成功，具体根据后端接口定义
    if (res.status === 200 || res.status === 0) {
      console.log('登录成功', res)

      // 存储登录信息到localStorage
      if (res.data) {
        setUserInfo(res.data)
      }

      // 处理记住账号
      if (formData.value.remember) {
        // 如果勾选了记住账号，存储账号信息
        setRememberAccount({
          username: formData.value.username,
        })
      }
      else {
        // 如果没有勾选，清除存储的账号信息
        removeRememberAccount()
      }
      // 显示登录成功提示
      message.success('登录成功')

      // 跳转到首页
      router.push('/')
    }
    else {
      // 登录失败，显示错误信息
      const errorMsg = res.msg || '登录失败，请检查账号密码'
      message.error(errorMsg)
      console.error('登录失败:', res)
      // 刷新验证码
      refreshCaptcha()
    }
  }
  catch (error: any) {
    // 处理网络错误、超时等真正的异常情况
    // 注意：400/500 等 HTTP 错误不会进入这里，因为响应拦截器会返回数据
    const errorMsg = error?.message || '网络错误，请检查网络连接后重试'
    message.error(errorMsg)
    console.error('登录异常:', error)
    // 刷新验证码
    refreshCaptcha()
  }
}
</script>

<template>
  <div class="login-page">
    <!-- 背景图片 -->
    <img class="login-bg">

    <!-- 左上角公司Logo -->
    <div class="company-logo">
      <img src="/logo.png" alt="logo" class="logo-box">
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
          <div class="tab-item" :class="{ active: loginType === 'account' }" @click="handleLoginTypeChange('account')">
            账号登录
          </div>
          <!-- <div
            class="tab-item"
            :class="{ active: loginType === 'scan' }"
            @click="handleLoginTypeChange('scan')"
          >
            扫码登录
          </div>
          -->
        </div>

        <!-- 表单输入区域 -->
        <Form ref="formRef" :model="formData" :rules="rules" layout="vertical" class="login-form">
          <div class="form-inputs">
            <!-- 账号输入框 -->
            <FormItem name="username" class="form-item-no-margin">
              <Input v-model:value="formData.username" class="login-input" placeholder="请输入账号" size="large">
                <template #prefix>
                  <UserOutlined />
                </template>
              </Input>
            </FormItem>

            <!-- 密码输入框 -->
            <FormItem name="password" class="form-item-no-margin">
              <Input
                v-model:value="formData.password" class="login-input" type="password" placeholder="请输入密码"
                size="large"
                :visibility-toggle="{ visible: passwordVisible, onVisibleChange: (v: boolean) => { passwordVisible = v } }"
              >
                <template #prefix>
                  <LockOutlined />
                </template>
              </Input>
            </FormItem>

            <!-- 图形验证码 -->
            <FormItem name="captchaCode" class="form-item-no-margin">
              <div class="captcha-section">
                <Input v-model:value="formData.captchaCode" class="captcha-input" placeholder="请输入验证码" size="large">
                  <template #prefix>
                    <SafetyOutlined />
                  </template>
                </Input>
                <div class="captcha-image-wrapper" @click="refreshCaptcha">
                  <Spin :spinning="captchaLoading" size="small">
                    <img v-if="captchaImage" :src="captchaImage" alt="验证码" class="captcha-image">
                  </Spin>
                  <div class="captcha-refresh-hint">
                    点击刷新
                  </div>
                </div>
              </div>
            </FormItem>

            <!-- 记住账号和忘记密码 -->
            <div class="form-options">
              <Checkbox v-model:checked="formData.remember">
                记住账号
              </Checkbox>
              <a class="forgot-password" href="#">忘记密码 ?</a>
            </div>
          </div>
        </Form>

        <!-- 登录按钮 -->
        <Button type="primary" class="login-button" size="large" @click="handleLogin">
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

      .login-form {
        width: 100%;

        :deep(.ant-form-item) {
          margin-bottom: 0;
        }
      }

      .form-item-no-margin {
        position: relative;

        :deep(.ant-form-item-control) {
          position: static;
        }

        :deep(.ant-form-item-control-input) {
          min-height: auto;
        }

        :deep(.ant-form-item-explain) {
          position: absolute;
          top: 100%;
          left: 0;
          min-height: 0;
          margin-top: 2px;
        }

        :deep(.ant-form-item-explain-error) {
          font-family: 'Microsoft YaHei', sans-serif;
          font-size: 12px;
          line-height: 20px;
          color: #ff4d4f;
        }
      }

      .form-inputs {
        display: flex;
        flex-direction: column;
        gap: 24px;
        width: 100%;

        :deep(.ant-form-item) {
          margin-bottom: 0;
        }

        .login-input {
          height: 40px;
          border-radius: 3px;
          font-size: 16px;
          line-height: 24px;

          :deep(.ant-input) {
            font-family: 'Microsoft YaHei', sans-serif;

            // 覆盖浏览器自动填充的背景颜色
            &:-webkit-autofill,
            &:-webkit-autofill:hover,
            &:-webkit-autofill:focus,
            &:-webkit-autofill:active {
              -webkit-box-shadow: 0 0 0 1000px white inset !important;
              box-shadow: 0 0 0 1000px white inset !important;
              -webkit-text-fill-color: inherit !important;
              transition: background-color 5000s ease-in-out 0s;
            }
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

              // 覆盖浏览器自动填充的背景颜色
              &:-webkit-autofill,
              &:-webkit-autofill:hover,
              &:-webkit-autofill:focus,
              &:-webkit-autofill:active {
                -webkit-box-shadow: 0 0 0 1000px white inset !important;
                box-shadow: 0 0 0 1000px white inset !important;
                -webkit-text-fill-color: inherit !important;
                transition: background-color 5000s ease-in-out 0s;
              }
            }

            :deep(.ant-input-prefix) {
              color: #b7c4cc;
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

            :deep(.ant-spin-container) {
              width: 100%;
              height: 100%;
              display: flex;
              align-items: center;
              justify-content: center;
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
              pointer-events: none;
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
        color: #fff;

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
