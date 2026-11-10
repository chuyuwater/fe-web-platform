import type { CommonResponse, SmsTenantDTO } from '@/servers/user'
import { onScopeDispose, ref, watch } from 'vue'
import { getDefaultTenantId } from './tenantSelection.ts'

/** 合并同一身份的失焦与防抖查询，身份变化立即使旧响应失效 */
export function useTenantQuery(identity: () => string, query: (identity: string) => Promise<CommonResponse<SmsTenantDTO[]>>) {
  const tenants = ref<SmsTenantDTO[]>([])
  const tenantId = ref('')
  const loading = ref(false)
  const loaded = ref(false)
  let version = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: Promise<void> | undefined
  let pendingIdentity = ''
  let loadedIdentity = ''

  function reset() {
    version++
    tenants.value = []
    tenantId.value = ''
    loaded.value = false
    loading.value = false
    loadedIdentity = ''
    pendingIdentity = ''
    pending = undefined
    clearTimeout(timer)
  }

  function fetch() {
    clearTimeout(timer)
    const value = identity()
    if (!value) {
      reset()
      return Promise.resolve()
    }
    if (pendingIdentity === value && pending)
      return pending
    if (loadedIdentity === value && loaded.value)
      return Promise.resolve()
    const requestVersion = ++version
    pendingIdentity = value
    loading.value = true
    pending = (async () => {
      try {
        const result = await query(value)
        if (requestVersion !== version || value !== identity())
          return
        if (result.status === 0 && result.data) {
          tenants.value = result.data
          loaded.value = true
          loadedIdentity = value
          tenantId.value = getDefaultTenantId(result.data)
        }
      }
      catch {
        if (requestVersion === version) {
          tenants.value = []
          tenantId.value = ''
        }
      }
      finally {
        if (requestVersion === version) {
          loading.value = false
          pending = undefined
          pendingIdentity = ''
        }
      }
    })()
    return pending
  }

  watch(identity, () => {
    reset()
    if (identity())
      timer = setTimeout(() => void fetch(), 300)
  }, { flush: 'sync' })
  onScopeDispose(reset)

  return { tenants, tenantId, loading, loaded, fetch, reset }
}
