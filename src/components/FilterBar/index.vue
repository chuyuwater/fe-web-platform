<script lang="ts">
/* eslint-disable vue/one-component-per-file -- FilterItem 与 FilterBar 配套使用，同文件导出 */
import { DownOutlined, UpOutlined } from '@ant-design/icons-vue'
import { defineComponent, h, ref, watch } from 'vue'

/** 筛选项子组件，与 FilterBar 配合使用，可从同文件导出：import FilterBar, { FilterItem } from '@/components/FilterBar' */
export const FilterItem = defineComponent({
  name: 'FilterItem',
  props: {
    label: { type: String, required: true },
  },
  render() {
    return h('div', { class: 'filter-item' }, [
      h('span', { class: 'filter-item-label' }, this.label),
      h('div', { class: 'filter-item-control' }, this.$slots.default?.()),
    ])
  },
})

export default defineComponent({
  name: 'FilterBar',
  props: {
    defaultCollapsed: { type: Boolean, default: true },
    collapseHeight: { type: Number, default: 32 },
    /** 是否显示展开/收起，列表筛选项较少时可关闭 */
    showCollapse: { type: Boolean, default: true },
  },
  emits: ['search', 'reset'],
  setup(props, { emit }) {
    const collapsed = ref(props.defaultCollapsed)

    watch(() => props.defaultCollapsed, (v) => {
      collapsed.value = v
    }, { immediate: false })

    function toggleCollapsed() {
      collapsed.value = !collapsed.value
    }

    function onSearch() {
      emit('search')
    }

    function onReset() {
      emit('reset')
    }

    return {
      collapsed,
      collapseHeight: props.collapseHeight,
      showCollapse: props.showCollapse,
      toggleCollapsed,
      onSearch,
      onReset,
      DownOutlined,
      UpOutlined,
    }
  },
})
</script>

<template>
  <div class="filter-bar">
    <div class="filter-bar-body">
      <div
        class="filter-bar-fields"
        :class="{ 'is-collapsed': showCollapse && collapsed }"
        :style="showCollapse && collapsed ? { maxHeight: `${collapseHeight}px` } : undefined"
      >
        <slot />
      </div>
      <div class="filter-bar-actions">
        <slot name="actions">
          <div class="filter-bar-actions-inner">
            <button type="button" class="filter-bar-btn filter-bar-btn-primary" @click="onSearch">
              查询
            </button>
            <button type="button" class="filter-bar-btn filter-bar-btn-default" @click="onReset">
              重置
            </button>
            <button
              v-if="showCollapse"
              type="button"
              class="filter-bar-btn filter-bar-btn-link"
              @click="toggleCollapsed"
            >
              <UpOutlined v-if="!collapsed" />
              <DownOutlined v-else />
              {{ collapsed ? '展开' : '收起' }}
            </button>
          </div>
        </slot>
      </div>
    </div>
  </div>
</template>

<style scoped lang="less">
.filter-bar {
  flex-shrink: 0;
  margin-bottom: 16px;

  &-body {
    display: flex;
    flex-wrap: nowrap;
    gap: 16px;
    align-items: flex-start;
  }

  &-fields {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 12px 16px;
    align-items: center;
    min-width: 0;
    transition: max-height 0.2s ease;

    &.is-collapsed {
      overflow: hidden;
    }
  }

  &-actions {
    display: flex;
    flex-shrink: 0;
    align-items: center;

    .filter-bar-actions-inner {
      display: inline-flex;
      gap: 8px;
      align-items: center;
    }

    .filter-bar-btn {
      height: 32px;
      padding: 4px 15px;
      margin: 0;
      font-size: 14px;
      line-height: 1.5715;
      cursor: pointer;
      outline: none;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 6px;

      &:focus {
        outline: none;
      }
    }

    .filter-bar-btn-primary {
      color: #fff;
      background-color: var(--primary-color);
      border-color: var(--primary-color);

      &:hover {
        background-color: #3d68a8;
        border-color: #3d68a8;
      }
    }

    .filter-bar-btn-default {
      color: rgb(0 0 0 / 88%);
      background-color: #fff;
      border-color: #d9d9d9;

      &:hover {
        color: var(--primary-color);
        border-color: var(--primary-color);
      }
    }

    .filter-bar-btn-link {
      height: auto;
      padding: 0;
      color: var(--primary-color);
      background: transparent;
      border: none;

      &:hover {
        color: #4096ff;
      }
    }
  }
}

/* FilterItem 样式（插槽内的子组件，用 :deep 穿透） */
.filter-bar-fields :deep(.filter-item) {
  display: inline-flex;
  align-items: center;

  .filter-item-label {
    flex-shrink: 0;
    width: 72px;
    margin-right: 8px;
    color: #666;
    text-align: right;
    white-space: nowrap;
    font-size: 14px;
  }

  .filter-item-control {
    .filter-input {
      width: 200px;
    }

    .filter-date {
      min-width: 280px;
    }
  }
}
</style>
