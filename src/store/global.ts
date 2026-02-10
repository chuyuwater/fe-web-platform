import type { LoginInfo } from '@/servers/user'
import { defineStore } from 'pinia'
import { ref } from 'vue'

const useGlobalStore = defineStore('global', () => {
  // 用户信息
  const userInfo = ref<LoginInfo | null>(null)

  // token
  const token = ref<string>()

  /**
   * 设置用户信息
   */
  function setUserInfo(info: LoginInfo | null) {
    userInfo.value = info
  }

  /**
   * 更新用户信息（合并更新）
   */
  function updateUserInfo(info: Partial<LoginInfo> | null) {
    // 合并现有值和传入值，传入值优先
    userInfo.value = {
      ...userInfo.value as LoginInfo,
      ...info as LoginInfo,
    }
  }

  /**
   * 设置 token
   */
  function setToken(value?: string) {
    token.value = value
  }

  /**
   * 从主应用接收的 props 更新状态
   * 用于 wujie 微前端场景
   */
  function updateFromProps(props: { userInfo?: LoginInfo, token?: string }) {
    if (props.userInfo !== undefined) {
      setUserInfo(props.userInfo)
    }
    if (props.token !== undefined) {
      setToken(props.token)
    }
  }

  return {
    userInfo,
    token,
    setUserInfo,
    updateUserInfo,
    setToken,
    updateFromProps,
  }
})

export default useGlobalStore
