<script setup lang="ts">
import { ref, computed } from 'vue'
import type { ComponentSchema } from '@/types/schema'
import { materialComponents, getConfig, resolveNodeProps } from '@/materials'
import { designerStore, addNode, moveNode, removeNode, removeNodes, copyNode, getSelectionIds, resolveNodeStyle } from '@/store/designer'

const props = defineProps<{
  node: ComponentSchema
  parentId: string | null
  index: number
  positioned?: boolean
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'drag-start', payload: {
    event: MouseEvent
    nodeId: string
    x: number
    y: number
    width: number
    height: number
  }): void
  (e: 'resize-start', payload: {
    event: MouseEvent
    nodeId: string
    dir: string
    x: number
    y: number
    width: number
    height: number
  }): void
  (e: 'select-single', payload: { id: string; additive: boolean }): void
}>()

const cfg = computed(() => getConfig(props.node.type))
const isSelected = computed(() => props.selected ?? designerStore.selectedId === props.node.id)
const isPositioned = computed(() => props.positioned === true)
const isContainer = computed(() => !!cfg.value?.isContainer)
const OVERLAY_TYPES = new Set(['dx-popup', 'dx-toast', 'dx-load-panel'])
const overlayProps = computed(() =>
  OVERLAY_TYPES.has(props.node.type)
    ? { container: `#canvas-node-${props.node.id}` }
    : {},
)
const boundProps = computed(() => {
  // 读取 revision，确保任意嵌套 prop 变化时组件重新绑定最新 props
  void designerStore.schemaRevision
  return {
    ...resolveNodeProps(props.node.type, props.node.props, isPositioned.value ? props.node : null),
    ...overlayProps.value,
  }
})

/** 外层包装样式：负责画布定位、占位尺寸，以及容器级 CSS 样式 */
const wrapperStyle = computed(() => {
  const flexItem: Record<string, string> = {}
  // 栅格列 flex (span/24)
  const span = props.node.props.span
  if (typeof span === 'number' && span > 0) {
    flexItem.flex = `0 0 ${(span / 24 * 100).toFixed(2)}%`
    flexItem.maxWidth = `${(span / 24 * 100).toFixed(2)}%`
  }
  const offset = props.node.props.offset
  if (typeof offset === 'number' && offset > 0) {
    flexItem.marginLeft = `${(offset / 24 * 100).toFixed(2)}%`
  }
  // 分割面板尺寸 (size/min/max)
  const size = props.node.props.size
  const min = props.node.props.min
  const max = props.node.props.max
  if (typeof size === 'number' && size > 0) {
    flexItem.flexBasis = `${size}px`
    flexItem.flexGrow = '0'
    flexItem.flexShrink = '0'
  } else if (typeof size === 'number' && size === 0) {
    flexItem.flex = '1'
  }
  if (typeof min === 'number' && min > 0) {
    flexItem.minWidth = `${min}px`
    flexItem.minHeight = `${min}px`
  }
  if (typeof max === 'number' && max > 0) {
    flexItem.maxWidth = `${max}px`
    flexItem.maxHeight = `${max}px`
  }
  if (!isPositioned.value) {
    // 非定位节点（容器内的子节点）：应用 CSS 样式到外层
    if (isContainer.value) return { ...bodyStyle.value, ...flexItem }
    return flexItem
  }
  // 定位节点：合并画布位置尺寸 + CSS 样式
  const style: Record<string, string> = {
    position: 'absolute',
    left: `${props.node.x ?? 0}px`,
    top: `${props.node.y ?? 0}px`,
    width: `${props.node.width ?? 240}px`,
    height: `${props.node.height ?? 120}px`,
  }
  if (isContainer.value) Object.assign(style, bodyStyle.value)
  return style
})

/** 组件体样式：控件级 CSS 样式（宽高百分比/px、内外边距等）应用在组件包装层 */
const bodyStyle = computed(() => resolveNodeStyle(props.node))

/** 拖拽悬停位置：top / bottom / inside（容器） */
const dropPos = ref<'' | 'top' | 'bottom' | 'inside'>('')

function selectNode(e: MouseEvent): void {
  e.stopPropagation()
  designerStore.selectedId = props.node.id
  emit('select-single', { id: props.node.id, additive: e.shiftKey || e.ctrlKey || e.metaKey })
}

function onNodeMouseDown(e: MouseEvent): void {
  if (!isPositioned.value || e.button !== 0) return
  // 容器本体上按下不启动拖拽（避免和子节点操作冲突），容器内子节点可正常拖拽
  if (e.target === e.currentTarget) return
  selectNode(e)
  e.preventDefault()
  emit('drag-start', {
    event: e,
    nodeId: props.node.id,
    x: props.node.x ?? 0,
    y: props.node.y ?? 0,
    width: props.node.width ?? 240,
    height: props.node.height ?? 120,
  })
}

function onResizeStart(e: MouseEvent, dir: string): void {
  if (!isPositioned.value || e.button !== 0) return
  e.stopPropagation()
  e.preventDefault()
  designerStore.selectedId = props.node.id
  emit('resize-start', {
    event: e,
    nodeId: props.node.id,
    dir,
    x: props.node.x ?? 0,
    y: props.node.y ?? 0,
    width: props.node.width ?? 240,
    height: props.node.height ?? 120,
  })
}

function onNodeDragStart(e: DragEvent): void {
  if (isPositioned.value) return
  e.stopPropagation()
  if (!e.dataTransfer) return
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('application/x-node-id', props.node.id)
}

function onDragOver(e: DragEvent): void {
  if (isPositioned.value) return
  e.preventDefault()
  e.stopPropagation()
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const ratio = (e.clientY - rect.top) / rect.height
  if (isContainer.value && ratio > 0.25 && ratio < 0.75) {
    dropPos.value = 'inside'
  } else {
    dropPos.value = ratio < 0.5 ? 'top' : 'bottom'
  }
}

function onDragLeave(e: DragEvent): void {
  if (isPositioned.value) return
  e.stopPropagation()
  dropPos.value = ''
}

function onDrop(e: DragEvent): void {
  if (isPositioned.value) return
  e.preventDefault()
  e.stopPropagation()
  const pos = dropPos.value
  dropPos.value = ''
  const materialType = e.dataTransfer?.getData('application/x-material')
  const nodeId = e.dataTransfer?.getData('application/x-node-id')
  if (!materialType && !nodeId) return

  if (isContainer.value && pos === 'inside') {
    const insertIndex = props.node.children.length
    if (materialType) addNode(materialType, props.node.id, insertIndex)
    else if (nodeId) moveNode(nodeId, props.node.id, insertIndex)
  } else {
    const insertIndex = pos === 'top' ? props.index : props.index + 1
    if (materialType) addNode(materialType, props.parentId, insertIndex)
    else if (nodeId) moveNode(nodeId, props.parentId, insertIndex)
  }
}

function onDelete(e: MouseEvent): void {
  e.stopPropagation()
  // 批量删除：当前节点在多选集合中时，删除所有选中节点
  const ids = getSelectionIds()
  if (ids.length > 1 && ids.includes(props.node.id)) {
    removeNodes(ids)
  } else {
    removeNode(props.node.id)
  }
}

function onCopy(e: MouseEvent): void {
  e.stopPropagation()
  copyNode(props.node.id)
}

const wrapperClass = computed(() => {
  const cls = ['canvas-node']
  if (isPositioned.value) cls.push('canvas-node-positioned')
  if (isSelected.value) cls.push('canvas-node-selected')
  if (dropPos.value === 'top') cls.push('drag-over-top')
  if (dropPos.value === 'bottom') cls.push('drag-over-bottom')
  if (dropPos.value === 'inside') cls.push('drag-over-container')
  return cls.join(' ')
})
</script>

<template>
  <div
    :id="`canvas-node-${node.id}`"
    :class="wrapperClass"
    :style="wrapperStyle"
    :draggable="!isPositioned"
    :data-section="node.sectionKey || undefined"
    @click="selectNode"
    @mousedown="onNodeMouseDown"
    @dragstart="onNodeDragStart"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <div v-if="isSelected" class="node-actions" @click.stop @mousedown.stop>
      <span class="node-label">{{ cfg?.title }}</span>
      <button class="action-btn" title="复制" @click="onCopy">⧉</button>
      <button class="action-btn action-btn-danger" title="删除" @click="onDelete">✕</button>
    </div>

    <!-- 普通控件：外包一层承载控件级 CSS 样式 -->
    <div v-if="!isContainer" class="node-body" :style="bodyStyle">
      <component
        :is="materialComponents[node.type]"
        v-bind="boundProps"
      />
    </div>

    <!-- 容器控件：子节点渲染在内容区，控件级 CSS 样式已应用在外层 wrapper（定位时）或单独内容区（非定位时） -->
    <component
      :is="materialComponents[node.type]"
      v-else
      v-bind="boundProps"
    >
      <div class="container-content">
        <div v-if="!node.children.length" class="container-empty">拖入组件到此容器</div>
        <CanvasNode
          v-for="(child, i) in node.children"
          :key="child.id"
          :node="child"
          :parent-id="node.id"
          :index="i"
          :positioned="false"
          @select-single="emit('select-single', $event)"
        />
      </div>
    </component>

    <div v-if="isSelected && isPositioned" class="resize-handles">
      <span
        v-for="dir in ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']"
        :key="dir"
        :class="['resize-handle', dir]"
        @mousedown="onResizeStart($event, dir)"
      />
    </div>
  </div>
</template>

<style scoped>
.canvas-node {
  position: relative;
  cursor: move;
}
.canvas-node-positioned {
  box-sizing: border-box;
  overflow: visible;
}
.canvas-node-selected {
  outline: 1px solid #1976d2;
  outline-offset: 1px;
}
.node-actions {
  position: absolute;
  top: -24px;
  right: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 4px;
  background: #1976d2;
  color: #fff;
  border-radius: 3px;
  padding: 2px 6px;
  font-size: 12px;
  line-height: 18px;
}
.node-label {
  max-width: 80px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.action-btn {
  border: none;
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  border-radius: 3px;
  cursor: pointer;
  font-size: 12px;
  padding: 0 5px;
  line-height: 16px;
}
.action-btn:hover {
  background: rgba(255, 255, 255, 0.35);
}
.action-btn-danger:hover {
  background: #e53935;
}
.container-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 40px;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
.node-body {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
.container-empty {
  color: #c0c4cc;
  font-size: 12px;
  text-align: center;
  padding: 12px 0;
}

/* 布局容器 body 区域：aside + main 横向排列 */
[data-section="body"] > .container-content {
  flex-direction: row !important;
  gap: 0;
  height: 100%;
}
.resize-handles {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.resize-handle {
  position: absolute;
  width: 8px;
  height: 8px;
  background: #fff;
  border: 1px solid #1976d2;
  border-radius: 1px;
  pointer-events: auto;
  z-index: 5;
}
.resize-handle.n {
  top: -4px;
  left: 50%;
  transform: translateX(-50%);
  cursor: n-resize;
}
.resize-handle.s {
  bottom: -4px;
  left: 50%;
  transform: translateX(-50%);
  cursor: s-resize;
}
.resize-handle.e {
  right: -4px;
  top: 50%;
  transform: translateY(-50%);
  cursor: e-resize;
}
.resize-handle.w {
  left: -4px;
  top: 50%;
  transform: translateY(-50%);
  cursor: w-resize;
}
.resize-handle.nw {
  top: -4px;
  left: -4px;
  cursor: nwse-resize;
}
.resize-handle.ne {
  top: -4px;
  right: -4px;
  cursor: nesw-resize;
}
.resize-handle.sw {
  bottom: -4px;
  left: -4px;
  cursor: nesw-resize;
}
.resize-handle.se {
  bottom: -4px;
  right: -4px;
  cursor: nwse-resize;
}
</style>
