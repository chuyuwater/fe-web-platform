<script setup lang="ts">
import type { MsgItem } from '@/servers/message'
import type { TodoItem, TodoListType } from '@/servers/todo'
import { BellOutlined, FileTextOutlined } from '@ant-design/icons-vue'
import { Badge, Segmented, Spin, Table, Tabs } from 'ant-design-vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getMessageList, resolveMessageRelateLink } from '@/servers/message'
import { getTodoList, getTodoQueryByTab, resolveTodoRelateLink } from '@/servers/todo'

/** 待办中心 / 消息中心 顶层（Segmented 分段） */
const activeMainTab = ref<'todo' | 'message'>('todo')
const mainSegmentOptions = [
  { value: 'todo' as const },
  { value: 'message' as const },
]

/** 待办子 tab：我的待办、我发起的、我的已办、送阅我的 */
const todoListTypes: { key: TodoListType, label: string }[] = [
  { key: 'myTodo', label: '我的待办' },
  { key: 'initiate_by_me', label: '我发起的' },
  { key: 'my_done', label: '我的已办' },
  { key: 'sendToMe', label: '送阅我的' },
]
const activeTodoTab = ref<TodoListType>('myTodo')

const todoList = ref<TodoItem[]>([])
const todoTotal = ref(0)
/** 各 Tab 类型待办数量（Segmented 用 myTodo，各子 Tab 用对应 key） */
const todoCountByTab = ref<Record<TodoListType, number>>({
  myTodo: 0,
  initiate_by_me: 0,
  my_done: 0,
  sendToMe: 0,
})
const todoLoading = ref(false)
const messageList = ref<MsgItem[]>([])
const messageTotal = ref(0)
const messageLoading = ref(false)

/** Segmented 待办角标：各类型待办总和 */
const todoCount = computed(() =>
  (todoCountByTab.value.myTodo + todoCountByTab.value.initiate_by_me
    + todoCountByTab.value.my_done + todoCountByTab.value.sendToMe))
const messageCount = computed(() => messageTotal.value)

async function fetchTodoList() {
  todoLoading.value = true
  try {
    const query = getTodoQueryByTab(activeTodoTab.value)
    const res = await getTodoList({
      ...query,
      page: 1,
      size: 5,
    })
    todoList.value = res.list ?? []
    todoTotal.value = res.total ?? 0
    todoCountByTab.value[activeTodoTab.value] = res.total ?? 0
  }
  catch {
    todoList.value = []
    todoTotal.value = 0
  }
  finally {
    todoLoading.value = false
  }
}

/** 消息中心仅展示普通消息(0)、未读；最多 5 条，按接收时间倒序 */
async function fetchMessageList() {
  messageLoading.value = true
  try {
    const res = await getMessageList({
      page: 1,
      size: 5,
      viewStatus: 0,
      msgType: 0,
    })
    messageList.value = res.list ?? []
    messageTotal.value = res.total ?? 0
  }
  catch {
    messageList.value = []
    messageTotal.value = 0
  }
  finally {
    messageLoading.value = false
  }
}

const router = useRouter()
function goTodoMore() {
  const tab = activeTodoTab.value
  router.push({ path: '/todo-list', query: tab ? { tab } : {} })
}

function goMessageMore() {
  router.push('/message-list')
}

async function openTodoDetail(item: TodoItem) {
  if (item.relateLink) {
    const url = await resolveTodoRelateLink(item.relateLink, item.id)
    if (url) {
      window.open(url, '_blank')
      return
    }
  }
  window.open(`/todo-list/detail/${item.id}`, '_blank')
}

async function openMessageDetail(item: MsgItem) {
  if (item.relateLink) {
    const url = await resolveMessageRelateLink(item.relateLink, item.id)
    if (url) {
      window.open(url, '_blank')
      return
    }
  }
  router.push(`/message-list/details/${item.id}`)
}

function formatDateTime(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  return `${m}-${day} ${h}:${min}:${s}`
}

watch(activeTodoTab, () => {
  fetchTodoList()
})
watch(activeMainTab, (v) => {
  if (v === 'message' && messageList.value.length === 0)
    fetchMessageList()
})

/** 拉取各类型待办数量（用于 Segmented 与子 Tab 角标） */
async function refreshTodoCounts() {
  const keys: TodoListType[] = ['myTodo', 'initiate_by_me', 'my_done', 'sendToMe']
  try {
    const results = await Promise.all(
      keys.map(async (key) => {
        const q = getTodoQueryByTab(key)
        const res = await getTodoList({ ...q, page: 1, size: 1 })
        return { key, total: res.total ?? 0 }
      }),
    )
    const next = { ...todoCountByTab.value }
    results.forEach(({ key, total }) => {
      next[key] = total
    })
    todoCountByTab.value = next
  }
  catch {
    todoCountByTab.value = { myTodo: 0, initiate_by_me: 0, my_done: 0, sendToMe: 0 }
  }
}

onMounted(() => {
  refreshTodoCounts()
  fetchTodoList()
})

// 从详情页返回首页时刷新待办数量与当前列表
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (activeMainTab.value === 'todo') {
        refreshTodoCounts()
        fetchTodoList()
      }
      else if (activeMainTab.value === 'message') {
        fetchMessageList()
      }
    }
  })
}
</script>

<template>
  <div class="home">
    <div class="dashboard-grid">
      <!-- 左上：待办中心 + 消息中心（Segmented + 下方 Tabs） -->
      <div class="box box-todo-msg">
        <div class="main-segmented-wrap">
          <Segmented
            v-model:value="activeMainTab"
            :options="mainSegmentOptions"
          >
            <template #label="{ value: val }">
              <span class="segment-label">
                <FileTextOutlined v-if="val === 'todo'" />
                <BellOutlined v-else />
                {{ val === 'todo' ? '待办中心' : '消息中心' }}
                <Badge
                  v-if="(val === 'todo' ? todoCount : messageCount) > 0"
                  :count="val === 'todo' ? todoCount : messageCount"
                  :overflow-count="99"
                  class="segment-badge segment-badge-standalone"
                />
              </span>
            </template>
          </Segmented>
          <a class="more-link" @click="activeMainTab === 'todo' ? goTodoMore() : goMessageMore()">
            更多
          </a>
        </div>
        <div v-show="activeMainTab === 'todo'" class="todo-panel">
          <div class="panel-header">
            <Tabs v-model:active-key="activeTodoTab" size="small" class="sub-tabs">
              <Tabs.TabPane
                v-for="t in todoListTypes"
                :key="t.key"
              >
                <template #tab>
                  <span class="sub-tab-label">
                    {{ t.label }}
                    <Badge
                      v-if="todoCountByTab[t.key] > 0"
                      :count="todoCountByTab[t.key]"
                      :overflow-count="99"
                      class="sub-tab-badge"
                    />
                  </span>
                </template>
              </Tabs.TabPane>
            </Tabs>
          </div>
          <Spin :spinning="todoLoading">
            <Table
              :columns="[
                { title: '待办标题', dataIndex: 'todoTitle', key: 'todoTitle', ellipsis: true },
                { title: '待办来源', dataIndex: 'srcApp', key: 'srcApp', width: 100, ellipsis: true },
                { title: '发起人', key: 'initiator', width: 90, ellipsis: true },
                { title: '发起时间', dataIndex: 'sendTime', key: 'sendTime', width: 130, customRender: ({ text }: any) => formatDateTime(text) },
                { title: '接收时间', dataIndex: 'createTime', key: 'createTime', width: 130, customRender: ({ text }: any) => formatDateTime(text) },
                { title: '操作', key: 'action', width: 72 },
              ]"
              :data-source="todoList"
              :pagination="false"
              :loading="false"
              size="small"
              :row-key="(r: TodoItem) => r.id ?? ''"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'todoTitle'">
                  <a class="todo-title-link" @click="openTodoDetail(record)">
                    <span v-if="record.urgeFlag === 1" class="urge-icon">催</span>
                    {{ record.todoTitle || '-' }}
                  </a>
                </template>
                <template v-else-if="column.key === 'action'">
                  <a @click="openTodoDetail(record)">审批</a>
                </template>
              </template>
            </Table>
          </Spin>
        </div>
        <div v-show="activeMainTab === 'message'" class="message-panel">
          <Spin :spinning="messageLoading">
            <Table
              :columns="[
                { title: '消息标题', dataIndex: 'msgTitle', key: 'msgTitle', ellipsis: true },
                { title: '消息来源', dataIndex: 'srcApp', key: 'srcApp', width: 100, ellipsis: true },
                { title: '接收时间', dataIndex: 'sendTime', key: 'sendTime', width: 140, customRender: ({ text }: any) => formatDateTime(text) },
              ]"
              :data-source="messageList"
              :pagination="false"
              size="small"
              :row-key="(r: MsgItem) => r.id ?? ''"
            >
              <template #bodyCell="{ column, record }">
                <template v-if="column.key === 'msgTitle'">
                  <a class="msg-title-link" @click="openMessageDetail(record)">
                    {{ record.msgTitle || '-' }}
                  </a>
                </template>
              </template>
            </Table>
          </Spin>
        </div>
      </div>

      <!-- 其余占位格 -->
      <div class="box box-right-top" />
      <div class="box box-left-middle" />
      <div class="box box-right-middle" />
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
  /* 左上待办/消息区域占两行，高度更充足 */
  grid-template-rows: 2fr 1fr 1fr;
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

.box-todo-msg {
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.main-segmented-wrap {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 12px 0;

  :deep(.ant-segmented) {
    width: auto;
    flex-shrink: 0;
  }
}

.segment-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;

  .segment-badge {
    :deep(.ant-badge-count) {
      font-size: 12px;
    }
  }

  .segment-badge-standalone {
    margin-left: 4px;
  }
}

.sub-tab-label {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 4px;

  .sub-tab-badge {
    :deep(.ant-badge-count) {
      font-size: 11px;
      line-height: 16px;
      min-width: 16px;
      height: 16px;
    }
  }
}

.todo-panel,
.message-panel {
  padding: 12px;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}

.sub-tabs {
  flex: 1;
  min-width: 0;

  :deep(.ant-tabs-tab) {
    padding: 4px 12px;
  }

  /* 非 card 模式，使用默认 line 样式 */
  :deep(.ant-tabs-ink-bar) {
    background: #1677ff;
  }
  :deep(.ant-tabs-tab-active) {
    color: #1677ff;
  }
}

.more-link {
  color: #1677ff;
  cursor: pointer;
  flex-shrink: 0;

  &:hover {
    color: #4096ff;
  }
}

.todo-title-link,
.msg-title-link {
  color: #1677ff;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
}

.urge-icon {
  display: inline-block;
  margin-right: 4px;
  padding: 0 4px;
  font-size: 12px;
  color: #ff4d4f;
  background: #fff2f0;
  border-radius: 2px;
}

:deep(.ant-table) {
  font-size: 13px;
}
:deep(.ant-table-thead > tr > th) {
  padding: 8px;
  background: #fafafa;
}
:deep(.ant-table-tbody > tr > td) {
  padding: 8px;
}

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
