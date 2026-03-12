<script setup lang="ts">
import type { TableColumnsType, TablePaginationConfig } from 'ant-design-vue'
import type { TodoItem, TodoListType, TodoSourceApp } from '@/servers/todo'
import { DownOutlined, SearchOutlined, UpOutlined } from '@ant-design/icons-vue'
import {
  Button,
  DatePicker,
  Input,
  message,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from 'ant-design-vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getTodoList, getTodoQueryByTab, getTodoSourceApps } from '@/servers/todo'

const router = useRouter()
const route = useRoute()

const todoTabOptions: { key: TodoListType, label: string }[] = [
  { key: 'myTodo', label: '我的待办' },
  { key: 'initiate_by_me', label: '我发起的' },
  { key: 'my_done', label: '我的已办' },
  { key: 'sendToMe', label: '送阅我的' },
]
const activeTodoTab = ref<TodoListType>('myTodo')

const keyword = ref('')
const srcAppList = ref<string[]>([])
const sendTimeRange = ref<[string, string] | undefined>(undefined)
const viewState = ref<number | undefined>(undefined)
const todoType = ref<number | undefined>(undefined)
const filterCollapsed = ref(false)

const sourceAppOptions = ref<TodoSourceApp[]>([])
const viewStateOptions = [
  { label: '未读', value: 0 },
  { label: '已读', value: 1 },
]
const todoTypeOptions = [
  { label: '流程待办', value: 0 },
  { label: '任务待办', value: 1 },
]

const todoList = ref<TodoItem[]>([])
const loading = ref(false)
const pagination = ref({
  current: 1,
  pageSize: 10,
  total: 0,
})

async function fetchSourceApps() {
  try {
    const res = await getTodoSourceApps() as { list?: TodoSourceApp[] }
    sourceAppOptions.value = res?.list ?? []
  }
  catch {
    sourceAppOptions.value = []
  }
}

async function fetchTodoList() {
  loading.value = true
  try {
    const tabQuery = getTodoQueryByTab(activeTodoTab.value)
    const params: any = {
      ...tabQuery,
      page: pagination.value.current,
      size: pagination.value.pageSize,
      keyword: keyword.value?.trim() || undefined,
      srcApp: srcAppList.value.length ? srcAppList.value : undefined,
      viewState: viewState.value,
      todoType: todoType.value,
    }
    if (sendTimeRange.value?.length === 2) {
      params.sendTimeStart = sendTimeRange.value[0]
      params.sendTimeEnd = sendTimeRange.value[1]
    }
    const res = await getTodoList(params)
    todoList.value = res.list ?? []
    pagination.value.total = res.total ?? 0
  }
  catch {
    todoList.value = []
    message.error('获取待办列表失败')
  }
  finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.value.current = 1
  fetchTodoList()
}

function handleReset() {
  keyword.value = ''
  srcAppList.value = []
  sendTimeRange.value = undefined
  viewState.value = undefined
  todoType.value = undefined
  pagination.value.current = 1
  fetchTodoList()
}

function handleTableChange(pag: TablePaginationConfig) {
  if (pag.current != null)
    pagination.value.current = pag.current
  if (pag.pageSize != null)
    pagination.value.pageSize = pag.pageSize
  fetchTodoList()
}

function todoTypeLabel(type: number | undefined) {
  if (type === 0)
    return '流程待办'
  if (type === 1)
    return '任务待办'
  return '-'
}

function formatDateTime(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function goToDetail(record: TodoItem) {
  if (record.relateLink) {
    window.open(record.relateLink, '_blank')
    return
  }
  window.open(`/todo-list/detail/${record.id}`, '_blank')
}

function goBack() {
  router.push('/')
}

const columns: TableColumnsType = [
  {
    title: '序号',
    key: 'index',
    width: 64,
    align: 'center',
    customRender: ({ index }: any) =>
      (pagination.value.current - 1) * pagination.value.pageSize + (index ?? 0) + 1,
  },
  {
    title: '待办标题',
    dataIndex: 'todoTitle',
    key: 'todoTitle',
    width: 200,
    ellipsis: true,
  },
  {
    title: '接收时间',
    dataIndex: 'createTime',
    key: 'createTime',
    width: 160,
    align: 'center',
  },
  {
    title: '待办内容',
    dataIndex: 'todoContent',
    key: 'todoContent',
    width: 160,
    ellipsis: true,
  },
  {
    title: '待办来源',
    key: 'srcAppName',
    width: 140,
    ellipsis: true,
  },
  {
    title: '发起人',
    key: 'initiator',
    width: 100,
    ellipsis: true,
  },
  {
    title: '发起时间',
    dataIndex: 'sendTime',
    key: 'sendTime',
    width: 160,
    align: 'center',
  },
  {
    title: '查看状态',
    dataIndex: 'viewState',
    key: 'viewState',
    width: 90,
    align: 'center',
  },
  {
    title: '处理状态',
    dataIndex: 'processState',
    key: 'processState',
    width: 90,
    align: 'center',
  },
  {
    title: '待办类型',
    dataIndex: 'todoType',
    key: 'todoType',
    width: 100,
    align: 'center',
  },
]

const tablePagination = computed(() => ({
  current: pagination.value.current,
  pageSize: pagination.value.pageSize,
  total: pagination.value.total,
  showSizeChanger: true,
  showQuickJumper: true,
  pageSizeOptions: ['10', '20', '50'],
  showTotal: (total: number) => `共 ${total} 条`,
  size: 'small' as const,
}))

watch(() => route.query.tab, (tab) => {
  if (tab && todoTabOptions.some(t => t.key === tab))
    activeTodoTab.value = tab as TodoListType
}, { immediate: true })
watch(activeTodoTab, () => {
  pagination.value.current = 1
  fetchTodoList()
})

onMounted(() => {
  const q = route.query.tab
  if (q && todoTabOptions.some(t => t.key === q))
    activeTodoTab.value = q as TodoListType
  fetchSourceApps()
  fetchTodoList()
})
</script>

<template>
  <div class="todo-list-page">
    <div class="page-header">
      <div class="page-title-row">
        <h1 class="page-title">
          待办中心
        </h1>
        <Button type="link" class="back-btn" @click="goBack">
          返回首页
        </Button>
      </div>
    </div>
    <div class="todo-tabs">
      <Tabs v-model:active-key="activeTodoTab" type="card" size="small">
        <Tabs.TabPane
          v-for="t in todoTabOptions"
          :key="t.key"
          :tab="t.label"
        />
      </Tabs>
    </div>
    <div class="filter-area">
      <div v-show="!filterCollapsed" class="filter-row">
        <Space wrap :size="16">
          <div class="filter-item">
            <span class="filter-label">关键字</span>
            <Input
              v-model:value="keyword"
              placeholder="请输入关键词"
              allow-clear
              class="filter-input"
              @press-enter="handleSearch"
            >
              <template #suffix>
                <SearchOutlined style="color: rgb(0 0 0 / 45%)" />
              </template>
            </Input>
          </div>
          <div class="filter-item">
            <span class="filter-label">待办来源</span>
            <Select
              v-model:value="srcAppList"
              mode="multiple"
              placeholder="选择"
              allow-clear
              :options="sourceAppOptions.map(a => ({ label: a.appName, value: a.appId }))"
              class="filter-select filter-select-multi"
              :max-tag-count="2"
            />
          </div>
          <div class="filter-item">
            <span class="filter-label">接收时间</span>
            <DatePicker.RangePicker
              v-model:value="sendTimeRange"
              show-time
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DD HH:mm:ss"
              :placeholder="['开始时间', '结束时间']"
              class="filter-range-picker"
            />
          </div>
          <div class="filter-item">
            <span class="filter-label">查看状态</span>
            <Select
              v-model:value="viewState"
              placeholder="请选择"
              allow-clear
              :options="viewStateOptions"
              class="filter-select"
            />
          </div>
          <div class="filter-item">
            <span class="filter-label">待办类型</span>
            <Select
              v-model:value="todoType"
              placeholder="选择"
              allow-clear
              :options="todoTypeOptions"
              class="filter-select"
            />
          </div>
        </Space>
      </div>
      <div class="filter-actions">
        <Space :size="8">
          <Button type="primary" @click="handleSearch">
            查询
          </Button>
          <Button @click="handleReset">
            重置
          </Button>
          <Button type="text" size="small" @click="filterCollapsed = !filterCollapsed">
            <UpOutlined v-if="!filterCollapsed" />
            <DownOutlined v-else />
            {{ filterCollapsed ? '展开' : '收起' }}
          </Button>
        </Space>
      </div>
    </div>
    <div class="table-area">
      <Table
        :columns="columns"
        :data-source="todoList"
        :loading="loading"
        :pagination="tablePagination"
        :row-key="(r: TodoItem) => r.id ?? ''"
        size="middle"
        @change="handleTableChange"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'todoTitle'">
            <a
              v-if="record.todoTitle || record.id"
              class="todo-title-link"
              @click="goToDetail(record)"
            >
              <span v-if="record.urgeFlag === 1" class="urge-icon">催</span>
              {{ record.todoTitle || '-' }}
            </a>
            <span v-else>-</span>
          </template>
          <template v-else-if="column.key === 'createTime'">
            {{ formatDateTime(record.createTime || record.sendTime) }}
          </template>
          <template v-else-if="column.key === 'initiator'">
            {{ (record as any).initiatorName ?? '-' }}
          </template>
          <template v-else-if="column.key === 'srcAppName'">
            {{ record.srcAppName ?? record.srcApp ?? '-' }}
          </template>
          <template v-else-if="column.key === 'sendTime'">
            {{ formatDateTime(record.sendTime) }}
          </template>
          <template v-else-if="column.key === 'viewState'">
            <Tag v-if="record.viewState === 0" color="red">
              未读
            </Tag>
            <Tag v-else-if="record.viewState === 1">
              已读
            </Tag>
            <span v-else>-</span>
          </template>
          <template v-else-if="column.key === 'processState'">
            <Tag v-if="record.processState === 0" color="red">
              待办
            </Tag>
            <Tag v-else-if="record.processState === 2">
              已办
            </Tag>
            <Tag v-else-if="record.processState === 4">
              办结
            </Tag>
            <Tag v-else-if="record.processState === 8">
              抄送
            </Tag>
            <span v-else>-</span>
          </template>
          <template v-else-if="column.key === 'todoType'">
            {{ todoTypeLabel(record.todoType) }}
          </template>
        </template>
      </Table>
    </div>
  </div>
</template>

<style scoped lang="less">
.todo-list-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 16px;
  background: #f5f7fa;
}

.page-header {
  flex-shrink: 0;
  margin-bottom: 16px;
}

.page-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.back-btn {
  padding: 0;
}

.filter-area {
  flex-shrink: 0;
  padding: 16px;
  margin-bottom: 16px;
  background: #fff;
  border-radius: 6px;

  .filter-row {
    margin-bottom: 16px;
  }

  .filter-item {
    display: inline-flex;
    align-items: center;

    .filter-label {
      flex-shrink: 0;
      width: 72px;
      margin-right: 8px;
      color: #666;
      white-space: nowrap;
    }

    .filter-input {
      width: 200px;
    }

    .filter-select {
      min-width: 120px;
    }

    .filter-select-multi {
      min-width: 160px;
    }

    .filter-range-picker {
      width: 320px;
    }
  }

  .filter-actions {
    display: flex;
    align-items: center;
    padding-top: 12px;
    margin-top: 16px;
    border-top: 1px solid #f0f0f0;
  }
}

.todo-tabs {
  margin-bottom: 16px;

  :deep(.ant-tabs-card > .ant-tabs-nav .ant-tabs-tab) {
    padding: 6px 16px;
  }
}

.table-area {
  flex: 1;
  min-height: 0;
  overflow: auto;
  background: #fff;
  border-radius: 6px;
  padding: 16px;

  :deep(.ant-table-wrapper) {
    height: 100%;
  }

  .todo-title-link {
    color: #1677ff;
    cursor: pointer;

    &:hover {
      color: #4096ff;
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
}
</style>
