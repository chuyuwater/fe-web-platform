<script setup lang="ts">
import type { TreeNode as ApiTreeNode, UserOrgDTO } from '@/servers/client'
import { DownOutlined } from '@ant-design/icons-vue'
import { Popover, Spin, Tag, Tree } from 'ant-design-vue'
import { storeToRefs } from 'pinia'
import { computed, onMounted, ref } from 'vue'
import useOrgStore from '@/store/org'

const orgStore = useOrgStore()
const { currentOrg, orgTree, loading } = storeToRefs(orgStore)

const popoverOpen = ref(false)

interface OrgTreeDataNode {
  key: string
  title: string
  orgName: string
  orgId: string
  mainJob: number
  orgData: UserOrgDTO
  children?: OrgTreeDataNode[]
  isLeaf?: boolean
}

function buildTreeData(nodes: ApiTreeNode<UserOrgDTO>[]): OrgTreeDataNode[] {
  return nodes
    .filter(n => n.data)
    .map((n) => {
      const d = n.data!
      const children = n.children?.length ? buildTreeData(n.children) : undefined
      return {
        key: d.nodeId || d.orgId,
        title: d.orgName,
        orgName: d.orgName,
        orgId: d.orgId,
        mainJob: d.mainJob,
        orgData: d,
        children,
        isLeaf: !children?.length,
      }
    })
    // 同一层级按 orgId 去重：相同链路（如主职/兼职重复返回）只保留一份，
    // 主职(mainJob=1)优先于兼职，避免重复的叶子节点。
    .reduce<OrgTreeDataNode[]>((acc, cur) => {
      const idx = acc.findIndex(n => n.orgId === cur.orgId)
      if (idx === -1) {
        acc.push(cur)
      }
      else if (cur.mainJob === 1 && acc[idx]!.mainJob !== 1) {
        acc[idx] = cur
      }
      return acc
    }, [])
}

const treeData = computed(() => buildTreeData(orgTree.value))

const selectedKeys = computed(() => {
  if (!currentOrg.value)
    return []
  const keys: string[] = []
  function collect(nodes: OrgTreeDataNode[]) {
    for (const n of nodes) {
      if (n.orgId === currentOrg.value!.orgId)
        keys.push(n.key)
      if (n.children)
        collect(n.children)
    }
  }
  collect(treeData.value)
  return keys
})

function handleSelect(_keys: (string | number)[], info: { node: any }) {
  const orgData = info.node?.orgData as UserOrgDTO | undefined
  if (!orgData)
    return
  popoverOpen.value = false
  orgStore.switchOrg(orgData)
}

onMounted(() => {
  orgStore.fetchOrgTree()
})
</script>

<template>
  <Popover
    v-model:open="popoverOpen"
    trigger="click"
    placement="bottomRight"
  >
    <div class="org-switcher-trigger">
      <span class="org-switcher-name">{{ currentOrg?.orgName || '加载中...' }}</span>
      <DownOutlined class="org-switcher-arrow" />
    </div>
    <template #content>
      <div class="org-switcher-panel">
        <div class="org-switcher-header">
          组织选择
        </div>
        <div class="org-switcher-body">
          <Spin v-if="loading" class="org-switcher-loading" />
          <Tree
            v-else-if="treeData.length"
            :tree-data="treeData"
            :selected-keys="selectedKeys"
            default-expand-all
            block-node
            @select="handleSelect"
          >
            <template #title="nodeData">
              <div class="org-tree-node">
                <span class="org-tree-node-name">{{ nodeData.orgName }}</span>
                <Tag
                  :color="nodeData.mainJob === 1 ? 'processing' : 'default'"
                  :bordered="false"
                  class="org-tree-node-tag"
                >
                  {{ nodeData.mainJob === 1 ? '主' : '兼' }}
                </Tag>
              </div>
            </template>
          </Tree>
          <div v-else class="org-switcher-empty">
            暂无组织数据
          </div>
        </div>
      </div>
    </template>
  </Popover>
</template>

<style scoped lang="less">
.org-switcher-trigger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border: 1px solid var(--primary-color);
  border-radius: 4px;
  cursor: pointer;
  color: var(--primary-color);
  font-size: 14px;
  font-weight: 600;
  background: #fff;
  transition: all 0.2s;
  max-width: 240px;
  user-select: none;

  &:hover {
    background: rgba(0, 128, 255, 0.04);
  }
}

.org-switcher-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.org-switcher-arrow {
  font-size: 10px;
  flex-shrink: 0;
}

.org-switcher-panel {
  width: 320px;
  max-height: 400px;
  display: flex;
  flex-direction: column;
}

.org-switcher-header {
  padding: 4px 8px 8px;
  font-size: 13px;
  color: #999;
}

.org-switcher-body {
  overflow-y: auto;
  max-height: 340px;
}

.org-switcher-loading {
  display: flex;
  justify-content: center;
  padding: 24px 0;
}

.org-switcher-empty {
  text-align: center;
  color: #999;
  padding: 24px 0;
  font-size: 14px;
}

.org-tree-node {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.org-tree-node-name {
  font-size: 14px;
}

.org-tree-node-tag {
  font-size: 12px;
  line-height: 18px;
  padding: 0 4px;
  margin: 0;
  border-radius: 2px;
}
</style>
