import type { LoginInfo } from '@/servers/user'
import { defineStore } from 'pinia'
import { ref } from 'vue'

const useGlobalStore = defineStore('global', () => {
  // 用户信息
  const userInfo = ref<LoginInfo | null>(null)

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
   * 从主应用接收的 props 更新状态
   * 用于 wujie 微前端场景
   * 注意：token 不放入内存 store，读取始终走 utils/storage 的 getToken()（localStorage/Cookie）
   */
  function updateFromProps(props: { userInfo?: LoginInfo }) {
    if (props.userInfo !== undefined) {
      setUserInfo(props.userInfo)
    }
  }

  return {
    userInfo,
    setUserInfo,
    updateUserInfo,
    updateFromProps,
  }
})

export default useGlobalStore
