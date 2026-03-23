<script setup lang="ts">
import type { TableColumnsType, TablePaginationConfig } from 'ant-design-vue'
import type { MsgDetailItem, MsgItem } from '@/servers/message'
import { CloseOutlined, DownOutlined, SearchOutlined, UpOutlined } from '@ant-design/icons-vue'
import { Button, Checkbox, DatePicker, Input, message, Select, Space, Table } from 'ant-design-vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  getMessageDetail,
  getMessageList,
  getMsgSourceApps,
  markAllMessagesAsRead,
  markMessageAsRead,
  resolveMessageRelateLink,
} from '@/servers/message'

const router = useRouter()

/** 【只看未读】默认勾选；只展示普通消息(msgType=0) */
const onlyUnread = ref(true)
const onlyNormalMsg = ref(true)

const searchForm = reactive({
  keyword: '',
  srcApp: undefined as string | undefined,
  sendTimeRange: undefined as [string, string] | undefined,
})
const filterCollapsed = ref(false)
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
      msgType: onlyNormalMsg.value ? 0 : undefined,
      srcApp: searchForm.srcApp,
    }
    if (searchForm.sendTimeRange?.length === 2) {
      params.sendTimeStart = searchForm.sendTimeRange[0]
      params.sendTimeEnd = searchForm.sendTimeRange[1]
    }
    const res = await getMessageList(params)
    dataSource.value = res.list ?? []
    pagination.value.total = res.total ?? 0
  }
  catch {
    dataSource.value = []
    message.error('获取消息列表失败')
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

function onRowClick(record: MsgItem) {
  if (record.id)
    loadDetail(record.id)
}

function formatDateTime(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

async function openRelateLink(relateLink: string | undefined, msgId: string | undefined) {
  if (!relateLink)
    return
  const url = await resolveMessageRelateLink(relateLink, msgId)
  if (url)
    window.open(url, '_blank', 'noopener,noreferrer')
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
    title: '消息标题',
    dataIndex: 'msgTitle',
    key: 'msgTitle',
    width: 180,
    ellipsis: true,
  },
  {
    title: '消息来源',
    dataIndex: 'srcApp',
    key: 'srcApp',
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
]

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

watch([onlyUnread, onlyNormalMsg], () => {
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
    <div class="page-header">
      <div class="page-title-row">
        <h1 class="page-title">
          消息中心
        </h1>
        <Button type="link" class="back-btn" @click="goBack">
          返回首页
        </Button>
      </div>
    </div>

    <div class="filter-area">
      <div v-show="!filterCollapsed" class="filter-row">
        <Space wrap :size="16">
          <div class="filter-item">
            <span class="filter-label">关键字</span>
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
          </div>
          <div class="filter-item">
            <span class="filter-label">消息来源</span>
            <Select
              v-model:value="searchForm.srcApp"
              :options="sourceAppOptions"
              placeholder="请选择"
              allow-clear
              class="filter-select"
            />
          </div>
          <div class="filter-item">
            <span class="filter-label">接收时间</span>
            <DatePicker.RangePicker
              v-model:value="searchForm.sendTimeRange"
              show-time
              format="YYYY-MM-DD HH:mm"
              value-format="YYYY-MM-DDTHH:mm:ss"
              :placeholder="['开始时间', '结束时间']"
              class="filter-range-picker"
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

    <div class="split-layout" :class="{ 'has-detail': !!selectedId }">
      <div class="table-wrap">
        <Table
          :columns="columns"
          :data-source="dataSource"
          :loading="loading"
          :pagination="tablePagination"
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
      <div v-if="selectedId" class="detail-panel">
        <div class="detail-header">
          <span>消息详情</span>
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
              <span class="meta-label">消息来源：</span>
              {{ detail.srcAppName || detail.srcApp || '-' }}
            </div>
            <div>
              <span class="meta-label">接收人：</span>
              {{ detail.targetUserName || detail.targetUser || '-' }}
            </div>
            <div>
              <span class="meta-label">接收时间：</span>
              {{ formatDateTime(detail.sendTime) }}
            </div>
            <div v-if="detail.relateLink">
              <span class="meta-label">链接：</span>
              <a href="#" class="link-like" @click.prevent="openRelateLink(detail.relateLink, detail.id)">{{ detail.relateLink }}</a>
            </div>
          </div>
        </div>
        <div v-else class="detail-empty">
          暂无内容
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
.message-list-page {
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
  margin-left: auto;
  padding: 0;
}

.filter-area {
  flex-shrink: 0;
  padding: 16px;
  margin-bottom: 12px;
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

.list-toolbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  padding: 0 4px;

  .total-tip {
    color: #666;
    font-size: 13px;
  }
}

.split-layout {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: 0;
  overflow: hidden;
  background: #fff;
  border-radius: 6px;
  padding: 16px;

  &.has-detail {
    .table-wrap {
      flex: 0 0 42%;
      min-width: 320px;
    }
    .detail-panel {
      display: flex;
      flex: 1;
      min-width: 0;
      flex-direction: column;
      border-left: 1px solid #f0f0f0;
      background: #fafafa;
      margin: -16px -16px -16px 0;
      padding-left: 16px;
    }
  }

  .table-wrap {
    flex: 1;
    min-width: 0;
    overflow: auto;
  }

  .detail-panel {
    display: none;
  }
}

.detail-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #f0f0f0;
  background: #fff;
  font-weight: 500;
}

.detail-loading,
.detail-empty {
  padding: 24px;
  color: #999;
  text-align: center;
}

.detail-body {
  flex: 1;
  overflow: auto;
  padding: 16px;
}

.detail-title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 500;
}

.detail-content {
  margin-bottom: 16px;
  padding: 12px;
  background: #fff;
  border-radius: 4px;
  word-break: break-word;

  :deep(a) {
    color: #1890ff;

    &:hover {
      text-decoration: underline;
    }
  }
}

.detail-meta {
  font-size: 13px;
  color: #666;

  .meta-label {
    color: #999;
    margin-right: 4px;
  }

  div {
    margin-bottom: 6px;
  }

  a {
    color: #1890ff;
  }

  .link-like {
    cursor: pointer;
  }
  .link-like:hover {
    text-decoration: underline;
  }
}

.msg-title-link {
  color: #1677ff;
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
  border-radius: 50%;
  vertical-align: middle;

  &.unread {
    background: #1890ff;
  }
  &.read {
    background: #d9d9d9;
  }
}

:deep(.ant-table-tbody tr.row-selected) {
  background: #e6f4ff;
}
:deep(.ant-table-tbody tr) {
  cursor: pointer;
}
</style>
