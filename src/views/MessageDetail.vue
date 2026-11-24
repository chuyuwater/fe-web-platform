<script setup lang="ts">
import type { MsgDetailItem } from '@/servers/message'
import { Button } from 'ant-design-vue'
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMessageDetail, markMessageAsRead, resolveMessageRelateLink } from '@/servers/message'
import { guardDemoMineRelateLink } from '@/utils/demoMineAccess'
import { appendRelateLinkQuery } from '@/utils/relateLink'
import { getToken } from '@/utils/storage'

const route = useRoute()
const router = useRouter()
const id = route.params.id as string

const detail = ref<MsgDetailItem | null>(null)
const loading = ref(false)

async function fetchDetail() {
  if (!id)
    return
  loading.value = true
  try {
    const data = await getMessageDetail(id)
    detail.value = data ?? null
    if (id)
      markMessageAsRead([id]).catch(() => {})
  }
  finally {
    loading.value = false
  }
}

function formatDateTime(val: string | undefined) {
  if (!val)
    return '-'
  const d = new Date(val)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function goBack() {
  router.push('/message-list')
}

async function openRelateLink(relateLink: string | undefined, msgId: string | undefined) {
  if (!relateLink)
    return
  const url = await resolveMessageRelateLink(relateLink, msgId)
  if (!url)
    return
  if (!(await guardDemoMineRelateLink(url)))
    return
  window.open(
    appendRelateLinkQuery(url, {
      from: 'home',
      token: getToken() || undefined,
    }),
    '_blank',
  )
}

onMounted(() => {
  fetchDetail()
})
</script>

<template>
  <div class="message-detail-page">
    <div class="page-header">
      <h1 class="page-title">
        消息详情
      </h1>
      <Button @click="goBack">
        返回
      </Button>
    </div>
    <div v-if="loading" class="detail-loading">
      加载中...
    </div>
    <div v-else-if="detail" class="detail-content-wrap">
      <div class="detail-section">
        <div class="section-title">
          基本信息
        </div>
        <dl class="detail-dl">
          <dt>消息标题</dt>
          <dd>{{ detail.msgTitle || '-' }}</dd>
          <dt>消息来源</dt>
          <dd>{{ detail.srcAppName || detail.srcApp || '-' }}</dd>
          <dt>接收人</dt>
          <dd>{{ detail.targetUserName || detail.targetUser || '-' }}</dd>
          <dt>接收时间</dt>
          <dd>{{ formatDateTime(detail.sendTime) }}</dd>
          <dt>消息内容</dt>
          <dd class="content-block" v-html="detail.msgContent || '-'" />
          <template v-if="detail.relateLink">
            <dt>链接</dt>
            <dd>
              <a href="#" class="link-like" @click.prevent="openRelateLink(detail.relateLink, detail.id)">
                {{ detail.relateLink }}
              </a>
            </dd>
          </template>
        </dl>
      </div>
    </div>
    <div v-else class="detail-empty">
      暂无数据或无权限查看
    </div>
  </div>
</template>

<style scoped lang="less">
.message-detail-page {
  padding: 16px;
  background: #f5f7fa;
  min-height: 100%;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

.detail-loading,
.detail-empty {
  padding: 24px;
  color: #999;
  text-align: center;
}

.detail-content-wrap {
  background: #fff;
  border-radius: 6px;
  padding: 16px;
}

.detail-section {
  .section-title {
    margin-bottom: 12px;
    font-size: 14px;
    font-weight: 600;
  }
}

.detail-dl {
  margin: 0;
  font-size: 14px;

  dt {
    margin-top: 12px;
    margin-bottom: 4px;
    color: #666;
    font-weight: 500;

    &:first-child {
      margin-top: 0;
    }
  }

  dd {
    margin: 0;
    color: #333;

    &.content-block {
      white-space: pre-wrap;
      word-break: break-word;
      padding: 12px;
      background: #fafafa;
      border-radius: 4px;
    }

    a {
      color: var(--primary-color);
    }

    .link-like {
      cursor: pointer;
    }
    .link-like:hover {
      text-decoration: underline;
    }
  }
}
</style>
