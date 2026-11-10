import type { InjectionKey } from 'vue'
import type { useLogin } from './useLogin'
import { inject } from 'vue'

export type LoginContext = ReturnType<typeof useLogin>
export const loginContextKey: InjectionKey<LoginContext> = Symbol('login-context')

export function useLoginContext(): LoginContext {
  const context = inject(loginContextKey)
  if (!context)
    throw new Error('登录页面需要由LoginEntry加载')
  return context
}
