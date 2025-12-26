// wujie-vue3 类型声明
declare module 'wujie-vue3' {
  import type { App, Component } from 'vue'

  interface PreloadAppOptions {
    name: string
    url: string
    exec?: boolean
    alive?: boolean
    props?: Record<string, unknown>
    [key: string]: unknown
  }

  interface WujieVuePlugin {
    install: (app: App) => void
    preloadApp: (options: PreloadAppOptions) => void
    destroyApp: (name: string) => void
    bus: {
      $on: (event: string, callback: (...args: unknown[]) => void) => void
      $off: (event: string, callback?: (...args: unknown[]) => void) => void
      $emit: (event: string, ...args: unknown[]) => void
    }
  }

  const WujieVue: WujieVuePlugin & Component
  export default WujieVue
}
