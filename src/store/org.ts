import type { TreeNode, UserOrgDTO } from '@/servers/client'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getUserOrgTree } from '@/servers/client'
import { getUserInfo as getStorageUserInfo, updateUserInfo as updateStorageUserInfo } from '@/utils/storage'

const useOrgStore = defineStore('org', () => {
  const orgTree = ref<TreeNode<UserOrgDTO>[]>([])
  const currentOrg = ref<UserOrgDTO | null>(null)
  const loading = ref(false)

  function findByOrgId(nodes: TreeNode<UserOrgDTO>[], orgId: string): UserOrgDTO | null {
    for (const node of nodes) {
      if (node.data?.orgId === orgId)
        return node.data
      if (node.children?.length) {
        const found = findByOrgId(node.children, orgId)
        if (found)
          return found
      }
    }
    return null
  }

  function findMainOrg(nodes: TreeNode<UserOrgDTO>[]): UserOrgDTO | null {
    for (const node of nodes) {
      if (node.data?.mainJob === 1)
        return node.data
      if (node.children?.length) {
        const found = findMainOrg(node.children)
        if (found)
          return found
      }
    }
    return null
  }

  async function fetchOrgTree() {
    loading.value = true
    try {
      orgTree.value = await getUserOrgTree()
      const userInfo = getStorageUserInfo()
      if (userInfo?.orgId) {
        currentOrg.value = findByOrgId(orgTree.value, userInfo.orgId)
      }
      if (!currentOrg.value) {
        currentOrg.value = findMainOrg(orgTree.value)
      }
      if (currentOrg.value) {
        updateStorageUserInfo({
          orgId: currentOrg.value.orgId,
          orgName: currentOrg.value.orgName,
        })
      }
    }
    finally {
      loading.value = false
    }
  }

  /** 切换组织：更新 storage 并整页刷新回首页 */
  function switchOrg(org: UserOrgDTO) {
    if (org.orgId === currentOrg.value?.orgId)
      return
    currentOrg.value = org
    updateStorageUserInfo({ orgId: org.orgId, orgName: org.orgName })
    window.location.href = '/'
  }

  return { orgTree, currentOrg, loading, fetchOrgTree, switchOrg }
})

export default useOrgStore
