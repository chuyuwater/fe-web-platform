/**
 * 示范项目「我的项目」消息落地拦截（纯前端）：
 * 用现有 /mine 工作台判断是否仍是负责人，无权限则直接提示、不外开。
 */
import { message } from 'ant-design-vue'
import request from '@/servers/index'

/** 解析 water-project-pilot?id=xxx（不含台账详情 /water-project-pilot/:id） */
export function parseDemoMineLandingProjectId(link?: string | null): string | null {
  const raw = String(link || '').trim()
  if (!raw)
    return null
  try {
    const u = new URL(raw, typeof window !== 'undefined' ? window.location.origin : 'http://local')
    const path = u.pathname.replace(/\/+$/, '') || '/'
    if (!/\/water-project-pilot$/.test(path))
      return null
    const id = String(u.searchParams.get('id') || '').trim()
    return id || null
  }
  catch {
    return null
  }
}

async function checkDemoMineAccess(projectId: string): Promise<boolean> {
  const id = String(projectId || '').trim()
  if (!id)
    return true
  try {
    const res: any = await request({
      url: '/api/sfkc/v1/demo-projects/mine',
      method: 'get',
      headers: { 'X-APP-ID': 'TechnologyInnovation' },
    })
    if (res && typeof res === 'object' && res.status != null && res.status !== 0)
      return true
    const data = res?.data ?? res
    const projects = Array.isArray(data?.projects) ? data.projects : []
    return projects.some((p: { id?: string }) => String(p?.id || '').trim() === id)
  }
  catch {
    return true
  }
}

/**
 * 若为目标落地链且当前用户已非负责人：toast 并返回 false（调用方勿再 window.open）。
 */
export async function guardDemoMineRelateLink(link?: string | null): Promise<boolean> {
  const projectId = parseDemoMineLandingProjectId(link)
  if (!projectId)
    return true
  const accessible = await checkDemoMineAccess(projectId)
  if (accessible)
    return true
  message.warning('项目负责人已转移，暂无权限查看')
  return false
}
