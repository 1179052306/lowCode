import { reactive, computed, ref } from 'vue'
import type { ComponentSchema, PageSchema, PageCss, NodeCss, DefaultChildNode } from '@/types/schema'
import { getConfig } from '@/materials'

let idSeed = 0

/** 生成唯一节点 id */
export function genId(): string {
  idSeed += 1
  return `node_${Date.now().toString(36)}_${idSeed}`
}

/** 递归重置节点树中所有 id */
function regenerateIds(node: ComponentSchema): void {
  node.id = genId()
  for (const child of node.children) {
    regenerateIds(child)
  }
}

/** 深拷贝节点（重置 id 由调用方决定） */
export function cloneNode(node: ComponentSchema, regenerateId = true): ComponentSchema {
  const copy: ComponentSchema = JSON.parse(JSON.stringify(node))
  if (regenerateId) {
    regenerateIds(copy)
  }
  return copy
}

/** 在节点树中查找节点及其父节点 */
function findNode(
  list: ComponentSchema[],
  id: string,
  parent: ComponentSchema | null = null,
): { node: ComponentSchema; parent: ComponentSchema | null; list: ComponentSchema[]; index: number } | null {
  for (let i = 0; i < list.length; i++) {
    const node = list[i]
    if (node.id === id) return { node, parent, list, index: i }
    if (node.children.length) {
      const found = findNode(node.children, id, node)
      if (found) return found
    }
  }
  return null
}

/** 判断 targetId 是否为 nodeId 的后代（防止拖入自身子孙） */
function isDescendant(node: ComponentSchema, targetId: string): boolean {
  for (const child of node.children) {
    if (child.id === targetId || isDescendant(child, targetId)) return true
  }
  return false
}

/** 全局设计器状态 */
export const designerStore = reactive({
  pageId: `page_${Date.now().toString(36)}`,
  pageName: '未命名页面',
  pageCss: { background: '#ffffff' } as PageCss,
  schema: ref<ComponentSchema[]>([]),
  selectedId: null as string | null,
  /** 多选集合：批量删除/复制/剪切/粘贴的操作对象（含框选） */
  selectedIds: [] as string[],
  /** 属性或结构变化时自增，用于让画布/预览组件重新绑定 props */
  schemaRevision: 0,
  /** 剪贴板中的节点集合（支持多选复制/剪切，内部剪贴板） */
  clipboardNodes: [] as ComponentSchema[],
  /** 预览模式 */
  previewMode: false,
})

/** 历史记录（撤销/重做） */
const history = reactive({
  undoStack: [] as string[],
  redoStack: [] as string[],
})

function snapshot(): string {
  return JSON.stringify({
    schema: designerStore.schema,
    pageName: designerStore.pageName,
    pageCss: designerStore.pageCss,
    pageId: designerStore.pageId,
  })
}

/** 记录一次历史快照（在变更前调用） */
export function pushHistory(): void {
  history.undoStack.push(snapshot())
  if (history.undoStack.length > 50) history.undoStack.shift()
  history.redoStack = []
}

export function undo(): void {
  const prev = history.undoStack.pop()
  if (!prev) return
  history.redoStack.push(snapshot())
  const state = JSON.parse(prev)
  designerStore.schema = state.schema ?? []
  designerStore.pageName = state.pageName ?? '未命名页面'
  designerStore.pageCss = state.pageCss ?? { background: '#ffffff' }
  designerStore.pageId = state.pageId ?? designerStore.pageId
  designerStore.selectedId = null
  designerStore.selectedIds = []
}

export function redo(): void {
  const next = history.redoStack.pop()
  if (!next) return
  history.undoStack.push(snapshot())
  const state = JSON.parse(next)
  designerStore.schema = state.schema ?? []
  designerStore.pageName = state.pageName ?? '未命名页面'
  designerStore.pageCss = state.pageCss ?? { background: '#ffffff' }
  designerStore.pageId = state.pageId ?? designerStore.pageId
  designerStore.selectedId = null
  designerStore.selectedIds = []
}

export const canUndo = computed(() => history.undoStack.length > 0)
export const canRedo = computed(() => history.redoStack.length > 0)

/** 收集节点树中的所有节点（含自身） */
export function collectAllNodes(list: ComponentSchema[]): ComponentSchema[] {
  const result: ComponentSchema[] = []
  const walk = (nodes: ComponentSchema[]) => {
    for (const node of nodes) {
      result.push(node)
      if (node.children.length) walk(node.children)
    }
  }
  walk(list)
  return result
}

/** 根据类型生成不重复的默认字段名称 */
function nextFieldName(type: string): string {
  const all = collectAllNodes(designerStore.schema)
  const used = new Set(all.map((node) => node.fieldName).filter(Boolean) as string[])
  const base = type.replace(/[^a-zA-Z0-9]/g, '_')
  let index = 1
  let name = `${base}_${index}`
  while (used.has(name)) {
    index += 1
    name = `${base}_${index}`
  }
  return name
}

/** 为新节点计算画布上的默认位置（避免全部叠在一起） */
function nextRootPosition(list: ComponentSchema[]): { x: number; y: number } {
  const count = list.length
  return {
    x: 24 + (count % 6) * 24,
    y: 24 + (count % 6) * 24,
  }
}

/** 根据物料默认 props 估算控件实际尺寸 */
function defaultNodeSize(type: string): { width: number; height: number } {
  const cfg = getConfig(type)
  const props = cfg?.defaultProps ?? {}
  const compactHeightTypes = new Set([
    'button',
    'input',
    'switch',
    'text',
    'link',
    'dx-button',
    'dx-text-box',
    'dx-number-box',
    'dx-check-box',
    'dx-switch',
    'dx-slider',
    'dx-range-slider',
    'dx-date-box',
    'dx-color-box',
    'dx-select-box',
    'dx-lookup',
    'dx-tag-box',
    'dx-autocomplete',
    'dx-radio-group',
    'dx-drop-down-button',
    'dx-drop-down-box',
    'dx-recurrence-editor',
    'dx-progress-bar',
  ])
  const toNumber = (value: unknown): number | undefined => {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value)
    return undefined
  }
  const size = props.size && typeof props.size === 'object' && !Array.isArray(props.size)
    ? (props.size as Record<string, unknown>)
    : {}
  const width = toNumber(props.width) ?? toNumber(size.width) ?? 240
  const fallbackHeight = compactHeightTypes.has(type) ? 36 : 120
  const height = toNumber(props.height) ?? toNumber(size.height) ?? fallbackHeight
  return { width, height }
}

/** 由物料类型创建新节点 */
export function createNode(type: string): ComponentSchema | null {
  const cfg = getConfig(type)
  if (!cfg) return null
  const pos = nextRootPosition(designerStore.schema)
  const size = defaultNodeSize(type)
  const node: ComponentSchema = {
    id: genId(),
    type,
    props: { ...cfg.defaultProps },
    children: [],
    fieldName: nextFieldName(type),
    x: pos.x,
    y: pos.y,
    width: size.width,
    height: size.height,
  }
  // 自动创建默认子项（Row / Splitter / Container 等布局控件，支持嵌套）
  if (cfg.defaultChildren) {
    node.children = createDefaultChildren(cfg.defaultChildren)
  }
  return node
}

/** 递归创建默认子节点树 */
function createDefaultChildren(defs: DefaultChildNode[]): ComponentSchema[] {
  return defs.map((child) => {
    const node: ComponentSchema = {
      id: genId(),
      type: child.type,
      props: { ...child.props },
      children: child.children ? createDefaultChildren(child.children) : [],
      fieldName: nextFieldName(child.type),
    }
    if (child.sectionKey) node.sectionKey = child.sectionKey
    return node
  })
}

/** 添加节点：parentId 为 null 表示插入根列表，index 为插入位置 */
export function addNode(type: string, parentId: string | null, index: number): void {
  const node = createNode(type)
  if (!node) return
  pushHistory()
  if (parentId === null) {
    designerStore.schema.splice(index, 0, node)
  } else {
    const found = findNode(designerStore.schema, parentId)
    if (found) found.node.children.splice(index, 0, node)
  }
  designerStore.selectedId = node.id
  designerStore.selectedIds = [node.id]
}

/** 移动节点到新位置（画布内拖拽排序 / 拖入容器） */
export function moveNode(nodeId: string, parentId: string | null, index: number): boolean {
  const found = findNode(designerStore.schema, nodeId)
  if (!found) return false
  // 不能拖入自身或自身后代
  if (parentId === nodeId) return false
  if (parentId !== null) {
    const parentFound = findNode(designerStore.schema, parentId)
    if (!parentFound || isDescendant(found.node, parentId)) return false
  }
  pushHistory()
  // 先移除
  found.list.splice(found.index, 1)
  // 修正移除后目标位置索引（同一列表且原位置在目标前）
  let insertIndex = index
  if (parentId === null && found.parent === null && found.index < index) insertIndex -= 1
  if (
    parentId !== null &&
    found.parent !== null &&
    found.parent.id === parentId &&
    found.index < index
  ) {
    insertIndex -= 1
  }
  if (parentId === null) {
    designerStore.schema.splice(insertIndex, 0, found.node)
  } else {
    const parentFound = findNode(designerStore.schema, parentId)
    if (parentFound) parentFound.node.children.splice(insertIndex, 0, found.node)
  }
  designerStore.selectedId = nodeId
  designerStore.selectedIds = [nodeId]
  return true
}

/** 删除节点 */
export function removeNode(id: string): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  pushHistory()
  found.list.splice(found.index, 1)
  if (designerStore.selectedId === id) designerStore.selectedId = null
  designerStore.selectedIds = designerStore.selectedIds.filter((x) => x !== id)
}

/** 批量删除节点（含容器维度：删除容器会连同其所有子节点一起删除） */
export function removeNodes(ids: string[]): void {
  const toRemove = new Set(ids)
  if (!toRemove.size) return
  pushHistory()
  let removed = false
  const removeInList = (list: ComponentSchema[]) => {
    for (let i = list.length - 1; i >= 0; i--) {
      if (toRemove.has(list[i].id)) {
        list.splice(i, 1)
        removed = true
      } else {
        removeInList(list[i].children)
      }
    }
  }
  removeInList(designerStore.schema)
  if (!removed) {
    // 没有任何节点被删除，回滚空快照
    history.undoStack.pop()
    return
  }
  designerStore.selectedIds = designerStore.selectedIds.filter((id) => !toRemove.has(id))
  if (designerStore.selectedId && toRemove.has(designerStore.selectedId)) {
    designerStore.selectedId = designerStore.selectedIds[0] ?? null
  }
}

/** 复制节点（粘贴到根列表末尾） */
export function copyNode(id: string): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  pushHistory()
  const copy = cloneNode(found.node)
  regenerateFieldNames(copy)
  if (typeof copy.x === 'number') copy.x += 24
  if (typeof copy.y === 'number') copy.y += 24
  designerStore.schema.push(copy)
  designerStore.selectedId = copy.id
  designerStore.selectedIds = [copy.id]
}

/** 为节点及其所有子节点重新生成不重复的字段名 */
function regenerateFieldNames(root: ComponentSchema): void {
  for (const n of [root, ...collectAllNodes(root.children)]) {
    n.fieldName = nextFieldName(n.type)
  }
}

/** 复制单个节点到剪贴板 */
export function copyNodeToClipboard(id: string): void {
  copyNodesToClipboard([id])
}

/** 原地复制节点（Ctrl+D，支持多选，副本偏移 24px） */
export function duplicateNodes(ids: string[]): void {
  if (!ids.length) return
  pushHistory()
  const newIds: string[] = []
  for (const id of ids) {
    const found = findNode(designerStore.schema, id)
    if (!found) continue
    const copy = cloneNode(found.node)
    regenerateFieldNames(copy)
    if (typeof copy.x === 'number') copy.x += 24
    if (typeof copy.y === 'number') copy.y += 24
    designerStore.schema.push(copy)
    newIds.push(copy.id)
  }
  if (newIds.length) {
    designerStore.selectedIds = newIds
    designerStore.selectedId = newIds[0] ?? null
  } else {
    // 没有实际复制任何节点，回滚空快照
    history.undoStack.pop()
  }
}

/** 批量复制节点到内部剪贴板（容器维度：容器连同子树一起复制） */
export function copyNodesToClipboard(ids: string[]): void {
  const nodes: ComponentSchema[] = []
  for (const id of ids) {
    const found = findNode(designerStore.schema, id)
    if (found) nodes.push(cloneNode(found.node, false))
  }
  designerStore.clipboardNodes = nodes
}

/** 剪切单个节点到剪贴板 */
export function cutNodeToClipboard(id: string): void {
  cutNodesToClipboard([id])
}

/** 批量剪切节点到内部剪贴板（容器维度） */
export function cutNodesToClipboard(ids: string[]): void {
  copyNodesToClipboard(ids)
  removeNodes(ids)
}

/** 粘贴剪贴板中的节点到画布根列表末尾（支持多选粘贴） */
export function pasteClipboard(): void {
  const sources = designerStore.clipboardNodes
  if (!sources.length) return
  pushHistory()
  const pastedIds: string[] = []
  for (const source of sources) {
    const copy = cloneNode(source)
    regenerateFieldNames(copy)
    if (typeof copy.x === 'number') copy.x += 24
    if (typeof copy.y === 'number') copy.y += 24
    designerStore.schema.push(copy)
    pastedIds.push(copy.id)
  }
  designerStore.selectedIds = pastedIds
  designerStore.selectedId = pastedIds[0] ?? null
}

// ---------- 选中集合管理 ----------

/** 获取当前操作对象集合：优先多选集合，其次单选 */
export function getSelectionIds(): string[] {
  if (designerStore.selectedIds.length) return [...designerStore.selectedIds]
  if (designerStore.selectedId) return [designerStore.selectedId]
  return []
}

/** 单选某个节点 */
export function selectSingleNode(id: string): void {
  designerStore.selectedId = id
  designerStore.selectedIds = [id]
}

/** 切换某个节点的多选状态（Shift+点击 / 框选） */
export function toggleSelectNode(id: string): void {
  const idx = designerStore.selectedIds.indexOf(id)
  if (idx >= 0) {
    designerStore.selectedIds.splice(idx, 1)
    if (designerStore.selectedId === id) {
      designerStore.selectedId = designerStore.selectedIds[0] ?? null
    }
  } else {
    designerStore.selectedIds.push(id)
    designerStore.selectedId = id
  }
}

/** 设置多选集合（框选 / 搜索选中） */
export function setSelection(ids: string[]): void {
  designerStore.selectedIds = [...ids]
  designerStore.selectedId = ids[0] ?? null
}

/** 清空所有选中 */
export function clearSelection(): void {
  designerStore.selectedIds = []
  designerStore.selectedId = null
}

/** 判断节点是否在选中集合中 */
export function isNodeSelected(id: string): boolean {
  return designerStore.selectedIds.includes(id) || designerStore.selectedId === id
}

// ---------- CSS 样式 ----------

/** 更新控件级 CSS 样式（传空字符串表示清除该项） */
export function updateNodeCss(id: string, key: keyof NodeCss, value: string): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  pushHistory()
  const css: NodeCss = { ...(found.node.css ?? {}) }
  const trimmed = value.trim()
  if (!trimmed) {
    delete css[key]
  } else {
    css[key] = trimmed
  }
  found.node.css = Object.keys(css).length ? css : undefined
  designerStore.schemaRevision += 1
}

/** 将节点 css 转换为可绑定到元素 style 的对象 */
export function resolveNodeStyle(node: ComponentSchema): Record<string, string> {
  const css = node.css
  if (!css) return {}
  const style: Record<string, string> = {}
  if (css.width) style.width = css.width
  if (css.height) style.height = css.height
  if (css.padding) style.padding = css.padding
  if (css.margin) style.margin = css.margin
  if (css.background) style.background = css.background
  if (css.borderRadius) style.borderRadius = css.borderRadius
  if (css.border) style.border = css.border
  if (css.overflow) style.overflow = css.overflow
  if (css.opacity) style.opacity = css.opacity
  return style
}

/** 更新节点属性 */
export function updateProps(id: string, prop: string, value: unknown): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  pushHistory()
  setPropValue(found.node.props, prop, value)
  designerStore.schemaRevision += 1
}

/** 移除节点上的某个属性（恢复为组件默认值） */
export function removeProp(id: string, prop: string): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  pushHistory()
  deletePropValue(found.node.props, prop)
  designerStore.schemaRevision += 1
}

/** 更新自由画布中节点位置 */
export function updateNodePosition(id: string, x: number, y: number): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  found.node.x = Math.max(0, x)
  found.node.y = Math.max(0, y)
  designerStore.schemaRevision += 1
}

/** 更新控件实际渲染尺寸 */
export function resizeNode(id: string, width: number, height: number): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  found.node.width = Math.max(20, width)
  found.node.height = Math.max(20, height)
  designerStore.schemaRevision += 1
}

/** 更新控件字段名称（调用方负责校验唯一性） */
export function updateFieldName(id: string, fieldName: string): void {
  const found = findNode(designerStore.schema, id)
  if (!found) return
  pushHistory()
  found.node.fieldName = fieldName.trim()
  designerStore.schemaRevision += 1
}

/** 更新页面级 CSS */
export function updatePageCss(patch: Partial<PageCss>): void {
  pushHistory()
  Object.assign(designerStore.pageCss, patch)
  designerStore.schemaRevision += 1
}

/** 按点号路径读取对象属性，路径不存在或中间值不是对象时返回 undefined */
export function getPropValue(target: Record<string, unknown>, path: string): unknown {
  const keys = path.split('.')
  let current: unknown = target
  for (const key of keys) {
    if (current === null || typeof current !== 'object' || Array.isArray(current)) return undefined
    if (!Object.prototype.hasOwnProperty.call(current, key)) return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}

/** 按点号路径判断属性是否已设置 */
export function hasPropValue(target: Record<string, unknown>, path: string): boolean {
  const keys = path.split('.')
  let current: unknown = target
  for (const key of keys) {
    if (current === null || typeof current !== 'object' || Array.isArray(current)) return false
    if (!Object.prototype.hasOwnProperty.call(current, key)) return false
    current = (current as Record<string, unknown>)[key]
  }
  return true
}

/** 按点号路径写入属性，路径中间的普通值会被替换为对象 */
export function setPropValue(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split('.')
  let current: Record<string, unknown> = target
  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i]
    const next = current[key]
    const child: Record<string, unknown> =
      next && typeof next === 'object' && !Array.isArray(next)
        ? { ...(next as Record<string, unknown>) }
        : {}
    current[key] = child
    current = child
  }
  const lastKey = keys[keys.length - 1]
  if (value === undefined) {
    delete current[lastKey]
  } else {
    current[lastKey] = value
  }
}

/** 按点号路径删除属性，并清理因此变空的父对象 */
export function deletePropValue(target: Record<string, unknown>, path: string): void {
  const keys = path.split('.')
  const chain: { parent: Record<string, unknown>; key: string }[] = []
  let current: Record<string, unknown> = target
  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i]
    const next = current[key]
    if (next === null || typeof next !== 'object' || Array.isArray(next)) return
    chain.push({ parent: current, key })
    current = next as Record<string, unknown>
  }
  const leafKey = keys[keys.length - 1]
  delete current[leafKey]
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const { parent, key } = chain[i]
    const child = parent[key] as Record<string, unknown> | undefined
    if (child && typeof child === 'object' && !Array.isArray(child) && Object.keys(child).length === 0) {
      delete parent[key]
    } else {
      break
    }
  }
}

/** 获取当前选中节点 */
export function getSelectedNode(): ComponentSchema | null {
  if (!designerStore.selectedId) return null
  return findNode(designerStore.schema, designerStore.selectedId)?.node ?? null
}

/** 导出页面 Schema */
export function exportSchema(): PageSchema {
  return {
    version: '1.0.0',
    pageId: designerStore.pageId,
    pageName: designerStore.pageName,
    pageCss: { ...designerStore.pageCss },
    root: designerStore.schema,
  }
}

/** 导入页面 Schema（整体替换） */
export function importSchema(page: PageSchema): boolean {
  if (!page || !Array.isArray(page.root)) return false
  pushHistory()
  designerStore.schema = page.root
  designerStore.pageId = page.pageId || `page_${Date.now().toString(36)}`
  designerStore.pageName = page.pageName || '未命名页面'
  designerStore.pageCss = page.pageCss ? { ...page.pageCss } : { background: '#ffffff' }
  const allNodes = collectAllNodes(designerStore.schema)
  const usedFieldNames = new Set<string>()
  allNodes.forEach((node, index) => {
    const size = defaultNodeSize(node.type)
    if (!node.fieldName || usedFieldNames.has(node.fieldName)) {
      node.fieldName = nextFieldName(node.type)
    }
    usedFieldNames.add(node.fieldName as string)
    if (typeof node.x !== 'number') node.x = 24 + (index % 6) * 24
    if (typeof node.y !== 'number') node.y = 24 + (index % 6) * 24
    if (typeof node.width !== 'number') node.width = size.width
    if (typeof node.height !== 'number') node.height = size.height
  })
  designerStore.selectedId = null
  designerStore.selectedIds = []
  return true
}

/** 清空画布 */
export function clearCanvas(): void {
  if (!designerStore.schema.length) return
  pushHistory()
  designerStore.schema = []
  designerStore.selectedId = null
  designerStore.selectedIds = []
}
