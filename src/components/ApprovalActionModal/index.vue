<script setup lang="ts">
import type { UserItem } from '@chuyu/component'
import type { Component } from 'vue'
import type { NodeActionPerms } from './actionPerms'
import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  FileAddOutlined,
  RedoOutlined,
  StopOutlined,
  UserAddOutlined,
} from '@ant-design/icons-vue'
import { UserModal } from '@chuyu/component'
import { Form, FormItem, Input, message, Modal, Select, Tag } from 'ant-design-vue'
import { computed, ref, watch } from 'vue'
import {
  getFlowHisTasksByInstanceId,
  getFlowInstanceActiveTaskActors,
  getFlowInstanceExt,
} from '@/servers/flowInstance'
import {
  addActorFlowTask,
  completeFlowTask,
  delegateFlowTask,
  getFlowTaskById,
  getPreviousNodes,
  listFlowTasksByIds,
  rejectFlowTask,
  resolveFlowTask,
  transferFlowTask,
} from '@/servers/flowTask'
import useGlobalStore from '@/store/global'
import { findNodeByKey, parseNodeConfig, resolveNodeActionPerms } from './actionPerms'

export interface ApprovalHistoryNodeOption {
  label: string
  value: string
}

const props = defineProps<{
  open: boolean
  taskId?: string
  durationText?: string
  /** 当前/下一节点名称（指定审批人左侧只读展示） */
  nodeName?: string
  /**
   * @deprecated 驳回指定节点改走 GET /previous-nodes，保留 prop 仅为兼容旧调用方
   */
  historyNodes?: ApprovalHistoryNodeOption[]
  /** 详情页可直接传入当前节点操作权限（优先于任务 variable） */
  actionPerms?: NodeActionPerms | null
  /** 流程模型（variable 无权限时按 nodeKey 回退） */
  modelContent?: string | Record<string, unknown> | null
  /** 当前节点 key，配合 modelContent 回退解析 */
  nodeKey?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'success': []
}>()

type ApprovalOp = 'agree' | 'transfer' | 'reject' | 'countersign' | 'delegate' | 'refuse'
/** 与设计器 returnBack.rejectTarget 一致：previous / initiator / designated */
type RejectTarget = 'previous' | 'initiator' | 'designated'
type ResubmitMode = 'sequential' | 'back_to_reject'
/** 加签固定后加签 after */

/** 弹窗操作 → 设计器 actionPerms 字段 */
const OP_TO_ACTION_PERM: Record<ApprovalOp, string> = {
  agree: 'agree',
  transfer: 'transfer',
  reject: 'returnBack',
  countersign: 'addSign',
  delegate: 'delegate',
  refuse: 'reject',
}

/** 与设计器默认一致：同意意见非必填，其余必填 */
const DEFAULT_OPINION_REQUIRED: Record<ApprovalOp, boolean> = {
  agree: false,
  transfer: true,
  reject: true,
  countersign: true,
  delegate: true,
  refuse: true,
}

/**
 * 解析不到节点权限时的兜底：仅保留设计器锁定项（同意/拒绝）。
 * 可选操作（驳回/转办/加签/委派）默认隐藏，避免「未勾选仍出现」。
 */
const DEFAULT_OP_ENABLED: Record<ApprovalOp, boolean> = {
  agree: true,
  transfer: false,
  reject: false,
  countersign: false,
  delegate: false,
  refuse: true,
}

/** 设计器锁定：同意 / 拒绝始终可用 */
const LOCKED_ALWAYS_ON = new Set<ApprovalOp>(['agree', 'refuse'])

/** 设计器驳回位置文案（只读展示） */
const REJECT_TARGET_LABELS: Record<RejectTarget, string> = {
  previous: '驳回到上一节点',
  initiator: '驳回到发起人',
  designated: '驳回到指定节点',
}

/** 设计器流转方式文案（只读展示，与流程模板 returnBack.resubmitMode 对齐） */
const RESUBMIT_MODE_LABELS: Record<ResubmitMode, string> = {
  sequential: '按流程顺序审批',
  back_to_reject: '直达当前节点',
}

/** 引擎 TaskType.delegate：被委派人当前办理的任务 */
const TASK_TYPE_DELEGATE = 11

const globalStore = useGlobalStore()
const submitting = ref(false)
const operation = ref<ApprovalOp>('agree')
const comment = ref('')
const selectedUsers = ref<{ id: string, name: string }[]>([])
const userModalOpen = ref(false)
const userModalValue = ref<UserItem[]>([])
const rejectTarget = ref<RejectTarget>('initiator')
const resubmitMode = ref<ResubmitMode>('sequential')
const rejectNodeKey = ref<string | undefined>()
const previousNodeOptions = ref<{ label: string, value: string }[]>([])
const previousNodesLoading = ref(false)
/** 任务 variable 中的节点操作权限 */
const actionPerms = ref<Record<string, any> | null>(null)
/** 当前任务实例 ID / 开始节点 key（驳回目标解析用） */
const taskInstanceId = ref<string | undefined>()
const startNodeKey = ref<string | undefined>()
/** 当前节点全部活动审批人（转办/加签选人时置灰） */
const currentNodeActors = ref<UserItem[]>([])
/** 当前任务是否为被委派任务（taskType=11），仅展示处理意见并走 resolve */
const isDelegatedTask = ref(false)

const opOptions: { key: ApprovalOp, label: string, icon: Component }[] = [
  { key: 'agree', label: '同意', icon: CheckCircleOutlined },
  { key: 'transfer', label: '转办', icon: RedoOutlined },
  { key: 'reject', label: '驳回', icon: CloseCircleOutlined },
  { key: 'countersign', label: '加签', icon: FileAddOutlined },
  { key: 'delegate', label: '委派', icon: UserAddOutlined },
  { key: 'refuse', label: '拒绝', icon: StopOutlined },
]

/** 仅展示节点允许的操作（未勾选的不出现在按钮组） */
const visibleOpOptions = computed(() =>
  opOptions.filter(item => isOpEnabled(item.key)),
)

/** 同意：暂不展示指定审批人（后续再做） */
const showAgreeAssignee = computed(() => false)

/** 转办：转办对象（单选用户） */
const showTransferTarget = computed(() => operation.value === 'transfer')

/** 驳回：驳回位置 + 流转方式 */
const showRejectConfig = computed(() => operation.value === 'reject')

/** 设计器配置为「驳回到指定节点」时，才展示节点选择 */
const showRejectNodeSelect = computed(
  () => showRejectConfig.value && rejectTarget.value === 'designated',
)

/** 驳回位置只读文案（来自节点 actionPerms.returnBack.rejectTarget） */
const rejectTargetLabel = computed(
  () => REJECT_TARGET_LABELS[rejectTarget.value] || REJECT_TARGET_LABELS.initiator,
)

/** 流转方式只读文案（来自节点 actionPerms.returnBack.resubmitMode） */
const resubmitModeLabel = computed(
  () => RESUBMIT_MODE_LABELS[resubmitMode.value] || RESUBMIT_MODE_LABELS.sequential,
)

/** 加签：加签对象（固定后加签） */
const showCountersignConfig = computed(() => operation.value === 'countersign')

/** 委派：委派对象（单选用户） */
const showDelegateTarget = computed(() => operation.value === 'delegate')

/** 当前操作是否要求填写审批意见（读节点 actionPerms.opinionRequired） */
const commentRequired = computed(() => {
  if (isDelegatedTask.value)
    return true
  const op = operation.value
  const permKey = OP_TO_ACTION_PERM[op]
  const perm = actionPerms.value?.[permKey]
  if (perm && typeof perm === 'object' && 'opinionRequired' in perm)
    return Boolean(perm.opinionRequired)
  return DEFAULT_OPINION_REQUIRED[op]
})

const commentLabel = computed(() => (isDelegatedTask.value ? '处理意见' : '审批意见'))

function resolveSelfUserId(): string {
  const info = globalStore.userInfo as Record<string, any> | null
  return String(info?.id || info?.userId || '').trim()
}

function resolveSelfUserItem(): UserItem | null {
  const id = resolveSelfUserId()
  if (!id)
    return null
  const info = globalStore.userInfo as Record<string, any> | null
  const realName = String(info?.realName || info?.nickname || info?.username || id).trim() || id
  return { id, realName } as UserItem
}

function isOpEnabled(op: ApprovalOp) {
  if (LOCKED_ALWAYS_ON.has(op))
    return true
  const permKey = OP_TO_ACTION_PERM[op]
  if (!actionPerms.value)
    return DEFAULT_OP_ENABLED[op]
  const perm = actionPerms.value[permKey]
  if (perm && typeof perm === 'object' && 'enabled' in perm)
    return Boolean(perm.enabled)
  return false
}

function ensureOperationEnabled() {
  if (isOpEnabled(operation.value)) {
    return
  }
  const first = visibleOpOptions.value[0] || opOptions.find(item => isOpEnabled(item.key))
  if (first) {
    operation.value = first.key
  }
}

function selectOperation(op: ApprovalOp) {
  if (!isOpEnabled(op)) {
    message.warning('没有权限')
    return
  }
  operation.value = op
}

const displayNodeName = computed(() => String(props.nodeName || '').trim() || '当前节点')

/** 转办/委派单选；加签可多选 */
const userSelectMultiple = computed(() => operation.value === 'countersign')

/** 转办/加签/委派：禁选当前节点审批人；加签/委派额外禁选自己 */
const userModalDisabledValue = computed(() => {
  if (operation.value === 'transfer')
    return currentNodeActors.value
  if (operation.value === 'countersign' || operation.value === 'delegate') {
    const blocked = [...currentNodeActors.value]
    const self = resolveSelfUserItem()
    if (self && !blocked.some(item => matchUserById(item, self)))
      blocked.push(self)
    return blocked
  }
  return []
})

const userModalTreeParams = computed(() => {
  return globalStore.userInfo?.orgId
    ? { parentId: globalStore.userInfo.orgId }
    : {}
})

/** 仅按用户 id 锁定（disabledValue 常无 orgId，默认 orgScope 匹配会失效） */
function matchUserById(left: UserItem, right: UserItem) {
  const a = String(left?.id || '').trim()
  const b = String(right?.id || '').trim()
  return !!a && a === b
}

function mapActorToUserItem(raw: Record<string, any>): UserItem | null {
  const id = String(raw.actorId ?? raw.actor_id ?? raw.id ?? '').trim()
  if (!id)
    return null
  const realName = String(raw.actorName ?? raw.actor_name ?? raw.realName ?? id).trim() || id
  return { id, realName } as UserItem
}

/** 模型 nodeAssigneeList：仅用户型参与者（角色/部门 id 无法与选人 id 对齐） */
function mapAssigneeToUserItem(raw: Record<string, any>): UserItem | null {
  const actorType = Number(raw.actorType ?? raw.actor_type ?? 0)
  if (Number.isFinite(actorType) && actorType !== 0)
    return null
  const id = String(raw.id ?? raw.actorId ?? raw.actor_id ?? '').trim()
  if (!id)
    return null
  const realName = String(raw.name ?? raw.actorName ?? raw.actor_name ?? raw.realName ?? id).trim() || id
  return { id, realName } as UserItem
}

/**
 * 加签/转办禁选人：当前活动办理人 + 任务参与者
 * + 串行会签节点模型顺序链（nodeAssigneeList，含未轮到的后续审批人）
 * + 同节点历史已办参与者
 */
async function loadCurrentNodeActors(task?: Record<string, any> | null) {
  currentNodeActors.value = []
  const instanceId = task?.instanceId != null
    ? String(task.instanceId)
    : (taskInstanceId.value || '')
  const taskKey = String(task?.taskKey || props.nodeKey || '').trim()
  const seen = new Set<string>()
  const list: UserItem[] = []

  const push = (item: UserItem | null) => {
    if (!item?.id || seen.has(item.id))
      return
    seen.add(item.id)
    list.push(item)
  }

  if (instanceId) {
    try {
      const actors = await getFlowInstanceActiveTaskActors(instanceId)
      for (const row of actors || [])
        push(mapActorToUserItem(row))
    }
    catch {
      // ignore，继续用其它来源补全
    }
  }

  if (task) {
    const actors = Array.isArray(task.taskActors) ? task.taskActors : []
    for (const row of actors)
      push(mapActorToUserItem(row))
  }

  // 串行会签：后续审批人只在实例模型顺序链上，活动任务参与者接口拿不到
  if (taskKey) {
    try {
      let modelRoot = parseNodeConfig(props.modelContent)
      if (instanceId) {
        const ext = await getFlowInstanceExt(instanceId)
        const fromExt = parseNodeConfig(ext?.modelContent)
        if (fromExt && Object.keys(fromExt).length)
          modelRoot = fromExt
      }
      const node = findNodeByKey(modelRoot, taskKey)
      const assignees = Array.isArray(node?.nodeAssigneeList) ? node.nodeAssigneeList : []
      for (const row of assignees)
        push(mapAssigneeToUserItem(row))
    }
    catch {
      // ignore
    }
  }

  if (instanceId && taskKey) {
    try {
      const hist = await getFlowHisTasksByInstanceId(instanceId)
      for (const histTask of hist || []) {
        if (String(histTask?.taskKey || '').trim() !== taskKey)
          continue
        const actors = Array.isArray(histTask.taskActors) ? histTask.taskActors : []
        for (const row of actors)
          push(mapActorToUserItem(row))
      }
    }
    catch {
      // ignore
    }
  }

  currentNodeActors.value = list
}

/** 将设计器 returnBack 配置落到弹窗（驳回位置、流转方式均只读） */
function applyRejectConfigFromPerms() {
  const rb = actionPerms.value?.returnBack
  const rawTarget = String(rb?.rejectTarget || '').trim()
  if (rawTarget === 'previous' || rawTarget === 'initiator' || rawTarget === 'designated')
    rejectTarget.value = rawTarget
  else if (rawTarget === 'history')
    rejectTarget.value = 'designated'
  else
    rejectTarget.value = 'initiator'

  // 设计器存 sequential / direct；弹窗内部用 sequential / back_to_reject
  const rawMode = String(rb?.resubmitMode || '').trim()
  if (rawMode === 'direct' || rawMode === 'back_to_reject')
    resubmitMode.value = 'back_to_reject'
  else
    resubmitMode.value = 'sequential'

  rejectNodeKey.value = undefined
}

function resetRejectConfig() {
  applyRejectConfigFromPerms()
  previousNodeOptions.value = []
}

function formatPreviousNodeLabel(row: {
  nodeKey?: string
  nodeName?: string
  actorNames?: string[]
}) {
  const name = String(row.nodeName || row.nodeKey || '').trim() || '未命名节点'
  const actors = (row.actorNames || []).map(s => String(s || '').trim()).filter(Boolean)
  return actors.length ? `${name}（${actors.join('、')}）` : name
}

async function loadPreviousNodes() {
  previousNodeOptions.value = []
  rejectNodeKey.value = undefined
  if (!showRejectNodeSelect.value)
    return
  const taskId = String(props.taskId || '').trim()
  if (!taskId)
    return
  previousNodesLoading.value = true
  try {
    const list = await getPreviousNodes(taskId)
    previousNodeOptions.value = list
      .map((row) => {
        const value = String(row.nodeKey || '').trim()
        if (!value)
          return null
        return { label: formatPreviousNodeLabel(row), value }
      })
      .filter((item): item is { label: string, value: string } => !!item)
  }
  catch {
    previousNodeOptions.value = []
  }
  finally {
    previousNodesLoading.value = false
  }
}

async function loadDelegatedTaskFlag() {
  isDelegatedTask.value = false
  const taskId = String(props.taskId || '').trim()
  if (!taskId)
    return
  try {
    const rows = await listFlowTasksByIds([taskId])
    const hit = rows.find(row => String(row?.id ?? '').trim() === taskId) || rows[0]
    isDelegatedTask.value = Number(hit?.taskType) === TASK_TYPE_DELEGATE
  }
  catch {
    isDelegatedTask.value = false
  }
}

async function loadNodeActionPerms() {
  actionPerms.value = null
  taskInstanceId.value = undefined
  startNodeKey.value = undefined
  currentNodeActors.value = []
  const taskId = String(props.taskId || '').trim()
  try {
    let task: Record<string, any> | null = null
    if (taskId) {
      const [taskRes] = await Promise.all([
        getFlowTaskById(taskId),
        loadDelegatedTaskFlag(),
      ])
      task = taskRes
      taskInstanceId.value = task?.instanceId != null ? String(task.instanceId) : undefined
    }
    else {
      isDelegatedTask.value = false
    }
    actionPerms.value = await resolveNodeActionPerms({
      taskId: taskId || undefined,
      task,
      actionPerms: props.actionPerms,
      modelContent: props.modelContent,
      nodeKey: props.nodeKey,
    })
    await loadCurrentNodeActors(task)
  }
  catch {
    actionPerms.value = null
    isDelegatedTask.value = false
  }
  applyRejectConfigFromPerms()
  ensureOperationEnabled()
  if (operation.value === 'reject' && rejectTarget.value === 'designated')
    void loadPreviousNodes()
}

/** 打开弹窗或任务上下文变化时只加载一次（避免 open + taskId 同帧双触发） */
watch(
  () => [props.open, props.taskId, props.actionPerms, props.modelContent, props.nodeKey] as const,
  (curr, prev) => {
    const open = curr[0]
    if (!open)
      return
    const prevOpen = prev?.[0]
    const taskChanged = curr[1] !== prev?.[1]
    if (!prevOpen || taskChanged) {
      operation.value = 'agree'
      comment.value = ''
      selectedUsers.value = []
      userModalValue.value = []
      resetRejectConfig()
    }
    void loadNodeActionPerms()
  },
)

watch(operation, (op) => {
  comment.value = ''
  selectedUsers.value = []
  userModalValue.value = []
  resetRejectConfig()
  if (op === 'reject' && rejectTarget.value === 'designated')
    void loadPreviousNodes()
})

watch(rejectTarget, (val) => {
  if (val !== 'designated') {
    rejectNodeKey.value = undefined
    previousNodeOptions.value = []
  }
})

function isBizFailStatus(status: unknown) {
  if (status === undefined || status === null || status === '')
    return false
  const n = Number(status)
  if (Number.isFinite(n) && n !== 0 && n !== 200)
    return true
  if (typeof status === 'string' && status !== '0' && status !== '200' && status.toLowerCase() !== 'ok')
    return true
  return false
}

/**
 * 网关/壳层可能把引擎错误包成 { status:0, data:{ status:400, msg } }，
 * 需同时识别外层与 data 内层业务失败。
 */
function isApiError(res: any) {
  if (res == null || res === false)
    return true
  if (typeof res !== 'object')
    return false
  if (res.success === false || res.data === false)
    return true
  if (isBizFailStatus(res.status ?? res.code))
    return true
  const inner = res.data
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
    if (inner.success === false)
      return true
    if (isBizFailStatus(inner.status ?? inner.code))
      return true
  }
  return false
}

function resolveApiErrorMsg(res: any, fallback = '提交失败') {
  const inner = res?.data
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
    const innerMsg = inner.msg || inner.message || inner.error
    if (innerMsg)
      return String(innerMsg)
  }
  return res?.msg || res?.message || res?.error || fallback
}

function resetForm() {
  operation.value = 'agree'
  comment.value = ''
  selectedUsers.value = []
  userModalValue.value = []
  isDelegatedTask.value = false
  resetRejectConfig()
}

function handleCancel() {
  emit('update:open', false)
  resetForm()
}

function openUserSelect() {
  userModalValue.value = selectedUsers.value.map(item => ({
    id: item.id,
    realName: item.name,
  }) as UserItem)
  userModalOpen.value = true
}

function handleUserModalOk(value: UserItem[] | UserItem | null) {
  const list = !value ? [] : Array.isArray(value) ? value : [value]
  const blocked = new Set<string>()
  if (operation.value === 'transfer' || operation.value === 'countersign' || operation.value === 'delegate') {
    for (const item of currentNodeActors.value) {
      const id = String(item.id || '').trim()
      if (id)
        blocked.add(id)
    }
  }
  if (operation.value === 'countersign' || operation.value === 'delegate') {
    const selfId = resolveSelfUserId()
    if (selfId)
      blocked.add(selfId)
  }
  let next = list
    .map(item => ({
      id: String(item.id || ''),
      name: String(item.realName || item.account || ''),
    }))
    .filter(item => item.id && !blocked.has(item.id))
  // 转办 / 委派只保留一人
  if ((operation.value === 'transfer' || operation.value === 'delegate') && next.length > 1)
    next = [next[next.length - 1]!]
  selectedUsers.value = next
  userModalOpen.value = false
}

function removeUser(id: string) {
  selectedUsers.value = selectedUsers.value.filter(item => item.id !== id)
}

/**
 * 驳回目标 → 引擎 nodeKey：
 * 上一步不传（由节点驳回策略兜底回上一节点）、发起人取实例模型开始节点 key、指定节点取所选节点 key
 */
async function resolveRejectNodeKey(): Promise<string | undefined> {
  if (rejectTarget.value === 'designated')
    return rejectNodeKey.value
  if (rejectTarget.value === 'initiator')
    return await loadStartNodeKey()
  return undefined
}

/** 解析实例流程模型开始节点 key（驳回到发起人） */
async function loadStartNodeKey(): Promise<string | undefined> {
  if (startNodeKey.value)
    return startNodeKey.value
  if (!taskInstanceId.value) {
    const task = await getFlowTaskById(String(props.taskId || '').trim())
    if (task?.instanceId != null)
      taskInstanceId.value = String(task.instanceId)
  }
  if (!taskInstanceId.value)
    return undefined
  try {
    const ext = await getFlowInstanceExt(taskInstanceId.value)
    const model = typeof ext?.modelContent === 'string'
      ? JSON.parse(ext.modelContent)
      : ext?.modelContent
    const key = String(model?.nodeConfig?.nodeKey || '').trim()
    startNodeKey.value = key || undefined
  }
  catch {
    startNodeKey.value = undefined
  }
  return startNodeKey.value
}

/** 审批意见 + 指定审批人 / 驳回参数写入任务参数 Map */
function buildArgs(): Record<string, any> {
  const args: Record<string, any> = {
    opinion: comment.value.trim(),
  }
  if (selectedUsers.value.length && operation.value !== 'transfer' && operation.value !== 'delegate') {
    args.nodeAssigneeList = selectedUsers.value.map(u => ({
      id: u.id,
      name: u.name,
    }))
  }
  if (operation.value === 'reject') {
    args.rejectTarget = rejectTarget.value
    args.resubmitMode = resubmitMode.value
    if (rejectTarget.value === 'designated' && rejectNodeKey.value)
      args.targetNodeKey = rejectNodeKey.value
  }
  return args
}

async function handleOk() {
  if (!props.taskId) {
    message.warning('缺少任务 ID')
    return
  }

  // 被委派任务：仅填写处理意见，调用 resolve 归还委托人
  if (isDelegatedTask.value) {
    if (!comment.value.trim()) {
      message.warning('请填写处理意见')
      return
    }
    submitting.value = true
    try {
      const res = await resolveFlowTask(props.taskId, {
        opinion: comment.value.trim(),
      })
      if (isApiError(res)) {
        message.error(resolveApiErrorMsg(res))
        return
      }
      message.success('提交成功')
      emit('success')
      handleCancel()
    }
    catch (e: any) {
      message.error(resolveApiErrorMsg(e, e?.message || '提交失败'))
    }
    finally {
      submitting.value = false
    }
    return
  }

  if (!operation.value) {
    message.warning('请选择操作')
    return
  }
  if (!isOpEnabled(operation.value)) {
    message.warning('没有权限')
    return
  }
  if (commentRequired.value && !comment.value.trim()) {
    message.warning('请填写审批意见')
    return
  }
  if (operation.value === 'transfer' && !selectedUsers.value.length) {
    message.warning('请选择转办对象')
    return
  }
  if (operation.value === 'delegate' && !selectedUsers.value.length) {
    message.warning('请选择委派对象')
    return
  }
  if (operation.value === 'countersign') {
    if (!selectedUsers.value.length) {
      message.warning('请选择加签对象')
      return
    }
    const selfId = resolveSelfUserId()
    if (selfId && selectedUsers.value.some(u => u.id === selfId)) {
      message.warning('加签对象不能选择自己')
      return
    }
    const nodeActorIds = new Set(
      currentNodeActors.value.map(item => String(item.id || '').trim()).filter(Boolean),
    )
    if (selectedUsers.value.some(u => nodeActorIds.has(u.id))) {
      message.warning('加签对象不能选择当前节点已有审批人')
      return
    }
  }
  if (operation.value === 'reject') {
    if (!rejectTarget.value) {
      message.warning('驳回位置未配置')
      return
    }
    if (!resubmitMode.value) {
      message.warning('请选择流转方式')
      return
    }
    if (rejectTarget.value === 'designated' && !rejectNodeKey.value) {
      message.warning('请选择驳回节点位置')
      return
    }
  }

  submitting.value = true
  try {
    const args = buildArgs()
    let res: any

    if (operation.value === 'agree') {
      res = await completeFlowTask(props.taskId, args)
    }
    else if (operation.value === 'transfer') {
      const first = selectedUsers.value[0]
      if (!first) {
        message.warning('请选择转办对象')
        return
      }
      res = await transferFlowTask(props.taskId, first.id, first.name, args)
    }
    else if (operation.value === 'delegate') {
      const first = selectedUsers.value[0]
      if (!first) {
        message.warning('请选择委派对象')
        return
      }
      const blockedIds = new Set(
        currentNodeActors.value.map(item => String(item.id || '').trim()).filter(Boolean),
      )
      const selfId = resolveSelfUserId()
      if (selfId)
        blockedIds.add(selfId)
      if (blockedIds.has(first.id)) {
        message.warning('委派对象不能选择当前节点处理人')
        return
      }
      res = await delegateFlowTask(props.taskId, first.id, first.name, args)
    }
    else if (operation.value === 'reject') {
      res = await rejectFlowTask(props.taskId, args, { nodeKey: await resolveRejectNodeKey() })
    }
    else if (operation.value === 'refuse') {
      // 拒绝：与任务中心一致，PUT /task/{id}/reject?termination=true
      res = await rejectFlowTask(props.taskId, args, { termination: true })
    }
    else if (operation.value === 'countersign') {
      // 任务级加签并办结：completeCurrentTask=true 让后端加签成功后执行同意主链路，
      // 审批意见经 args → argsJson 透传（此前后端不接收，意见会丢失）
      res = await addActorFlowTask(
        props.taskId,
        selectedUsers.value.map(u => ({
          actorId: u.id,
          actorName: u.name,
          actorType: 0,
        })),
        {
          completeCurrentTask: true,
          args: {
            opinion: comment.value.trim(),
            addSignTargets: selectedUsers.value.map(u => ({
              actorId: u.id,
              actorName: u.name,
            })),
          },
        },
      )
    }
    else {
      message.warning('暂不支持该操作')
      return
    }

    if (isApiError(res)) {
      message.error(resolveApiErrorMsg(res))
      return
    }
    message.success('提交成功')
    emit('success')
    handleCancel()
  }
  catch (e: any) {
    message.error(resolveApiErrorMsg(e, e?.message || '提交失败'))
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <Modal
    :open="open"
    title="流程审批"
    :confirm-loading="submitting"
    ok-text="确定"
    cancel-text="取消"
    width="640px"
    destroy-on-close
    wrap-class-name="approval-action-modal-wrap"
    @ok="handleOk"
    @cancel="handleCancel"
  >
    <div class="approval-body">
      <div v-if="durationText" class="approval-banner">
        {{ durationText }}
      </div>

      <Form
        layout="horizontal"
        :label-col="{ flex: '110px' }"
        :wrapper-col="{ flex: '1' }"
        class="approval-form"
        :colon="true"
      >
        <FormItem v-if="!isDelegatedTask" required>
          <template #label>
            操作
          </template>
          <div class="op-grid">
            <span
              v-for="item in visibleOpOptions"
              :key="item.key"
              class="op-btn-wrap"
            >
              <button
                type="button"
                class="op-btn"
                :class="{ 'is-selected': operation === item.key }"
                @click="selectOperation(item.key)"
              >
                <component :is="item.icon" class="op-btn__icon" />
                <span>{{ item.label }}</span>
              </button>
            </span>
          </div>
        </FormItem>

        <FormItem v-if="!isDelegatedTask && showAgreeAssignee">
          <template #label>
            指定审批人
          </template>
          <div class="assignee-row">
            <Input
              class="assignee-node"
              :value="displayNodeName"
              readonly
              :title="displayNodeName"
            />
            <div class="assignee-picker" @click="openUserSelect">
              <div v-if="selectedUsers.length" class="assignee-picker__tags">
                <Tag
                  v-for="user in selectedUsers"
                  :key="user.id"
                  closable
                  @click.stop
                  @close="removeUser(user.id)"
                >
                  {{ user.name }}
                </Tag>
              </div>
              <span v-else class="assignee-picker__placeholder">请选择</span>
            </div>
          </div>
        </FormItem>

        <FormItem v-if="!isDelegatedTask && showTransferTarget" required>
          <template #label>
            转办对象
          </template>
          <div class="assignee-picker assignee-picker--full" @click="openUserSelect">
            <div v-if="selectedUsers.length" class="assignee-picker__tags">
              <Tag
                v-for="user in selectedUsers"
                :key="user.id"
                closable
                @click.stop
                @close="removeUser(user.id)"
              >
                {{ user.name }}
              </Tag>
            </div>
            <span v-else class="assignee-picker__placeholder">请选择</span>
          </div>
        </FormItem>

        <FormItem v-if="!isDelegatedTask && showRejectConfig" required>
          <template #label>
            驳回位置
          </template>
          <Input
            :value="rejectTargetLabel"
            readonly
            disabled
            style="width: 100%"
          />
        </FormItem>
        <FormItem v-if="!isDelegatedTask && showRejectNodeSelect" required>
          <template #label>
            驳回节点位置
          </template>
          <Select
            v-model:value="rejectNodeKey"
            :options="previousNodeOptions"
            :loading="previousNodesLoading"
            placeholder="请选择驳回节点位置"
            allow-clear
            show-search
            option-filter-prop="label"
            style="width: 100%"
          />
        </FormItem>
        <FormItem v-if="!isDelegatedTask && showRejectConfig" required>
          <template #label>
            流转方式
          </template>
          <Input
            :value="resubmitModeLabel"
            readonly
            disabled
            style="width: 100%"
          />
        </FormItem>

        <!-- 加签：固定后加签，仅选加签对象 -->
        <div v-if="!isDelegatedTask && showCountersignConfig" class="countersign-hint">
          加签后，流程会执行同意并加签
        </div>
        <FormItem v-if="!isDelegatedTask && showCountersignConfig" required>
          <template #label>
            加签对象
          </template>
          <div class="assignee-picker assignee-picker--full" @click="openUserSelect">
            <div v-if="selectedUsers.length" class="assignee-picker__tags">
              <Tag
                v-for="user in selectedUsers"
                :key="user.id"
                closable
                @click.stop
                @close="removeUser(user.id)"
              >
                {{ user.name }}
              </Tag>
            </div>
            <span v-else class="assignee-picker__placeholder">请选择</span>
          </div>
        </FormItem>

        <FormItem v-if="!isDelegatedTask && showDelegateTarget" required>
          <template #label>
            委派对象
          </template>
          <div class="assignee-picker assignee-picker--full" @click="openUserSelect">
            <div v-if="selectedUsers.length" class="assignee-picker__tags">
              <Tag
                v-for="user in selectedUsers"
                :key="user.id"
                closable
                @click.stop
                @close="removeUser(user.id)"
              >
                {{ user.name }}
              </Tag>
            </div>
            <span v-else class="assignee-picker__placeholder">请选择</span>
          </div>
        </FormItem>

        <FormItem :required="commentRequired">
          <template #label>
            {{ commentLabel }}
          </template>
          <div class="comment-field">
            <Input.TextArea
              v-model:value="comment"
              :rows="4"
              :maxlength="200"
              show-count
              placeholder="请输入"
            />
          </div>
        </FormItem>
      </Form>
    </div>
  </Modal>

  <UserModal
    v-if="userModalOpen"
    v-model:open="userModalOpen"
    v-model:value="userModalValue"
    :multiple="userSelectMultiple"
    :disabled-value="userModalDisabledValue"
    :is-same-user="matchUserById"
    :tree-params="userModalTreeParams"
    @ok="handleUserModalOk"
  />
</template>

<style scoped lang="less">
.approval-body {
  padding-bottom: 8px;
}

.approval-banner {
  padding: 10px 14px;
  margin-bottom: 16px;
  font-size: 13px;
  color: var(--primary-color, #1f4c9c);
  background: rgb(31 76 156 / 6%);
  border-left: 3px solid var(--primary-color, #1f4c9c);
  border-radius: 0 4px 4px 0;
}

.approval-form {
  :deep(.ant-form-item) {
    margin-bottom: 16px;
  }

  :deep(.ant-form-item-label) {
    width: 110px;
    text-align: right;

    > label {
      height: auto;
      white-space: normal;
    }
  }
}

.op-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  width: 100%;
}

.op-btn-wrap {
  display: block;
  width: 100%;
}

.op-btn {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 32px;
  font-size: 14px;
  color: rgb(0 0 0 / 88%);
  cursor: pointer;
  background: #fff;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  transition: all 0.2s;

  &__icon {
    font-size: 14px;
  }

  &:hover:not(:disabled):not(.is-selected) {
    color: var(--primary-color, #1f4c9c);
    border-color: var(--primary-color, #1f4c9c);
  }

  &.is-selected {
    color: #fff;
    background: var(--primary-color, #1f4c9c);
    border-color: var(--primary-color, #1f4c9c);

    &:hover:not(:disabled) {
      color: #fff;
      background: #3d68a8;
      border-color: #3d68a8;
    }
  }

  &.is-disabled,
  &:disabled {
    color: rgb(0 0 0 / 25%);
    cursor: not-allowed;
    background: #f5f5f5;
    border-color: #d9d9d9;
  }
}

.assignee-row {
  display: flex;
  gap: 8px;
  width: 100%;
  min-width: 0;
}

.assignee-node {
  flex: 0 0 42%;
  max-width: 200px;
  color: rgb(0 0 0 / 65%);
  cursor: default;
  background: #f5f5f5;
}

.assignee-picker {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  min-height: 32px;
  padding: 2px 11px;
  cursor: pointer;
  background: #fff;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  transition: border-color 0.2s;

  &:hover {
    border-color: var(--primary-color, #1f4c9c);
  }

  &--full {
    flex: none;
    width: 100%;
  }
}

.assignee-picker__placeholder {
  color: rgb(0 0 0 / 25%);
}

.assignee-picker__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  align-items: center;
}

.countersign-hint {
  /* 与表单 label-col 110px 对齐，使文案左缘与下拉框左缘一致 */
  margin: 0 0 8px 110px;
  font-size: 12px;
  line-height: 1.5;
  color: rgb(0 0 0 / 45%);
}

.comment-field {
  width: 100%;

  :deep(.ant-input-textarea-show-count::after) {
    position: relative;
    bottom: 0;
    margin-top: 4px;
  }
}
</style>

<style lang="less">
.approval-action-modal-wrap {
  .ant-modal-body {
    padding-bottom: 8px;
  }

  .ant-modal-footer {
    padding-top: 16px;
  }
}
</style>
