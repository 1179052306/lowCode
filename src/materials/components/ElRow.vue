<script setup lang="ts">
/**
 * 栅格布局包装组件 — 基于 Element Plus Layout (el-row / el-col)
 * 子节点（列）通过 defaultChildren 自动创建，属性面板可增删列和调整 span/offset
 */
const props = defineProps<{
  gutter?: number
  justify?: string
  align?: string
  wrap?: boolean
}>()

const rowStyle = {
  gap: `${props.gutter ?? 0}px`,
  justifyContent: props.justify || 'start',
  alignItems: props.align || 'stretch',
  flexWrap: props.wrap === false ? 'nowrap' as const : 'wrap' as const,
}
</script>

<template>
  <div class="el-row lc-el-row" :style="rowStyle">
    <slot />
  </div>
</template>

<style scoped>
.lc-el-row {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}

.lc-el-row :deep(.container-content) {
  display: flex;
  flex-direction: row;
  gap: inherit;
  width: 100%;
  height: 100%;
  min-height: 40px;
}

.lc-el-row :deep(.canvas-node) {
  min-height: 32px;
}
</style>
