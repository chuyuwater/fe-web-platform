<script setup lang="ts">
import type { TableColumnsType, TablePaginationConfig } from 'ant-design-vue'
import type { MsgDetailItem, MsgItem } from '@/servers/message'
import { CloseOutlined, LeftOutlined, SearchOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, DatePicker, Input, message, Select, Space, Table } from 'ant-design-vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FilterBar, { FilterItem } from '@/components/FilterBar/index.vue'
import { useTableAreaScroll } from '@/composables/useTableAreaScroll'
import {
  getMessageDetail,
  getMessageList,
  getMsgSourceApps,
  markAllMessagesAsRead,
  markMessageAsRead,
  resolveMessageRelateLink,
} from '@/servers/message'
import { appendRelateLinkQuery } from '@/utils/relateLink'
import { getToken } from '@/utils/storage'

const router = useRouter()
const route = useRoute()

/** 路由携带 msgType=1 时为告警列表，文案中「消息」统一为「告警」 */
const routeMsgType = computed(() => {
  const q = route.query.msgType
  if (q === undefined || q === null || q === '')
    return undefined
  const n = Number(Array.isArray(q) ? q[0] : q)
  return Number.isFinite(n) ? n : undefined
})
const isAlertMode = computed(() => routeMsgType.value === 1)

/** 【只看未读】默认勾选；只展示普通消息(msgType=0) */
const onlyUnread = ref(true)
const onlyNormalMsg = ref(true)

const searchForm = reactive({
  keyword: '',
  srcApp: undefined as string | undefined,
  sendTimeRange: undefined as [string, string] | undefined,
})
const sourceAppOptions = ref<{ label: string, value: string }[]>([])

const dataSource = ref<MsgItem[]>([])
const loading = ref(false)
const pagination = ref({
  current: 1,
  pageSize: 10,
  total: 0,
})

const selectedId = ref<string | null>(null)
const detail = ref<MsgDetailItem | null>(null)
const detailLoading = ref(false)
const markReadLoading = ref(false)
const listScroll = useTableAreaScroll({ scrollX: 760 })

async function fetchSourceApps() {
  try {
    const list = await getMsgSourceApps()
    sourceAppOptions.value = list.map(item => ({
      label: item.srcAppName || item.srcApp || '-',
      value: item.srcApp,
    }))
  }
  catch {
    sourceAppOptions.value = []
  }
}

async function fetchList() {
  loading.value = true
  try {
    const params: any = {
      page: pagination.value.current,
      size: pagination.value.pageSize,
      keyword: searchForm.keyword?.trim() || undefined,
      viewStatus: onlyUnread.value ? 0 : undefined,
      msgType: routeMsgType.value !== undefined
        ? routeMsgType.value
        : (onlyNormalMsg.value ? 0 : undefined),
      srcApp: searchForm.srcApp,
    }
    if (searchForm.sendTimeRange?.length === 2) {
      params.sendTimeStart = searchForm.sendTimeRange[0]
      params.sendTimeEnd = searchForm.sendTimeRange[1]
    }
    const res = await getMessageList(params)
    dataSource.value = res.list ?? []
    pagination.value.total = res.total ?? 0
    listScroll.recalcTableScrollAfterUpdate()
  }
  catch {
    dataSource.value = []
    message.error(isAlertMode.value ? '获取告警列表失败' : '获取消息列表失败')
  }
  finally {
    loading.value = false
  }
}

function handleSearch() {
  pagination.value.current = 1
  fetchList()
}

function handleReset() {
  searchForm.keyword = ''
  searchForm.srcApp = undefined
  searchForm.sendTimeRange = undefined
  onlyUnread.value = true
  onlyNormalMsg.value = true
  pagination.value.current = 1
  fetchList()
}

async function handleMarkAllRead() {
  markReadLoading.value = true
  try {
    await markAllMessagesAsRead()
    message.success('已全部标记为已读')
    fetchList()
    selectedId.value = null
    detail.value = null
  }
  catch {
    message.error('操作失败')
  }
  finally {
    markReadLoading.value = false
  }
}

async function loadDetail(id: string) {
  selectedId.value = id
  detailLoading.value = true
  detail.value = null
  try {
    const data = await getMessageDetail(id)
    detail.value = data ?? null
    await markMessageAsRead([id])
    fetchList()
  }
  catch {
    message.error('获取详情失败')
  }
  finally {
    detailLoading.value = false
  }
}

function closeDetail() {
  selectedId.value = null
  detail.value = null
}

/** 有 relateLink 则外开业务页（对齐待办）；否则右侧详情面板 */
async function openRelateLink(relateLink: string | undefined, msgId: string | undefined) {
  const raw = String(relateLink || '').trim()
  if (!raw)
    return false
  const url = await resolveMessageRelateLink(raw, msgId)
  if (!url)
    return false
  window.open(
    appendRelateLinkQuery(url, {
      from: 'messageList',
      token: getToken() || undefined,
    }),
    '_blank',
  )
  return true
}

async function onRowClick(record: MsgItem) {
  const id = record.id ? String(record.id) : ''
  let latest = { ...record }
  try {
    if (id) {
      const data = await getMessageDetail(id)
      if (data)
        latest = { ...record, ...data, relateLink: data.relateLink || record.relateLink }
      if (record.viewStatus === 0) {
        await markMessageAsRead([id]).catch(() => {})
        void fetchList()
      }
    }
    if (await openRelateLink(latest.relateLink, latest.id))
      return
  }
  catch {
    /* 解析失败回落详情面板 */
  }
  if (id)
    void loadDetail(id)
}

function formatDateTime(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

const columns = computed<TableColumnsType>(() => [
  {
    title: '序号',
    key: 'index',
    width: 64,
    align: 'center',
    customRender: ({ index }: any) =>
      (pagination.value.current - 1) * pagination.value.pageSize + (index ?? 0) + 1,
  },
  {
    title: isAlertMode.value ? '告警标题' : '消息标题',
    dataIndex: 'msgTitle',
    key: 'msgTitle',
    width: 180,
    ellipsis: true,
  },
  {
    title: isAlertMode.value ? '告警来源' : '消息来源',
    dataIndex: 'srcAppName',
    key: 'srcAppName',
    width: 140,
    ellipsis: true,
  },
  {
    title: '接收时间',
    dataIndex: 'sendTime',
    key: 'sendTime',
    width: 160,
    align: 'center',
  },
  {
    title: '查看状态',
    dataIndex: 'viewStatus',
    key: 'viewStatus',
    width: 100,
    align: 'center',
  },
])

const tablePagination = computed(() => ({
  current: pagination.value.current,
  pageSize: pagination.value.pageSize,
  total: pagination.value.total,
  showSizeChanger: true,
  showQuickJumper: true,
  pageSizeOptions: ['10', '20', '50', '100'],
  showTotal: (total: number) => `共 ${total} 条`,
  size: 'small' as const,
}))

function onTableChange(pag: TablePaginationConfig) {
  if (pag.current != null)
    pagination.value.current = pag.current
  if (pag.pageSize != null)
    pagination.value.pageSize = pag.pageSize
  fetchList()
}

watch(selectedId, () => {
  listScroll.recalcTableScrollAfterUpdate()
})

watch([onlyUnread, onlyNormalMsg], () => {
  pagination.value.current = 1
  fetchList()
})

watch(() => route.query.msgType, () => {
  pagination.value.current = 1
  fetchList()
})

function goBack() {
  router.push('/')
}

onMounted(() => {
  fetchSourceApps()
  fetchList()
})
</script>

<template>
  <div class="message-list-page">
    <div class="page-wrapper">
      <div class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">
            {{ isAlertMode ? '告警中心' : '消息中心' }}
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
        <div class="message-filter">
          <FilterBar :show-collapse="false" @search="handleSearch" @reset="handleReset">
            <FilterItem label="关键字">
              <Input
                v-model:value="searchForm.keyword"
                placeholder="请输入"
                allow-clear
                class="filter-input"
                @press-enter="handleSearch"
              >
                <template #suffix>
                  <SearchOutlined style="color: rgb(0 0 0 / 45%)" />
                </template>
              </Input>
            </FilterItem>
            <FilterItem :label="isAlertMode ? '告警来源' : '消息来源'">
              <Select
                v-model:value="searchForm.srcApp"
                :options="sourceAppOptions"
                placeholder="请选择"
                allow-clear
                class="filter-input"
              />
            </FilterItem>
            <FilterItem label="接收时间">
              <DatePicker.RangePicker
                v-model:value="searchForm.sendTimeRange"
                show-time
                format="YYYY-MM-DD HH:mm"
                value-format="YYYY-MM-DDTHH:mm:ss"
                :placeholder="['开始时间', '结束时间']"
                class="filter-input filter-date"
              />
            </FilterItem>
          </FilterBar>
        </div>

        <div class="split-layout" :class="{ 'has-detail': !!selectedId }">
          <div class="list-main">
            <div class="list-toolbar">
              <span class="total-tip">共 {{ pagination.total }} 条信息</span>
              <Space>
                <Checkbox v-model:checked="onlyUnread">
                  只看未读
                </Checkbox>
                <Button :loading="markReadLoading" @click="handleMarkAllRead">
                  全部标记为已读
                </Button>
              </Space>
            </div>
            <div :ref="listScroll.bindTableAreaEl" class="table-area">
              <Table
                :columns="columns"
                :data-source="dataSource"
                :loading="loading"
                :pagination="tablePagination"
                :scroll="listScroll.tableScroll"
                :row-class-name="(_record: MsgItem, index: number) => (dataSource[index]?.id === selectedId ? 'row-selected' : '')"
                :custom-row="(record: MsgItem) => ({ onClick: () => onRowClick(record) })"
                row-key="id"
                size="middle"
                @change="onTableChange"
              >
                <template #bodyCell="{ column, record }">
                  <template v-if="column.key === 'msgTitle'">
                    <a class="msg-title-link" @click.stop="onRowClick(record)">
                      {{ record.msgTitle || '-' }}
                    </a>
                  </template>
                  <template v-else-if="column.key === 'viewStatus'">
                    <span
                      class="view-status-dot"
                      :class="record.viewStatus === 1 ? 'read' : 'unread'"
                    />
                    {{ record.viewStatus === 1 ? '已读' : '未读' }}
                  </template>
                  <template v-else-if="column.key === 'sendTime'">
                    {{ formatDateTime(record.sendTime) }}
                  </template>
                </template>
              </Table>
            </div>
          </div>
          <div v-if="selectedId" class="detail-panel">
            <div class="detail-header">
              <span>{{ isAlertMode ? '告警详情' : '消息详情' }}</span>
              <Button type="text" size="small" @click="closeDetail">
                <CloseOutlined />
              </Button>
            </div>
            <div v-if="detailLoading" class="detail-loading">
              加载中...
            </div>
            <div v-else-if="detail" class="detail-body">
              <div class="detail-title">
                {{ detail.msgTitle || '-' }}
              </div>
              <div class="detail-content" v-html="detail.msgContent || '-'" />
              <div class="detail-meta">
                <div>
                  <span class="meta-label">{{ isAlertMode ? '告警来源：' : '消息来源：' }}</span>
                  {{ detail.srcAppName || detail.srcApp || '-' }}
                </div>
                <div>
                  <span class="meta-label">接收时间：</span>
                  {{ formatDateTime(detail.sendTime) }}
                </div>
                <div v-if="detail.relateLink">
                  <span class="meta-label">跳转地址：</span>
                  <a
                    href="javascript:;"
                    class="msg-title-link"
                    @click.prevent="openRelateLink(detail.relateLink, detail.id)"
                  >
                    {{ detail.relateLink }}
                  </a>
                </div>
              </div>
            </div>
            <div v-else class="detail-empty">
              暂无内容
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
/* 对齐子应用 PageContainer：外层 6px 留白 + 白卡片铺满内容区 */
.message-list-page {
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
  margin-bottom: 8px;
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
  /* 与 page-header 同为 20px，保证侧栏右边框与按钮右缘对齐 */
  padding: 16px 20px;
  overflow: hidden;
}

.message-filter {
  flex-shrink: 0;
  margin-bottom: 12px;

  :deep(.filter-bar) {
    margin-bottom: 0;
  }
}

.filter-input {
  width: 200px;
}

.filter-date {
  width: 280px;
}

.split-layout {
  display: flex;
  flex: 1;
  width: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #fff;

  &.has-detail {
    gap: 16px;
  }
}

.list-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.list-toolbar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;

  .total-tip {
    font-size: 13px;
    color: #666;
  }
}

.table-area {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: #fff;

  :deep(.ant-table-wrapper),
  :deep(.ant-spin-nested-loading),
  :deep(.ant-spin-container),
  :deep(.ant-table),
  :deep(.ant-table-container) {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  :deep(.ant-table-pagination) {
    position: relative;
    z-index: 2;
    flex-shrink: 0;
    margin: 16px 0 0;
  }

  :deep(.ant-table-tbody tr.row-selected) {
    background: #e6f4ff;
  }

  :deep(.ant-table-tbody tr) {
    cursor: pointer;
  }
}

.detail-panel {
  display: flex;
  flex: 0 0 320px;
  flex-direction: column;
  align-self: stretch;
  box-sizing: border-box;
  width: 320px;
  min-width: 280px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #e5e8eb;
}

.detail-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  font-weight: 500;
  border-bottom: 1px solid #f0f0f0;
}

.detail-loading,
.detail-empty {
  padding: 24px;
  color: #999;
  text-align: center;
}

.detail-body {
  flex: 1;
  padding: 16px;
  overflow: auto;
}

.detail-title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 500;
}

.detail-content {
  margin-bottom: 16px;
  word-break: break-word;
  white-space: pre-wrap;
  line-height: 1.7;
  color: rgb(0 0 0 / 75%);

  :deep(a) {
    color: var(--primary-color);

    &:hover {
      text-decoration: underline;
    }
  }
}

.detail-meta {
  padding-top: 12px;
  font-size: 13px;
  color: #666;
  border-top: 1px solid #f0f0f0;

  .meta-label {
    margin-right: 4px;
    color: #999;
  }

  div {
    margin-bottom: 6px;
  }
}

.msg-title-link {
  color: var(--primary-color);
  cursor: pointer;
}

.msg-title-link:hover {
  color: #4096ff;
  text-decoration: underline;
}

.view-status-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 6px;
  vertical-align: middle;
  border-radius: 50%;

  &.unread {
    background: var(--primary-color);
  }

  &.read {
    background: #d9d9d9;
  }
}
</style>
