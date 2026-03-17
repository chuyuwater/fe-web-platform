<script setup lang="ts">
import type { ItsmMasterData, WorkOrderTypeRow } from '@/servers/itsm'
import type { MsgItem } from '@/servers/message'
import type { TodoItem, TodoListType } from '@/servers/todo'
import {
  BellOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DollarOutlined,
  EditOutlined,
  FileTextOutlined,
  FolderOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue'
import { Badge, Progress, Spin, Table } from 'ant-design-vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getItsmMasterData } from '@/servers/itsm'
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

/** 消息中心：最多 5 条，用于展示列表（含未读/已读标签） */
async function fetchMessageList() {
  messageLoading.value = true
  try {
    const res = await getMessageList({
      page: 1,
      size: 5,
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
  router.push({ path: '/todo-list', query: activeTodoTab.value ? { tab: activeTodoTab.value } : {} })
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
function formatDateFull(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const h = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  const s = String(d.getSeconds()).padStart(2, '0')
  return `${y}-${m}-${day} ${h}:${min}:${s}`
}

watch(activeTodoTab, () => {
  fetchTodoList()
})
watch(activeMainTab, (v) => {
  if (v === 'message' && messageList.value.length === 0)
    fetchMessageList()
})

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
  fetchItsmData()
})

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
      fetchItsmData()
    }
  })
}

// ---------- 告警中心（假数据） ----------
const alarmList = ref([
  { id: '1', level: 'high', text: '这是一个预警消息需要人员去处理', time: '2024-05-07 18:00:01', read: false },
  { id: '2', level: 'medium', text: '设备离线告警，请及时处理', time: '2024-05-07 17:30:22', read: true },
  { id: '3', level: 'low', text: '流量即将用尽提醒', time: '2024-05-07 16:00:00', read: false },
])
const alarmCount = computed(() => alarmList.value.length)

// ---------- 快捷入口（假数据，两行四列共 8 个） ----------
const quickEntries = ref([
  { label: '租户管理', icon: FolderOutlined },
  { label: '用户管理', icon: FolderOutlined },
  { label: '应用管理', icon: FolderOutlined },
  { label: '权限配置', icon: FolderOutlined },
  { label: '系统设置', icon: FolderOutlined },
  { label: '日志审计', icon: FolderOutlined },
  { label: '数据统计', icon: FolderOutlined },
  { label: '消息配置', icon: FolderOutlined },
])

// ---------- 项目状态（假数据） ----------
const projectStats = ref([
  { value: '400个', label: '今年新开工', color: '#1677ff', icon: CheckCircleOutlined },
  { value: '16个', label: '往年未完工', color: '#faad14', icon: ClockCircleOutlined },
  { value: '102个', label: '保质期', color: '#52c41a', icon: FileTextOutlined },
  { value: '88个', label: '在建项目', color: '#1677ff', icon: EditOutlined },
  { value: '256个', label: '已完工', color: '#52c41a', icon: CheckCircleOutlined },
  { value: '12个', label: '预警项目', color: '#ff7a45', icon: WarningOutlined },
  { value: '8个', label: '超期未完工', color: '#ff4d4f', icon: WarningOutlined },
  { value: '334个', label: '总项目数', color: '#1677ff', icon: FolderOutlined },
  { value: '28个', label: '本月新开工', color: '#52c41a', icon: DollarOutlined },
])

// ---------- 全部项目 / 重点项目（假数据） ----------
const activeProjectTab = ref('all')
const projectList = ref([
  { id: '1', name: '这是一个项目名称', manager: '网络摄像头', progress: 60, status: '完工' },
  { id: '2', name: '门禁闸机', manager: '张三', progress: 50, status: '执行' },
  { id: '3', name: '水位计', manager: '李四', progress: 50, status: '完成' },
  { id: '4', name: '耳机', manager: '王五', progress: 50, status: '完成' },
  { id: '5', name: '流量计', manager: '赵六', progress: 50, status: '完成' },
])

// ---------- 运维工单（来自 /api/iotops-itsm/master/data） ----------
const itsmData = ref<ItsmMasterData | null>(null)
const itsmLoading = ref(false)

async function fetchItsmData() {
  itsmLoading.value = true
  try {
    const res = await getItsmMasterData() as any
    const data = res?.data ?? res
    itsmData.value = data
      ? {
          workOrderSummaries: data.workOrderSummaries ?? [],
          workOrderStatusData: data.workOrderStatusData ?? [],
          workOrderTypeRows: data.workOrderTypeRows ?? [],
        }
      : null
  }
  catch {
    itsmData.value = null
  }
  finally {
    itsmLoading.value = false
  }
}

/** 工单概览 4 项：本月工单总数、本月工单完成数量、本月工单按时完成率、本月告警转工单数 */
const workOrderSummaries = computed(() => itsmData.value?.workOrderSummaries ?? [])

/** 饼图数据（接口为 name，统一为 label 供 pieStyle/图例使用） */
const workOrderPieData = computed(() =>
  (itsmData.value?.workOrderStatusData ?? []).map(d => ({
    label: d.name,
    value: d.value,
    percent: d.percent,
    color: d.color,
  })))

/** 饼图中心显示的工单总数（状态分布之和） */
const workOrderPieTotal = computed(() =>
  workOrderPieData.value.reduce((s, d) => s + d.value, 0))

/** 工单类型分布表格数据（字段对齐表格列） */
const workOrderTypeList = computed(() => {
  const rows = itsmData.value?.workOrderTypeRows ?? []
  return rows.map((r: WorkOrderTypeRow) => ({
    type: r.type,
    count: r.total,
    done: r.completed,
    doneRate: r.completionRate,
    onTimeCount: r.onTimeCompleted,
    onTimeRate: r.onTimeRate,
    avgOver: r.avgOvertime,
    overRate: r.overtimeRate,
    pending: r.uncompleted,
    audit: '-',
    accept: '-',
  }))
})

// ---------- SIM 卡 / 流量（假数据） ----------
const simTab = ref('all')
const simStats = ref([
  { label: '已停机', value: '124处' },
  { label: '超用量', value: '124' },
  { label: '快到期', value: '124张' },
  { label: '预注销', value: '124张' },
])
const simTotal = 124
const simNew = 124
const simDataUsage = '124 GB'
const simActiveRate = '0.23%'
const simPieTotal = 1899
const simPieCarrier = '中国移动'
const simPieData = [
  { label: '未知', percent: 94.73, color: '#d9d9d9' },
  { label: '已激活', percent: 2, color: '#52c41a' },
  { label: '待激活', percent: 1.5, color: '#1677ff' },
  { label: '已停机', percent: 1, color: '#ff4d4f' },
  { label: '库存', percent: 0.5, color: '#faad14' },
  { label: '可测试', percent: 0.27, color: '#13c2c2' },
]

// ---------- 设备状态（假数据） ----------
const deviceTotal = 3224
const devicePieData = [
  { label: '在线设备', value: 544, percent: 36, color: '#52c41a' },
  { label: '故障设备', value: 44, percent: 20, color: '#ff4d4f' },
  { label: '离线设备', value: 45, percent: 16, color: '#8c8c8c' },
]
const deviceTypeList = ref([
  { rank: 1, type: '网络摄像头', fault: 2234, offline: 2234 },
  { rank: 2, type: '门禁闸机', fault: 2234, offline: 2234 },
  { rank: 3, type: '水位计', fault: 2234, offline: 2234 },
])

/** 饼图 conic-gradient 样式（假数据图表） */
function pieStyle(data: { percent: number, color: string }[]) {
  const total = data.reduce((s, d) => s + d.percent, 0) || 1
  let acc = 0
  const parts = data.map((d) => {
    const start = (acc / total) * 100
    acc += d.percent
    const end = (acc / total) * 100
    return `${d.color} ${start}% ${end}%`
  })
  return { background: `conic-gradient(${parts.join(', ')})`, borderRadius: '50%' }
}
</script>

<template>
  <div class="home">
    <div class="dashboard-grid">
      <!-- 第一行：待办/消息 | 告警中心 | 快捷入口 -->
      <div class="box box-todo-msg">
        <div class="main-segmented-wrap">
          <div class="segment-tabs">
            <button
              v-for="opt in mainSegmentOptions"
              :key="opt.value"
              type="button"
              class="segment-tab"
              :class="{ active: activeMainTab === opt.value }"
              @click="activeMainTab = opt.value"
            >
              <FileTextOutlined v-if="opt.value === 'todo'" />
              <BellOutlined v-else />
              <span>{{ opt.value === 'todo' ? '待办中心' : '消息中心' }}</span>
              <span v-if="(opt.value === 'todo' ? todoCount : messageCount) > 0" class="segment-count">
                {{ opt.value === 'todo' ? todoCount : messageCount }}
              </span>
            </button>
          </div>
          <a class="more-link" @click="activeMainTab === 'todo' ? goTodoMore() : goMessageMore()">更多 &gt;</a>
        </div>
        <div v-show="activeMainTab === 'todo'" class="todo-panel">
          <div class="panel-header">
            <div class="sub-tabs-wrap">
              <button
                v-for="t in todoListTypes"
                :key="t.key"
                type="button"
                class="sub-tab"
                :class="{ active: activeTodoTab === t.key }"
                @click="activeTodoTab = t.key"
              >
                {{ t.label }}
                <Badge
                  v-if="todoCountByTab[t.key] > 0"
                  :count="todoCountByTab[t.key]"
                  :overflow-count="99"
                  class="sub-tab-badge"
                />
              </button>
            </div>
          </div>
          <Spin :spinning="todoLoading">
            <Table
              :columns="[
                { title: '待办标题', dataIndex: 'todoTitle', key: 'todoTitle', ellipsis: true },
                { title: '待办来源', dataIndex: 'srcApp', key: 'srcApp', width: 100, ellipsis: true },
                { title: '发起人', dataIndex: 'initiator', key: 'initiator', width: 90, ellipsis: true },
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
                <template v-else-if="column.key === 'initiator'">
                  {{ record.initiator ?? record.srcAppName ?? '-' }}
                </template>
                <template v-else-if="column.key === 'action'">
                  <a class="action-link" @click="openTodoDetail(record)">审批</a>
                </template>
              </template>
            </Table>
          </Spin>
        </div>
        <div v-show="activeMainTab === 'message'" class="message-panel">
          <Spin :spinning="messageLoading">
            <div class="message-list">
              <div
                v-for="item in messageList"
                :key="item.id"
                class="message-item"
                @click="openMessageDetail(item)"
              >
                <span class="message-bar" :class="item.viewStatus === 0 ? 'unread' : 'read'" />
                <div class="message-body">
                  <span class="message-text">{{ item.msgTitle || item.msgContent || '-' }}</span>
                  <span class="message-time">{{ formatDateFull(item.sendTime) }}</span>
                </div>
                <span class="message-tag" :class="item.viewStatus === 0 ? 'unread' : 'read'">
                  {{ item.viewStatus === 0 ? '未读' : '已读' }}
                </span>
              </div>
              <div v-if="!messageLoading && messageList.length === 0" class="message-empty">
                暂无消息
              </div>
            </div>
          </Spin>
        </div>
      </div>

      <div class="box box-alarm">
        <div class="box-head">
          <span class="box-title">告警中心 {{ alarmCount }}</span>
          <a class="more-link">更多 &gt;</a>
        </div>
        <div class="alarm-list">
          <div v-for="a in alarmList" :key="a.id" class="alarm-item">
            <span class="alarm-bar" :class="a.level" />
            <div class="alarm-body">
              <span class="alarm-text">{{ a.text }}</span>
              <span class="alarm-time">{{ a.time }}</span>
            </div>
            <span class="alarm-tag" :class="a.read ? 'read' : 'unread'">{{ a.read ? '已读' : '未读' }}</span>
          </div>
        </div>
      </div>

      <div class="box box-quick">
        <div class="box-head">
          <span class="box-title">快捷入口</span>
          <a class="more-link">设置</a>
        </div>
        <div class="quick-grid">
          <div v-for="(entry, idx) in quickEntries" :key="idx" class="quick-item">
            <component :is="entry.icon" class="quick-icon" />
            <span>{{ entry.label }}</span>
          </div>
        </div>
      </div>

      <!-- 第二行：项目状态 | 全部项目 -->
      <div class="box box-project-status">
        <div class="box-head">
          <span class="box-title">项目状态</span>
        </div>
        <div class="project-stats-grid">
          <div v-for="(s, i) in projectStats" :key="i" class="project-stat-card">
            <span class="stat-icon" :style="{ color: s.color }">
              <component :is="s.icon" />
            </span>
            <div class="stat-content">
              <span class="stat-value">{{ s.value }}</span>
              <span class="stat-label">{{ s.label }}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="box box-projects">
        <div class="box-head">
          <div class="segment-tabs small">
            <button
              type="button"
              class="segment-tab"
              :class="{ active: activeProjectTab === 'all' }"
              @click="activeProjectTab = 'all'"
            >
              全部项目
            </button>
            <button
              type="button"
              class="segment-tab"
              :class="{ active: activeProjectTab === 'key' }"
              @click="activeProjectTab = 'key'"
            >
              重点项目
            </button>
          </div>
        </div>
        <div class="table-wrap">
          <Table
            :columns="[
              { title: '项目名称', dataIndex: 'name', key: 'name', ellipsis: true },
              { title: '项目经理', dataIndex: 'manager', key: 'manager', width: 100 },
              { title: '项目进度', dataIndex: 'progress', key: 'progress', width: 140 },
              { title: '项目状态', dataIndex: 'status', key: 'status', width: 80 },
            ]"
            :data-source="projectList"
            :pagination="false"
            size="small"
            :row-key="(r: any) => r.id"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'progress'">
                <Progress :percent="record.progress" size="small" :show-info="true" />
              </template>
            </template>
          </Table>
        </div>
      </div>

      <!-- 第三行：运维工单 | 工单类型分布 -->
      <div class="box box-workorder">
        <div class="box-head">
          <span class="box-title">运维工单</span>
        </div>
        <Spin :spinning="itsmLoading">
          <div class="workorder-stats">
            <!-- 左侧四块：2x2 等大，带水印与圆角图标块 -->
            <div class="workorder-cards-four">
              <!-- 本月工单总数 -->
              <div v-if="workOrderSummaries[0]" class="workorder-card blue">
                <div class="card-watermark" aria-hidden="true">
                  <FolderOutlined />
                </div>
                <div class="card-icon-box">
                  <FolderOutlined class="card-icon" />
                </div>
                <div class="card-content">
                  <span class="card-value">{{ workOrderSummaries[0].value }}</span>
                  <span class="card-desc">{{ workOrderSummaries[0].subText ?? `工单总数: ${workOrderSummaries[0].value}` }}</span>
                  <span v-if="workOrderSummaries[0].vsLastMonth || workOrderSummaries[0].vsLastYear" class="card-trend">
                    <span v-if="workOrderSummaries[0].vsLastMonth" :class="String(workOrderSummaries[0].vsLastMonth).includes('▲') ? 'up' : 'down'">比上个月 {{ workOrderSummaries[0].vsLastMonth }}</span>
                    <span v-if="workOrderSummaries[0].vsLastYear" :class="String(workOrderSummaries[0].vsLastYear).includes('▲') ? 'up' : 'down'">较去年同期 {{ workOrderSummaries[0].vsLastYear }}</span>
                  </span>
                </div>
              </div>
              <!-- 本月工单完成数量 -->
              <div v-if="workOrderSummaries[1]" class="workorder-card green">
                <div class="card-watermark" aria-hidden="true">
                  <CheckCircleOutlined />
                </div>
                <div class="card-icon-box">
                  <CheckCircleOutlined class="card-icon" />
                </div>
                <div class="card-content">
                  <span class="card-value">{{ workOrderSummaries[1].value }}</span>
                  <span class="card-desc">{{ workOrderSummaries[1].subText ?? '完成工单总数' }}</span>
                  <span v-if="workOrderSummaries[1].vsLastMonth" class="card-trend">
                    <span :class="String(workOrderSummaries[1].vsLastMonth).includes('▲') ? 'up' : 'down'">{{ workOrderSummaries[1].vsLastMonth }}</span>
                  </span>
                </div>
              </div>
              <!-- 本月工单按时完成率 -->
              <div v-if="workOrderSummaries[2]" class="workorder-card blue">
                <div class="card-watermark" aria-hidden="true">
                  <ClockCircleOutlined />
                </div>
                <div class="card-icon-box">
                  <ClockCircleOutlined class="card-icon" />
                </div>
                <div class="card-content">
                  <span class="card-value">{{ workOrderSummaries[2].value }}</span>
                  <span class="card-desc">{{ workOrderSummaries[2].vsLastMonth ? `较上月 ${workOrderSummaries[2].vsLastMonth}` : '本月工单按时完成率' }}</span>
                </div>
              </div>
              <!-- 本月告警转工单数 -->
              <div v-if="workOrderSummaries[3]" class="workorder-card orange">
                <div class="card-watermark" aria-hidden="true">
                  <WarningOutlined />
                </div>
                <div class="card-icon-box">
                  <WarningOutlined class="card-icon" />
                </div>
                <div class="card-content">
                  <span class="card-value">{{ workOrderSummaries[3].value }}</span>
                  <span class="card-desc">{{ workOrderSummaries[3].subText ?? '转工单告警占比' }}</span>
                </div>
              </div>
            </div>
            <!-- 右侧：工单状态分布饼图 -->
            <div class="workorder-card pie-wrap">
              <div class="pie-section-header">
                <span class="pie-section-bar" />
                <span class="pie-section-title">工单状态分布</span>
              </div>
              <div class="pie-center-wrap">
                <div class="pie-chart-outer" :style="pieStyle(workOrderPieData)">
                  <div class="pie-chart-hole" />
                </div>
                <div class="pie-center-text">
                  <span class="pie-center-value">{{ workOrderPieTotal }}</span>
                  <span class="pie-center-label">工单总数</span>
                </div>
              </div>
              <div class="pie-legend">
                <div v-for="(p, i) in workOrderPieData" :key="i" class="legend-item">
                  <span class="dot" :style="{ background: p.color }" />
                  <span class="legend-label">{{ p.label }}</span>
                  <span class="legend-nums">
                    <span class="legend-value" :style="{ color: p.color }">{{ p.value }}</span>
                    <span class="legend-percent">{{ p.percent }}%</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </Spin>
      </div>

      <div class="box box-workorder-type">
        <div class="box-head">
          <span class="box-title">工单类型分布</span>
        </div>
        <div class="table-wrap">
          <Table
            :columns="[
              { title: '工单类型', dataIndex: 'type', key: 'type', width: 100 },
              { title: '工单数量', dataIndex: 'count', key: 'count', width: 90 },
              { title: '完成数量', dataIndex: 'done', key: 'done', width: 90 },
              { title: '完成率', dataIndex: 'doneRate', key: 'doneRate', width: 80 },
              { title: '按时完成数', dataIndex: 'onTimeCount', key: 'onTimeCount', width: 100 },
              { title: '按时完成率', dataIndex: 'onTimeRate', key: 'onTimeRate', width: 95 },
              { title: '平均超时时长', dataIndex: 'avgOver', key: 'avgOver', width: 110 },
              { title: '超时率', dataIndex: 'overRate', key: 'overRate', width: 75 },
              { title: '未完成数', dataIndex: 'pending', key: 'pending', width: 85 },
              { title: '待审核', dataIndex: 'audit', key: 'audit', width: 75 },
              { title: '待验收', dataIndex: 'accept', key: 'accept', width: 75 },
            ]"
            :data-source="workOrderTypeList"
            :pagination="false"
            size="small"
            :scroll="{ x: 900 }"
          />
        </div>
      </div>

      <!-- 第四行：SIM 卡/流量 | 设备状态 -->
      <div class="box box-sim">
        <div class="box-head">
          <div class="segment-tabs small">
            <button v-for="t in ['全部', '移动', '联通', '电信']" :key="t" type="button" class="segment-tab" :class="{ active: simTab === (t === '全部' ? 'all' : t) }" @click="simTab = t === '全部' ? 'all' : t">
              {{ t }}
            </button>
          </div>
        </div>
        <div class="sim-cards">
          <div v-for="(s, i) in simStats" :key="i" class="sim-card">
            <span class="sim-card-value">{{ s.value }}</span>
            <span class="sim-card-label">{{ s.label }}</span>
          </div>
        </div>
        <div class="sim-summary">
          <span>SIM卡总数 {{ simTotal }}</span>
          <span>SIM卡本月新增 {{ simNew }}处</span>
          <span>本月数据用量 {{ simDataUsage }}</span>
          <span>SIM卡月活度 {{ simActiveRate }}</span>
        </div>
        <div class="sim-pie-wrap">
          <div class="sim-pie-title">
            {{ simPieTotal }} {{ simPieCarrier }}
          </div>
          <div class="pie-chart sim-pie" :style="pieStyle(simPieData)" />
          <div class="sim-pie-legend">
            <div v-for="(p, i) in simPieData" :key="i" class="legend-item">
              <span class="dot" :style="{ background: p.color }" />
              <span>{{ p.label }} {{ p.percent }}%</span>
            </div>
          </div>
        </div>
      </div>

      <div class="box box-device">
        <div class="box-head">
          <span class="box-title">设备状态</span>
        </div>
        <div class="device-wrap">
          <div class="device-pie-wrap">
            <div class="device-pie-title">
              {{ deviceTotal }} 设备总数
            </div>
            <div class="pie-chart device-pie" :style="pieStyle(devicePieData)" />
            <div class="device-pie-legend">
              <div v-for="(p, i) in devicePieData" :key="i" class="legend-item">
                <span class="dot" :style="{ background: p.color }" />
                <span>{{ p.label }} {{ p.value }} {{ p.percent }}%</span>
              </div>
            </div>
          </div>
          <Table
            :columns="[
              { title: '排名', dataIndex: 'rank', key: 'rank', width: 60 },
              { title: '设备类型', dataIndex: 'type', key: 'type' },
              { title: '故障数量', dataIndex: 'fault', key: 'fault', width: 90 },
              { title: '离线数量', dataIndex: 'offline', key: 'offline', width: 90 },
            ]"
            :data-source="deviceTypeList"
            :pagination="false"
            size="small"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
/* 首页占满内容区并支持整体滚动 */
.home {
  height: 100%;
  overflow-y: auto;
  padding: 16px;
  box-sizing: border-box;
  background: #f5f7fa;
  display: flex;
  flex-direction: column;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  /* 行高：最小高度保证内容展示，1fr 让宽屏时填满剩余空间，减少底部留白 */
  grid-template-rows: minmax(340px, 1fr) minmax(280px, 1fr) minmax(300px, 1fr) minmax(280px, 1fr);
  gap: 16px;
  min-height: 1200px;
  flex: 1;
}

.box {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  padding: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0;

  &:hover {
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
  }
}

.box-todo-msg { grid-column: 1 / 3; padding: 0; }
.box-alarm { grid-column: 3 / 5; }
.box-quick { grid-column: 5 / 7; }
.box-project-status { grid-column: 1 / 4; }
.box-projects { grid-column: 4 / 7; }
.box-workorder { grid-column: 1 / 4; min-height: 340px; }
.box-workorder-type { grid-column: 4 / 7; }
.box-sim { grid-column: 1 / 4; }
.box-device { grid-column: 4 / 7; }

.box-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  flex-shrink: 0;
}
.box-title {
  font-weight: 600;
  font-size: 14px;
}

/* 待办/消息 顶部 Tab */
.main-segmented-wrap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 12px 0;
  flex-shrink: 0;
}
.segment-tabs {
  display: flex;
  gap: 4px;
  align-items: center;

  &.small .segment-tab { padding: 4px 12px; font-size: 13px; }
}
.segment-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border: none;
  background: transparent;
  cursor: pointer;
  font-size: 14px;
  color: #666;
  border-radius: 4px;
  position: relative;

  &.active {
    color: #1677ff;
    font-weight: 600;
  }
  .segment-tabs:not(.small) &.active::after {
    content: '';
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 0;
    height: 2px;
    background: #1677ff;
    border-radius: 1px;
  }
  .segment-count {
    margin-left: 4px;
    font-size: 12px;
    color: inherit;
  }
}
.more-link {
  color: #1677ff;
  cursor: pointer;
  font-size: 13px;
  flex-shrink: 0;
  &:hover { color: #4096ff; }
}

/* 待办子 Tab：选中蓝底白字 */
.sub-tabs-wrap {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.sub-tab {
  padding: 4px 12px;
  border: none;
  border-radius: 4px;
  background: #f5f5f5;
  color: #666;
  cursor: pointer;
  font-size: 13px;
  position: relative;

  &.active {
    background: #1677ff;
    color: #fff;
  }
  :deep(.sub-tab-badge .ant-badge-count) {
    font-size: 11px;
    line-height: 16px;
    min-width: 16px;
    height: 16px;
    background: rgba(255,255,255,0.9);
    color: #1677ff;
  }
  &.active :deep(.sub-tab-badge .ant-badge-count) {
    background: rgba(255,255,255,0.95);
    color: #1677ff;
  }
}

.todo-panel,
.message-panel {
  padding: 12px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.panel-header { margin-bottom: 8px; }

.todo-title-link,
.action-link {
  color: #1677ff;
  cursor: pointer;
  &:hover { text-decoration: underline; }
}
.action-link { font-size: 13px; }
.urge-icon {
  display: inline-block;
  margin-right: 4px;
  padding: 0 4px;
  font-size: 12px;
  color: #ff4d4f;
  background: #fff2f0;
  border-radius: 2px;
}

/* 消息中心列表样式（类似告警） */
.message-list { overflow: auto; flex: 1; min-height: 0; }
.message-item {
  display: flex;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
  cursor: pointer;
  gap: 8px;
  &:last-child { border-bottom: none; }
}
.message-bar {
  width: 4px;
  height: 36px;
  border-radius: 2px;
  flex-shrink: 0;
  &.unread { background: #ff4d4f; }
  &.read { background: #d9d9d9; }
}
.message-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.message-text { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.message-time { font-size: 12px; color: #999; }
.message-tag {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  &.unread { background: #ff4d4f; color: #fff; }
  &.read { background: #f0f0f0; color: #666; }
}
.message-empty { color: #999; font-size: 13px; padding: 16px; text-align: center; }

/* 告警中心 */
.alarm-list { flex: 1; overflow: auto; min-height: 0; }
.alarm-item {
  display: flex;
  align-items: center;
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
  gap: 8px;
  &:last-child { border-bottom: none; }
}
.alarm-bar {
  width: 4px;
  height: 36px;
  border-radius: 2px;
  flex-shrink: 0;
  &.high { background: #ff4d4f; }
  &.medium { background: #ff7a45; }
  &.low { background: #1677ff; }
}
.alarm-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.alarm-text { font-size: 13px; }
.alarm-time { font-size: 12px; color: #999; }
.alarm-tag {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 12px;
  &.unread { background: #ff4d4f; color: #fff; }
  &.read { background: #f0f0f0; color: #666; }
}

/* 快捷入口：两行四列，高度紧凑 */
.quick-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  grid-template-rows: repeat(2, auto);
  gap: 10px;
  flex: none;
}
.quick-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 10px 8px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  cursor: pointer;
  font-size: 13px;
  gap: 6px;
  transition: all 0.2s;
  &:hover { border-color: #1677ff; color: #1677ff; }
}
.quick-icon { font-size: 22px; color: #1677ff; }

/* 项目状态 */
.project-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  flex: 1;
}
.project-stat-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #fafafa;
  border-radius: 6px;
}
.stat-icon { font-size: 20px; }
.stat-content { display: flex; flex-direction: column; gap: 2px; }
.stat-value { font-size: 16px; font-weight: 600; }
.stat-label { font-size: 12px; color: #666; }

/* 运维工单 */
.box-workorder :deep(.ant-spin-nested-loading),
.box-workorder :deep(.ant-spin-container) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.workorder-stats {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 12px;
  align-items: stretch;
}
.workorder-cards-four {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 12px;
  min-height: 0;
  .workorder-card { min-height: 88px; }
}
.workorder-card {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 12px;
  border-radius: 8px;
  min-height: 0;
  overflow: hidden;
  &.blue { background: #e6f4ff; }
  &.green { background: #f6ffed; }
  &.orange { background: #fff7e6; }
  &.pie-wrap {
    display: grid;
    grid-template-columns: 1fr auto;
    grid-template-rows: auto 1fr;
    gap: 8px 12px;
    align-content: start;
    align-items: start;
    padding: 0 12px 12px 12px;
    overflow: visible;
  }
}
/* 卡片背景水印 */
.card-watermark {
  position: absolute;
  right: 8px;
  bottom: 4px;
  font-size: 64px;
  line-height: 1;
  opacity: 0.12;
  pointer-events: none;
  color: inherit;
}
.workorder-card.blue .card-watermark { color: #1677ff; }
.workorder-card.green .card-watermark { color: #52c41a; }
.workorder-card.orange .card-watermark { color: #fa8c16; }
/* 图标圆角色块 */
.card-icon-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  flex-shrink: 0;
}
.workorder-card.blue .card-icon-box { background: #1677ff; }
.workorder-card.green .card-icon-box { background: #52c41a; }
.workorder-card.orange .card-icon-box { background: #fa8c16; }
.card-icon-box .card-icon { font-size: 22px; margin-top: 0; color: #fff !important; }
.card-content { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 0; }
.card-value { font-size: 22px; font-weight: 700; color: rgba(0, 0, 0, 0.88); }
.card-desc { font-size: 12px; color: rgba(0, 0, 0, 0.45); }
.card-trend { font-size: 12px; display: flex; flex-wrap: wrap; gap: 4px 12px; }
.card-trend .up { color: #ff4d4f; }
.card-trend .down { color: #52c41a; }
/* 工单状态分布：标题贴顶 + 左侧蓝条 */
.pie-section-header {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.pie-section-bar {
  width: 4px;
  height: 14px;
  border-radius: 2px;
  background: #1677ff;
  flex-shrink: 0;
}
.pie-section-title { font-size: 14px; font-weight: 600; color: rgba(0, 0, 0, 0.88); }
/* 饼图加厚环 + 中心文字 + 轻微阴影，宽度 100% 覆盖父容器 */
.pie-center-wrap {
  grid-column: 1;
  position: relative;
  width: 100%;
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  justify-self: stretch;
}
.pie-chart-outer {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}
.pie-chart-hole {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 52%;
  height: 52%;
  margin: -26% 0 0 -26%;
  border-radius: 50%;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.04);
}
.pie-center-text {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.pie-center-value { font-size: 16px; font-weight: 700; color: rgba(0, 0, 0, 0.88); line-height: 1.2; }
.pie-center-label { font-size: 12px; color: rgba(0, 0, 0, 0.45); }
.pie-legend, .sim-pie-legend, .device-pie-legend {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.legend-item .dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.legend-label { flex: 1; min-width: 0; color: rgba(0, 0, 0, 0.65); }
.legend-nums {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  flex-shrink: 0;
}
.legend-value { font-weight: 500; }
.legend-percent { color: rgba(0, 0, 0, 0.88); }
.pie-legend { grid-column: 2; grid-row: 2; align-self: start; }
.table-wrap { flex: 1; min-height: 0; overflow: auto; }

/* SIM 卡 */
.sim-cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}
.sim-card {
  padding: 10px;
  background: #fafafa;
  border-radius: 6px;
  text-align: center;
}
.sim-card-value { font-size: 16px; font-weight: 600; display: block; }
.sim-card-label { font-size: 12px; color: #666; }
.sim-summary { font-size: 12px; color: #666; margin-bottom: 12px; display: flex; flex-wrap: wrap; gap: 16px; }
.sim-pie-wrap {
  display: flex;
  align-items: center;
  gap: 16px;
  flex: 1;
  min-height: 0;
}
.sim-pie-title { font-weight: 600; font-size: 14px; flex-shrink: 0; }
.sim-pie { width: 120px; height: 120px; flex-shrink: 0; }
.sim-pie-legend { flex: 1; }

/* 设备状态 */
.device-wrap { display: flex; gap: 24px; flex: 1; min-height: 0; }
.device-pie-wrap { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.device-pie-title { font-weight: 600; font-size: 14px; }
.device-pie { width: 100px; height: 100px; flex-shrink: 0; }
.device-pie-legend { font-size: 12px; }

:deep(.ant-table) { font-size: 13px; }
:deep(.ant-table-thead > tr > th) { padding: 8px; background: #fafafa; }
:deep(.ant-table-tbody > tr > td) { padding: 8px; }

@media (max-width: 1200px) {
  .dashboard-grid {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: auto;
  }
  .box-todo-msg, .box-alarm, .box-quick,
  .box-project-status, .box-projects, .box-workorder, .box-workorder-type, .box-sim, .box-device {
    grid-column: auto / auto;
  }
}
</style>
