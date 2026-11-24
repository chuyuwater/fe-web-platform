<script setup lang="ts">
import type { AppCardDTO, QuickLinkItem, ResTreeDTO, TreeNode } from '@/servers/client'
import type { ItsmMasterData, WorkOrderTypeRow } from '@/servers/itsm'
import type { MsgDetailItem, MsgItem } from '@/servers/message'
import type { TodoItem, TodoListType } from '@/servers/todo'
import {
  AppstoreOutlined,
  FolderOutlined,
  HolderOutlined,
  HomeOutlined,
  SettingOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons-vue'
import { useMenuPermission } from '@chuyu/component'
import { Badge, Col, Input, message, Modal, Progress, Row, Space, Spin, Table, Tabs, Tree } from 'ant-design-vue'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import defaultMenuIcon from '@/assets/svg/default-menu.svg'
import jinNianXinKaiGongIcon from '@/assets/svg/中标未开工.svg'
import totalProjectIcon from '@/assets/svg/作业票总数.svg'
import baoZhiQiIcon from '@/assets/svg/保质期.svg'
import alertWorkOrderIcon from '@/assets/svg/告警转工单总数.svg'
import wanGongIcon from '@/assets/svg/完工.svg'
import completedWorkOrderIcon from '@/assets/svg/完成工单总数.svg'
import workOrderTotalIcon from '@/assets/svg/工单总数.svg'
import yanQiIcon from '@/assets/svg/延期.svg'
import wangNianProjectIcon from '@/assets/svg/往年总数.svg'
import junGongYanShouIcon from '@/assets/svg/竣工验收.svg'
import yuQiProjectIcon from '@/assets/svg/逾期项目.svg'
import { resolveRecallOpinionRequired } from '@/components/ApprovalActionModal/actionPerms'
import ApprovalActionModal from '@/components/ApprovalActionModal/index.vue'
import RecallActionModal from '@/components/RecallActionModal/index.vue'
import { getMicroRoutePrefix, joinPath } from '@/config/apps'
import request from '@/servers'
import { CLIENT_TYPE_PC, getResFromNode, listAppMenuTree, listGrantedApps, listQuickLinks, overwriteQuickLinks } from '@/servers/client'
import { revokeFlowInstance } from '@/servers/flowInstance'
import {
  enrichTodosCurrentApprover,
  enrichTodosInstanceState,
  resolveInstanceIdFromTodo,
  resolveTaskIdFromTodo,
} from '@/servers/flowTask'
import { getItsmMasterData } from '@/servers/itsm'
import { getMessageDetail, getMessageList, getUnreadInboxCount, markMessageAsRead, resolveMessageRelateLink } from '@/servers/message'
import { getTodoList, getTodoQueryByTab, resolveTodoOpinion, resolveTodoRelateLink, urgeUserTodo } from '@/servers/todo'
import { guardDemoMineRelateLink } from '@/utils/demoMineAccess'
import { appendRelateLinkQuery } from '@/utils/relateLink'
import { getToken } from '@/utils/storage'

/** 任务中心 / 消息中心 顶层 Tab */
const activeMainTab = ref<'todo' | 'message'>('todo')
const mainSegmentOptions = [
  { value: 'todo' as const },
  { value: 'message' as const },
]

/** 任务中心子 tab：与基础平台任务中心一致 */
const todoListTypes: { key: TodoListType, label: string }[] = [
  { key: 'myTodo', label: '我的待办' },
  { key: 'my_done', label: '我的已办' },
  { key: 'initiate_by_me', label: '我发起的' },
  { key: 'sendToMe', label: '抄送我的' },
]
const activeTodoTab = ref<TodoListType>('myTodo')

/** 与任务中心 InstanceState 对齐：0 审批中 / -1 驳回复审 / -2 已挂起 */
const TODO_INSTANCE_STATE = {
  rejectTodo: -1,
  start: 0,
  suspend: -2,
} as const

const todoList = ref<TodoItem[]>([])
const todoTotal = ref(0)
const todoCountByTab = ref<Record<TodoListType, number>>({
  myTodo: 0,
  initiate_by_me: 0,
  my_done: 0,
  sendToMe: 0,
})
const todoLoading = ref(false)
const approveOpen = ref(false)
const approveTaskId = ref('')
const approveDurationText = ref('')
const approveNodeName = ref('')

const recallOpen = ref(false)
const recallLoading = ref(false)
const recallInstanceId = ref('')
const recallOpinionRequired = ref(false)

/** 首页简表：仅对齐任务中心列名，不增删列 */
const todoColumns = computed(() => {
  const titleCol = { title: '任务标题', dataIndex: 'todoTitle', key: 'todoTitle', ellipsis: true }
  const sourceCol = { title: '应用名称', dataIndex: 'srcAppName', key: 'srcAppName', width: 100, ellipsis: true }
  const initiatorCol = { title: '发起人', dataIndex: 'initiatorName', key: 'initiatorName', width: 90, ellipsis: true }
  const startCol = {
    title: '发起时间',
    dataIndex: 'instanceCreateTime',
    key: 'instanceCreateTime',
    width: 130,
    customRender: ({ text }: any) => formatDateTime(text),
  }
  const actionCol = { title: '操作', key: 'action', width: 100 }

  if (activeTodoTab.value === 'myTodo') {
    return [
      titleCol,
      sourceCol,
      initiatorCol,
      startCol,
      {
        title: '到达时间',
        dataIndex: 'sendTime',
        key: 'sendTime',
        width: 130,
        customRender: ({ text }: any) => formatDateTime(text),
      },
      actionCol,
    ]
  }
  if (activeTodoTab.value === 'my_done') {
    return [
      titleCol,
      sourceCol,
      initiatorCol,
      startCol,
      {
        title: '处理时间',
        dataIndex: 'sendTime',
        key: 'sendTime',
        width: 130,
        customRender: ({ text }: any) => formatDateTime(text),
      },
      { title: '审批意见', key: 'comment', width: 140, ellipsis: true },
    ]
  }
  if (activeTodoTab.value === 'initiate_by_me') {
    return [
      titleCol,
      startCol,
      { title: '当前审批人', dataIndex: 'currentApprover', key: 'currentApprover', width: 110, ellipsis: true },
      actionCol,
    ]
  }
  return [
    titleCol,
    sourceCol,
    initiatorCol,
    startCol,
    {
      title: '抄送时间',
      dataIndex: 'sendTime',
      key: 'sendTime',
      width: 130,
      customRender: ({ text }: any) => formatDateTime(text),
    },
  ]
})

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
const messageList = ref<MsgItem[]>([])
/** 消息中心 Tab 角标：未读普通消息数（非列表总条数） */
const messageUnreadCount = ref(0)
const messageLoading = ref(false)
/** 首页消息中心：无外链时弹窗预览 */
const msgPreviewOpen = ref(false)
const msgPreviewLoading = ref(false)
const msgPreview = ref<MsgDetailItem | null>(null)
interface AlarmDisplayItem {
  id: string
  level: 'high' | 'medium' | 'low'
  text: string
  time: string
  read: boolean
  raw: MsgItem
}
const alarmList = ref<AlarmDisplayItem[]>([])
const alarmTotal = ref(0)
const alarmLoading = ref(false)

const todoCount = computed(() =>
  (todoCountByTab.value.myTodo + todoCountByTab.value.initiate_by_me
    + todoCountByTab.value.my_done + todoCountByTab.value.sendToMe))
const messageCount = computed(() => messageUnreadCount.value)
const alarmCount = computed(() => alarmTotal.value)

async function fetchPmClientResList(params: { parentCustomId: string, appId?: string, withPerm?: boolean, withApi?: boolean, parentLevel?: 1 | 2 }) {
  const { parentCustomId, appId, withPerm = true, withApi = false, parentLevel = 1 } = params
  if (!parentCustomId)
    return []

  return request({
    url: '/api/portal/v1/client/res',
    method: 'get',
    headers: appId ? { 'X-APP-ID': appId } : undefined,
    params: {
      parentCustomId,
      clientType: 1, // PC
      withPerm,
      withApi,
      parentLevel,
    },
  }).then((res: any) => {
    const data = res?.data ?? res
    return Array.isArray(data) ? data : []
  })
}

const { hasMenuAccess: hasPmMenuAccess, hasPerm: hasPmPerm } = useMenuPermission({
  parentCustomId: computed(() => 'project-home-dashboard'),
  appId: computed(() => 'pm'),
  fetchChildResList: fetchPmClientResList,
})

const canViewProjectDashboardRow = computed(() =>
  hasPmMenuAccess('project-home-dashboard') && hasPmPerm('home:dashboard:project'),
)

const { hasMenuAccess: hasOpsMenuAccess, hasPerm: hasOpsPerm } = useMenuPermission({
  parentCustomId: computed(() => 'home-ops-dashboard'),
  appId: computed(() => 'ops'),
  fetchChildResList: fetchPmClientResList,
})

const canViewOpsDashboardRow = computed(() =>
  hasOpsMenuAccess('home-ops-dashboard') && hasOpsPerm('home:ops:dashboard'),
)

const { hasMenuAccess: hasIotCardMenuAccess, hasPerm: hasIotCardPerm } = useMenuPermission({
  parentCustomId: computed(() => 'home-iotcard-dashboard'),
  appId: computed(() => 'iot-card'),
  fetchChildResList: fetchPmClientResList,
})

const canViewIotCardDashboard = computed(() =>
  hasIotCardMenuAccess('home-iotcard-dashboard') && hasIotCardPerm('home:iotcard:dashboard'),
)

const { hasMenuAccess: hasIotMenuAccess, hasPerm: hasIotPerm } = useMenuPermission({
  parentCustomId: computed(() => 'home-iot-dashboard'),
  appId: computed(() => 'iot'),
  fetchChildResList: fetchPmClientResList,
})

const canViewIotDashboard = computed(() =>
  hasIotMenuAccess('home-iot-dashboard') && hasIotPerm('home:iot:dashboard'),
)

async function fetchTodoList() {
  todoLoading.value = true
  try {
    // 与基础平台任务中心同一套 getTodoQueryByTab（含我发起的 processState=4）
    const tabQuery = getTodoQueryByTab(activeTodoTab.value)
    const res = await getTodoList({
      scope: tabQuery.scope,
      processState: tabQuery.processState,
      orderBy: tabQuery.orderBy,
      page: 1,
      size: 5,
    })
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
  }
  catch {
    messageList.value = []
  }
  finally {
    messageLoading.value = false
  }
}

/** 消息中心 Tab：未读普通消息数量（收件箱 viewStatus=0） */
async function refreshMessageCount() {
  try {
    messageUnreadCount.value = await getUnreadInboxCount({ msgType: 0 })
  }
  catch {
    messageUnreadCount.value = 0
  }
}

/** 告警中心：读取收件箱中的告警消息（msgType=1），最多展示 5 条 */
async function fetchAlarmList() {
  alarmLoading.value = true
  try {
    const res = await getMessageList({
      page: 1,
      size: 5,
      msgType: 1,
    })
    alarmList.value = (res.list ?? []).map((item, index) => ({
      id: item.id ?? `${item.sendTime ?? 'alarm'}-${index}`,
      level: item.viewStatus === 0 ? 'high' : 'low',
      text: item.msgTitle || item.msgContent || '-',
      time: formatDateFull(item.sendTime),
      read: item.viewStatus === 1,
      raw: item,
    }))
    alarmTotal.value = res.total ?? 0
  }
  catch {
    alarmList.value = []
    alarmTotal.value = 0
  }
  finally {
    alarmLoading.value = false
  }
}

const router = useRouter()
function goTodoMore() {
  router.push({ path: '/todo-list', query: activeTodoTab.value ? { tab: activeTodoTab.value } : {} })
}
function goMessageMore(msgType?: number) {
  router.push({ path: '/message-list', query: msgType !== undefined ? { msgType } : {} })
}

/** 驳回复审（暂存待审）：instanceState === -1 */
function isRejectTodo(item: TodoItem) {
  return Number(item.instanceState) === TODO_INSTANCE_STATE.rejectTodo
}

async function openTodoDetail(item: TodoItem, options?: { edit?: boolean }) {
  const editMode = options?.edit === true || isRejectTodo(item)
  if (item.relateLink) {
    const url = await resolveTodoRelateLink(item.relateLink, item.id)
    if (url) {
      if (!(await guardDemoMineRelateLink(url)))
        return
      const taskId = resolveTaskIdFromTodo(item)
      window.open(
        appendRelateLinkQuery(url, {
          from: 'home',
          tab: activeTodoTab.value,
          taskId: taskId || undefined,
          // 业务单据为独立前端，外开时带上 token；业务侧已白名单，无需 X-ORG-ID
          token: getToken() || undefined,
          // 驳回复审：业务详情进入编辑态，展示「重新提交审批」
          edit: editMode ? '1' : undefined,
        }),
        '_blank',
      )
      return
    }
  }
  window.open(`/todo-list/detail/${item.id}`, '_blank')
}

/** 操作列「重新提交」：打开业务单据编辑态 */
function openTodoResubmit(item: TodoItem) {
  void openTodoDetail(item, { edit: true })
}

/** 操作列「审批」：与任务中心「处理」相同，弹出流程审批弹窗 */
async function openTodoApprove(item: TodoItem) {
  // 非流程待办仍走原来的详情 / 外链
  if (item.todoType != null && item.todoType !== 0) {
    await openTodoDetail(item)
    return
  }
  const taskId = resolveTaskIdFromTodo(item)
  if (!taskId) {
    // 无 taskId 时兜底：有外链则打开，否则提示
    if (item.relateLink) {
      await openTodoDetail(item)
      return
    }
    message.warning('无法处理：待办未关联流程任务（缺少 srcId / 任务信息）')
    return
  }
  approveTaskId.value = String(taskId)
  approveNodeName.value = ''
  const arriveMs = item.sendTime ? new Date(item.sendTime).getTime() : Number.NaN
  let retention = '-'
  if (Number.isFinite(arriveMs)) {
    const sec = Math.floor((Date.now() - arriveMs) / 1000)
    if (sec < 60) {
      retention = `${Math.max(sec, 0)}秒`
    }
    else {
      const min = Math.floor(sec / 60)
      if (min < 60) {
        retention = `${min}分钟`
      }
      else {
        const hour = Math.floor(min / 60)
        const restMin = min % 60
        if (hour < 24) {
          retention = restMin ? `${hour}小时${restMin}分钟` : `${hour}小时`
        }
        else {
          const day = Math.floor(hour / 24)
          const restHour = hour % 24
          retention = restHour ? `${day}天${restHour}小时` : `${day}天`
        }
      }
    }
  }
  const startText = item.instanceCreateTime
    ? String(item.instanceCreateTime).replace('T', ' ').substring(0, 19)
    : ''
  approveDurationText.value = startText
    ? `当前节点滞留时间：${retention}；流程发起时间：${startText}`
    : `当前节点滞留时间：${retention}`
  approveOpen.value = true
}

function onTodoApproveSuccess() {
  fetchTodoList()
  refreshTodoCounts()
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
        await refreshTodoCounts()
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
    await refreshTodoCounts()
  }
  catch (e: any) {
    message.error(e?.msg || e?.message || '撤回失败')
  }
  finally {
    recallLoading.value = false
  }
}

/**
 * 点击消息标题：有 relateLink 则外开业务页（对齐待办 / flowlong-usecase），
 * 不做应用前缀白名单；无链接时再弹窗预览。
 */
async function openMessageDetail(item: MsgItem) {
  const id = item.id ? String(item.id) : ''
  let latest: MsgDetailItem = { ...item }
  try {
    if (id) {
      const data = await getMessageDetail(id)
      if (data)
        latest = { ...item, ...data, relateLink: data.relateLink || item.relateLink }
      if (item.viewStatus === 0) {
        await markMessageAsRead([id]).catch(() => {})
        item.viewStatus = 1
        void refreshMessageCount()
        void fetchMessageList()
        if (item.msgType === 1)
          void fetchAlarmList()
      }
    }
    const raw = String(latest.relateLink || '').trim()
    if (raw) {
      const url = await resolveMessageRelateLink(raw, latest.id)
      if (url) {
        if (!(await guardDemoMineRelateLink(url)))
          return
        window.open(
          appendRelateLinkQuery(url, {
            from: 'home',
            token: getToken() || undefined,
          }),
          '_blank',
        )
        return
      }
    }
  }
  catch {
    /* 跳转失败则回落弹窗 */
  }

  msgPreviewOpen.value = true
  msgPreviewLoading.value = true
  msgPreview.value = {
    id: latest.id,
    msgTitle: latest.msgTitle,
    msgContent: latest.msgContent,
    srcApp: latest.srcApp,
    srcAppName: latest.srcAppName,
    sendTime: latest.sendTime,
    msgType: latest.msgType,
    viewStatus: latest.viewStatus,
    relateLink: latest.relateLink,
  }
  msgPreviewLoading.value = false
}

function msgTypeLabel(msgType?: number) {
  if (msgType === 1)
    return '告警消息'
  return '流程消息'
}

function closeMsgPreview() {
  msgPreviewOpen.value = false
  msgPreview.value = null
}

const quickIconComponents: Record<string, any> = {
  home: HomeOutlined,
  app: AppstoreOutlined,
  setting: SettingOutlined,
  team: TeamOutlined,
  user: UserOutlined,
}

function isQuickIconUrl(icon: string | undefined): boolean {
  if (!icon || typeof icon !== 'string')
    return false
  return icon.startsWith('http://') || icon.startsWith('https://') || icon.startsWith('/')
}

function getQuickIconComponent(icon: string | undefined) {
  if (!icon || isQuickIconUrl(icon))
    return FolderOutlined
  return quickIconComponents[icon] ?? FolderOutlined
}

function openQuickEntry(entry: QuickLinkItem) {
  const subPath = entry.customId || entry.routeLink
  if (!entry.appId || !subPath)
    return
  router.push(joinPath(getMicroRoutePrefix(entry.appId), subPath))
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
  const keys: TodoListType[] = ['myTodo', 'my_done', 'initiate_by_me', 'sendToMe']
  try {
    const results = await Promise.allSettled(
      keys.map(async (key) => {
        const q = getTodoQueryByTab(key)
        const res = await getTodoList({
          scope: q.scope,
          processState: q.processState,
          orderBy: q.orderBy,
          page: 1,
          size: 1,
        })
        return { key, total: res.total ?? 0 }
      }),
    )
    const next = { ...todoCountByTab.value }
    results.forEach((r) => {
      if (r.status === 'fulfilled')
        next[r.value.key] = r.value.total
    })
    todoCountByTab.value = next
  }
  catch {
    todoCountByTab.value = { myTodo: 0, initiate_by_me: 0, my_done: 0, sendToMe: 0 }
  }
}

function onHomeVisibilityChange() {
  if (document.visibilityState !== 'visible')
    return
  if (activeMainTab.value === 'todo') {
    refreshTodoCounts()
    fetchTodoList()
  }
  else if (activeMainTab.value === 'message') {
    fetchMessageList()
  }
  refreshMessageCount()
  fetchAlarmList()
  fetchItsmData()
}

onMounted(() => {
  refreshTodoCounts()
  refreshMessageCount()
  fetchTodoList()
  fetchAlarmList()
  fetchItsmData()
  fetchQuickEntries()
  if (typeof document !== 'undefined')
    document.addEventListener('visibilitychange', onHomeVisibilityChange)
})

onUnmounted(() => {
  if (typeof document !== 'undefined')
    document.removeEventListener('visibilitychange', onHomeVisibilityChange)
})

// ---------- 快捷入口 ----------
const quickEntries = ref<QuickLinkItem[]>([])
const quickLoading = ref(false)
const quickSettingVisible = ref(false)
const quickSettingSaving = ref(false)
const grantedApps = ref<AppCardDTO[]>([])
const grantedAppsLoading = ref(false)
const grantedAppKeyword = ref('')
const quickMenuKeyword = ref('')
const activeGrantedAppId = ref('')
const quickMenuLoading = ref(false)
const quickMenuTreeCache = ref<Record<string, TreeNode<ResTreeDTO>[]>>({})

interface QuickMenuTreeDataNode {
  key: string
  title: string
  appId: string
  appName: string
  resId: string
  customId?: string
  routeLink?: string
  icon?: string
  checkable?: boolean
  isLeaf?: boolean
  disableCheckbox?: boolean
  selectable?: boolean
  children?: QuickMenuTreeDataNode[]
}

interface SelectedQuickMenuItem {
  key: string
  appId: string
  appName: string
  resId: string
  nameCn: string
  customId?: string
  routeLink?: string
}

type QuickMenuCheckedKeys = Array<string | number> | {
  checked?: Array<string | number>
  halfChecked?: Array<string | number>
}

const MAX_QUICK_MENU_COUNT = 9
const selectedQuickMenus = ref<SelectedQuickMenuItem[]>([])
const draggingQuickMenuKey = ref('')
const dragOverQuickMenuKey = ref('')

const filteredGrantedApps = computed(() => {
  const keyword = grantedAppKeyword.value.trim().toLowerCase()
  if (!keyword)
    return grantedApps.value
  return grantedApps.value.filter(app =>
    [app.nameCn, app.memo, app.appId]
      .filter(Boolean)
      .some(text => String(text).toLowerCase().includes(keyword)),
  )
})

const activeGrantedApp = computed(() =>
  grantedApps.value.find(app => app.appId === activeGrantedAppId.value) ?? null,
)

const currentQuickMenuTree = computed(() =>
  activeGrantedAppId.value ? (quickMenuTreeCache.value[activeGrantedAppId.value] ?? []) : [],
)

function getAppDisplayName(appId: string | undefined) {
  if (!appId)
    return ''
  return grantedApps.value.find(app => app.appId === appId)?.nameCn ?? appId
}

function buildSelectedQuickMenusFromEntries() {
  return quickEntries.value
    .filter(entry => entry.appId && entry.resId)
    .map(entry => ({
      key: entry.resId,
      appId: entry.appId!,
      appName: getAppDisplayName(entry.appId),
      resId: entry.resId,
      nameCn: entry.nameCn,
      customId: entry.customId,
      routeLink: entry.routeLink,
    }))
}

function buildQuickMenuTreeData(nodes: TreeNode<ResTreeDTO>[], appId: string, appName: string): QuickMenuTreeDataNode[] {
  return (nodes ?? []).map((node, index) => {
    const res = getResFromNode(node)
    const children = Array.isArray(node.children) ? node.children : []
    const childNodes = children.length ? buildQuickMenuTreeData(children, appId, appName) : undefined
    const hasChildren = !!childNodes?.length
    const subPath = res?.customId ?? res?.routeLink
    const resId = res?.id ?? `${appId}-${index}-${subPath ?? 'node'}`
    const selectableLeaf = !hasChildren && !!subPath
    return {
      key: resId,
      title: res?.nameCn ?? '未命名菜单',
      appId,
      appName,
      resId,
      customId: res?.customId,
      routeLink: res?.routeLink,
      icon: res?.icon,
      checkable: selectableLeaf,
      isLeaf: !hasChildren,
      disableCheckbox: !selectableLeaf,
      selectable: false,
      children: childNodes,
    }
  })
}

const currentQuickMenuTreeData = computed(() => {
  if (!activeGrantedApp.value)
    return []
  return buildQuickMenuTreeData(currentQuickMenuTree.value, activeGrantedApp.value.appId, activeGrantedApp.value.nameCn || activeGrantedApp.value.appId)
})

function filterQuickMenuTree(nodes: QuickMenuTreeDataNode[], keyword: string): QuickMenuTreeDataNode[] {
  const normalizedKeyword = keyword.trim().toLowerCase()
  if (!normalizedKeyword)
    return nodes

  return nodes.reduce<QuickMenuTreeDataNode[]>((result, node) => {
    const children = node.children?.length ? filterQuickMenuTree(node.children, normalizedKeyword) : undefined
    const matched = node.title.toLowerCase().includes(normalizedKeyword)
    if (matched || (children && children.length > 0)) {
      result.push({
        ...node,
        children,
      })
    }
    return result
  }, [])
}

const filteredQuickMenuTreeData = computed(() =>
  filterQuickMenuTree(currentQuickMenuTreeData.value, quickMenuKeyword.value),
)

const currentQuickMenuLeafMap = computed(() => {
  const map = new Map<string, SelectedQuickMenuItem>()
  function walk(nodes: QuickMenuTreeDataNode[]) {
    nodes.forEach((node) => {
      if (node.isLeaf && !node.disableCheckbox) {
        map.set(node.key, {
          key: node.key,
          appId: node.appId,
          appName: node.appName,
          resId: node.resId,
          nameCn: node.title,
          customId: node.customId,
          routeLink: node.routeLink,
        })
      }
      if (node.children?.length)
        walk(node.children)
    })
  }
  walk(currentQuickMenuTreeData.value)
  return map
})

const currentCheckedQuickMenuKeys = computed(() =>
  selectedQuickMenus.value
    .filter(item => item.appId === activeGrantedAppId.value)
    .map(item => item.key),
)

async function fetchGrantedAppMenuTree(appId: string) {
  if (!appId)
    return
  if (quickMenuTreeCache.value[appId])
    return
  quickMenuLoading.value = true
  try {
    const tree = await listAppMenuTree(appId)
    quickMenuTreeCache.value = {
      ...quickMenuTreeCache.value,
      [appId]: tree ?? [],
    }
  }
  finally {
    quickMenuLoading.value = false
  }
}

async function handleGrantedAppClick(app: AppCardDTO) {
  activeGrantedAppId.value = app.appId
  quickMenuKeyword.value = ''
  await fetchGrantedAppMenuTree(app.appId)
}

function handleQuickMenuCheck(checkedKeys: QuickMenuCheckedKeys) {
  const keys = Array.isArray(checkedKeys) ? checkedKeys : (checkedKeys.checked ?? [])
  const nextMenus = keys
    .map(key => currentQuickMenuLeafMap.value.get(String(key)))
    .filter(Boolean) as SelectedQuickMenuItem[]
  const otherAppMenus = selectedQuickMenus.value.filter(item => item.appId !== activeGrantedAppId.value)
  const remainCount = Math.max(MAX_QUICK_MENU_COUNT - otherAppMenus.length, 0)

  if (nextMenus.length > remainCount) {
    message.warning(`快捷入口最多配置${MAX_QUICK_MENU_COUNT}个菜单`)
  }

  selectedQuickMenus.value = [
    ...otherAppMenus,
    ...nextMenus.slice(0, remainCount),
  ]
}

function removeSelectedQuickMenu(item: SelectedQuickMenuItem) {
  selectedQuickMenus.value = selectedQuickMenus.value.filter(menu => menu.key !== item.key)
}

function handleSelectedQuickMenuDragStart(item: SelectedQuickMenuItem) {
  draggingQuickMenuKey.value = item.key
}

function handleSelectedQuickMenuDragOver(item: SelectedQuickMenuItem, event: DragEvent) {
  event.preventDefault()
  if (!draggingQuickMenuKey.value || draggingQuickMenuKey.value === item.key)
    return
  dragOverQuickMenuKey.value = item.key
}

function handleSelectedQuickMenuDrop(item: SelectedQuickMenuItem) {
  const sourceKey = draggingQuickMenuKey.value
  const targetKey = item.key
  dragOverQuickMenuKey.value = ''
  if (!sourceKey || sourceKey === targetKey)
    return

  const sourceIndex = selectedQuickMenus.value.findIndex(menu => menu.key === sourceKey)
  const targetIndex = selectedQuickMenus.value.findIndex(menu => menu.key === targetKey)
  if (sourceIndex < 0 || targetIndex < 0)
    return

  const next = [...selectedQuickMenus.value]
  const [moved] = next.splice(sourceIndex, 1)
  if (!moved)
    return
  next.splice(targetIndex, 0, moved)
  selectedQuickMenus.value = next
}

function handleSelectedQuickMenuDragEnd() {
  draggingQuickMenuKey.value = ''
  dragOverQuickMenuKey.value = ''
}

async function fetchQuickEntries() {
  quickLoading.value = true
  try {
    quickEntries.value = await listQuickLinks(CLIENT_TYPE_PC)
  }
  finally {
    quickLoading.value = false
  }
}

async function openQuickSettingModal() {
  quickSettingVisible.value = true
  grantedAppsLoading.value = true
  grantedAppKeyword.value = ''
  quickMenuKeyword.value = ''
  activeGrantedAppId.value = ''
  quickMenuTreeCache.value = {}
  try {
    const apps = (await listGrantedApps()).filter(app => app.forbidden !== 1)
    grantedApps.value = apps
    selectedQuickMenus.value = buildSelectedQuickMenusFromEntries()
    const firstApp = apps[0]
    if (firstApp)
      await handleGrantedAppClick(firstApp)
  }
  finally {
    grantedAppsLoading.value = false
  }
}

function closeQuickSettingModal() {
  if (quickSettingSaving.value)
    return
  quickSettingVisible.value = false
}

async function saveQuickSetting() {
  if (quickSettingSaving.value)
    return
  quickSettingSaving.value = true
  try {
    await overwriteQuickLinks(
      selectedQuickMenus.value.map(item => item.resId),
      CLIENT_TYPE_PC,
    )
    message.success('快捷入口保存成功')
    quickSettingVisible.value = false
    await fetchQuickEntries()
  }
  catch (err: any) {
    message.error(err?.message || err?.msg || '快捷入口保存失败')
  }
  finally {
    quickSettingSaving.value = false
  }
}

// ---------- 项目状态（/api/pm/business/project/statistics） ----------
interface ProjectStatItem {
  value: string
  label: string
  icon: string
}

/** 与 /api/pm/business/project/statistics 的 result 对齐；未返回的字段按 0 展示 */
interface ProjectStatisticsResult {
  totalCount?: number
  buildingCount?: number
  newStartThisYearCount?: number
  completedCount?: number
  /** 往年未完工 */
  previousYearUnfinishedCount?: number
  /** 保质期 */
  warrantyCount?: number
  /** 预警项目 */
  alertProjectCount?: number
  /** 超期未完工 */
  overdueUnfinishedCount?: number
  /** 本月新开工 */
  newStartThisMonthCount?: number
}

/** 展示顺序与历史 UI 一致；每项对应 result 中的同名 camelCase 字段（无则 0） */
const PROJECT_STAT_DEF: { key: keyof ProjectStatisticsResult, label: string, icon: string }[] = [
  { key: 'totalCount', label: '总项目数', icon: totalProjectIcon },
  { key: 'completedCount', label: '已完工', icon: wanGongIcon },
  { key: 'buildingCount', label: '在建项目', icon: junGongYanShouIcon },
  { key: 'newStartThisYearCount', label: '今年新开工', icon: jinNianXinKaiGongIcon },
  { key: 'previousYearUnfinishedCount', label: '往年未完工', icon: wangNianProjectIcon },
  { key: 'warrantyCount', label: '保质期', icon: baoZhiQiIcon },
  { key: 'alertProjectCount', label: '预警项目', icon: yanQiIcon },
  { key: 'overdueUnfinishedCount', label: '超期未完工', icon: yuQiProjectIcon },
  { key: 'newStartThisMonthCount', label: '本月新开工', icon: jinNianXinKaiGongIcon },
]

const projectStatsLoading = ref(false)
const projectStats = ref<ProjectStatItem[]>([])

async function fetchProjectStatistics() {
  if (!canViewProjectDashboardRow.value)
    return
  projectStatsLoading.value = true
  try {
    const res = await request({
      url: '/api/pm/business/project/statistics',
      method: 'get',
      headers: { 'X-APP-ID': 'pm' },
    }) as { result?: ProjectStatisticsResult, code?: string | number }
    const raw = res?.result
    const data: ProjectStatisticsResult = raw && typeof raw === 'object' ? raw : {}
    const n = (v: unknown) => {
      const x = Number(v)
      return Number.isFinite(x) ? x : 0
    }
    const values: Record<keyof ProjectStatisticsResult, number> = {
      totalCount: n(data.totalCount),
      buildingCount: n(data.buildingCount),
      newStartThisYearCount: n(data.newStartThisYearCount),
      completedCount: n(data.completedCount),
      previousYearUnfinishedCount: n(data.previousYearUnfinishedCount),
      warrantyCount: n(data.warrantyCount),
      alertProjectCount: n(data.alertProjectCount),
      overdueUnfinishedCount: n(data.overdueUnfinishedCount),
      newStartThisMonthCount: n(data.newStartThisMonthCount),
    }
    projectStats.value = PROJECT_STAT_DEF.map(({ key, label, icon }) => ({
      value: `${values[key]}个`,
      label,
      icon,
    }))
  }
  catch {
    projectStats.value = PROJECT_STAT_DEF.map(({ label, icon }) => ({
      value: '0个',
      label,
      icon,
    }))
  }
  finally {
    projectStatsLoading.value = false
  }
}

watch(canViewProjectDashboardRow, (ok) => {
  if (ok)
    void fetchProjectStatistics()
}, { immediate: true })

// ---------- 全部项目 / 重点项目（/api/pm/business/project/queryList） ----------
/** 与 cypm 项目台账 currentStatus 展示一致 */
const PROJECT_CURRENT_STATUS_LABEL: Record<string, string> = {
  1: '报备',
  2: '预立项',
  3: '立项',
  4: '已完成',
}

interface PmProjectQueryListItem {
  id: string
  projectName?: string | null
  projectShortName?: string | null
  currentStatus?: string | null
  projectPrincipal?: string | null
}

/** queryList：新版 result 为分页对象；旧版可能仍为数组 */
type PmProjectQueryListResultBody
  = PmProjectQueryListItem[]
    | {
      records?: PmProjectQueryListItem[]
      total?: number
      size?: number
      current?: number
      pages?: number
    }

function extractPmProjectQueryListRecords(
  result: PmProjectQueryListResultBody | null | undefined,
): PmProjectQueryListItem[] {
  if (result == null)
    return []
  if (Array.isArray(result))
    return result
  if (Array.isArray(result.records))
    return result.records
  return []
}

interface ProjectDashboardTableRow {
  id: string
  name: string
  manager: string
  /** 接口未返回进度时为 null，表格展示为 — */
  progress: number | null
  status: string
}

function parseProjectPrincipal(raw: string | null | undefined): string {
  if (raw == null || !String(raw).trim())
    return '-'
  const s = String(raw).trim()
  try {
    const parsed = JSON.parse(s) as unknown
    if (Array.isArray(parsed) && parsed.length > 0) {
      const names = parsed
        .map((p: { realName?: string }) => p?.realName)
        .filter((n): n is string => !!n && String(n).trim().length > 0)
      return names.length ? names.join('、') : '-'
    }
  }
  catch {
    // 非 JSON，按纯文本负责人姓名
  }
  return s || '-'
}

function mapPmProjectQueryToTableRow(item: PmProjectQueryListItem): ProjectDashboardTableRow {
  const nameRaw = (item.projectShortName || item.projectName || '').trim()
  const name = nameRaw || '-'
  const manager = parseProjectPrincipal(item.projectPrincipal ?? undefined)
  const cs = item.currentStatus != null && String(item.currentStatus).trim() !== ''
    ? String(item.currentStatus).trim()
    : ''
  const status = cs
    ? (PROJECT_CURRENT_STATUS_LABEL[cs] ?? `状态${cs}`)
    : '-'
  return {
    id: String(item.id),
    name,
    manager,
    progress: null,
    status,
  }
}

const activeProjectTab = ref<'all' | 'key'>('all')
const projectList = ref<ProjectDashboardTableRow[]>([])
const projectListLoading = ref(false)

async function fetchProjectList() {
  if (!canViewProjectDashboardRow.value) {
    projectList.value = []
    return
  }
  projectListLoading.value = true
  try {
    const params: Record<string, number> = {
      pageSize: 5,
      pageNo: 1,
    }
    if (activeProjectTab.value === 'key')
      params.isKeyProject = 1

    const res = await request({
      url: '/api/pm/business/project/queryList',
      method: 'get',
      headers: { 'X-APP-ID': 'pm' },
      params,
    }) as { result?: PmProjectQueryListResultBody }

    const list = extractPmProjectQueryListRecords(res?.result)
    projectList.value = list.map(mapPmProjectQueryToTableRow)
  }
  catch {
    projectList.value = []
  }
  finally {
    projectListLoading.value = false
  }
}

watch([canViewProjectDashboardRow, activeProjectTab], ([ok]) => {
  if (ok)
    void fetchProjectList()
}, { immediate: true })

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

function isWorkOrderTrendUp(value: string | null | undefined) {
  return !!value && /▲|上升|↑/.test(value)
}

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

function formatPiePercent(value: number | string | undefined) {
  const num = Number(value)
  if (!Number.isFinite(num))
    return value ?? '0'
  return Number.isInteger(num) ? String(num) : num.toFixed(1).replace(/\.0$/, '')
}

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

// ---------- 物联网卡（/api/iot-card/modules/iotCardInfo/getSimStatusNumber，result 含 ZdIot / Unicom / Mobile / FeichuSmart） ----------
type SimCarrierKey = 'all' | 'ZdIot' | 'Unicom' | 'Mobile' | 'FeichuSmart'

const SIM_CARRIER_KEYS = ['ZdIot', 'Unicom', 'Mobile', 'FeichuSmart'] as const satisfies readonly SimCarrierKey[]

interface SimOverviewCard {
  label: string
  value: string | number
  unit: string
  valueColor: string
}

interface SimPieItem {
  label: string
  value: number
  percent: number
  color: string
}

interface SimPanelData {
  alertBadge: number
  pieCarrier: string
  alertCards: SimOverviewCard[]
  summaryCards: SimOverviewCard[]
  pieData: SimPieItem[]
}

const simTab = ref<SimCarrierKey>('all')
const simTabOptions: { label: string, value: SimCarrierKey }[] = [
  { label: '全部', value: 'all' },
  { label: '中点物联', value: 'ZdIot' },
  { label: '联通', value: 'Unicom' },
  { label: '移动', value: 'Mobile' },
  { label: '飞楚智能', value: 'FeichuSmart' },
]

const simDashboardData = ref<SimPanelData | null>(null)
const simLoading = ref(false)

const EMPTY_SIM_PANEL: SimPanelData = {
  alertBadge: 0,
  pieCarrier: '',
  alertCards: [],
  summaryCards: [],
  pieData: [],
}

/** 饼图图例：各厂商接口字段名 → 中文（未列出的字段仍展示原始 key） */
const SIM_FIELD_LABELS: Record<string, string> = {
  'Shutdown': '停机',
  'ShutdownKeepNumber': '停机保号',
  'ToBeActivated': '待激活',
  'TestPeriod': '测试期',
  'Normal': '正常',
  'Replaced': '已更换',
  'Cleared': '已清除',
  'Start': '开始',
  'Expired': '已失效',
  'PreClear': '预清除',
  'Activated': '已激活',
  'Activable': '可激活',
  'TestAvailable': '可测试',
  'Disabled': '已停用',
  'Inventory': '库存',
  'PreCancel': '预销户',
  'One-wayShutdown': '单向停机',
  'Sleep': '休眠',
  'Transfer': '过户',
  'Canceled': '销号',
}

/** 饼图不参与分布的汇总类字段 */
const SIM_PIE_EXCLUDE_KEYS = new Set([
  'thisMonthCardAdd',
  'thisMonthDataUse',
  'totalNum',
  'activeCardPct',
])

const SIM_SUMMARY_DEF: { label: string, field: string, unit: string, format: 'int' | 'decimal2' | 'gb' }[] = [
  { label: 'SIM卡总数', field: 'totalNum', unit: '张', format: 'int' },
  { label: 'SIM卡本月新增', field: 'thisMonthCardAdd', unit: '处', format: 'int' },
  { label: '本月数据用量', field: 'thisMonthDataUse', unit: 'GB', format: 'gb' },
  { label: 'SIM卡月活度', field: 'activeCardPct', unit: '%', format: 'decimal2' },
]

const SIM_PIE_COLORS = ['#49c3f1', '#617dff', '#ffc53d', '#2bc792', '#ff6b6b', '#7cc8ff', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#60a5fa', '#c084fc']

function pickSimNum(obj: Record<string, unknown>, key: string): number {
  const v = obj[key]
  if (v == null || v === '')
    return 0
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

function formatSimSummaryValue(v: number, mode: 'int' | 'decimal2' | 'gb'): string {
  if (mode === 'int')
    return String(Math.round(v))
  if (mode === 'decimal2')
    return v.toFixed(2)
  if (mode === 'gb') {
    if (Number.isInteger(v))
      return String(v)
    return v.toFixed(2).replace(/\.?0+$/, '')
  }
  return String(v)
}

function mergeCarrierParts(parts: Record<string, unknown>[]): Record<string, unknown> {
  const keys = new Set<string>()
  for (const p of parts) {
    if (p && typeof p === 'object' && !Array.isArray(p))
      Object.keys(p).forEach(k => keys.add(k))
  }
  const merged: Record<string, unknown> = {}
  for (const key of keys)
    merged[key] = parts.reduce((s, p) => s + pickSimNum(p, key), 0)
  return merged
}

function mergeWeightedPctByTotal(
  parts: Record<string, unknown>[],
  totalKey: string,
  pctKey: string,
): number {
  let sumW = 0
  let sumT = 0
  for (const p of parts) {
    const t = pickSimNum(p, totalKey)
    const pct = pickSimNum(p, pctKey)
    sumT += t
    sumW += pct * t
  }
  if (sumT <= 0)
    return 0
  return sumW / sumT
}

function carrierPieLabel(tab: SimCarrierKey): string {
  const map: Record<SimCarrierKey, string> = {
    all: '全部运营商',
    ZdIot: '中点物联',
    Unicom: '联通',
    Mobile: '移动',
    FeichuSmart: '飞楚智能',
  }
  return map[tab] ?? ''
}

/** 告警：停机类、预注销类由各接口字段聚合；超用量/快到期暂无字段 */
function buildSimAlertCards(data: Record<string, unknown>): SimOverviewCard[] {
  const shutdownLike = pickSimNum(data, 'Shutdown') + pickSimNum(data, 'Disabled')
    + pickSimNum(data, 'One-wayShutdown')
  const preLike = pickSimNum(data, 'PreCancel') + pickSimNum(data, 'PreClear')
    + pickSimNum(data, 'Canceled') + pickSimNum(data, 'Expired') + pickSimNum(data, 'Cleared')
  return [
    { label: '已停机', value: Math.round(shutdownLike), unit: '处', valueColor: '#ef5350' },
    { label: '超用量', value: 0, unit: '张', valueColor: '#f59e0b' },
    { label: '快到期', value: 0, unit: '张', valueColor: '#f6a623' },
    { label: '预注销', value: Math.round(preLike), unit: '张', valueColor: '#f0b429' },
  ]
}

function buildSimPieData(data: Record<string, unknown>): SimPieItem[] {
  const slices = Object.keys(data)
    .filter(k => !SIM_PIE_EXCLUDE_KEYS.has(k))
    .map(k => ({
      key: k,
      value: pickSimNum(data, k),
    }))
    .filter(x => x.value > 0)
    .sort((a, b) => b.value - a.value)

  const sum = slices.reduce((s, x) => s + x.value, 0)
  if (sum <= 0)
    return []

  return slices.map((s, i) => ({
    label: SIM_FIELD_LABELS[s.key] ?? s.key,
    value: s.value,
    color: SIM_PIE_COLORS[i % SIM_PIE_COLORS.length] ?? '#49c3f1',
    percent: (s.value / sum) * 100,
  }))
}

function buildPanelFromResult(data: Record<string, unknown>, pieCarrier: string): SimPanelData {
  const alertCards = buildSimAlertCards(data)
  const summaryCards: SimOverviewCard[] = SIM_SUMMARY_DEF.map((def) => {
    const v = pickSimNum(data, def.field)
    return {
      label: def.label,
      value: formatSimSummaryValue(v, def.format),
      unit: def.unit,
      valueColor: '#2f6bff',
    }
  })
  return {
    alertBadge: 0,
    pieCarrier,
    alertCards,
    summaryCards,
    pieData: buildSimPieData(data),
  }
}

type SimDashboardByCarrier = Partial<Record<(typeof SIM_CARRIER_KEYS)[number], Record<string, unknown>>>

async function requestSimStatusDashboard(): Promise<SimDashboardByCarrier> {
  const res = await request({
    url: '/api/iot-card/modules/iotCardInfo/getSimStatusNumber',
    method: 'get',
    headers: { 'X-APP-ID': 'iot-card' },
  }) as { result?: Record<string, unknown> }
  const raw = res?.result
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return {}
  const out: SimDashboardByCarrier = {}
  for (const k of SIM_CARRIER_KEYS) {
    const v = raw[k]
    if (v && typeof v === 'object' && !Array.isArray(v))
      out[k] = v as Record<string, unknown>
  }
  return out
}

async function fetchSimDashboard() {
  if (!canViewIotCardDashboard.value)
    return
  simLoading.value = true
  try {
    const tab = simTab.value
    const pieLabel = carrierPieLabel(tab)
    const dashboard = await requestSimStatusDashboard()
    if (tab === 'all') {
      const parts = SIM_CARRIER_KEYS.map(k => dashboard[k]).filter(
        (x): x is Record<string, unknown> => !!x && typeof x === 'object',
      )
      if (parts.length === 0) {
        simDashboardData.value = buildPanelFromResult({}, pieLabel)
      }
      else {
        const merged = mergeCarrierParts(parts)
        merged.activeCardPct = mergeWeightedPctByTotal(parts, 'totalNum', 'activeCardPct')
        simDashboardData.value = buildPanelFromResult(merged, pieLabel)
      }
    }
    else {
      const raw = dashboard[tab] ?? {}
      simDashboardData.value = buildPanelFromResult(raw, pieLabel)
    }
  }
  catch {
    simDashboardData.value = buildPanelFromResult({}, carrierPieLabel(simTab.value))
  }
  finally {
    simLoading.value = false
  }
}

watch([simTab, canViewIotCardDashboard], () => {
  if (canViewIotCardDashboard.value)
    void fetchSimDashboard()
}, { immediate: true })

const currentSimPanel = computed(() => simDashboardData.value ?? EMPTY_SIM_PANEL)
const simAlertCards = computed(() => currentSimPanel.value.alertCards)
const simSummaryCards = computed(() => currentSimPanel.value.summaryCards)
const simPieCarrier = computed(() => currentSimPanel.value.pieCarrier)
const simPieData = computed(() => currentSimPanel.value.pieData)
const simPieTotal = computed(() =>
  currentSimPanel.value.pieData.reduce((total, item) => total + item.value, 0))

// ---------- 设备状态（假数据） ----------
const deviceTotal = 3224
const devicePieData = [
  { label: '在线设备', value: 544, percent: 36, color: '#3bd4a4' },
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
    <div class="dashboard-rows">
      <Row :gutter="[16, 16]" class="dashboard-row">
        <!-- 第一行：待办/消息 | 告警中心 | 快捷入口 -->
        <Col :xs="24" :md="24" :xl="12" class="grid-col row-height-340">
          <div class="box box-todo-msg">
            <div class="main-segmented-wrap">
              <Tabs v-model:active-key="activeMainTab" class="main-tabs">
                <Tabs.TabPane v-for="opt in mainSegmentOptions" :key="opt.value">
                  <template #tab>
                    <span class="main-tab-label">
                      <span>{{ opt.value === 'todo' ? '任务中心' : '消息中心' }}</span>
                      <span v-if="(opt.value === 'todo' ? todoCount : messageCount) > 0" class="main-tab-count">
                        {{ opt.value === 'todo' ? todoCount : messageCount }}
                      </span>
                    </span>
                  </template>
                </Tabs.TabPane>
              </Tabs>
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
                  :columns="todoColumns"
                  :data-source="todoList"
                  :pagination="false"
                  :loading="false"
                  size="small"
                  :row-key="(r: TodoItem) => r.id || resolveInstanceIdFromTodo(r) || `${r.todoTitle || ''}-${r.createTime || ''}`"
                >
                  <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'todoTitle'">
                      <a class="todo-title-link" @click="openTodoDetail(record)">
                        <span v-if="record.urgeFlag === 1" class="urge-icon">催</span>
                        {{ record.todoTitle || '-' }}
                      </a>
                    </template>
                    <template v-else-if="column.key === 'initiatorName'">
                      {{ record.initiatorName ?? record.initiatorId ?? '-' }}
                    </template>
                    <template v-else-if="column.key === 'currentApprover'">
                      {{ record.currentApprover || '-' }}
                    </template>
                    <template v-else-if="column.key === 'comment'">
                      {{ resolveTodoOpinion(record) || '-' }}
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
        </Col>

        <Col :xs="24" :md="12" :xl="6" class="grid-col row-height-340">
          <div class="box box-alarm">
            <div class="box-head">
              <span class="box-title">告警中心
                <span v-if="alarmCount > 0" class="main-tab-count">{{ alarmCount }}</span>
              </span>
              <a class="more-link" @click="goMessageMore(1)">更多 &gt;</a>
            </div>
            <Spin :spinning="alarmLoading">
              <div class="alarm-list">
                <div v-for="a in alarmList" :key="a.id" class="alarm-item" @click="openMessageDetail(a.raw)">
                  <span class="alarm-bar" :class="a.level" />
                  <div class="alarm-body">
                    <span class="alarm-text">{{ a.text }}</span>
                    <span class="alarm-time">{{ a.time }}</span>
                  </div>
                  <span class="alarm-tag" :class="a.read ? 'read' : 'unread'">{{ a.read ? '已读' : '未读' }}</span>
                </div>
                <div v-if="!alarmLoading && alarmList.length === 0" class="message-empty">
                  暂无告警
                </div>
              </div>
            </Spin>
          </div>
        </Col>

        <Col :xs="24" :md="12" :xl="6" class="grid-col row-height-340">
          <div class="box box-quick">
            <div class="box-head">
              <span class="box-title">快捷入口</span>
              <a class="more-link" @click="openQuickSettingModal">设置</a>
            </div>
            <Spin :spinning="quickLoading">
              <div v-if="quickEntries.length" class="quick-grid">
                <div
                  v-for="entry in quickEntries"
                  :key="entry.id || entry.resId"
                  class="quick-item"
                  @click="openQuickEntry(entry)"
                >
                  <img
                    :src="isQuickIconUrl(entry.icon) ? entry.icon : defaultMenuIcon"
                    class="quick-icon quick-icon-img"
                    :class="{ 'quick-icon-img--custom': isQuickIconUrl(entry.icon) }"
                    alt=""
                  >
                  <span>{{ entry.nameCn }}</span>
                </div>
              </div>
              <div v-else class="quick-empty">
                暂无快捷入口
              </div>
            </Spin>
          </div>
        </Col>
      </Row>

      <Row v-if="canViewProjectDashboardRow" :gutter="[16, 16]" class="dashboard-row">
        <!-- 第二行：项目状态 | 全部项目 -->
        <Col :xs="24" :xl="12" class="grid-col row-height-280">
          <div class="box box-project-status">
            <div class="box-head">
              <span class="box-title">项目状态</span>
            </div>
            <Spin :spinning="projectStatsLoading">
              <div class="project-stats-grid">
                <div v-for="(s, i) in projectStats" :key="i" class="project-stat-card">
                  <img :src="s.icon" :alt="s.label" class="stat-icon stat-icon-img">
                  <div class="stat-content">
                    <span class="stat-value">{{ s.value }}</span>
                    <span class="stat-label">{{ s.label }}</span>
                  </div>
                </div>
              </div>
            </Spin>
          </div>
        </Col>

        <Col :xs="24" :xl="12" class="grid-col row-height-280">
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
            <Spin :spinning="projectListLoading">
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
                  :row-key="(r: ProjectDashboardTableRow) => r.id"
                >
                  <template #bodyCell="{ column, record }">
                    <template v-if="column.key === 'progress'">
                      <Progress
                        v-if="record.progress != null && Number.isFinite(record.progress)"
                        :percent="record.progress"
                        size="small"
                        :show-info="true"
                      />
                      <span v-else>—</span>
                    </template>
                  </template>
                </Table>
              </div>
            </Spin>
          </div>
        </Col>
      </Row>

      <Row v-if="canViewOpsDashboardRow" :gutter="[16, 16]" class="dashboard-row workorder-layout-row">
        <!-- 第三行：运维工单整体一行，内部三列 -->
        <Col :xs="24" :xl="24" class="grid-col row-height-300">
          <div class="box box-workorder">
            <div class="box-head">
              <span class="box-title">运维工单</span>
            </div>
            <Spin :spinning="itsmLoading">
              <div class="workorder-stats">
                <div class="workorder-cards-four">
                  <!-- 本月工单总数 -->
                  <div v-if="workOrderSummaries[0]" class="workorder-card blue">
                    <img :src="workOrderTotalIcon" alt="" class="card-watermark">
                    <div class="card-title">
                      本月工单总数
                    </div>
                    <div class="card-main">
                      <img :src="workOrderTotalIcon" alt="本月工单总数" class="card-icon-img">
                      <div class="card-content">
                        <span class="card-value">{{ workOrderSummaries[0].value }}</span>
                        <span class="card-desc">{{ workOrderSummaries[0].subText ?? `工单总数：${workOrderSummaries[0].value}` }}</span>
                      </div>
                    </div>
                    <div v-if="workOrderSummaries[0].vsLastMonth || workOrderSummaries[0].vsLastYear" class="card-trend">
                      <span v-if="workOrderSummaries[0].vsLastMonth" class="trend-item">
                        比上个月
                        <span class="trend-value" :class="isWorkOrderTrendUp(workOrderSummaries[0].vsLastMonth) ? 'up' : 'down'">
                          {{ workOrderSummaries[0].vsLastMonth }}
                        </span>
                      </span>
                      <span v-if="workOrderSummaries[0].vsLastYear" class="trend-item">
                        较去年同期
                        <span class="trend-value" :class="isWorkOrderTrendUp(workOrderSummaries[0].vsLastYear) ? 'up' : 'down'">
                          {{ workOrderSummaries[0].vsLastYear }}
                        </span>
                      </span>
                    </div>
                  </div>
                  <!-- 本月工单完成数量 -->
                  <div v-if="workOrderSummaries[1]" class="workorder-card green">
                    <img :src="completedWorkOrderIcon" alt="" class="card-watermark">
                    <div class="card-title">
                      本月工单完成数量
                    </div>
                    <div class="card-main">
                      <img :src="completedWorkOrderIcon" alt="本月工单完成数量" class="card-icon-img">
                      <div class="card-content">
                        <span class="card-value">{{ workOrderSummaries[1].value }}</span>
                        <span class="card-desc">{{ workOrderSummaries[1].subText ?? `完成工单总数：${workOrderSummaries[1].value}` }}</span>
                      </div>
                    </div>
                    <div v-if="workOrderSummaries[1].vsLastMonth" class="card-trend">
                      <span class="trend-item">
                        较上月
                        <span class="trend-value" :class="isWorkOrderTrendUp(workOrderSummaries[1].vsLastMonth) ? 'up' : 'down'">
                          {{ workOrderSummaries[1].vsLastMonth }}
                        </span>
                      </span>
                    </div>
                  </div>
                  <!-- 本月工单按时完成率 -->
                  <div v-if="workOrderSummaries[2]" class="workorder-card blue">
                    <img :src="wanGongIcon" alt="" class="card-watermark">
                    <div class="card-title">
                      本月工单按时完成率
                    </div>
                    <div class="card-main">
                      <img :src="wanGongIcon" alt="本月工单按时完成率" class="card-icon-img">
                      <div class="card-content">
                        <span class="card-value">{{ workOrderSummaries[2].value }}</span>
                        <span v-if="workOrderSummaries[2].subText" class="card-desc">{{ workOrderSummaries[2].subText }}</span>
                      </div>
                    </div>
                    <div v-if="workOrderSummaries[2].vsLastMonth || workOrderSummaries[2].vsLastYear" class="card-trend">
                      <span v-if="workOrderSummaries[2].vsLastMonth" class="trend-item">
                        较上月
                        <span class="trend-value" :class="isWorkOrderTrendUp(workOrderSummaries[2].vsLastMonth) ? 'up' : 'down'">
                          {{ workOrderSummaries[2].vsLastMonth }}
                        </span>
                      </span>
                      <span v-if="workOrderSummaries[2].vsLastYear" class="trend-item">
                        较去年同期
                        <span class="trend-value" :class="isWorkOrderTrendUp(workOrderSummaries[2].vsLastYear) ? 'up' : 'down'">
                          {{ workOrderSummaries[2].vsLastYear }}
                        </span>
                      </span>
                    </div>
                  </div>
                  <!-- 本月告警转工单数 -->
                  <div v-if="workOrderSummaries[3]" class="workorder-card orange">
                    <img :src="alertWorkOrderIcon" alt="" class="card-watermark">
                    <div class="card-title">
                      本月告警转工单数
                    </div>
                    <div class="card-main">
                      <img :src="alertWorkOrderIcon" alt="本月告警转工单数" class="card-icon-img">
                      <div class="card-content">
                        <span class="card-value">{{ workOrderSummaries[3].value }}</span>
                        <span class="card-desc">{{ workOrderSummaries[3].subText ?? `转工单告警占比：${workOrderSummaries[3].value}` }}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="workorder-card pie-wrap workorder-pie-panel-card">
                  <div class="pie-title">
                    <span class="pie-title-bar" />
                    <span>工单状态分布</span>
                  </div>
                  <div class="pie-content">
                    <div class="pie-chart workorder-pie-chart" :style="pieStyle(workOrderPieData)">
                      <div class="pie-center">
                        <div class="pie-total">
                          {{ workOrderPieTotal }}
                        </div>
                        <div class="pie-total-label">
                          工单总数
                        </div>
                      </div>
                    </div>
                    <div class="pie-legend workorder-pie-legend">
                      <div v-for="(p, i) in workOrderPieData" :key="i" class="legend-item">
                        <div class="legend-label">
                          <span class="dot" :style="{ background: p.color }" />
                          <span class="legend-name">{{ p.label }}</span>
                        </div>
                        <span class="legend-value" :style="{ color: p.color }">{{ p.value }}</span>
                        <span class="legend-percent">{{ formatPiePercent(p.percent) }}%</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="workorder-type-panel">
                  <div class="pie-title">
                    <span class="pie-title-bar" />
                    <span>工单类型分布</span>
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
              </div>
            </Spin>
          </div>
        </Col>
      </Row>

      <Row :gutter="[16, 16]" class="dashboard-row">
        <!-- 第四行：SIM 卡/流量 | 设备状态 -->
        <Col v-if="canViewIotCardDashboard" :xs="24" :xl="12" class="grid-col row-height-280">
          <div class="box box-sim">
            <div class="box-head">
              <span class="box-title">物联网卡</span>
              <div class="segment-tabs small">
                <button
                  v-for="tab in simTabOptions"
                  :key="tab.value"
                  type="button"
                  class="segment-tab"
                  :class="{ active: simTab === tab.value }"
                  @click="simTab = tab.value"
                >
                  <span>{{ tab.label }}</span>
                </button>
              </div>
            </div>
            <Spin :spinning="simLoading">
              <div class="sim-layout">
                <div class="sim-main">
                  <div class="sim-card-row">
                    <div v-for="(card, i) in simAlertCards" :key="`alert-${i}`" class="sim-card sim-card-alert">
                      <span class="sim-card-label">{{ card.label }}</span>
                      <span class="sim-card-value" :style="{ color: card.valueColor }">
                        <span class="sim-card-number">{{ card.value }}</span>
                        <span class="sim-card-unit">{{ card.unit }}</span>
                      </span>
                    </div>
                  </div>
                  <div class="sim-card-row">
                    <div v-for="(card, i) in simSummaryCards" :key="`summary-${i}`" class="sim-card sim-card-summary">
                      <span class="sim-card-label">{{ card.label }}</span>
                      <span class="sim-card-value" :style="{ color: card.valueColor }">
                        <span class="sim-card-number">{{ card.value }}</span>
                        <span class="sim-card-unit">{{ card.unit }}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <div class="sim-pie-panel">
                  <div class="sim-pie-wrap">
                    <div class="sim-pie-chart">
                      <div class="pie-chart sim-pie" :style="pieStyle(simPieData)" />
                      <div class="sim-pie-center">
                        <span class="sim-pie-total">{{ simPieTotal }}</span>
                        <span class="sim-pie-carrier">{{ simPieCarrier }}</span>
                      </div>
                    </div>
                    <div class="sim-pie-legend">
                      <div v-for="(p, i) in simPieData" :key="i" class="legend-item">
                        <span class="dot" :style="{ background: p.color }" />
                        <span class="legend-name">{{ p.label }}</span>
                        <span class="legend-value">{{ p.value }}</span>
                        <span class="legend-percent">{{ Number.isFinite(p.percent) ? p.percent.toFixed(2) : '0.00' }}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </Spin>
          </div>
        </Col>

        <Col v-if="canViewIotDashboard" :xs="24" :xl="12" class="grid-col row-height-280">
          <div class="box box-device">
            <div class="box-head">
              <span class="box-title">设备状态</span>
            </div>
            <div class="device-wrap">
              <div class="device-overview">
                <div class="device-pie-wrap">
                  <div class="device-pie-chart">
                    <div class="pie-chart device-pie" :style="pieStyle(devicePieData)" />
                    <div class="device-pie-center">
                      <span class="device-pie-total">{{ deviceTotal }}</span>
                      <span class="device-pie-title">设备总数</span>
                    </div>
                  </div>
                  <div class="device-pie-legend">
                    <div v-for="(p, i) in devicePieData" :key="i" class="legend-item">
                      <span class="dot" :style="{ background: p.color }" />
                      <span class="legend-name">{{ p.label }}</span>
                      <span class="legend-value">{{ p.value }}</span>
                      <span class="legend-percent">{{ p.percent }}%</span>
                    </div>
                  </div>
                </div>
              </div>
              <div class="device-table-wrap">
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
        </Col>
      </Row>
    </div>
    <Modal
      v-model:open="quickSettingVisible"
      title="创建快捷入口"
      width="1080px"
      :destroy-on-close="true"
      :confirm-loading="quickSettingSaving"
      :mask-closable="!quickSettingSaving"
      ok-text="确定"
      cancel-text="取消"
      @cancel="closeQuickSettingModal"
      @ok="saveQuickSetting"
    >
      <Spin :spinning="grantedAppsLoading">
        <div class="quick-setting-modal">
          <div class="quick-setting-panel quick-setting-app-panel">
            <div class="quick-setting-panel-head">
              <span>{{ grantedApps.length }} 个已授权应用</span>
            </div>
            <Input
              v-model:value="grantedAppKeyword"
              placeholder="请输入关键字"
              allow-clear
            />
            <div class="quick-setting-list">
              <button
                v-for="app in filteredGrantedApps"
                :key="app.appId"
                type="button"
                class="quick-setting-app-item"
                :class="{ active: activeGrantedAppId === app.appId }"
                @click="handleGrantedAppClick(app)"
              >
                <div class="quick-setting-item-content">
                  <img
                    v-if="isQuickIconUrl(app.icon)"
                    :src="app.icon"
                    class="quick-setting-item-icon quick-setting-item-icon-img"
                    alt=""
                  >
                  <component :is="getQuickIconComponent(app.icon)" v-else class="quick-setting-item-icon" />
                  <div class="quick-setting-item-text">
                    <span class="quick-setting-item-title">{{ app.nameCn || app.appId }}</span>
                    <span v-if="app.memo" class="quick-setting-item-desc">{{ app.memo }}</span>
                  </div>
                </div>
              </button>
              <div v-if="!grantedAppsLoading && filteredGrantedApps.length === 0" class="quick-setting-empty">
                暂无已授权应用
              </div>
            </div>
          </div>

          <div class="quick-setting-panel quick-setting-tree-panel">
            <div class="quick-setting-panel-head">
              <span>{{ activeGrantedApp?.nameCn || '请选择应用' }}</span>
              <span class="quick-setting-panel-tip">仅可勾选末级叶子菜单</span>
            </div>
            <Input
              v-model:value="quickMenuKeyword"
              placeholder="请输入关键字"
              allow-clear
            />
            <div class="quick-setting-list">
              <Spin :spinning="quickMenuLoading">
                <Tree
                  v-if="filteredQuickMenuTreeData.length"
                  checkable
                  block-node
                  default-expand-all
                  :tree-data="filteredQuickMenuTreeData"
                  :checked-keys="currentCheckedQuickMenuKeys"
                  @check="handleQuickMenuCheck"
                >
                  <template #title="nodeData">
                    <div class="quick-setting-tree-node">
                      <img
                        v-if="isQuickIconUrl(nodeData.icon)"
                        :src="nodeData.icon"
                        class="quick-setting-item-icon quick-setting-item-icon-img"
                        alt=""
                      >
                      <component :is="getQuickIconComponent(nodeData.icon)" v-else class="quick-setting-item-icon" />
                      <span class="quick-setting-tree-title">{{ nodeData.title }}</span>
                    </div>
                  </template>
                </Tree>
                <div v-else class="quick-setting-empty">
                  {{ activeGrantedAppId ? (quickMenuKeyword ? '未搜索到匹配菜单' : '当前应用暂无可选菜单') : '请先选择应用' }}
                </div>
              </Spin>
            </div>
          </div>

          <div class="quick-setting-panel selected">
            <div class="quick-setting-panel-head">
              <span>已选 {{ selectedQuickMenus.length }}/{{ MAX_QUICK_MENU_COUNT }} 个</span>
            </div>
            <div class="quick-setting-list selected-list">
              <div
                v-for="item in selectedQuickMenus"
                :key="item.key"
                class="quick-setting-selected-item"
                :class="{
                  'dragging': draggingQuickMenuKey === item.key,
                  'drag-over': dragOverQuickMenuKey === item.key,
                }"
                @dragover="handleSelectedQuickMenuDragOver(item, $event)"
                @drop="handleSelectedQuickMenuDrop(item)"
                @dragend="handleSelectedQuickMenuDragEnd"
              >
                <HolderOutlined
                  class="drag-handle"
                  draggable="true"
                  @dragstart="handleSelectedQuickMenuDragStart(item)"
                  @dragend="handleSelectedQuickMenuDragEnd"
                />
                <div class="quick-setting-selected-text">
                  <span class="quick-setting-selected-name">{{ item.nameCn }}</span>
                  <span class="quick-setting-selected-app">{{ item.appName }}</span>
                </div>
                <div class="quick-setting-selected-actions">
                  <a class="action-link" @click="removeSelectedQuickMenu(item)">移除</a>
                </div>
              </div>
              <div v-if="selectedQuickMenus.length === 0" class="quick-setting-empty">
                请先选择叶子菜单
              </div>
            </div>
          </div>
        </div>
      </Spin>
    </Modal>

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

    <Modal
      v-model:open="msgPreviewOpen"
      :footer="null"
      :width="640"
      destroy-on-close
      centered
      class="home-msg-preview-modal"
      @cancel="closeMsgPreview"
    >
      <Spin :spinning="msgPreviewLoading">
        <div v-if="msgPreview" class="home-msg-preview">
          <h3 class="home-msg-preview__title">
            {{ msgPreview.msgTitle || '消息详情' }}
          </h3>
          <div class="home-msg-preview__meta">
            <span>消息类型：{{ msgTypeLabel(msgPreview.msgType) }}</span>
            <span>消息来源：{{ msgPreview.srcAppName || msgPreview.srcApp || '-' }}</span>
            <span>接收时间：{{ formatDateFull(msgPreview.sendTime) }}</span>
          </div>
          <div class="home-msg-preview__content" v-html="msgPreview.msgContent || '-'" />
        </div>
      </Spin>
    </Modal>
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

.home-msg-preview {
  padding: 8px 4px 4px;

  &__title {
    margin: 0 0 12px;
    font-size: 18px;
    font-weight: 600;
    text-align: center;
    color: rgb(0 0 0 / 88%);
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    padding: 10px 0 14px;
    margin-bottom: 12px;
    font-size: 13px;
    color: rgb(0 0 0 / 45%);
    border-top: 1px solid #f0f0f0;
    border-bottom: 1px solid #f0f0f0;
  }

  &__content {
    max-height: 360px;
    overflow: auto;
    font-size: 14px;
    line-height: 1.7;
    color: rgb(0 0 0 / 75%);
    word-break: break-word;
    white-space: pre-wrap;
  }
}

.dashboard-rows {
  display: flex;
  flex-direction: column;
  gap: 16px;
  flex: 1;
}

.dashboard-row {
  width: 100%;
}

.grid-col {
  display: flex;
}

.grid-col > .box {
  width: 100%;
  height: 100%;
}

.box {
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
  padding: 20px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0;

  &:hover {
    box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
  }
}

.box-todo-msg { padding: 0; }

.row-height-340 > .box { min-height: 340px; }
.row-height-300 > .box { min-height: 300px; }
.row-height-280 > .box { min-height: 280px; }

.workorder-layout-row {
  .box-workorder {
    padding: 16px 18px 18px;
  }
}

.box-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  flex-shrink: 0;
  border-bottom: 2px solid #F3F5FA;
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
.main-tabs {
  flex: 1;
  min-width: 0;

  :deep(.ant-tabs-nav) {
    margin: 0;
  }

  :deep(.ant-tabs-nav::before) {
    border-bottom: none;
  }

  :deep(.ant-tabs-tab) {
    padding: 6px 0 10px;
    color: #666;
  }

  :deep(.ant-tabs-tab + .ant-tabs-tab) {
    margin-left: 24px;
  }

  :deep(.ant-tabs-tab-active .main-tab-label) {
    color: var(--primary-color);
    font-weight: 600;
  }

  :deep(.ant-tabs-content-holder) {
    display: none;
  }
}
.main-tab-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.main-tab-count {
  font-size: 12px;
  color: #FF802B;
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
    color: var(--primary-color);
    font-weight: 600;
  }
  .segment-tabs:not(.small) &.active::after {
    content: '';
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 0;
    height: 2px;
    background: var(--primary-color);
    border-radius: 1px;
  }
  .segment-count {
    margin-left: 4px;
    font-size: 12px;
    color: inherit;
  }
}
.more-link {
  color: var(--primary-color);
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
    background: var(--primary-color);
    color: #fff;
  }
  :deep(.sub-tab-badge .ant-badge-count) {
    font-size: 11px;
    line-height: 16px;
    min-width: 16px;
    height: 16px;
    background: rgba(255,255,255,0.9);
    color: var(--primary-color);
  }
  &.active :deep(.sub-tab-badge .ant-badge-count) {
    background: rgba(255,255,255,0.95);
    color: var(--primary-color);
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
  font-size: 13px;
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
  cursor: pointer;
  &:last-child { border-bottom: none; }
}
.alarm-bar {
  width: 4px;
  height: 36px;
  border-radius: 2px;
  flex-shrink: 0;
  &.high { background: #ff4d4f; }
  &.medium { background: #ff7a45; }
  &.low { background: var(--primary-color); }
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

/* 快捷入口：固定三行三列，最多展示 9 个 */
.quick-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  grid-template-rows: repeat(3, 1fr);
  gap: 10px;
  min-height: 230px;
  align-content: stretch;
  margin-top: 8px;
}
.quick-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  padding: 2px;
  cursor: pointer;
  font-size: 14px;
  gap: 10px;
  transition: all 0.2s;
  &:hover {
    color: var(--primary-color);
    transform: translateY(-2px);
  }
  span {
    text-align: center;
    font-weight: 500;
    color: #1f1f1f;
    word-break: break-word;
  }
}
.quick-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  background: linear-gradient(180deg, #f8fbff 0%, #eef5ff 100%);
  box-shadow: 0 4px 12px rgba(24, 90, 188, 0.08);
  font-size: 40px;
  color: var(--primary-color);
}
.quick-icon-img {
  width: 54px;
  height: 54px;
  box-sizing: border-box;
  box-shadow: 1px 1px 4px 0px #cedcf7;
  border-radius: 14px;
}
.quick-icon-img--custom {
  padding: 15px;
}
.quick-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 112px;
  color: #999;
}

.quick-setting-modal {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr) 300px;
  gap: 12px;
}

.quick-setting-panel {
  height: 420px;
  min-height: 420px;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: #fff;
  overflow: hidden;

  &.selected {
    background: #fafafa;
  }
}

.quick-setting-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  color: #333;
}

.quick-setting-panel-tip {
  font-size: 12px;
  color: #999;
}

.quick-setting-list {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.quick-setting-app-item {
  width: 100%;
  display: flex;
  align-items: center;
  padding: 10px 8px;
  border-bottom: 1px solid #f5f5f5;
  cursor: pointer;
  background: transparent;
  border-left: 0;
  border-right: 0;
  border-top: 0;
  text-align: left;

  &.active {
    background: rgba(24, 144, 255, 0.08);
  }

  &:last-child {
    border-bottom: none;
  }
}

.quick-setting-item-content {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}

.quick-setting-item-icon {
  font-size: 20px;
  color: var(--primary-color);
  flex-shrink: 0;
}

.quick-setting-item-icon-img {
  width: 20px;
  height: 20px;
  object-fit: contain;
}

.quick-setting-item-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 2px;
}

.quick-setting-item-title {
  font-size: 14px;
  color: #333;
  line-height: 20px;
}

.quick-setting-item-desc {
  font-size: 12px;
  color: #999;
  line-height: 18px;
}

.selected-list {
  display: flex;
  flex-direction: column;
}

.quick-setting-selected-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid #f0f0f0;
  transition: background-color 0.2s, border-color 0.2s;

  &.dragging {
    opacity: 0.6;
  }

  &.drag-over {
    background: rgba(24, 144, 255, 0.08);
    border-radius: 6px;
  }

  &:last-child {
    border-bottom: none;
  }
}

.quick-setting-selected-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  flex: 1;
  min-width: 0;
  gap: 2px;
  text-align: left;
}

.quick-setting-selected-name {
  font-size: 14px;
  color: #333;
}

.quick-setting-selected-app {
  font-size: 12px;
  color: #999;
}

.quick-setting-selected-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.drag-handle {
  font-size: 16px;
  color: #999;
  cursor: grab;
  transition: color 0.2s;

  &:hover {
    color: var(--primary-color);
  }

  &:active {
    cursor: grabbing;
  }
}

.quick-setting-tree-node {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.quick-setting-tree-title {
  color: #333;
}

.quick-setting-empty {
  min-height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #999;
  font-size: 13px;
}

.quick-setting-tree-panel :deep(.ant-tree) {
  background: transparent;
}

.quick-setting-tree-panel :deep(.ant-tree-list-holder-inner) {
  gap: 2px;
}

/* 项目状态 */
.project-stats-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  flex: 1;
  margin-top: 8px;
}
.project-stat-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  background: #fafafa;
  border-radius: 6px;
}
.stat-icon { font-size: 40px; }
.stat-icon-img {
  width: 40px;
  height: 40px;
  object-fit: contain;
  flex-shrink: 0;
}
.stat-content { display: flex; flex-direction: column; gap: 2px; }
.stat-value { font-size: 16px; font-weight: 600; }
.stat-label { font-size: 12px; color: #666; }

/* 运维工单 */
.box-workorder {
  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container) {
    display: flex;
    flex: 1;
    min-height: 0;
    flex-direction: column;
  }
}

.workorder-stats {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(260px, 0.9fr) minmax(0, 1.45fr);
  align-items: stretch;
  gap: 14px;
  flex: 1;
  min-height: 0;
  margin-top: 14px;
}
.workorder-cards-four {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-template-rows: 1fr 1fr;
  gap: 10px;
  flex: 1;
  min-height: 0;
  .workorder-card { min-height: 118px; }
}
.workorder-card {
  display: flex;
  position: relative;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid rgba(224, 232, 244, 0.9);
  min-height: 0;
  overflow: hidden;
  &.blue { background: linear-gradient(180deg, #edf5ff 0%, #f7fbff 100%); }
  &.green { background: linear-gradient(180deg, #eefaf4 0%, #f7fffb 100%); }
  &.orange { background: linear-gradient(180deg, #fff1ee 0%, #fff8f6 100%); }
  &.pie-wrap {
    display: flex;
    justify-content: flex-start;
    gap: 16px;
    padding: 16px 18px;
    background: #fff;
    border: 1px solid #eef2f8;
    box-shadow: 0 8px 24px rgba(31, 76, 164, 0.05);
  }
}
.workorder-pie-panel-card {
  width: 100%;
  min-height: 0;
}
.workorder-type-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid #eef2f8;
  background: #fff;
  box-shadow: 0 8px 24px rgba(31, 76, 164, 0.05);
}
.card-watermark {
  position: absolute;
  right: 6px;
  bottom: 4px;
  width: 76px;
  height: 76px;
  opacity: 0.08;
  pointer-events: none;
}
.card-title {
  position: relative;
  z-index: 1;
  font-size: 15px;
  font-weight: 600;
  color: #5e6b82;
}
.card-main {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 12px;
}
.card-icon-img {
  width: 44px;
  height: 44px;
  object-fit: contain;
  flex-shrink: 0;
}
.card-content {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.card-value {
  font-size: 24px;
  line-height: 1;
  font-weight: 700;
  color: #1f2533;
}
.card-desc {
  font-size: 12px;
  line-height: 1.3;
  color: #8a96aa;
}
.card-trend {
  position: relative;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 13px;
  line-height: 1.3;
  color: #8a96aa;
}
.trend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.trend-value {
  font-weight: 600;
}
.trend-value.up { color: #ff6a57; }
.trend-value.down { color: #2ec7a6; }
.pie-title {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  font-size: 15px;
  font-weight: 700;
  color: #1f2533;
}
.pie-title-bar {
  width: 4px;
  height: 22px;
  border-radius: 999px;
  background: linear-gradient(180deg, #2a86ff 0%, #0d5bdd 100%);
}
.pie-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  width: 100%;
  min-height: 0;
  flex: 1;
}
.pie-chart {
  width: 80px;
  height: 80px;
  flex-shrink: 0;
}
.workorder-pie-chart {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 168px;
  height: 168px;
  padding: 6px;
}
.pie-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 106px;
  height: 106px;
  border-radius: 50%;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(42, 134, 255, 0.08);
}
.pie-total {
  font-size: 24px;
  line-height: 1;
  font-weight: 700;
  color: #1f2533;
}
.pie-total-label {
  margin-top: 8px;
  font-size: 12px;
  color: #8a96aa;
}
.pie-legend, .sim-pie-legend, .device-pie-legend {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
}
.workorder-pie-legend {
  flex: 1;
  gap: 10px;
  font-size: 13px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.workorder-pie-legend .legend-item {
  gap: 10px;
}
.legend-label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
}
.legend-name {
  min-width: 0;
  color: #5e6b82;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.legend-item .dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.workorder-pie-legend .dot {
  width: 10px;
  height: 10px;
}
.legend-value {
  min-width: 56px;
  text-align: right;
  font-size: 14px;
  line-height: 1;
  font-weight: 700;
}
.legend-percent {
  min-width: 44px;
  text-align: right;
  font-size: 13px;
  line-height: 1;
  font-weight: 600;
  color: #1f2533;
}
.workorder-type-panel .table-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin-top: 14px;
  border: 1px solid #eef2f8;
  border-radius: 12px;
}

.table-wrap { flex: 1; min-height: 0; overflow: auto; }

/* SIM 卡 */
.box-sim {
  padding: 16px 18px 18px;
}

.box-sim .box-head {
  flex-wrap: wrap;
  gap: 10px 16px;
  padding-bottom: 10px;
  border-bottom: 0;
}

.box-sim .box-head .box-title {
  flex-shrink: 0;
}

.box-sim .segment-tabs.small {
  gap: 0;
  margin-left: auto;
  flex-wrap: nowrap;
  display: inline-flex;
  align-items: stretch;
  border: 1px solid #d8e0eb;
  border-radius: 4px;
  background: #fff;
  box-shadow: 0 2px 8px rgba(31, 92, 179, 0.08);
}

.box-sim .segment-tabs.small .segment-tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 96px;
  height: 24px;
  padding: 0 24px;
  color: #7f8896;
  border: 0;
  border-right: 1px solid #e5ebf3;
  background: #fff;
  border-radius: 0;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.box-sim .segment-tabs.small .segment-tab.active {
  z-index: 1;
  color: #fff;
  background: var(--primary-color);
  font-weight: 600;
  border-right-color: transparent;
  box-shadow: inset 0 0 0 1px #206df8;
}

.box-sim .segment-tabs.small .segment-tab:first-child {
  border-top-left-radius: 4px;
  border-bottom-left-radius: 4px;
}

.box-sim .segment-tabs.small .segment-tab:last-child {
  border-top-right-radius: 4px;
  border-bottom-right-radius: 4px;
  border-right: 0;
}

.segment-tab-badge {
  position: absolute;
  top: -8px;
  right: 12px;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border: 2px solid #fff;
  border-radius: 999px;
  background: #ff4d4f;
  color: #fff;
  font-size: 12px;
  line-height: 18px;
  text-align: center;
}

.sim-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(240px, 1.05fr);
  gap: 12px;
  flex: 1;
  min-height: 0;
  margin-top: 6px;
}

.sim-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.sim-card-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.sim-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  min-height: 72px;
  padding: 12px 8px;
  border-radius: 12px;
  box-sizing: border-box;
}

.sim-card-alert {
  background: linear-gradient(180deg, #fff7f5 0%, #fffdf9 100%);
  border: 1px solid #ffe8e1;
}

.sim-card-summary {
  background: linear-gradient(180deg, #f5f9ff 0%, #fcfeff 100%);
  border: 1px solid #e3efff;
}

.sim-card-value {
  display: inline-flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  max-width: 100%;
  line-height: 1;
  font-weight: 700;
}

.sim-card-number {
  font-size: 20px;
  line-height: 1;
}

.sim-card-unit {
  font-size: 12px;
  line-height: 1.2;
  margin-bottom: 2px;
}

.sim-card-label {
  width: 100%;
  max-width: 100%;
  font-size: 14px;
  color: #5d6780;
  line-height: 1.2;
  text-align: center;
  overflow-wrap: break-word;
}
.sim-pie-panel {
  display: flex;
  min-width: 0;
  min-height: 0;
}
.sim-pie-wrap {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 1;
  min-height: 0;
}
.sim-pie-chart {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 104px;
  height: 104px;
  flex-shrink: 0;
}
.sim-pie {
  width: 104px;
  height: 104px;
  flex-shrink: 0;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.8);
}
.sim-pie-center {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(30, 94, 196, 0.08);
}
.sim-pie-total {
  font-size: 20px;
  line-height: 1;
  font-weight: 700;
  color: #1f2533;
}
.sim-pie-carrier {
  margin-top: 4px;
  font-size: 11px;
  color: #7f8aa0;
}
.sim-pie-legend {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 4px;
  width: 100%;
  min-width: 0;
}
.sim-pie-legend .legend-item {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) max-content max-content;
  align-items: center;
  width: 100%;
  column-gap: 6px;
  font-size: 12px;
}
.sim-pie-legend .legend-name {
  width: 100%;
}
.sim-pie-legend .legend-value {
  min-width: 0;
  color: #1f2533;
  text-align: right;
  font-size: 13px;
}
.sim-pie-legend .legend-percent {
  min-width: 0;
  text-align: right;
  font-size: 12px;
}

/* 设备状态 */
.box-device {
  padding: 16px 18px 18px;
}

.box-device .box-head {
  padding-bottom: 14px;
  border-bottom-color: #eef3fb;
}

.device-wrap {
  display: grid;
  grid-template-columns: minmax(220px, 0.95fr) minmax(0, 1.15fr);
  gap: 16px;
  flex: 1;
  min-height: 0;
  margin-top: 14px;
}
.device-overview {
  display: flex;
  min-width: 0;
  min-height: 0;
  padding: 12px 14px;
  border: 1px solid #eaf1fb;
  border-radius: 14px;
  background: linear-gradient(180deg, #fbfdff 0%, #f4f8ff 100%);
}
.device-pie-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
}
.device-pie-chart {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 116px;
  height: 116px;
  flex-shrink: 0;
}
.device-pie {
  width: 116px;
  height: 116px;
  flex-shrink: 0;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.8);
}
.device-pie-center {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 78px;
  height: 78px;
  border-radius: 50%;
  background: #fff;
  box-shadow: inset 0 0 0 1px rgba(30, 94, 196, 0.08);
}
.device-pie-total {
  font-size: 22px;
  line-height: 1;
  font-weight: 700;
  color: #1f2533;
}
.device-pie-title {
  margin-top: 6px;
  font-size: 12px;
  color: #7f8aa0;
}
.device-pie-legend {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  font-size: 12px;
}
.device-pie-legend .legend-item {
  display: grid;
  grid-template-columns: 10px minmax(0, 1fr) max-content max-content;
  align-items: center;
  width: 100%;
  column-gap: 8px;
}
.device-pie-legend .legend-name {
  min-width: 0;
  width: 100%;
}
.device-pie-legend .legend-value,
.device-pie-legend .legend-percent {
  min-width: 0;
  text-align: right;
}
.device-table-wrap {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border: 1px solid #eaf1fb;
  border-radius: 14px;
  background: #fff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);
}

:deep(.ant-table) { font-size: 13px; }
:deep(.device-table-wrap .ant-table) {
  height: 100%;
}
:deep(.device-table-wrap .ant-table-container) {
  border-inline-start: 0;
}
:deep(.ant-table-thead > tr > th) {
  padding: 10px 8px;
  background: #f7f9fc;
  color: #6f7a8c;
  font-weight: 600;
  border-bottom: 1px solid #edf2fa;
}
:deep(.ant-table-tbody > tr > td) {
  padding: 10px 8px;
  border-bottom-color: #f2f5fb;
}
:deep(.device-table-wrap .ant-table-tbody > tr:last-child > td) {
  border-bottom: none;
}

@media (max-width: 1200px) {
  .dashboard-rows {
    min-height: auto;
  }

  .row-height-340 > .box,
  .row-height-300 > .box,
  .row-height-280 > .box {
    min-height: auto;
  }

  .pie-content {
    flex-direction: column;
    align-items: flex-start;
  }

  .workorder-stats {
    grid-template-columns: 1fr;
  }

  .workorder-pie-legend {
    width: 100%;
  }

  .sim-layout,
  .device-wrap {
    grid-template-columns: 1fr;
  }

}

@media (max-width: 768px) {
  .sim-card-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .sim-pie-wrap,
  .device-pie-wrap {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
