<script setup lang="ts">
import type { TableColumnsType, TablePaginationConfig } from 'ant-design-vue'
import type { TodoItem, TodoListType, TodoSourceApp } from '@/servers/todo'
import { LeftOutlined, SearchOutlined } from '@ant-design/icons-vue'
import {
  Button,
  DatePicker,
  Input,
  message,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from 'ant-design-vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { resolveRecallOpinionRequired } from '@/components/ApprovalActionModal/actionPerms'
import ApprovalActionModal from '@/components/ApprovalActionModal/index.vue'
import FilterBar, { FilterItem } from '@/components/FilterBar/index.vue'
import RecallActionModal from '@/components/RecallActionModal/index.vue'
import { useTableAreaScroll } from '@/composables/useTableAreaScroll'
import { navigateToHome } from '@/router/navigation'
import { revokeFlowInstance } from '@/servers/flowInstance'
import {
  enrichTodosCurrentApprover,
  enrichTodosInstanceState,
  resolveInstanceIdFromTodo,
  resolveTaskIdFromTodo,
} from '@/servers/flowTask'
import {
  applyTodoTableSorter,
  buildTodoOrderBy,
  getDoneTaskStatusColor,
  getDoneTaskStatusLabel,
  getInitiatedStatusColor,
  getInitiatedStatusLabel,
  getResultStateLabel,
  getTodoList,
  getTodoQueryByTab,
  getTodoSourceApps,
  getTodoStatusChipOptions,
  getTodoTaskStatusColor,
  INITIATED_INSTANCE_STATE,
  resolveTodoOpinion,
  resolveTodoRelateLink,
  TODO_TIME_SORT_DIRECTIONS,
  urgeUserTodo,
} from '@/servers/todo'
import { guardDemoMineRelateLink } from '@/utils/demoMineAccess'
import { appendRelateLinkQuery } from '@/utils/relateLink'
import { getToken } from '@/utils/storage'

const router = useRouter()
const route = useRoute()

/** 与基础平台任务中心一致 */
const todoTabOptions: { key: TodoListType, label: string }[] = [
  { key: 'myTodo', label: '我的待办' },
  { key: 'my_done', label: '我的已办' },
  { key: 'initiate_by_me', label: '我发起的' },
  { key: 'sendToMe', label: '抄送我的' },
]
const activeTodoTab = ref<TodoListType>('myTodo')

/** 与任务中心 InstanceState 对齐：0 审批中 / -1 驳回复审 / -2 已挂起 */
const TODO_INSTANCE_STATE = {
  rejectTodo: -1,
  start: INITIATED_INSTANCE_STATE.running,
  suspend: INITIATED_INSTANCE_STATE.suspended,
} as const

const keyword = ref('')
const srcApp = ref<string | undefined>(undefined)
const status = ref<number | undefined>(undefined)
const timeRange = ref<[any, any] | undefined>(undefined)

const sourceAppOptions = ref<TodoSourceApp[]>([])

const statusOptions = computed(() => getTodoStatusChipOptions(activeTodoTab.value))
const showStatusChips = computed(() => statusOptions.value.length > 1)

/** 各 Tab 时间筛选文案 */
const timeFilterLabel = computed(() => {
  if (activeTodoTab.value === 'myTodo')
    return '到达时间'
  if (activeTodoTab.value === 'my_done')
    return '处理时间'
  if (activeTodoTab.value === 'initiate_by_me')
    return '发起时间'
  return '抄送时间'
})

const appOptions = computed(() =>
  sourceAppOptions.value.map(app => ({
    label: app.srcAppName || app.srcApp,
    value: app.srcApp,
  })),
)
const todoList = ref<TodoItem[]>([])
const loading = ref(false)
const pagination = ref({
  current: 1,
  pageSize: 10,
  total: 0,
})

const sortState = reactive<{ columnKey: string, order: 'ascend' | 'descend' | null }>({
  columnKey: '',
  order: null,
})

function resetSortToTabDefault() {
  sortState.columnKey = ''
  sortState.order = null
}

function timeColSortOrder(columnKey: string) {
  return sortState.columnKey === columnKey ? sortState.order : null
}

const listScroll = useTableAreaScroll({ scrollX: 1480 })

const approveOpen = ref(false)
const approveTaskId = ref('')
const approveDurationText = ref('')

function formatDurationMs(ms?: number) {
  if (ms == null || Number.isNaN(ms) || ms < 0)
    return '-'
  const sec = Math.floor(ms / 1000)
  if (sec < 60)
    return `${Math.max(sec, 0)}秒`
  const min = Math.floor(sec / 60)
  if (min < 60)
    return `${min}分钟`
  const hour = Math.floor(min / 60)
  const restMin = min % 60
  if (hour < 24)
    return restMin ? `${hour}小时${restMin}分钟` : `${hour}小时`
  const day = Math.floor(hour / 24)
  const restHour = hour % 24
  return restHour ? `${day}天${restHour}小时` : `${day}天`
}

async function buildApproveDurationText(item: TodoItem): Promise<string> {
  const arriveMs = item.sendTime ? new Date(item.sendTime).getTime() : Number.NaN
  const retention = Number.isFinite(arriveMs) ? formatDurationMs(Date.now() - arriveMs) : '-'
  const startText = item.instanceCreateTime
    ? String(item.instanceCreateTime).replace('T', ' ').substring(0, 19)
    : ''
  return startText
    ? `当前节点滞留时间：${retention}；流程发起时间：${startText}`
    : `当前节点滞留时间：${retention}`
}
const approveNodeName = ref('')

const recallOpen = ref(false)
const recallLoading = ref(false)
const recallInstanceId = ref('')
const recallOpinionRequired = ref(false)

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
    // 与基础平台任务中心同一套 Tab 查询（含我发起的 processState=4）
    const tabQuery = getTodoQueryByTab(activeTodoTab.value)
    const query: Record<string, any> = {
      scope: tabQuery.scope,
      processState: tabQuery.processState,
      orderBy: buildTodoOrderBy(
        activeTodoTab.value,
        sortState.columnKey,
        sortState.order,
      ),
      page: pagination.value.current,
      size: pagination.value.pageSize,
      keyword: keyword.value?.trim() || undefined,
      srcApp: srcApp.value ? [srcApp.value] : undefined,
    }
    if (timeRange.value?.length === 2) {
      const [start, end] = timeRange.value
      const startText = typeof start?.format === 'function'
        ? start.format('YYYY-MM-DD 00:00:00')
        : undefined
      const endText = typeof end?.add === 'function'
        ? end.add(1, 'day').format('YYYY-MM-DD 00:00:00')
        : (typeof end?.format === 'function' ? end.format('YYYY-MM-DD 23:59:59') : undefined)
      if (activeTodoTab.value === 'initiate_by_me') {
        query.instanceCreateTimeStart = startText
        query.instanceCreateTimeEnd = endText
      }
      else {
        // 待办=到达、已办=处理、抄送=抄送，均按 send_time 筛选
        query.sendTimeStart = startText
        query.sendTimeEnd = endText
      }
    }
    if (status.value !== undefined && status.value !== null) {
      if (activeTodoTab.value === 'initiate_by_me')
        query.instanceState = status.value
      else
        query.resultState = status.value
    }
    const res = await getTodoList(query)
    let list = res.list ?? []
    if (activeTodoTab.value === 'myTodo') {
      try {
        list = await enrichTodosInstanceState(list)
      }
      catch {
        // ignore
      }
    }
    if (activeTodoTab.value === 'initiate_by_me')
      list = await enrichTodosCurrentApprover(list)
    todoList.value = list
    pagination.value.total = res.total ?? 0
  }
  catch {
    todoList.value = []
    message.error('获取待办列表失败')
  }
  finally {
    loading.value = false
    listScroll.recalcTableScrollAfterUpdate()
  }
}

function handleSearch() {
  pagination.value.current = 1
  fetchTodoList()
}

function handleReset() {
  keyword.value = ''
  srcApp.value = undefined
  status.value = undefined
  timeRange.value = undefined
  pagination.value.current = 1
  resetSortToTabDefault()
  fetchTodoList()
}

function onStatusChipClick(value?: number) {
  status.value = value
  handleSearch()
}

function handleTableChange(pag: TablePaginationConfig, _filters: any, sorter: any, extra?: { action?: string }) {
  if (pag.current != null)
    pagination.value.current = pag.current
  if (pag.pageSize != null)
    pagination.value.pageSize = pag.pageSize
  const next = applyTodoTableSorter(activeTodoTab.value, sorter, extra?.action, sortState)
  sortState.columnKey = next.columnKey
  sortState.order = next.order
  fetchTodoList()
}

function formatDateTime(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function statusLabel(record: TodoItem) {
  if (activeTodoTab.value === 'myTodo')
    return getResultStateLabel(record.resultState)
  if (activeTodoTab.value === 'initiate_by_me')
    return getInitiatedStatusLabel(record.instanceState)
  return getDoneTaskStatusLabel(record.resultState, record.processState)
}

function statusColor(record: TodoItem) {
  if (activeTodoTab.value === 'myTodo')
    return getTodoTaskStatusColor(record.resultState)
  if (activeTodoTab.value === 'initiate_by_me')
    return getInitiatedStatusColor(record.instanceState)
  return getDoneTaskStatusColor(record.resultState)
}

function isInitiatedApproving(item: TodoItem) {
  return Number(item.instanceState) === TODO_INSTANCE_STATE.start
}

function isInitiatedSuspended(item: TodoItem) {
  return Number(item.instanceState) === TODO_INSTANCE_STATE.suspend
}

function canShowUrge(item: TodoItem) {
  return isInitiatedApproving(item)
}

function canShowRecall(item: TodoItem) {
  return isInitiatedApproving(item) || isInitiatedSuspended(item)
}

/** 驳回复审（暂存待审）：instanceState === -1 */
function isRejectTodo(item: TodoItem) {
  return Number(item.instanceState) === TODO_INSTANCE_STATE.rejectTodo
}

async function goToDetail(record: TodoItem, options?: { edit?: boolean }) {
  const editMode = options?.edit === true || isRejectTodo(record)
  if (record.relateLink) {
    const url = await resolveTodoRelateLink(record.relateLink, record.id)
    if (url) {
      if (!(await guardDemoMineRelateLink(url)))
        return
      const taskId = resolveTaskIdFromTodo(record)
      window.open(
        appendRelateLinkQuery(url, {
          from: 'todoList',
          tab: activeTodoTab.value,
          taskId: taskId || undefined,
          token: getToken() || undefined,
          // 驳回复审：业务详情进入编辑态，展示「重新提交审批」
          edit: editMode ? '1' : undefined,
        }),
        '_blank',
      )
      return
    }
  }
  window.open(`/todo-list/detail/${record.id}`, '_blank')
}

/** 操作列「重新提交」：打开业务单据编辑态 */
function openTodoResubmit(item: TodoItem) {
  void goToDetail(item, { edit: true })
}

/** 与首页任务中心「审批」一致：弹出流程审批弹窗 */
async function openTodoApprove(item: TodoItem) {
  if (item.todoType != null && item.todoType !== 0) {
    await goToDetail(item)
    return
  }
  const taskId = resolveTaskIdFromTodo(item)
  if (!taskId) {
    if (item.relateLink) {
      await goToDetail(item)
      return
    }
    message.warning('无法处理：待办未关联流程任务（缺少 srcId / 任务信息）')
    return
  }
  approveTaskId.value = String(taskId)
  approveNodeName.value = ''
  approveDurationText.value = await buildApproveDurationText(item)
  approveOpen.value = true
}

function onTodoApproveSuccess() {
  fetchTodoList()
}

async function handleTodoUrge(item: TodoItem) {
  const instanceId = resolveInstanceIdFromTodo(item)
  if (!instanceId) {
    message.warning('缺少流程实例 ID，无法催办')
    return
  }
  Modal.confirm({
    title: '确认催办',
    content: '确定催办该流程吗？将提醒当前处理人尽快处理。',
    okText: '催办',
    cancelText: '取消',
    async onOk() {
      try {
        const res: any = await urgeUserTodo(instanceId)
        if (res && typeof res === 'object' && res.status != null && res.status !== 0) {
          message.error(res.msg || '催办失败')
          return Promise.reject(new Error(res.msg || '催办失败'))
        }
        message.success('催办成功')
        await fetchTodoList()
      }
      catch (e: any) {
        message.error(e?.msg || e?.message || '催办失败')
        return Promise.reject(e)
      }
    },
  })
}

async function handleTodoRecall(item: TodoItem) {
  const instanceId = resolveInstanceIdFromTodo(item)
  if (!instanceId) {
    message.warning('缺少流程实例 ID，无法撤回')
    return
  }
  recallInstanceId.value = String(instanceId)
  recallOpinionRequired.value = await resolveRecallOpinionRequired(instanceId)
  recallOpen.value = true
}

async function onRecallConfirm(payload: { opinion: string }) {
  const instanceId = recallInstanceId.value
  if (!instanceId)
    return
  recallLoading.value = true
  try {
    const res: any = await revokeFlowInstance(instanceId, { opinion: payload.opinion })
    if (res && typeof res === 'object' && res.status != null && res.status !== 0) {
      message.error(res.msg || '撤回失败')
      return
    }
    message.success('撤回成功')
    recallOpen.value = false
    await fetchTodoList()
  }
  catch (e: any) {
    message.error(e?.msg || e?.message || '撤回失败')
  }
  finally {
    recallLoading.value = false
  }
}

function goBack() {
  void navigateToHome(router)
}

const columns = computed<TableColumnsType>(() => {
  const indexCol = {
    title: '序号',
    key: 'index',
    width: 64,
    align: 'center' as const,
    customRender: ({ index }: any) =>
      (pagination.value.current - 1) * pagination.value.pageSize + (index ?? 0) + 1,
  }
  const titleCol = {
    title: '任务标题',
    dataIndex: 'todoTitle',
    key: 'todoTitle',
    width: activeTodoTab.value === 'myTodo' ? 280 : 220,
    ellipsis: true,
  }
  const appCol = {
    title: '应用名称',
    key: 'srcAppName',
    width: 140,
    ellipsis: true,
  }
  const docCol = {
    title: '单据名称',
    key: 'srcMenuName',
    width: 180,
    ellipsis: true,
  }
  const initiatorCol = {
    title: '发起人',
    dataIndex: 'initiatorName',
    key: 'initiatorName',
    width: 100,
    ellipsis: true,
  }
  const startCol = {
    title: '发起时间',
    dataIndex: 'instanceCreateTime',
    key: 'instanceCreateTime',
    width: 160,
    sorter: true,
    sortDirections: TODO_TIME_SORT_DIRECTIONS,
    sortOrder: timeColSortOrder('instanceCreateTime'),
  }
  const statusCol = {
    title: '状态',
    key: 'status',
    width: 110,
  }
  const actionCol = {
    title: '操作',
    key: 'action',
    width: 80,
    fixed: 'right' as const,
  }

  if (activeTodoTab.value === 'myTodo') {
    return [
      indexCol,
      titleCol,
      appCol,
      docCol,
      initiatorCol,
      startCol,
      {
        title: '到达时间',
        dataIndex: 'sendTime',
        key: 'sendTime',
        width: 160,
        sorter: true,
        sortDirections: TODO_TIME_SORT_DIRECTIONS,
        sortOrder: timeColSortOrder('sendTime'),
      },
      { title: '当前节点', dataIndex: 'todoContent', key: 'todoContent', width: 140, ellipsis: true },
      actionCol,
    ]
  }
  if (activeTodoTab.value === 'my_done') {
    return [
      indexCol,
      titleCol,
      appCol,
      docCol,
      initiatorCol,
      startCol,
      {
        title: '处理时间',
        dataIndex: 'sendTime',
        key: 'sendTime',
        width: 160,
        sorter: true,
        sortDirections: TODO_TIME_SORT_DIRECTIONS,
        sortOrder: timeColSortOrder('sendTime'),
      },
      { title: '审批意见', key: 'comment', width: 180, ellipsis: true },
      statusCol,
    ]
  }
  if (activeTodoTab.value === 'initiate_by_me') {
    return [
      indexCol,
      titleCol,
      startCol,
      { title: '当前审批人', dataIndex: 'currentApprover', key: 'currentApprover', width: 120, ellipsis: true },
      { title: '当前节点', dataIndex: 'currentNodeName', key: 'currentNodeName', width: 140, ellipsis: true },
      statusCol,
      actionCol,
    ]
  }
  return [
    indexCol,
    titleCol,
    appCol,
    docCol,
    initiatorCol,
    startCol,
    {
      title: '抄送时间',
      dataIndex: 'sendTime',
      key: 'sendTime',
      width: 160,
      sorter: true,
      sortDirections: TODO_TIME_SORT_DIRECTIONS,
      sortOrder: timeColSortOrder('sendTime'),
    },
    statusCol,
  ]
})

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
  if (tab && todoTabOptions.some(t => t.key === tab) && activeTodoTab.value !== tab)
    activeTodoTab.value = tab as TodoListType
}, { immediate: true })

watch(activeTodoTab, () => {
  keyword.value = ''
  srcApp.value = undefined
  status.value = undefined
  timeRange.value = undefined
  pagination.value.current = 1
  resetSortToTabDefault()
  fetchTodoList()
}, { immediate: true })

onMounted(() => {
  fetchSourceApps()
})
</script>

<template>
  <div class="todo-list-page">
    <div class="page-wrapper">
      <div class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">
            任务中心
          </h1>
          <Button class="back-btn" @click="goBack">
            <template #icon>
              <LeftOutlined />
            </template>
            返回首页
          </Button>
        </div>
      </div>
      <div class="page-content">
        <div class="todo-tabs">
          <Tabs v-model:active-key="activeTodoTab" size="small">
            <Tabs.TabPane
              v-for="t in todoTabOptions"
              :key="t.key"
              :tab="t.label"
            />
          </Tabs>
        </div>
        <div v-if="showStatusChips" class="status-chips">
          <span class="status-chips__label">状态：</span>
          <button
            v-for="item in statusOptions"
            :key="String(item.value ?? 'all')"
            type="button"
            class="status-chip"
            :class="{ 'is-active': status === item.value }"
            @click="onStatusChipClick(item.value)"
          >
            {{ item.label }}
          </button>
        </div>
        <div class="todo-filter">
          <FilterBar :show-collapse="false" @search="handleSearch" @reset="handleReset">
            <FilterItem label="任务标题">
              <Input
                v-model:value="keyword"
                placeholder="请输入任务标题"
                allow-clear
                class="filter-input filter-input--wide"
                @press-enter="handleSearch"
              >
                <template #suffix>
                  <SearchOutlined style="color: rgb(0 0 0 / 45%)" />
                </template>
              </Input>
            </FilterItem>
            <FilterItem label="应用名称">
              <Select
                v-model:value="srcApp"
                placeholder="请选择"
                allow-clear
                show-search
                option-filter-prop="label"
                :options="appOptions"
                class="filter-input"
              />
            </FilterItem>
            <FilterItem :label="timeFilterLabel">
              <DatePicker.RangePicker
                v-model:value="timeRange"
                allow-clear
                class="filter-date"
              />
            </FilterItem>
          </FilterBar>
        </div>
        <div :ref="listScroll.bindTableAreaEl" class="table-area">
          <Table
            :columns="columns"
            :data-source="todoList"
            :loading="loading"
            :pagination="tablePagination"
            :scroll="listScroll.tableScroll"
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
              <template v-else-if="column.key === 'instanceCreateTime'">
                {{ formatDateTime(record.instanceCreateTime) }}
              </template>
              <template v-else-if="column.key === 'initiatorName'">
                {{ record.initiatorName ?? record.initiatorId ?? '-' }}
              </template>
              <template v-else-if="column.key === 'srcAppName'">
                {{ record.srcAppName ?? record.srcApp ?? '-' }}
              </template>
              <template v-else-if="column.key === 'srcMenuName'">
                {{ record.srcMenuName || '-' }}
              </template>
              <template v-else-if="column.key === 'currentApprover'">
                {{ record.currentApprover || '-' }}
              </template>
              <template v-else-if="column.key === 'todoContent'">
                {{ record.todoContent || '-' }}
              </template>
              <template v-else-if="column.key === 'currentNodeName'">
                {{ record.currentNodeName || record.todoContent || '-' }}
              </template>
              <template v-else-if="column.key === 'comment'">
                {{ resolveTodoOpinion(record) || '-' }}
              </template>
              <template v-else-if="column.key === 'sendTime'">
                {{ formatDateTime(record.sendTime) }}
              </template>
              <template v-else-if="column.key === 'status'">
                <Tag :color="statusColor(record)">
                  {{ statusLabel(record) }}
                </Tag>
              </template>
              <template v-else-if="column.key === 'action'">
                <a
                  v-if="activeTodoTab === 'myTodo' && isRejectTodo(record)"
                  class="action-link"
                  @click="openTodoResubmit(record)"
                >重新提交</a>
                <a
                  v-else-if="activeTodoTab === 'myTodo'"
                  class="action-link"
                  @click="openTodoApprove(record)"
                >处理</a>
                <Space
                  v-else-if="activeTodoTab === 'initiate_by_me' && (canShowUrge(record) || canShowRecall(record))"
                  :size="8"
                >
                  <a
                    v-if="canShowUrge(record)"
                    class="action-link"
                    @click="handleTodoUrge(record)"
                  >催办</a>
                  <a
                    v-if="canShowRecall(record)"
                    class="action-link"
                    @click="handleTodoRecall(record)"
                  >撤回</a>
                </Space>
                <span v-else class="action-empty">-</span>
              </template>
            </template>
          </Table>
        </div>
      </div>
    </div>

    <ApprovalActionModal
      v-model:open="approveOpen"
      :task-id="approveTaskId"
      :duration-text="approveDurationText"
      :node-name="approveNodeName"
      @success="onTodoApproveSuccess"
    />

    <RecallActionModal
      v-model:open="recallOpen"
      :opinion-required="recallOpinionRequired"
      :confirm-loading="recallLoading"
      @confirm="onRecallConfirm"
    />
  </div>
</template>

<style scoped lang="less">
/* 对齐子应用 PageContainer：外层 6px 留白 + 白卡片铺满内容区 */
.todo-list-page {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 6px;
  box-sizing: border-box;
  overflow: hidden;
  background: #edf1f5;
}

.page-wrapper {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: #fff;
  border-radius: 6px;
}

.page-header {
  flex-shrink: 0;
  padding: 12px 20px 0;
}

.page-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 40px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.back-btn {
  margin-left: auto;
}

.page-content {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding: 8px 20px 16px;
  overflow: hidden;
}

.todo-filter {
  flex-shrink: 0;
  margin-bottom: 12px;

  :deep(.filter-bar) {
    margin-bottom: 0;
  }
}

.status-chips {
  display: flex;
  flex-shrink: 0;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin: 10px;
}

.status-chips__label {
  font-size: 14px;
  color: rgb(0 0 0 / 45%);
}

.status-chip {
  height: 24px;
  padding: 0 12px;
  font-size: 12px;
  line-height: 22px;
  color: rgb(0 0 0 / 65%);
  cursor: pointer;
  background: #fff;
  border: 1px solid #d9d9d9;
  border-radius: 12px;
  transition: all 0.2s;

  &:hover,
  &.is-active {
    color: var(--primary-color, #1f4c9c);
    background: rgb(31 76 156 / 6%);
    border-color: var(--primary-color, #1f4c9c);
  }
}

.filter-input {
  width: 200px;

  &--wide {
    width: 240px;
  }
}

.filter-date {
  width: 240px;
}

.todo-tabs {
  flex-shrink: 0;

  :deep(.ant-tabs-nav) {
    margin-bottom: 8px;
  }

  :deep(.ant-tabs-tab) {
    padding: 8px 16px;
  }

  :deep(.ant-tabs-ink-bar) {
    background: var(--primary-color);
  }

  :deep(.ant-tabs-tab-active .ant-tabs-tab-btn) {
    color: var(--primary-color);
  }
}

/* 仅表体滚动，分页固定在表格区域底部 */
.table-area {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;

  :deep(.ant-table-pagination) {
    position: relative;
    z-index: 2;
    flex-shrink: 0;
    margin-bottom: 0;
  }

  .todo-title-link,
  .action-link {
    color: var(--primary-color);
    cursor: pointer;

    &:hover {
      color: #4096ff;
      text-decoration: underline;
    }
  }

  .action-empty {
    color: rgb(0 0 0 / 25%);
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
