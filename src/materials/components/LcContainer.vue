<script setup lang="ts">
/**
 * 通用容器包装组件 — 用于布局控件的子节点（el-row 的列、el-splitter 的面板、el-container 的区域）
 * 不在物料面板中展示，仅作为内部容器使用
 */
defineProps<{
  padding?: string
  background?: string
}>()
</script>

<template>
  <div class="lc-container" :style="{ padding, background }">
    <slot />
  </div>
</template>

<style scoped>
.lc-container {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  min-height: 20px;
}
</style>
