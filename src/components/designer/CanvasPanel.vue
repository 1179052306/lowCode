<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import CanvasNode from './CanvasNode.vue'
import { getConfig } from '@/materials'
import {
  designerStore,
  addNode,
  moveNode,
  updateNodePosition,
  resizeNode,
  pushHistory,
  setSelection,
  selectSingleNode,
  toggleSelectNode,
  clearSelection,
  isNodeSelected,
} from '@/store/designer'
import type { ComponentSchema } from '@/types/schema'

interface GuideLine {
  type: 'v' | 'h'
  pos: number
}

interface DragState {
  draggedId: string
  nodeIds: string[]
  origins: { id: string; x: number; y: number }[]
  startClientX: number
  startClientY: number
  width: number
  height: number
  x: number
  y: number
  guides: GuideLine[]
}

interface ResizeState {
  nodeId: string
  startClientX: number
  startClientY: number
  origX: number
  origY: number
  origWidth: number
  origHeight: number
  dir: string
}

const SNAP_DISTANCE = 5
const MIN_PAGE_WIDTH = 900
const MIN_PAGE_HEIGHT = 700

const dragState = ref<DragState | null>(null)
const resizeState = ref<ResizeState | null>(null)
const emptyDropActive = ref(false)
const marquee = ref<{ startX: number; startY: number; curX: number; curY: number } | null>(null)
const canvasScrollRef = ref<HTMLElement | null>(null)
const viewport = ref({ width: 0, height: 0 })
let marqueePageElement: HTMLElement | null = null
let skipNextBackgroundClick = false

const isEmpty = computed(() => designerStore.schema.length === 0)

function measureViewport(): void {
  const el = canvasScrollRef.value
  if (!el) return
  viewport.value = {
    width: el.clientWidth - 20,
    height: el.clientHeight - 20,
  }
}

onMounted(() => {
  measureViewport()
  window.addEventListener('resize', measureViewport)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', measureViewport)
})

const pageSize = computed(() => {
  let width = Math.max(MIN_PAGE_WIDTH, viewport.value.width)
  let height = Math.max(MIN_PAGE_HEIGHT, viewport.value.height)
  for (const node of designerStore.schema) {
    const right = (node.x ?? 0) + (node.width ?? 240) + 48
    const bottom = (node.y ?? 0) + (node.height ?? 120) + 48
    if (right > width) width = right
    if (bottom > height) height = bottom
  }
  return { width: Math.ceil(width), height: Math.ceil(height) }
})

const pageStyle = computed(() => ({
  width: `${pageSize.value.width}px`,
  height: `${pageSize.value.height}px`,
  background: designerStore.pageCss.background || '#ffffff',
}))

function onBackgroundClick(): void {
  if (skipNextBackgroundClick) {
    skipNextBackgroundClick = false
    return
  }
  clearSelection()
}

/** 单选 / Shift（Ctrl）加选 */
function onSelectSingle(payload: { id: string; additive: boolean }): void {
  if (payload.additive) toggleSelectNode(payload.id)
  else selectSingleNode(payload.id)
}

function pagePointFromElement(element: HTMLElement, e: MouseEvent): { x: number; y: number } {
  const rect = element.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function onPageMouseDown(e: MouseEvent): void {
  if (e.button !== 0) return
  marqueePageElement = e.currentTarget as HTMLElement
  const point = pagePointFromElement(marqueePageElement, e)
  marquee.value = { startX: point.x, startY: point.y, curX: point.x, curY: point.y }
  window.addEventListener('mousemove', onPageMouseMove)
  window.addEventListener('mouseup', onPageMouseUp)
}

function onPageMouseMove(e: MouseEvent): void {
  if (!marquee.value) return
  if (!marqueePageElement) return
  const point = pagePointFromElement(marqueePageElement, e)
  marquee.value.curX = point.x
  marquee.value.curY = point.y
  updateMarqueeSelection()
}

function updateMarqueeSelection(): void {
  if (!marquee.value) return
  const left = Math.min(marquee.value.startX, marquee.value.curX)
  const right = Math.max(marquee.value.startX, marquee.value.curX)
  const top = Math.min(marquee.value.startY, marquee.value.curY)
  const bottom = Math.max(marquee.value.startY, marquee.value.curY)
  const ids: string[] = []
  for (const node of designerStore.schema) {
    const x = node.x ?? 0
    const y = node.y ?? 0
    const w = node.width ?? 240
    const h = node.height ?? 120
    if (x + w >= left && x <= right && y + h >= top && y <= bottom) {
      ids.push(node.id)
    }
  }
  setSelection(ids)
}

function onPageMouseUp(e: MouseEvent): void {
  window.removeEventListener('mousemove', onPageMouseMove)
  window.removeEventListener('mouseup', onPageMouseUp)
  if (!marquee.value) return
  const dx = Math.abs(marquee.value.curX - marquee.value.startX)
  const dy = Math.abs(marquee.value.curY - marquee.value.startY)
  if (dx < 4 && dy < 4) {
    clearSelection()
  } else {
    skipNextBackgroundClick = true
  }
  marquee.value = null
  marqueePageElement = null
}

const marqueeStyle = computed(() => {
  if (!marquee.value) return {}
  const left = Math.min(marquee.value.startX, marquee.value.curX)
  const top = Math.min(marquee.value.startY, marquee.value.curY)
  const width = Math.abs(marquee.value.curX - marquee.value.startX)
  const height = Math.abs(marquee.value.curY - marquee.value.startY)
  return { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }
})

/** 计算拖拽吸附后的位置，并返回需要显示的辅助线 */
function snapRect(
  x: number,
  y: number,
  width: number,
  height: number,
  excludeIds: Set<string>,
): { x: number; y: number; guides: GuideLine[] } {
  const guides: GuideLine[] = []
  const xs = new Set<number>([0, pageSize.value.width])
  const ys = new Set<number>([0, pageSize.value.height])

  for (const node of designerStore.schema) {
    if (excludeIds.has(node.id)) continue
    const nx = node.x ?? 0
    const ny = node.y ?? 0
    const nw = node.width ?? 240
    const nh = node.height ?? 120
    xs.add(nx)
    xs.add(nx + nw / 2)
    xs.add(nx + nw)
    ys.add(ny)
    ys.add(ny + nh / 2)
    ys.add(ny + nh)
  }

  let snapX: number | null = null
  let guideX: number | null = null
  let minDx = SNAP_DISTANCE + 1
  for (const target of xs) {
    const candidates = [
      { edge: x, offset: 0 },
      { edge: x + width / 2, offset: width / 2 },
      { edge: x + width, offset: width },
    ]
    for (const c of candidates) {
      const d = Math.abs(c.edge - target)
      if (d < minDx) {
        minDx = d
        snapX = target - c.offset
        guideX = target
      }
    }
  }
  if (snapX !== null) {
    x = snapX
    guides.push({ type: 'v', pos: guideX as number })
  }

  let snapY: number | null = null
  let guideY: number | null = null
  let minDy = SNAP_DISTANCE + 1
  for (const target of ys) {
    const candidates = [
      { edge: y, offset: 0 },
      { edge: y + height / 2, offset: height / 2 },
      { edge: y + height, offset: height },
    ]
    for (const c of candidates) {
      const d = Math.abs(c.edge - target)
      if (d < minDy) {
        minDy = d
        snapY = target - c.offset
        guideY = target
      }
    }
  }
  if (snapY !== null) {
    y = snapY
    guides.push({ type: 'h', pos: guideY as number })
  }

  return { x, y, guides }
}

function onNodeDragStart(payload: {
  event: MouseEvent
  nodeId: string
  x: number
  y: number
  width: number
  height: number
}): void {
  if (payload.event.button !== 0) return
  const isMulti = isNodeSelected(payload.nodeId) && designerStore.selectedIds.length > 1
  const nodeIds = isMulti ? [...designerStore.selectedIds] : [payload.nodeId]
  if (!isMulti) selectSingleNode(payload.nodeId)
  const origins = designerStore.schema
    .filter((node) => nodeIds.includes(node.id))
    .map((node) => ({ id: node.id, x: node.x ?? 0, y: node.y ?? 0 }))
  pushHistory()
  dragState.value = {
    draggedId: payload.nodeId,
    nodeIds,
    origins,
    startClientX: payload.event.clientX,
    startClientY: payload.event.clientY,
    width: payload.width,
    height: payload.height,
    x: payload.x,
    y: payload.y,
    guides: [],
  }
  window.addEventListener('mousemove', onDragMove)
  window.addEventListener('mouseup', onDragEnd)
}

function onDragMove(e: MouseEvent): void {
  if (!dragState.value) return
  const state = dragState.value
  const dx = e.clientX - state.startClientX
  const dy = e.clientY - state.startClientY
  const draggedOrigin = state.origins.find((origin) => origin.id === state.draggedId)
  if (!draggedOrigin) return
  const rawX = draggedOrigin.x + dx
  const rawY = draggedOrigin.y + dy
  const result = snapRect(
    rawX,
    rawY,
    state.width,
    state.height,
    new Set(state.nodeIds),
  )
  state.x = result.x
  state.y = result.y
  state.guides = result.guides
  const moveDX = result.x - draggedOrigin.x
  const moveDY = result.y - draggedOrigin.y
  for (const origin of state.origins) {
    updateNodePosition(origin.id, origin.x + moveDX, origin.y + moveDY)
  }
}

function onDragEnd(): void {
  window.removeEventListener('mousemove', onDragMove)
  window.removeEventListener('mouseup', onDragEnd)
  dragState.value = null
}

function onNodeResizeStart(payload: {
  event: MouseEvent
  nodeId: string
  dir: string
  x: number
  y: number
  width: number
  height: number
}): void {
  if (payload.event.button !== 0) return
  pushHistory()
  resizeState.value = {
    nodeId: payload.nodeId,
    startClientX: payload.event.clientX,
    startClientY: payload.event.clientY,
    origX: payload.x,
    origY: payload.y,
    origWidth: payload.width,
    origHeight: payload.height,
    dir: payload.dir,
  }
  window.addEventListener('mousemove', onResizeMove)
  window.addEventListener('mouseup', onResizeEnd)
}

function onResizeMove(e: MouseEvent): void {
  if (!resizeState.value) return
  const state = resizeState.value
  const dx = e.clientX - state.startClientX
  const dy = e.clientY - state.startClientY
  let x = state.origX
  let y = state.origY
  let width = state.origWidth
  let height = state.origHeight

  if (state.dir.includes('e')) width = state.origWidth + dx
  if (state.dir.includes('s')) height = state.origHeight + dy
  if (state.dir.includes('w')) {
    width = Math.max(20, state.origWidth - dx)
    x = state.origX + state.origWidth - width
  }
  if (state.dir.includes('n')) {
    height = Math.max(20, state.origHeight - dy)
    y = state.origY + state.origHeight - height
  }
  width = Math.max(20, width)
  height = Math.max(20, height)

  updateNodePosition(state.nodeId, x, y)
  resizeNode(state.nodeId, width, height)
}

function onResizeEnd(): void {
  window.removeEventListener('mousemove', onResizeMove)
  window.removeEventListener('mouseup', onResizeEnd)
  resizeState.value = null
}

/** 查找落点下的根级容器（取最上层，即最后渲染的） */
function findContainerAt(x: number, y: number): ComponentSchema | null {
  for (let i = designerStore.schema.length - 1; i >= 0; i -= 1) {
    const node = designerStore.schema[i]
    if (!getConfig(node.type)?.isContainer) continue
    const nx = node.x ?? 0
    const ny = node.y ?? 0
    const nw = node.width ?? 240
    const nh = node.height ?? 120
    if (x >= nx && x <= nx + nw && y >= ny && y <= ny + nh) return node
  }
  return null
}

function onCanvasDragOver(e: DragEvent): void {
  e.preventDefault()
  emptyDropActive.value = true
}

function onCanvasDragLeave(): void {
  emptyDropActive.value = false
}

function onCanvasDrop(e: DragEvent): void {
  e.preventDefault()
  emptyDropActive.value = false
  const materialType = e.dataTransfer?.getData('application/x-material')
  const nodeId = e.dataTransfer?.getData('application/x-node-id')
  if (!materialType && !nodeId) return

  const target = e.currentTarget as HTMLElement
  const rect = target.getBoundingClientRect()
  const dropX = e.clientX - rect.left
  const dropY = e.clientY - rect.top

  // 落点在容器内 → 作为容器的子节点（容器维度）
  const container = findContainerAt(dropX, dropY)

  if (materialType) {
    if (container) {
      addNode(materialType, container.id, container.children.length)
    } else {
      addNode(materialType, null, designerStore.schema.length)
      const added = designerStore.schema[designerStore.schema.length - 1]
      if (added) {
        updateNodePosition(
          added.id,
          dropX - (added.width ?? 240) / 2,
          dropY - (added.height ?? 120) / 2,
        )
      }
    }
  } else if (nodeId) {
    if (container && container.id !== nodeId) {
      moveNode(nodeId, container.id, container.children.length)
    } else if (!container) {
      moveNode(nodeId, null, designerStore.schema.length)
      const moved = designerStore.schema.find((node) => node.id === nodeId)
      if (moved) {
        updateNodePosition(
          moved.id,
          dropX - (moved.width ?? 240) / 2,
          dropY - (moved.height ?? 120) / 2,
        )
      }
    }
  }
}
</script>

<template>
  <main class="canvas-panel" @click="onBackgroundClick">
    <div class="canvas-title">{{ designerStore.pageName }}</div>
    <div class="canvas-scroll" ref="canvasScrollRef">
      <div
        class="canvas-page"
        :class="{ 'canvas-drop-active': emptyDropActive }"
        :style="pageStyle"
        @mousedown.self="onPageMouseDown"
        @dragover="onCanvasDragOver"
        @dragleave="onCanvasDragLeave"
        @drop="onCanvasDrop"
      >
        <CanvasNode
          v-for="(node, i) in designerStore.schema"
          :key="node.id"
          :node="node"
          :parent-id="null"
          :index="i"
          :positioned="true"
          :selected="isNodeSelected(node.id)"
          @drag-start="onNodeDragStart"
          @resize-start="onNodeResizeStart"
          @select-single="onSelectSingle"
        />

        <div v-if="isEmpty" class="canvas-empty">
          从左侧拖拽组件到这里开始搭建页面
        </div>

        <template v-if="dragState">
          <div
            v-for="guide in dragState.guides"
            :key="`${guide.type}-${guide.pos}`"
            class="guide-line"
            :class="guide.type"
            :style="guide.type === 'v' ? { left: guide.pos + 'px' } : { top: guide.pos + 'px' }"
          />
        </template>

        <div v-if="marquee" class="marquee-box" :style="marqueeStyle" />
      </div>
    </div>
  </main>
</template>

<style scoped>
.canvas-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  background: #e8ebef;
  overflow: hidden;
}
.canvas-title {
  flex: 0 0 34px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: #606266;
  border-bottom: 1px solid #e4e7ed;
}
.canvas-scroll {
  flex: 1;
  overflow: auto;
  padding: 10px;
}
.canvas-page {
  position: relative;
  margin: 0 auto;
  min-width: 900px;
  min-height: 700px;
  border: 1px solid #dfe3e8;
  border-radius: 4px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
  transition: border-color 0.15s;
}
.canvas-drop-active {
  border-color: #1976d2;
}
.canvas-empty {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: #c0c4cc;
  text-align: center;
  font-size: 13px;
  pointer-events: none;
}
.guide-line {
  position: absolute;
  z-index: 30;
  pointer-events: none;
}
.guide-line.v {
  top: 0;
  bottom: 0;
  border-left: 1px dashed #1976d2;
}
.guide-line.h {
  left: 0;
  right: 0;
  border-top: 1px dashed #1976d2;
}
.marquee-box {
  position: absolute;
  z-index: 25;
  pointer-events: none;
  border: 1px solid #1976d2;
  background: rgba(25, 118, 210, 0.08);
}
</style>
