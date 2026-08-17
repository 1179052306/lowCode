<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DxTextBox from 'devextreme-vue/text-box'
import DxNumberBox from 'devextreme-vue/number-box'
import DxSwitch from 'devextreme-vue/switch'
import DxSelectBox from 'devextreme-vue/select-box'
import DxColorBox from 'devextreme-vue/color-box'
import DxButton from 'devextreme-vue/button'

import { getConfig } from '@/materials'
import {
  designerStore,
  getSelectedNode,
  updateProps,
  removeProp,
  getPropValue,
  hasPropValue,
  setPropValue,
  deletePropValue,
  updateFieldName,
  updatePageCss,
  updateNodeCss,
  selectSingleNode,
  collectAllNodes,
  addNode,
  removeNode,
} from '@/store/designer'
import type { PropSetterConfig, NodeCss } from '@/types/schema'
import { dxPropMeta } from '@/materials/dx-prop-meta'
import { translatePropName } from '@/materials/prop-labels'

const selectedNode = computed(() => getSelectedNode())
const cfg = computed(() => (selectedNode.value ? getConfig(selectedNode.value.type) : undefined))

/** 当前活动标签页 */
const activeTab = ref<'basic' | 'css' | 'all' | 'layout'>('basic')

/** 控件搜索（已由 DxSelectBox 内置搜索处理） */

/** 更多属性区域的搜索关键字 */
const searchKeyword = ref('')
const fieldNameError = ref('')

/** 本地编辑副本 */
const editingProps = ref<Record<string, unknown>>({})

function getEditable(prop: string): unknown {
  return getPropValue(editingProps.value, prop)
}
function setEditable(prop: string, value: unknown): void {
  setPropValue(editingProps.value, prop, value)
}
function deleteEditable(prop: string): void {
  deletePropValue(editingProps.value, prop)
}

/** JSON 设置器的文本缓存 */
const jsonTextCache = ref<Record<string, string>>({})
const jsonError = ref<Record<string, string>>({})

function jsonKey(nodeId: string, prop: string): string {
  return `${nodeId}::${prop}`
}
function getJsonText(nodeId: string, prop: string, value: unknown): string {
  const key = jsonKey(nodeId, prop)
  if (jsonTextCache.value[key] !== undefined) return jsonTextCache.value[key]
  if (value === undefined || value === null) return ''
  return JSON.stringify(value, null, 2)
}
function onJsonInput(prop: string, raw: string): void {
  const node = getSelectedNode()
  if (!node) return
  const key = jsonKey(node.id, prop)
  jsonTextCache.value[key] = raw
  if (!raw.trim()) {
    delete jsonError.value[key]
    deleteEditable(prop)
    removeProp(node.id, prop)
    return
  }
  try {
    const parsed = JSON.parse(raw)
    delete jsonError.value[key]
    setEditable(prop, parsed)
    updateProps(node.id, prop, parsed)
  } catch (err) {
    jsonError.value[key] = err instanceof Error ? err.message : String(err)
  }
}

watch(
  () => designerStore.selectedId,
  () => {
    const node = getSelectedNode()
    editingProps.value = node ? { ...node.props } : {}
    jsonTextCache.value = {}
    jsonError.value = {}
    searchKeyword.value = ''
    fieldNameError.value = ''
    activeTab.value = 'basic'
  },
  { immediate: true },
)

/** 控件字段名称 */
function onFieldNameInput(e: Event): void {
  const node = getSelectedNode()
  if (!node) return
  const input = e.target as HTMLInputElement
  const value = input.value.trim()
  if (!value) { fieldNameError.value = '字段名称不能为空'; return }
  const allNodes = collectAllNodes(designerStore.schema)
  if (allNodes.some((n) => n.id !== node.id && n.fieldName === value)) {
    fieldNameError.value = '字段名称已存在，不能重复'; return
  }
  fieldNameError.value = ''
  updateFieldName(node.id, value)
}
function onFieldNameBlur(e: Event): void {
  const node = getSelectedNode()
  const input = e.target as HTMLInputElement
  input.value = node?.fieldName ?? ''
  fieldNameError.value = ''
}

function onPageBackgroundChange(e: { value?: unknown }): void {
  updatePageCss({ background: String(e.value ?? '#ffffff') })
}

function makeHandler(setter: PropSetterConfig) {
  return (e: { value?: unknown }) => {
    setEditable(setter.prop, e.value)
    const node = getSelectedNode()
    if (node) updateProps(node.id, setter.prop, e.value)
  }
}

const fullProps = computed(() => {
  const node = selectedNode.value
  if (!node) return []
  const seen = new Set<string>()
  return (dxPropMeta[node.type] ?? []).filter((p) => {
    if (seen.has(p.name)) return false
    seen.add(p.name)
    return true
  })
})

const coveredProps = computed(() => {
  const set = new Set<string>()
  for (const setter of cfg.value?.propSetters ?? []) set.add(setter.prop)
  return set
})

const NON_CONFIGURABLE_PROPS = new Set([
  'isDirty', 'isValid', 'validationError', 'validationErrors', 'validationStatus',
  'validationMessageMode', 'validationMessagePosition', 'opened',
  'selectedItemKeys', 'selectedItems', 'selectedRowKeys',
  'focusedRowIndex', 'focusedRowKey', 'focusedColumnIndex', 'typingUsers', 'alerts',
])

const moreProps = computed(() =>
  fullProps.value.filter(
    (p) => !coveredProps.value.has(p.name) && !NON_CONFIGURABLE_PROPS.has(p.name),
  ),
)

const normalizedKeyword = computed(() => searchKeyword.value.trim().toLowerCase())

const filteredCommonSetters = computed(() => {
  const setters = cfg.value?.propSetters ?? []
  const kw = normalizedKeyword.value
  if (!kw) return setters
  return setters.filter(
    (setter) => setter.prop.toLowerCase().includes(kw) || setter.label.toLowerCase().includes(kw),
  )
})

function isSet(prop: string): boolean {
  const node = selectedNode.value
  if (!node) return false
  return hasPropValue(node.props, prop)
}

function clearProp(prop: string): void {
  const node = getSelectedNode()
  if (!node) return
  deleteEditable(prop)
  delete jsonTextCache.value[jsonKey(node.id, prop)]
  delete jsonError.value[jsonKey(node.id, prop)]
  removeProp(node.id, prop)
}

function makeFullHandler(prop: string) {
  return (e: { value?: unknown }) => {
    setEditable(prop, e.value)
    const node = getSelectedNode()
    if (node) updateProps(node.id, prop, e.value)
  }
}

function displayName(name: string): string {
  return translatePropName(name)
}

function formatSetterLabel(setter: PropSetterConfig): string {
  const suffix = `（${setter.prop}）`
  if (setter.label.endsWith(suffix)) return setter.label
  return `${setter.label}${suffix}`
}

function fullPropMatches(p: { name: string; kind: string }, kw: string): boolean {
  return p.name.toLowerCase().includes(kw) || displayName(p.name).toLowerCase().includes(kw)
}

const MAX_RESULTS = 300
const filteredMoreProps = computed(() => {
  const kw = normalizedKeyword.value
  if (kw) return moreProps.value.filter((p) => fullPropMatches(p, kw)).slice(0, MAX_RESULTS)
  return moreProps.value
})
const resultTruncated = computed(() => {
  const kw = normalizedKeyword.value
  if (!kw) return false
  return moreProps.value.filter((p) => fullPropMatches(p, kw)).length > MAX_RESULTS
})

function numberValue(v: unknown): number | undefined {
  if (v === undefined || v === null || v === '') return undefined
  const n = Number(v)
  return Number.isFinite(n) ? n : undefined
}

// ---------- CSS 样式编辑 ----------

const CSS_FIELDS: { key: keyof NodeCss; label: string; placeholder: string }[] = [
  { key: 'width', label: '宽度', placeholder: '如 100% 或 320px' },
  { key: 'height', label: '高度', placeholder: '如 auto 或 200px' },
  { key: 'padding', label: '内边距', placeholder: '如 10px 或 10px 20px' },
  { key: 'margin', label: '外边距', placeholder: '如 8px 或 8px auto' },
  { key: 'background', label: '背景色', placeholder: '如 #f5f5f5' },
  { key: 'borderRadius', label: '圆角', placeholder: '如 4px 或 50%' },
  { key: 'border', label: '边框', placeholder: '如 1px solid #ddd' },
  { key: 'overflow', label: '溢出', placeholder: 'visible/hidden/auto/scroll' },
  { key: 'opacity', label: '透明度', placeholder: '0 ~ 1' },
]

function getCssValue(key: keyof NodeCss): string {
  return selectedNode.value?.css?.[key] ?? ''
}

function onCssInput(key: keyof NodeCss, e: Event): void {
  const node = getSelectedNode()
  if (!node) return
  const input = e.target as HTMLInputElement
  updateNodeCss(node.id, key, input.value)
}

function onCssColorChange(key: keyof NodeCss) {
  return (e: { value?: unknown }) => {
    const node = getSelectedNode()
    if (!node) return
    updateNodeCss(node.id, key, String(e.value ?? ''))
  }
}

// ---------- 控件搜索 ----------

const allPageNodes = computed(() => collectAllNodes(designerStore.schema))

/** 下拉搜索选项列表 */
const nodeSelectItems = computed(() =>
  allPageNodes.value.map((node) => {
    const c = getConfig(node.type)
    return {
      id: node.id,
      label: `${c?.icon ?? ''} ${c?.title ?? node.type}${node.fieldName ? ' (' + node.fieldName + ')' : ''}`,
      type: node.type,
    }
  }),
)

function onNodeSelectChanged(e: { value?: unknown }): void {
  const id = e.value as string | null
  if (id) selectSingleNode(id)
}

function onNodeSearchSelect(id: string): void {
  selectSingleNode(id)
}

function nodeDisplayLabel(node: { type: string; fieldName?: string }): string {
  const c = getConfig(node.type)
  const name = c?.title ?? node.type
  const field = node.fieldName ? ` (${node.fieldName})` : ''
  return `${name}${field}`
}

// ---------- 布局控件子项管理 (Row / Splitter / Container) ----------

const LAYOUT_TYPES = new Set(['el-row', 'el-splitter', 'el-container'])

const isLayoutContainer = computed(() =>
  selectedNode.value ? LAYOUT_TYPES.has(selectedNode.value.type) : false,
)

const layoutChildren = computed(() => selectedNode.value?.children ?? [])

function addLayoutChild(): void {
  const node = getSelectedNode()
  if (!node || !LAYOUT_TYPES.has(node.type)) return
  addNode('container', node.id, node.children.length)
}

function removeLayoutChild(index: number): void {
  const node = getSelectedNode()
  if (!node || index < 0 || index >= node.children.length) return
  removeNode(node.children[index].id)
}

function onChildPropNumber(childId: string, prop: string, e: Event): void {
  const input = e.target as HTMLInputElement
  const v = input.value.trim()
  updateProps(childId, prop, v ? Number(v) : 0)
}

function onChildPropSwitch(childId: string, prop: string, e: { value?: unknown }): void {
  updateProps(childId, prop, !!e.value)
}

// ---- 栅格布局列编辑 ----

const isElRow = computed(() => selectedNode.value?.type === 'el-row')

// ---- 分割面板编辑 ----

const isElSplitter = computed(() => selectedNode.value?.type === 'el-splitter')

// ---- 布局容器区域编辑 ----

const isElContainer = computed(() => selectedNode.value?.type === 'el-container')

const headerSection = computed(() => layoutChildren.value.find((c) => c.sectionKey === 'header'))
const bodySection = computed(() => layoutChildren.value.find((c) => c.sectionKey === 'body'))
const footerSection = computed(() => layoutChildren.value.find((c) => c.sectionKey === 'footer'))
const asideSection = computed(() => bodySection.value?.children.find((c) => c.sectionKey === 'aside'))
const mainSection = computed(() => bodySection.value?.children.find((c) => c.sectionKey === 'main'))

function onSectionProp(sectionNode: { id: string } | undefined, prop: string, e: Event): void {
  if (!sectionNode) return
  const input = e.target as HTMLInputElement
  updateProps(sectionNode.id, prop, input.value)
}

function onSectionColor(sectionNode: { id: string } | undefined, prop: string) {
  return (e: { value?: unknown }) => {
    if (!sectionNode) return
    updateProps(sectionNode.id, prop, String(e.value ?? ''))
  }
}

// ---- 容器快捷事件处理 ----

function onToggleShowHeader(e: { value?: unknown }): void {
  const node = getSelectedNode()
  if (node) updateProps(node.id, 'showHeader', !!e.value)
}
function onToggleShowAside(e: { value?: unknown }): void {
  const node = getSelectedNode()
  if (node) updateProps(node.id, 'showAside', !!e.value)
}
function onToggleShowFooter(e: { value?: unknown }): void {
  const node = getSelectedNode()
  if (node) updateProps(node.id, 'showFooter', !!e.value)
}
function onContainerProp(prop: string, e: Event): void {
  const node = getSelectedNode()
  if (!node) return
  const input = e.target as HTMLInputElement
  updateProps(node.id, prop, input.value)
}
function onContainerColor(prop: string) {
  return (e: { value?: unknown }) => {
    const node = getSelectedNode()
    if (node) updateProps(node.id, prop, String(e.value ?? ''))
  }
}
</script>

<template>
  <aside class="prop-panel">
    <div class="panel-title">属性配置</div>

    <!-- 无选中节点：页面设置 + 控件搜索 -->
    <div v-if="!selectedNode" class="prop-section page-settings">
      <div class="prop-section-title">页面设置</div>
      <div class="prop-item">
        <div class="prop-label">页面名称</div>
        <input v-model="designerStore.pageName" class="page-input" placeholder="请输入页面名称" />
      </div>
      <div class="prop-item">
        <div class="prop-label">页面唯一标识</div>
        <input :value="designerStore.pageId" class="page-input" readonly />
      </div>
      <div class="prop-item">
        <div class="prop-label">页面背景</div>
        <DxColorBox :value="designerStore.pageCss.background" @value-changed="onPageBackgroundChange" />
      </div>
      <div class="page-tip">点击画布空白处即可设置页面信息</div>

      <!-- 控件搜索（仅空白页时显示，支持下拉搜索选择） -->
      <div v-if="allPageNodes.length" class="prop-section" style="margin-top: 18px">
        <div class="prop-section-title">页面控件搜索</div>
        <DxSelectBox
          :items="nodeSelectItems"
          display-expr="label"
          value-expr="id"
          :value="null"
          placeholder="搜索并选择控件"
          :show-clear-button="true"
          :search-enabled="true"
          :search-expr="['label', 'type']"
          search-mode="contains"
          @value-changed="onNodeSelectChanged"
        />
      </div>
    </div>

    <!-- 有选中节点但无配置 -->
    <div v-else-if="!cfg" class="panel-placeholder">
      点击画布中的组件进行配置
    </div>

    <!-- 有选中节点：标签页 -->
    <template v-else>
      <div class="prop-node-type">{{ cfg.icon }} {{ cfg.title }}<span v-if="cfg.enName" class="prop-en-name"> ({{ cfg.enName }})</span></div>

      <!-- 标签页导航 -->
      <div class="prop-tabs">
        <button :class="['prop-tab', activeTab === 'basic' ? 'active' : '']" @click="activeTab = 'basic'">基础属性</button>
        <button v-if="isLayoutContainer" :class="['prop-tab', activeTab === 'layout' ? 'active' : '']" @click="activeTab = 'layout'">布局配置</button>
        <button :class="['prop-tab', activeTab === 'css' ? 'active' : '']" @click="activeTab = 'css'">CSS 样式</button>
        <button :class="['prop-tab', activeTab === 'all' ? 'active' : '']" @click="activeTab = 'all'">全部属性</button>
      </div>

      <!-- ====== 基础属性标签页 ====== -->
      <div v-if="activeTab === 'basic'" class="prop-tab-content">
        <div class="prop-section">
          <div class="prop-section-title">控件标识</div>
          <div class="prop-item">
            <div class="prop-label">字段名称</div>
            <input
              class="page-input"
              :value="selectedNode?.fieldName ?? ''"
              @input="onFieldNameInput"
              @blur="onFieldNameBlur"
            />
            <div v-if="fieldNameError" class="field-name-error">{{ fieldNameError }}</div>
          </div>
        </div>

        <DxTextBox
          v-model:value="searchKeyword"
          placeholder="搜索属性名或中文标签"
          :show-clear-button="true"
          class="prop-search"
        />

        <div v-if="filteredCommonSetters.length" class="prop-section">
          <div class="prop-section-title">可配置属性</div>
          <div v-for="setter in filteredCommonSetters" :key="setter.prop" class="prop-item">
            <div class="prop-label">{{ formatSetterLabel(setter) }}</div>
            <DxTextBox v-if="setter.type === 'input'" :value="String(getEditable(setter.prop) ?? '')" @value-changed="makeHandler(setter)($event)" />
            <DxTextBox v-else-if="setter.type === 'textarea'" :value="String(getEditable(setter.prop) ?? '')" :height="80" @value-changed="makeHandler(setter)($event)" />
            <DxNumberBox v-else-if="setter.type === 'number'" :value="Number(getEditable(setter.prop) ?? 0)" :show-spin-buttons="true" @value-changed="makeHandler(setter)($event)" />
            <DxSwitch v-else-if="setter.type === 'switch'" :value="Boolean(getEditable(setter.prop))" @value-changed="makeHandler(setter)($event)" />
            <DxSelectBox v-else-if="setter.type === 'select'" :items="setter.options ?? []" display-expr="label" value-expr="value" :value="getEditable(setter.prop)" @value-changed="makeHandler(setter)($event)" />
            <DxColorBox v-else-if="setter.type === 'color'" :value="String(getEditable(setter.prop) ?? '#333333')" @value-changed="makeHandler(setter)($event)" />
            <template v-else-if="setter.type === 'json' && selectedNode">
              <textarea class="json-editor" :value="getJsonText(selectedNode.id, setter.prop, getEditable(setter.prop))" spellcheck="false" @input="onJsonInput(setter.prop, ($event.target as HTMLTextAreaElement).value)" />
              <div v-if="jsonError[jsonKey(selectedNode.id, setter.prop)]" class="json-error">JSON 格式错误：{{ jsonError[jsonKey(selectedNode.id, setter.prop)] }}</div>
            </template>
          </div>
        </div>
      </div>

      <!-- ====== CSS 样式标签页 ====== -->
      <div v-if="activeTab === 'css'" class="prop-tab-content">
        <div class="prop-section">
          <div class="prop-section-title">控件 CSS 样式</div>
          <div class="css-tip">支持 CSS 值，如 100%、320px、10px 20px 等</div>
          <div v-for="field in CSS_FIELDS" :key="field.key" class="prop-item">
            <div class="prop-label">{{ field.label }}</div>
            <template v-if="field.key === 'background'">
              <DxColorBox :value="getCssValue(field.key) || '#ffffff'" @value-changed="onCssColorChange(field.key)($event)" />
            </template>
            <template v-else>
              <input
                class="page-input"
                :value="getCssValue(field.key)"
                :placeholder="field.placeholder"
                @input="onCssInput(field.key, $event)"
              />
            </template>
          </div>
        </div>
      </div>

      <!-- ====== 全部属性标签页 ====== -->
      <div v-if="activeTab === 'all'" class="prop-tab-content">
        <DxTextBox
          v-model:value="searchKeyword"
          placeholder="搜索属性名或中文标签"
          :show-clear-button="true"
          class="prop-search"
        />

        <div v-if="moreProps.length" class="prop-section">
          <div class="prop-section-title">全部属性</div>
          <div v-if="!searchKeyword.trim()" class="all-tip">共 {{ moreProps.length }} 个可配置属性</div>
          <div v-if="resultTruncated" class="all-tip warn">结果过多，仅显示前 {{ MAX_RESULTS }} 条</div>

          <div v-for="p in filteredMoreProps" :key="p.name" class="prop-item full-prop">
            <div class="prop-label full-label">
              <span class="prop-name" :title="`${p.name} · ${p.kind}`">{{ displayName(p.name) }}</span>
              <DxButton v-if="isSet(p.name)" icon="close" styling-mode="text" :width="22" :height="22" hint="移除该属性（恢复默认）" @click="clearProp(p.name)" />
            </div>
            <DxTextBox v-if="p.kind === 'string'" :value="String(getEditable(p.name) ?? '')" @value-changed="makeFullHandler(p.name)($event)" />
            <DxNumberBox v-else-if="p.kind === 'number'" :value="numberValue(getEditable(p.name))" :show-spin-buttons="true" @value-changed="makeFullHandler(p.name)($event)" />
            <DxSwitch v-else-if="p.kind === 'boolean'" :value="Boolean(getEditable(p.name))" @value-changed="makeFullHandler(p.name)($event)" />
            <DxSelectBox v-else-if="p.kind === 'select'" :items="p.options ?? []" display-expr="label" value-expr="value" :value="getEditable(p.name)" @value-changed="makeFullHandler(p.name)($event)" />
            <template v-else-if="selectedNode">
              <textarea class="json-editor" :value="getJsonText(selectedNode.id, p.name, getEditable(p.name))" spellcheck="false" @input="onJsonInput(p.name, ($event.target as HTMLTextAreaElement).value)" />
              <div v-if="jsonError[jsonKey(selectedNode.id, p.name)]" class="json-error">JSON 格式错误：{{ jsonError[jsonKey(selectedNode.id, p.name)] }}</div>
            </template>
          </div>

          <div v-if="!filteredMoreProps.length" class="panel-placeholder small">
            {{ searchKeyword.trim() ? '没有匹配的属性' : '暂无更多属性' }}
          </div>
        </div>
      </div>

      <!-- 页面控件搜索已移到空白页状态 -->

      <!-- ====== 布局配置标签页 ====== -->
      <div v-if="activeTab === 'layout' && isLayoutContainer" class="prop-tab-content">
      
        <!-- 栅格布局：列管理 -->
        <div v-if="isElRow" class="prop-section">
          <div class="prop-section-title">列配置 ({{ layoutChildren.length }} 列)</div>
          <div class="items-tip">24 栅格系统，每列占 span/24 宽度，总和不宜超过 24。</div>
          <div v-for="(col, i) in layoutChildren" :key="col.id" class="item-row">
            <div class="item-header">
              <button class="item-select-btn" :class="{ active: designerStore.selectedId === col.id }" @click="selectSingleNode(col.id)">
                <span class="item-index">#{{ i + 1 }}</span> 列 (span={{ col.props.span ?? 12 }})
              </button>
              <button class="item-remove-btn" title="移除" @click="removeLayoutChild(i)">✕</button>
            </div>
            <div class="item-props">
              <div class="item-prop-row">
                <span class="item-prop-label">span (1-24)</span>
                <input class="item-prop-input" type="number" min="1" max="24" :value="col.props.span ?? 12" @input="onChildPropNumber(col.id, 'span', $event)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">offset</span>
                <input class="item-prop-input" type="number" min="0" max="23" :value="col.props.offset ?? 0" @input="onChildPropNumber(col.id, 'offset', $event)" />
              </div>
            </div>
          </div>
          <DxButton text="＋ 添加列" icon="add" styling-mode="outlined" :width="120" @click="addLayoutChild" />
        </div>
      
        <!-- 分割面板：面板管理 -->
        <div v-if="isElSplitter" class="prop-section">
          <div class="prop-section-title">面板配置 ({{ layoutChildren.length }} 个)</div>
          <div class="items-tip">每个面板可配置尺寸 (size)、最小值 (min)、最大值 (max)、可折叠。size=0 表示均分。</div>
          <div v-for="(panel, i) in layoutChildren" :key="panel.id" class="item-row">
            <div class="item-header">
              <button class="item-select-btn" :class="{ active: designerStore.selectedId === panel.id }" @click="selectSingleNode(panel.id)">
                <span class="item-index">#{{ i + 1 }}</span> 面板
              </button>
              <button class="item-remove-btn" title="移除" @click="removeLayoutChild(i)">✕</button>
            </div>
            <div class="item-props">
              <div class="item-prop-row">
                <span class="item-prop-label">size (px/0=均分)</span>
                <input class="item-prop-input" type="number" min="0" step="50" :value="panel.props.size ?? 0" @input="onChildPropNumber(panel.id, 'size', $event)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">min (px)</span>
                <input class="item-prop-input" type="number" min="0" step="50" :value="panel.props.min ?? 0" @input="onChildPropNumber(panel.id, 'min', $event)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">max (px/0=不限)</span>
                <input class="item-prop-input" type="number" min="0" step="50" :value="panel.props.max ?? 0" @input="onChildPropNumber(panel.id, 'max', $event)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">可折叠</span>
                <DxSwitch :value="!!panel.props.collapsible" @value-changed="onChildPropSwitch(panel.id, 'collapsible', $event)" />
              </div>
            </div>
          </div>
          <DxButton text="＋ 添加面板" icon="add" styling-mode="outlined" :width="130" @click="addLayoutChild" />
        </div>
      
        <!-- 布局容器：区域管理 -->
        <div v-if="isElContainer" class="prop-section">
          <div class="prop-section-title">区域配置</div>
          <div class="items-tip">
            el-container：当子元素包含 el-header 或 el-footer 时垂直排列，否则水平排列。<br />
            el-header 顶栏 / el-aside 侧边栏 / el-main 主区域 / el-footer 底栏
          </div>
      
          <div class="section-card">
            <div class="section-card-header">
              <DxSwitch :value="!!selectedNode?.props.showHeader" @value-changed="onToggleShowHeader" />
              <span class="section-card-title">el-header 顶栏容器</span>
            </div>
            <div v-if="headerSection" class="section-card-body">
              <div class="item-prop-row">
                <span class="item-prop-label">高度</span>
                <input class="item-prop-input" style="width:100px" :value="selectedNode?.props.headerHeight ?? '60px'" @input="(e: Event) => onContainerProp('headerHeight', e)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">背景色</span>
                <DxColorBox :value="String(selectedNode?.props.headerBg ?? '#545c64')" @value-changed="onContainerColor('headerBg')" />
              </div>
            </div>
          </div>

          <div class="section-card">
            <div class="section-card-header">
              <DxSwitch :value="!!selectedNode?.props.showAside" @value-changed="onToggleShowAside" />
              <span class="section-card-title">el-aside 侧边栏容器</span>
            </div>
            <div v-if="asideSection" class="section-card-body">
              <div class="item-prop-row">
                <span class="item-prop-label">宽度</span>
                <input class="item-prop-input" style="width:100px" :value="selectedNode?.props.asideWidth ?? '200px'" @input="(e: Event) => onContainerProp('asideWidth', e)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">背景色</span>
                <DxColorBox :value="String(selectedNode?.props.asideBg ?? '#e9eef3')" @value-changed="onContainerColor('asideBg')" />
              </div>
            </div>
          </div>

          <div class="section-card">
            <div class="section-card-header">
              <span class="section-card-title">el-main 主区域容器</span>
              <span class="section-always-on">始终显示</span>
            </div>
            <div v-if="mainSection" class="section-card-body">
              <div class="item-prop-row">
                <span class="item-prop-label">背景色</span>
                <DxColorBox :value="String(selectedNode?.props.mainBg ?? '#f5f7fa')" @value-changed="onContainerColor('mainBg')" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">内边距</span>
                <input class="item-prop-input" style="width:100px" :value="selectedNode?.props.mainPadding ?? '20px'" @input="(e: Event) => onContainerProp('mainPadding', e)" />
              </div>
            </div>
          </div>

          <div class="section-card">
            <div class="section-card-header">
              <DxSwitch :value="!!selectedNode?.props.showFooter" @value-changed="onToggleShowFooter" />
              <span class="section-card-title">el-footer 底栏容器</span>
            </div>
            <div v-if="footerSection" class="section-card-body">
              <div class="item-prop-row">
                <span class="item-prop-label">高度</span>
                <input class="item-prop-input" style="width:100px" :value="selectedNode?.props.footerHeight ?? '50px'" @input="(e: Event) => onContainerProp('footerHeight', e)" />
              </div>
              <div class="item-prop-row">
                <span class="item-prop-label">背景色</span>
                <DxColorBox :value="String(selectedNode?.props.footerBg ?? '#545c64')" @value-changed="onContainerColor('footerBg')" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </aside>
</template>

<style scoped>
.prop-panel {
  width: 300px;
  flex-shrink: 0;
  background: #fff;
  border-radius: 6px;
  overflow-y: auto;
  padding: 12px;
}
.panel-title { font-size: 14px; font-weight: 600; margin-bottom: 12px; }
.panel-placeholder { color: #c0c4cc; font-size: 13px; text-align: center; padding: 40px 0; }
.panel-placeholder.small { padding: 16px 0; font-size: 12px; }
.prop-node-type {
  font-size: 13px; font-weight: 600; padding: 8px 10px;
  background: #f0f7ff; border-radius: 6px; margin-bottom: 10px;
}
.prop-en-name { font-weight: 400; color: #909399; font-size: 12px; }

/* 标签页 */
.prop-tabs { display: flex; gap: 0; margin-bottom: 12px; border-bottom: 1px solid #e4e7ed; }
.prop-tab {
  flex: 1; padding: 8px 4px; border: none; background: none; cursor: pointer;
  font-size: 12px; color: #606266; border-bottom: 2px solid transparent; transition: all 0.15s;
}
.prop-tab:hover { color: #1976d2; }
.prop-tab.active { color: #1976d2; border-bottom-color: #1976d2; font-weight: 600; }
.prop-tab-content { min-height: 100px; }

.page-settings { margin-top: 4px; }
.page-input {
  width: 100%; box-sizing: border-box; height: 32px; padding: 0 8px;
  border: 1px solid #dcdfe6; border-radius: 4px; font-size: 13px; outline: none;
}
.page-input:focus { border-color: #1976d2; }
.page-tip { margin-top: 8px; font-size: 11px; color: #909399; line-height: 1.5; }
.field-name-error { margin-top: 4px; font-size: 11px; color: #e53935; }
.prop-section { margin-bottom: 18px; }
.prop-section-title {
  font-size: 13px; font-weight: 600; color: #303133;
  margin-bottom: 12px; padding-left: 8px; border-left: 3px solid #1976d2;
}
.prop-search { margin-bottom: 8px; }
.all-tip { font-size: 11px; color: #909399; line-height: 1.5; margin-bottom: 10px; }
.all-tip.warn { color: #e6a23c; }
.prop-item { margin-bottom: 14px; }
.prop-label { font-size: 12px; color: #606266; margin-bottom: 6px; }
.full-label { display: flex; align-items: center; justify-content: space-between; }
.prop-name { font-family: Consolas, 'Courier New', monospace; font-size: 12px; color: #303133; word-break: break-all; }

/* CSS 样式标签页 */
.css-tip { font-size: 11px; color: #909399; margin-bottom: 12px; line-height: 1.4; }

.json-editor {
  width: 100%; min-height: 96px; box-sizing: border-box;
  border: 1px solid #dcdfe6; border-radius: 4px; padding: 6px 8px;
  font-family: Consolas, 'Courier New', monospace; font-size: 12px;
  line-height: 1.5; color: #303133; resize: vertical; outline: none; transition: border-color 0.15s;
}
.json-editor:focus { border-color: #1976d2; }
.json-error { margin-top: 4px; font-size: 11px; color: #e53935; word-break: break-all; }

/* 子项管理标签页 */
.items-tip { font-size: 11px; color: #909399; margin-bottom: 12px; line-height: 1.4; }
.item-row {
  margin-bottom: 12px; padding: 10px; background: #f9fafb;
  border: 1px solid #e4e7ed; border-radius: 6px;
}
.item-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.item-select-btn {
  flex: 1; display: flex; align-items: center; gap: 6px;
  padding: 4px 8px; border: 1px solid #dcdfe6; border-radius: 4px;
  background: #fff; cursor: pointer; font-size: 12px; color: #303133; text-align: left;
}
.item-select-btn:hover { border-color: #1976d2; color: #1976d2; }
.item-select-btn.active { border-color: #1976d2; background: #ecf5ff; color: #1976d2; }
.item-index { font-weight: 600; color: #909399; min-width: 24px; }
.item-remove-btn {
  border: none; background: none; color: #c0c4cc; cursor: pointer;
  font-size: 14px; padding: 2px 6px; margin-left: 4px; border-radius: 3px;
}
.item-remove-btn:hover { color: #e53935; background: #fef0f0; }
.item-props { display: flex; flex-direction: column; gap: 6px; }
.item-prop-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.item-prop-label { font-size: 11px; color: #606266; white-space: nowrap; flex-shrink: 0; }
.item-prop-input {
  width: 80px; height: 26px; padding: 0 6px;
  border: 1px solid #dcdfe6; border-radius: 3px; font-size: 12px;
  outline: none; text-align: right;
}
.item-prop-input:focus { border-color: #1976d2; }

/* 布局区域卡片 */
.section-card {
  margin-bottom: 12px;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  overflow: hidden;
}
.section-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #f5f7fa;
  font-size: 12px;
  font-weight: 600;
}
.section-card-title {
  color: #303133;
  font-family: Consolas, 'Courier New', monospace;
}
.section-always-on {
  font-size: 10px;
  color: #67c23a;
  font-weight: 400;
  margin-left: auto;
}
.section-card-body {
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
