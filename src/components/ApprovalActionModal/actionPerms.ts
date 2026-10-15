import { getFlowTaskById } from '@/servers/flowTask'
import request from '@/servers/index'

export type NodeActionPerms = Record<string, any>

function parseJsonObject(raw?: string | Record<string, unknown> | null) {
  if (!raw)
    return null
  if (typeof raw === 'object')
    return raw as Record<string, unknown>
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed as Record<string, unknown> : null
  }
  catch {
    return null
  }
}

function looksLikeActionPerms(obj: Record<string, any>) {
  return obj.agree != null
    || obj.returnBack != null
    || obj.reject != null
    || obj.transfer != null
    || obj.delegate != null
    || obj.addSign != null
}

export function parseActionPerms(
  source?: string | Record<string, unknown> | null,
): NodeActionPerms | null {
  const obj = parseJsonObject(source)
  if (!obj)
    return null

  let nested: unknown = obj.actionPerms
  if (typeof nested === 'string') {
    try {
      nested = JSON.parse(nested)
    }
    catch {
      nested = null
    }
  }
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const perms = nested as Record<string, any>
    if (looksLikeActionPerms(perms))
      return perms
  }

  if (looksLikeActionPerms(obj))
    return obj as NodeActionPerms

  const ext = obj.extendConfig
  if (ext && typeof ext === 'object' && !Array.isArray(ext))
    return parseActionPerms(ext as Record<string, unknown>)

  return null
}

export function findNodeByKey(
  node: Record<string, unknown> | null | undefined,
  nodeKey: string,
): Record<string, any> | null {
  const key = String(nodeKey || '').trim()
  if (!key || !node || typeof node !== 'object')
    return null
  if (String((node as any).nodeKey || '').trim() === key)
    return node as Record<string, any>

  const lists = [
    (node as any).childNode,
    (node as any).conditionNodes,
    (node as any).parallelNodes,
    (node as any).inclusiveNodes,
  ]
  for (const item of lists) {
    if (Array.isArray(item)) {
      for (const child of item) {
        const found = findNodeByKey(child, key)
        if (found)
          return found
      }
    }
    else if (item && typeof item === 'object') {
      const found = findNodeByKey(item as Record<string, unknown>, key)
      if (found)
        return found
    }
  }
  return null
}

export function parseNodeConfig(modelContent?: string | Record<string, unknown> | null): Record<string, unknown> {
  if (!modelContent)
    return {}
  try {
    const model = typeof modelContent === 'string'
      ? JSON.parse(modelContent) as Record<string, unknown>
      : modelContent
    if (model.nodeConfig && typeof model.nodeConfig === 'object')
      return model.nodeConfig as Record<string, unknown>
    if (model.nodeName != null || model.type != null)
      return model
  }
  catch {
    // ignore
  }
  return {}
}

export function extractActionPermsFromNode(
  node?: Record<string, unknown> | null,
): NodeActionPerms | null {
  if (!node)
    return null
  return parseActionPerms(node) || parseActionPerms((node as any).extendConfig)
}

export function extractActionPermsFromModel(
  modelContent: string | Record<string, unknown> | null | undefined,
  nodeKey?: string | null,
): NodeActionPerms | null {
  const key = String(nodeKey || '').trim()
  if (!key)
    return null
  const root = parseNodeConfig(modelContent)
  if (!root || !Object.keys(root).length)
    return null
  return extractActionPermsFromNode(findNodeByKey(root, key))
}

async function getFlowInstanceExt(instanceId: number | string) {
  try {
    const res = await request({
      url: `/api/flowlong/instance/${instanceId}/ext`,
      method: 'get',
    }) as any
    if (res?.data && typeof res.data === 'object' && !Array.isArray(res.data))
      return res.data as Record<string, any>
    if (res && typeof res === 'object' && ('modelContent' in res || 'id' in res))
      return res as Record<string, any>
    return null
  }
  catch {
    return null
  }
}

/**
 * 解析开始节点撤回操作是否要求审批意见
 * （actionPerms.recall.opinionRequired）
 */
export async function resolveRecallOpinionRequired(
  instanceId?: string | number | null,
): Promise<boolean> {
  const id = instanceId != null ? String(instanceId).trim() : ''
  if (!id)
    return false
  try {
    const ext = await getFlowInstanceExt(id)
    const root = parseNodeConfig(ext?.modelContent)
    const raw = (root as any)?.actionPerms
      ?? (root as any)?.extendConfig?.actionPerms
    const perms = typeof raw === 'string'
      ? (() => {
          try {
            return JSON.parse(raw)
          }
          catch {
            return null
          }
        })()
      : raw
    if (perms && typeof perms === 'object')
      return Boolean(perms.recall?.opinionRequired)
  }
  catch {
    // ignore
  }
  return false
}

export async function resolveNodeActionPerms(options: {
  taskId?: string | number | null
  /** 已拉取的任务，传入则不再重复请求 GET /task/{id} */
  task?: Record<string, any> | null
  actionPerms?: NodeActionPerms | null
  modelContent?: string | Record<string, unknown> | null
  nodeKey?: string | null
}): Promise<NodeActionPerms | null> {
  if (options.actionPerms && looksLikeActionPerms(options.actionPerms))
    return options.actionPerms

  const taskId = options.taskId != null ? String(options.taskId).trim() : ''
  let task: Record<string, any> | null = options.task ?? null
  if (!task && taskId) {
    try {
      task = await getFlowTaskById(taskId)
    }
    catch {
      task = null
    }
  }

  const nodeKey = String(options.nodeKey || task?.taskKey || '').trim()

  // 详情页传入模型时优先按节点解析
  if (options.modelContent && nodeKey) {
    const fromModel = extractActionPermsFromModel(options.modelContent, nodeKey)
    if (fromModel)
      return fromModel
  }

  if (task) {
    const fromVar = parseActionPerms(task.variable)
    if (fromVar)
      return fromVar
  }

  const instanceId = task?.instanceId != null ? String(task.instanceId).trim() : ''
  if (instanceId && nodeKey) {
    const ext = await getFlowInstanceExt(instanceId)
    const fromExt = extractActionPermsFromModel(ext?.modelContent, nodeKey)
    if (fromExt)
      return fromExt
  }

  return null
}
