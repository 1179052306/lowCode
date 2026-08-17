<script setup lang="ts">
import { computed } from 'vue'
import type { ComponentSchema } from '@/types/schema'
import { materialComponents, getConfig, resolveNodeProps } from '@/materials'
import { designerStore, resolveNodeStyle } from '@/store/designer'

const props = defineProps<{
  node: ComponentSchema
  positioned?: boolean
}>()

const cfg = getConfig(props.node.type)
const isContainer = !!cfg?.isContainer
const OVERLAY_TYPES = new Set(['dx-popup', 'dx-toast', 'dx-load-panel'])
const overlayProps = computed(() =>
  OVERLAY_TYPES.has(props.node.type)
    ? { container: `#renderer-node-${props.node.id}` }
    : {},
)
const boundProps = computed(() => {
  void designerStore.schemaRevision
  return {
    ...resolveNodeProps(props.node.type, props.node.props, props.positioned ? props.node : null),
    ...overlayProps.value,
  }
})

const wrapperStyle = computed(() => {
  const base: Record<string, string> = {}
  if (props.positioned) {
    Object.assign(base, {
      position: 'absolute' as const,
      left: `${props.node.x ?? 0}px`,
      top: `${props.node.y ?? 0}px`,
      width: `${props.node.width ?? 240}px`,
      height: `${props.node.height ?? 120}px`,
    })
  }
  // 应用控件级 CSS 样式
  Object.assign(base, resolveNodeStyle(props.node))

  // 栅格列 flex (span/24)
  const span = props.node.props.span
  if (typeof span === 'number' && span > 0) {
    base.flex = `0 0 ${(span / 24 * 100).toFixed(2)}%`
    base.maxWidth = `${(span / 24 * 100).toFixed(2)}%`
  }
  const offset = props.node.props.offset
  if (typeof offset === 'number' && offset > 0) {
    base.marginLeft = `${(offset / 24 * 100).toFixed(2)}%`
  }

  // 分割面板尺寸 (size/min/max)
  const size = props.node.props.size
  const min = props.node.props.min
  const max = props.node.props.max
  if (typeof size === 'number' && size > 0) {
    base.flexBasis = `${size}px`
    base.flexGrow = '0'
    base.flexShrink = '0'
  } else if (typeof size === 'number' && size === 0) {
    base.flex = '1'
  }
  if (typeof min === 'number' && min > 0) {
    base.minWidth = `${min}px`
    base.minHeight = `${min}px`
  }
  if (typeof max === 'number' && max > 0) {
    base.maxWidth = `${max}px`
    base.maxHeight = `${max}px`
  }

  return base
})
</script>

<template>
  <div :id="`renderer-node-${node.id}`" class="renderer-node" :style="wrapperStyle" :data-section="node.sectionKey || undefined">
    <component :is="materialComponents[node.type]" v-if="!isContainer" v-bind="boundProps" />

    <component :is="materialComponents[node.type]" v-else v-bind="boundProps">
      <div class="container-content">
        <RendererNode
          v-for="child in node.children"
          :key="child.id"
          :node="child"
          :positioned="false"
        />
      </div>
    </component>
  </div>
</template>

<style scoped>
.renderer-node {
  box-sizing: border-box;
}
.renderer-node :deep(.lc-container) {
  height: 100%;
}
.renderer-node :deep(.container-content) {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 40px;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}

/* 布局容器 body 区域：aside + main 横向排列 */
.renderer-node :deep([data-section="body"]) > .container-content {
  flex-direction: row !important;
  gap: 0;
  height: 100%;
}
</style>
