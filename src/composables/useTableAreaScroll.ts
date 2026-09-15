import type { ComponentPublicInstance } from 'vue'
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, reactive, ref } from 'vue'

export interface UseTableAreaScrollOptions {
  /** 表格横向滚动宽度，应不小于各列宽之和 */
  scrollX?: number
}

/** `reactive` 包一层后，模板里 `listScroll.tableScroll` 会解包为普通对象，满足 a-table 的 `:scroll` */
export interface TableAreaScrollState {
  tableScroll: { x: number, y: number | undefined }
  calculateTableScrollY: () => void
  recalcTableScrollAfterUpdate: () => void
  /**
   * 绑在包裹 Table 的容器上：`:ref="listScroll.bindTableAreaEl"`
   */
  bindTableAreaEl: (el: Element | ComponentPublicInstance | null) => void
}

/**
 * 列表页表格区域纵向滚动：根据 `.table-area` 高度计算 `Table` 的 `scroll.y`。
 * 表体滚动，分页固定在表格区域底部（不随列表一起滚）。
 */
export function useTableAreaScroll(options: UseTableAreaScrollOptions = {}): TableAreaScrollState {
  const scrollX = options.scrollX ?? 1200
  const tableAreaRef = ref<HTMLElement | null>(null)
  const tableScrollY = ref<number | undefined>(undefined)
  let resizeObserver: ResizeObserver | null = null

  function calculateTableScrollY() {
    if (!tableAreaRef.value)
      return

    const areaHeight = tableAreaRef.value.clientHeight
    const tableHeader = tableAreaRef.value.querySelector('.ant-table-thead')
    const headerHeight = tableHeader?.clientHeight || 47
    const tablePagination = tableAreaRef.value.querySelector('.ant-table-pagination')
    const paginationHeight = tablePagination?.clientHeight ? tablePagination.clientHeight + 16 : 56

    tableScrollY.value = Math.max(0, areaHeight - headerHeight - paginationHeight)
  }

  const tableScroll = computed(() => ({
    x: scrollX,
    y: tableScrollY.value,
  }))

  function bindResizeObserver() {
    resizeObserver?.disconnect()
    resizeObserver = null
    if (!tableAreaRef.value)
      return
    resizeObserver = new ResizeObserver(() => {
      calculateTableScrollY()
    })
    resizeObserver.observe(tableAreaRef.value)
  }

  function bindTableAreaEl(el: Element | ComponentPublicInstance | null) {
    if (!el) {
      tableAreaRef.value = null
      return
    }
    if (typeof el === 'object' && '$el' in el) {
      const root = (el as ComponentPublicInstance).$el
      tableAreaRef.value = root instanceof HTMLElement ? root : null
      return
    }
    tableAreaRef.value = el as HTMLElement
  }

  onMounted(() => {
    void nextTick(() => {
      calculateTableScrollY()
      bindResizeObserver()
    })
  })

  onActivated(() => {
    void nextTick(() => {
      calculateTableScrollY()
    })
  })

  onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    resizeObserver = null
  })

  function recalcTableScrollAfterUpdate() {
    void nextTick(() => {
      calculateTableScrollY()
    })
  }

  return reactive({
    tableScroll,
    calculateTableScrollY,
    recalcTableScrollAfterUpdate,
    bindTableAreaEl,
  }) as unknown as TableAreaScrollState
}
