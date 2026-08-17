<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import type { ComponentSchema } from '@/types/schema'
import DxButton from 'devextreme-vue/button'

import MaterialPanel from '@/components/designer/MaterialPanel.vue'
import CanvasPanel from '@/components/designer/CanvasPanel.vue'
import PropertyPanel from '@/components/designer/PropertyPanel.vue'
import {
  designerStore,
  undo,
  redo,
  canUndo,
  canRedo,
  exportSchema,
  importSchema,
  clearCanvas,
  getSelectionIds,
  removeNodes,
  copyNodesToClipboard,
  cutNodesToClipboard,
  pasteClipboard,
  duplicateNodes,
  collectAllNodes,
  setSelection,
} from '@/store/designer'
import { savePage, loadLatestPage } from '@/store/persistence'
import type { PageSchema } from '@/types/schema'

const importInput = ref<HTMLInputElement>()

/** 判断焦点是否处于可编辑控件中（仅属性面板、工具栏等输入区域，不包含画布内的 DevExtreme 组件） */
function isEditing(): boolean {
  const el = document.activeElement as HTMLElement | null
  if (!el) return false
  // 仅当焦点在属性面板、头部工具栏等编辑区域时才阻止快捷键
  if (el.closest('.prop-panel') || el.closest('.designer-header')) {
    return (
      el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.isContentEditable
    )
  }
  return false
}

function handleKeydown(e: KeyboardEvent): void {
  const ctrlOrMeta = e.ctrlKey || e.metaKey

  // 撤销/重做：任何时候都响应（含输入框内）
  if (ctrlOrMeta && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    if (e.shiftKey) redo()
    else undo()
    return
  }

  // 保存：任何时候都响应
  if (ctrlOrMeta && e.key.toLowerCase() === 's') {
    e.preventDefault()
    onSave()
    return
  }

  // 以下编辑类快捷键：输入框中不拦截（保留原生复制粘贴等）
  if (isEditing()) return

  // 复制节点：Ctrl+D 原地复制选中节点
  if (ctrlOrMeta && e.key.toLowerCase() === 'd') {
    e.preventDefault()
    duplicateNodes(getSelectionIds())
    return
  }

  // 全选：Ctrl+A 选中画布上所有节点
  if (ctrlOrMeta && e.key.toLowerCase() === 'a') {
    e.preventDefault()
    const allNodes = collectAllNodes(designerStore.schema)
    if (allNodes.length) {
      setSelection(allNodes.map((n) => n.id))
    }
    return
  }

  const selectionIds = getSelectionIds()
  if (!selectionIds.length) return

  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    removeNodes(selectionIds)
  } else if (ctrlOrMeta && e.key.toLowerCase() === 'c') {
    e.preventDefault()
    copyNodesToClipboard(selectionIds)
  } else if (ctrlOrMeta && e.key.toLowerCase() === 'x') {
    e.preventDefault()
    cutNodesToClipboard(selectionIds)
  } else if (ctrlOrMeta && e.key.toLowerCase() === 'v') {
    e.preventDefault()
    pasteClipboard()
  }
}

/** 保存为页面元数据（持久化到本地存储） */
function onSave(): void {
  const schema = exportSchema()
  const meta = savePage(schema)
  const time = new Date(meta.savedAt)
  const timeText = `${time.getHours().toString().padStart(2, '0')}:${time.getMinutes().toString().padStart(2, '0')}`
  alert(`已保存：${meta.pageName}（${meta.pageId}）\n保存时间：${timeText}\n刷新页面后会自动恢复。`)
}

/** 导出 JSON：下载文件 */
function onExport(): void {
  const schema = exportSchema()
  const blob = new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${schema.pageName || '页面'}.schema.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** 导入 JSON：读取本地文件 */
function onImport(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const page = JSON.parse(String(reader.result)) as PageSchema
      if (!importSchema(page)) {
        alert('导入失败：文件不符合页面 Schema 格式')
      }
    } catch {
      alert('导入失败：JSON 解析错误')
    }
  }
  reader.readAsText(file)
  input.value = ''
}

function onClear(): void {
  if (designerStore.schema.length && confirm('确定清空画布吗？可通过撤销恢复。')) {
    clearCanvas()
  }
}

function onPreview(): void {
  const url = `${window.location.origin}${window.location.pathname}#/preview`
  window.open(url, '_blank')
}

// ---------- 查看 Schema / 源码 ----------

const showSchema = ref(false)
const showVueCode = ref(false)

/** Schema 编辑器文本（打开时初始化，允许用户修改） */
const schemaText = ref('')
const schemaError = ref('')

const schemaJson = computed(() => {
  const schema = exportSchema()
  return JSON.stringify(schema, null, 2)
})

/** 打开 Schema 对话框时初始化可编辑文本 */
function openSchemaDialog(): void {
  schemaText.value = schemaJson.value
  schemaError.value = ''
  showSchema.value = true
}

/** 应用用户编辑的 Schema */
function applySchema(): void {
  try {
    const page = JSON.parse(schemaText.value) as PageSchema
    if (!importSchema(page)) {
      schemaError.value = 'Schema 格式不正确，无法导入'
      return
    }
    schemaError.value = ''
    showSchema.value = false
  } catch (err) {
    schemaError.value = `JSON 解析错误：${err instanceof Error ? err.message : String(err)}`
  }
}

/** 将 Schema 树转换为 Vue SFC 源码字符串 */
const vueCode = computed(() => {
  const schema = exportSchema()
  const INDENT = '  '

  function componentName(type: string): string {
    // Element Plus / 布局控件保持原名
    if (type.startsWith('el-') || type.startsWith('dx-') || type === 'container') return type
    // 内置控件 PascalCase: text → LcText
    return 'Lc' + type.replace(/(?:^|-)(.)/g, (_, c: string) => c.toUpperCase())
  }

  function formatPropValue(value: unknown): string | null {
    if (value === undefined || value === null || value === '') return null
    if (typeof value === 'string') return `"${value.replace(/"/g, '\\"')}"`
    if (typeof value === 'number' || typeof value === 'boolean') return `{${JSON.stringify(value)}}`
    try { return `:${JSON.stringify(value).replace(/"([^"]+)":/g, '$1:')}` } catch { return null }
  }

  function nodeToVue(node: ComponentSchema, depth: number): string {
    const indent = INDENT.repeat(depth)
    const comp = componentName(node.type)
    const props: string[] = []

    for (const [key, value] of Object.entries(node.props)) {
      const formatted = formatPropValue(value)
      if (formatted) {
        if (formatted.startsWith(':')) {
          props.push(`:${key}="${formatted.slice(1).replace(/"/g, '&quot;')}"`)
        } else {
          props.push(`${key}=${formatted}`)
        }
      }
    }

    const propsStr = props.length ? ' ' + props.join(' ') : ''

    if (!node.children || node.children.length === 0) {
      return `${indent}<${comp}${propsStr} />`
    }

    const children = node.children.map((child) => nodeToVue(child, depth + 1)).join('\n')
    return `${indent}<${comp}${propsStr}>\n${children}\n${indent}</${comp}>`
  }

  const nodes = schema.root.map((node) => nodeToVue(node, 2)).join('\n')

  // 收集用到的组件类型
  const usedTypes = new Set<string>()
  function collectTypes(node: ComponentSchema): void {
    usedTypes.add(node.type)
    node.children.forEach(collectTypes)
  }
  schema.root.forEach(collectTypes)

  const imports: string[] = []
  for (const type of usedTypes) {
    const name = componentName(type)
    if (name.startsWith('dx-')) {
      const dxPkg = type.replace(/^dx-/, 'devextreme-vue/')
      imports.push(`import ${name} from '${dxPkg}'`)
    } else if (name.startsWith('el-')) {
      imports.push(`// ${name}: 通过 Element Plus CSS 类实现，无需导入`)
    } else if (name === 'container') {
      imports.push(`// container: 内置布局容器`)
    } else {
      imports.push(`import ${name} from '@/materials/components/${name}.vue'`)
    }
  }

  const tpl = [
    '<template>',
    '  <div class="page">',
    nodes,
    '  </div>',
    '</template>',
    '',
    '<script setup lang="ts">',
    imports.join('\n'),
    '</' + 'script>',
    '',
    '<style scoped>',
    '.page {',
    '  width: 100%;',
    '  min-height: 100vh;',
    '  padding: 16px;',
    '  box-sizing: border-box;',
    '}',
    '</style>',
  ].join('\n')
  return tpl
})

function closeDialogs(): void {
  showSchema.value = false
  showVueCode.value = false
}

/** 启动时自动恢复最近保存的页面元数据 */
function restoreLastPage(): void {
  if (designerStore.schema.length) return
  const page = loadLatestPage()
  if (page) importSchema(page)
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  restoreLastPage()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="designer">
    <header class="designer-header">
      <div class="header-left">
        <span class="logo">低代码设计器</span>
        <input
          v-model="designerStore.pageName"
          class="page-name-input"
          placeholder="页面名称"
        />
      </div>
      <div class="header-center">
        <DxButton text="撤销" icon="undo" :disabled="!canUndo" @click="undo()" />
        <DxButton text="重做" icon="redo" :disabled="!canRedo" @click="redo()" />
        <DxButton text="清空" icon="trash" styling-mode="outlined" @click="onClear" />
      </div>
      <div class="header-right">
        <DxButton text="源码" icon="doc" styling-mode="outlined" @click="showVueCode = true" />
        <DxButton text="Schema" styling-mode="outlined" @click="openSchemaDialog" />
        <DxButton text="保存" icon="save" type="normal" @click="onSave" />
        <DxButton text="导入" icon="upload" styling-mode="outlined" @click="importInput?.click()" />
        <input
          ref="importInput"
          type="file"
          accept=".json,application/json"
          style="display: none"
          @change="onImport"
        />
        <DxButton text="导出" icon="download" styling-mode="outlined" @click="onExport" />
        <DxButton text="预览" icon="export" type="default" @click="onPreview" />
      </div>
    </header>

    <div class="designer-body">
      <MaterialPanel />
      <CanvasPanel />
      <PropertyPanel />
    </div>

    <!-- 查看 Schema 对话框 -->
    <Teleport to="body">
      <div v-if="showSchema" class="modal-overlay" @click.self="closeDialogs">
        <div class="modal-dialog">
          <div class="modal-header">
            <span class="modal-title">页面 Schema (JSON)</span>
            <button class="modal-close" @click="closeDialogs">✕</button>
          </div>
          <textarea
            class="modal-content"
            :value="schemaText"
            @input="schemaText = ($event.target as HTMLTextAreaElement).value"
          />
          <div class="modal-footer">
            <span v-if="schemaError" class="schema-error">{{ schemaError }}</span>
            <DxButton text="应用" type="default" @click="applySchema" />
          </div>
        </div>
      </div>
    </Teleport>

    <!-- 查看源码对话框 -->
    <Teleport to="body">
      <div v-if="showVueCode" class="modal-overlay" @click.self="closeDialogs">
        <div class="modal-dialog">
          <div class="modal-header">
            <span class="modal-title">Vue 源码 (可复制评估)</span>
            <button class="modal-close" @click="closeDialogs">✕</button>
          </div>
          <textarea class="modal-content code-font" readonly :value="vueCode" @click="($event.target as HTMLTextAreaElement).select()" />
        </div>
      </div>
    </Teleport>


  </div>
</template>

<style scoped>
.designer {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.designer-header {
  height: 52px;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  gap: 16px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 260px;
}
.logo {
  font-size: 15px;
  font-weight: 600;
  color: #1976d2;
  white-space: nowrap;
}
.page-name-input {
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 13px;
  outline: none;
  width: 140px;
  transition: border-color 0.15s;
}
.page-name-input:hover,
.page-name-input:focus {
  border-color: #c0c4cc;
}
.header-center {
  display: flex;
  gap: 8px;
}
.header-right {
  display: flex;
  gap: 8px;
  min-width: 260px;
  justify-content: flex-end;
}
.designer-body {
  flex: 1;
  display: flex;
  gap: 10px;
  min-height: 0;
  padding: 10px;
  background: #e8ebef;
}

/* 模态对话框 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  z-index: 9999;
  display: flex;
  align-items: center;
  justify-content: center;
}
.modal-dialog {
  width: 720px;
  max-width: 90vw;
  height: 70vh;
  background: #fff;
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.2);
}
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid #e4e7ed;
}
.modal-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.modal-close {
  border: none;
  background: none;
  font-size: 16px;
  color: #909399;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
}
.modal-close:hover {
  color: #303133;
  background: #f0f2f5;
}
.modal-content {
  flex: 1;
  margin: 0;
  padding: 12px 16px;
  border: none;
  resize: none;
  overflow: auto;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #303133;
  background: #fafbfc;
  outline: none;
}
.modal-content.code-font {
  font-family: 'Fira Code', Consolas, 'Courier New', monospace;
  font-size: 13px;
  line-height: 1.7;
  tab-size: 2;
  white-space: pre;
}
.modal-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 10px 16px;
  border-top: 1px solid #e4e7ed;
}
.schema-error {
  color: #f56c6c;
  font-size: 12px;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
