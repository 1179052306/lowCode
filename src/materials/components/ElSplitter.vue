<script setup lang="ts">
/**
 * 分割面板包装组件 — 类似 Element Plus Splitter
 * 子节点为面板，属性面板可配置面板个数、size/min/max/collapsible
 */
defineProps<{
  layout?: string
}>()
</script>

<template>
  <div
    class="lc-splitter"
    :class="{ 'lc-splitter-vertical': layout === 'vertical' }"
  >
    <slot />
  </div>
</template>

<style scoped>
.lc-splitter {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}

.lc-splitter :deep(.container-content) {
  display: flex;
  flex-direction: row;
  gap: 0;
  width: 100%;
  height: 100%;
  min-height: 40px;
}

.lc-splitter-vertical :deep(.container-content) {
  flex-direction: column;
}

.lc-splitter :deep(.canvas-node) {
  position: relative;
  min-height: 32px;
  min-width: 32px;
}

/* 面板分隔线 */
.lc-splitter :deep(.canvas-node + .canvas-node)::before {
  content: '';
  position: absolute;
  z-index: 1;
}

/* 横向：竖线 */
.lc-splitter:not(.lc-splitter-vertical) :deep(.canvas-node + .canvas-node)::before {
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  background: #dcdfe6;
  cursor: col-resize;
}

/* 纵向：横线 */
.lc-splitter-vertical :deep(.canvas-node + .canvas-node)::before {
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: #dcdfe6;
  cursor: row-resize;
}
</style>
