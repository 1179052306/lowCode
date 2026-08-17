<script setup lang="ts">
import { computed } from 'vue'
import DxDataGrid, { DxColumn } from 'devextreme-vue/data-grid'

const props = withDefaults(
  defineProps<{
    dataSource?: unknown[]
    columns?: unknown[] | string
    height?: number
    showBorders?: boolean
    showRowLines?: boolean
  }>(),
  {
    dataSource: () => [
      { 姓名: '张三', 年龄: 28, 城市: '杭州' },
      { 姓名: '李四', 年龄: 32, 城市: '上海' },
      { 姓名: '王五', 年龄: 26, 城市: '北京' },
    ],
    columns: () => [
      { dataField: '姓名', caption: '姓名' },
      { dataField: '年龄', caption: '年龄' },
      { dataField: '城市', caption: '城市' },
    ],
    height: 240,
    showBorders: true,
    showRowLines: true,
  },
)

const columnsArr = computed(() => {
  if (Array.isArray(props.columns)) return props.columns as { dataField?: string; caption?: string }[]
  if (typeof props.columns === 'string') {
    return props.columns
      .split(',')
      .map((field) => field.trim())
      .filter(Boolean)
      .map((field) => ({ dataField: field, caption: field }))
  }
  return []
})
</script>

<template>
  <DxDataGrid
    class="lc-table"
    :data-source="dataSource"
    :height="height"
    :show-borders="showBorders"
    :show-row-lines="showRowLines"
    :column-auto-width="true"
  >
    <DxColumn
      v-for="(col, i) in columnsArr"
      :key="col.dataField || i"
      :data-field="col.dataField"
      :caption="col.caption"
    />
  </DxDataGrid>
</template>

<style scoped>
.lc-table {
  width: 100%;
}
</style>
