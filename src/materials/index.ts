import type { ComponentSchema, MaterialConfig, PropSetterConfig } from '@/types/schema'
import type { Component } from 'vue'

import { dxComponents, dxMaterialConfigs } from './dx-materials'
import { dxPropMeta, type DxPropMeta } from './dx-prop-meta'
import { translatePropName } from './prop-labels'
import LcText from './components/LcText.vue'
import LcLink from './components/LcLink.vue'
import LcImage from './components/LcImage.vue'
import LcButton from './components/LcButton.vue'
import LcInput from './components/LcInput.vue'
import LcSwitch from './components/LcSwitch.vue'
import LcTable from './components/LcTable.vue'
import LcContainer from './components/LcContainer.vue'
import ElRow from './components/ElRow.vue'
import ElSplitter from './components/ElSplitter.vue'
import ElPageLayout from './components/ElPageLayout.vue'

/** 只读/输出状态属性：不是可配置项，配了也不会产生可预期的外观变化 */
const NON_CONFIGURABLE_PROPS = new Set([
  'isDirty',
  'isValid',
  'validationError',
  'validationErrors',
  'validationStatus',
  'validationMessageMode',
  'validationMessagePosition',
  'opened',
  'selectedItemKeys',
  'selectedItems',
  'selectedRowKeys',
  'focusedRowIndex',
  'focusedRowKey',
  'focusedColumnIndex',
  'typingUsers',
  'alerts',
])

/** 把从 DevExtreme 类型声明提取的属性元数据转换为属性面板设置器 */
function metaPropToSetter(p: DxPropMeta): PropSetterConfig {
  switch (p.kind) {
    case 'string':
      return { prop: p.name, label: translatePropName(p.name), type: 'input' }
    case 'number':
      return { prop: p.name, label: translatePropName(p.name), type: 'number' }
    case 'boolean':
      return { prop: p.name, label: translatePropName(p.name), type: 'switch' }
    case 'select':
      return { prop: p.name, label: translatePropName(p.name), type: 'select', options: p.options }
    case 'json':
      return { prop: p.name, label: translatePropName(p.name), type: 'json' }
  }
}

/** 为每个 DevExtreme 物料补齐「全量可配置属性」，避免每个控件都靠手工罗列 */
const dxConfigsWithAllProps: MaterialConfig[] = dxMaterialConfigs.map((config) => {
  const covered = new Set(config.propSetters.map((setter) => setter.prop))
  const extraSetters = (dxPropMeta[config.type] ?? [])
    .filter((p) => !covered.has(p.name) && !NON_CONFIGURABLE_PROPS.has(p.name))
    .map(metaPropToSetter)
  return {
    ...config,
    propSetters: [...config.propSetters, ...extraSetters],
  }
})

/** 物料注册表：type -> 组件实现（内置物料 + DevExtreme 物料） */
export const materialComponents: Record<string, Component> = {
  text: LcText,
  link: LcLink,
  image: LcImage,
  button: LcButton,
  input: LcInput,
  switch: LcSwitch,
  table: LcTable,
  ...dxComponents,
  // 布局类控件
  'el-row': ElRow,
  'el-splitter': ElSplitter,
  'el-container': ElPageLayout,
  // 内部容器（布局控件子节点专用，不在物料面板展示）
  container: LcContainer,
}

/** 物料元数据配置列表（内置物料 + DevExtreme 物料，决定物料面板与属性面板） */
export const materialConfigs: MaterialConfig[] = [
  // ---- 内置物料 ----
  {
    type: 'text',
    title: '文本',
    enName: 'Text',
    category: '基础',
    icon: 'T',
    defaultProps: { text: '文本内容', fontSize: 14, color: '#333333', fontWeight: 'normal', align: 'left' },
    propSetters: [
      { prop: 'text', label: '文本内容', type: 'textarea' },
      { prop: 'fontSize', label: '字号', type: 'number' },
      { prop: 'color', label: '颜色', type: 'color' },
      { prop: 'fontWeight', label: '加粗', type: 'select', options: [{ label: '常规', value: 'normal' }, { label: '加粗', value: 'bold' }] },
      { prop: 'align', label: '对齐', type: 'select', options: [{ label: '左对齐', value: 'left' }, { label: '居中', value: 'center' }, { label: '右对齐', value: 'right' }] },
    ],
  },
  {
    type: 'link',
    title: '链接',
    enName: 'Link',
    category: '基础',
    icon: '🔗',
    defaultProps: { text: '链接', href: 'https://cn.vuejs.org', target: '_blank', color: '#337ab7', fontSize: 14 },
    propSetters: [
      { prop: 'text', label: '链接文字', type: 'input' },
      { prop: 'href', label: '地址', type: 'input' },
      { prop: 'target', label: '打开方式', type: 'select', options: [{ label: '新标签页', value: '_blank' }, { label: '当前页', value: '_self' }] },
      { prop: 'color', label: '颜色', type: 'color' },
      { prop: 'fontSize', label: '字号', type: 'number' },
    ],
  },
  {
    type: 'image',
    title: '图片',
    enName: 'Image',
    category: '基础',
    icon: '🖼',
    defaultProps: {
      src: "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='160'%3E%3Crect width='100%25' height='100%25' fill='%23e8e8e8'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dominant-baseline='middle' font-size='16' fill='%23999'%3E图片%3C/text%3E%3C/svg%3E",
      alt: '图片',
      width: 320,
      height: 160,
      borderRadius: 0,
    },
    propSetters: [
      { prop: 'src', label: '图片地址', type: 'input' },
      { prop: 'alt', label: '替代文字', type: 'input' },
      { prop: 'width', label: '宽度', type: 'number' },
      { prop: 'height', label: '高度', type: 'number' },
      { prop: 'borderRadius', label: '圆角', type: 'number' },
    ],
  },
  {
    type: 'button',
    title: '按钮',
    enName: 'Button',
    category: '操作',
    icon: '▢',
    defaultProps: { text: '按钮', type: 'default', stylingMode: 'contained', width: 120, disabled: false },
    propSetters: [
      { prop: 'text', label: '按钮文字', type: 'input' },
      { prop: 'type', label: '类型', type: 'select', options: [{ label: '默认', value: 'default' }, { label: '普通', value: 'normal' }, { label: '成功', value: 'success' }, { label: '危险', value: 'danger' }] },
      { prop: 'stylingMode', label: '样式', type: 'select', options: [{ label: '实心', value: 'contained' }, { label: '描边', value: 'outlined' }, { label: '文字', value: 'text' }] },
      { prop: 'width', label: '宽度', type: 'number' },
      { prop: 'disabled', label: '禁用', type: 'switch' },
    ],
  },
  {
    type: 'input',
    title: '输入框',
    enName: 'Input',
    category: '表单',
    icon: '⌨',
    defaultProps: { placeholder: '请输入', value: '', mode: 'text', width: 240, disabled: false, readOnly: false },
    propSetters: [
      { prop: 'placeholder', label: '占位文字', type: 'input' },
      { prop: 'value', label: '默认值', type: 'input' },
      { prop: 'mode', label: '输入类型', type: 'select', options: [{ label: '文本', value: 'text' }, { label: '邮箱', value: 'email' }, { label: '密码', value: 'password' }, { label: '电话', value: 'tel' }] },
      { prop: 'width', label: '宽度', type: 'number' },
      { prop: 'disabled', label: '禁用', type: 'switch' },
      { prop: 'readOnly', label: '只读', type: 'switch' },
    ],
  },
  {
    type: 'switch',
    title: '开关',
    enName: 'Switch',
    category: '表单',
    icon: '◐',
    defaultProps: { value: false, disabled: false },
    propSetters: [
      { prop: 'value', label: '开启', type: 'switch' },
      { prop: 'disabled', label: '禁用', type: 'switch' },
    ],
  },
  {
    type: 'table',
    title: '表格',
    enName: 'Table',
    category: '数据',
    icon: '▤',
    defaultProps: {
      dataSource: [
        { 姓名: '张三', 年龄: 28, 城市: '杭州' },
        { 姓名: '李四', 年龄: 32, 城市: '上海' },
        { 姓名: '王五', 年龄: 26, 城市: '北京' },
      ],
      columns: [
        { dataField: '姓名', caption: '姓名' },
        { dataField: '年龄', caption: '年龄' },
        { dataField: '城市', caption: '城市' },
      ],
      height: 240,
      showBorders: true,
      showRowLines: true,
    },
    propSetters: [
      { prop: 'dataSource', label: '数据源', type: 'json' },
      { prop: 'columns', label: '列配置', type: 'json' },
      { prop: 'height', label: '高度', type: 'number' },
      { prop: 'showBorders', label: '边框', type: 'switch' },
      { prop: 'showRowLines', label: '行线', type: 'switch' },
    ],
  },
  // ---- DevExtreme 物料 ----
  ...dxConfigsWithAllProps,

  // ---- 布局控件 ----
  {
    type: 'el-row',
    title: '栅格布局',
    enName: 'Row',
    category: '布局',
    icon: '▥',
    isContainer: true,
    defaultProps: { gutter: 16, justify: 'start', align: 'stretch', wrap: true },
    propSetters: [
      { prop: 'gutter', label: '列间距 (px)', type: 'number' },
      { prop: 'justify', label: '水平对齐', type: 'select', options: [
        { label: '起始', value: 'start' }, { label: '结尾', value: 'end' },
        { label: '居中', value: 'center' }, { label: '两端对齐', value: 'space-between' },
        { label: '分散对齐', value: 'space-around' },
      ] },
      { prop: 'align', label: '垂直对齐', type: 'select', options: [
        { label: '拉伸', value: 'stretch' }, { label: '顶部', value: 'start' },
        { label: '居中', value: 'center' }, { label: '底部', value: 'end' },
      ] },
      { prop: 'wrap', label: '自动换行', type: 'switch' },
    ],
    defaultChildren: [
      { type: 'container', props: { span: 12, offset: 0, padding: '12px', background: '#fafafa' } },
      { type: 'container', props: { span: 12, offset: 0, padding: '12px', background: '#fafafa' } },
    ],
  },
  {
    type: 'el-splitter',
    title: '分割面板',
    enName: 'Splitter',
    category: '布局',
    icon: '◫',
    isContainer: true,
    defaultProps: { layout: 'horizontal' },
    propSetters: [
      { prop: 'layout', label: '布局方向', type: 'select', options: [
        { label: '横向', value: 'horizontal' }, { label: '纵向', value: 'vertical' },
      ] },
    ],
    defaultChildren: [
      { type: 'container', props: { size: 0, min: 100, max: 0, collapsible: false, padding: '12px', background: '#ffffff' } },
      { type: 'container', props: { size: 0, min: 100, max: 0, collapsible: false, padding: '12px', background: '#ffffff' } },
    ],
  },
  {
    type: 'el-container',
    title: '布局容器',
    enName: 'Container',
    category: '布局',
    icon: '☐',
    isContainer: true,
    defaultProps: {
      showHeader: true, headerHeight: '60px', headerBg: '#545c64',
      showAside: true, asideWidth: '200px', asideBg: '#e9eef3',
      showFooter: true, footerHeight: '50px', footerBg: '#545c64',
      mainBg: '#f5f7fa', mainPadding: '20px',
    },
    propSetters: [
      { prop: 'showHeader', label: '显示顶栏 (el-header)', type: 'switch' },
      { prop: 'headerHeight', label: '顶栏高度', type: 'input' },
      { prop: 'headerBg', label: '顶栏背景', type: 'color' },
      { prop: 'showAside', label: '显示侧边栏 (el-aside)', type: 'switch' },
      { prop: 'asideWidth', label: '侧边栏宽度', type: 'input' },
      { prop: 'asideBg', label: '侧边栏背景', type: 'color' },
      { prop: 'showFooter', label: '显示底栏 (el-footer)', type: 'switch' },
      { prop: 'footerHeight', label: '底栏高度', type: 'input' },
      { prop: 'footerBg', label: '底栏背景', type: 'color' },
      { prop: 'mainBg', label: '主区域背景 (el-main)', type: 'color' },
      { prop: 'mainPadding', label: '主区域内边距', type: 'input' },
    ],
    defaultChildren: [
      {
        type: 'container', props: { padding: '0 20px', background: '#545c64' },
        sectionKey: 'header',
      },
      {
        type: 'container', props: { padding: '20px', background: '#e9eef3' },
        sectionKey: 'body',
        children: [
          {
            type: 'container', props: { padding: '12px', background: '#ffffff' },
            sectionKey: 'aside',
          },
          {
            type: 'container', props: { padding: '20px', background: '#f5f7fa' },
            sectionKey: 'main',
          },
        ],
      },
      {
        type: 'container', props: { padding: '0 20px', background: '#545c64' },
        sectionKey: 'footer',
      },
    ],
  },
  // ---- 内部容器（布局控件子节点专用，不在物料面板展示） ----
  {
    type: 'container',
    title: '容器',
    enName: 'Container',
    category: '布局',
    icon: '☐',
    isContainer: true,
    defaultProps: { padding: '12px', background: '#fafafa' },
    propSetters: [
      { prop: 'padding', label: '内边距', type: 'input' },
      { prop: 'background', label: '背景色', type: 'color' },
    ],
  },
]

/** 布局控件子节点专用类型，不在物料面板中展示 */
const HIDDEN_MATERIAL_TYPES = new Set(['container'])

/** 按分类分组，供物料面板展示 */
export function groupByCategory(): Record<string, MaterialConfig[]> {
  const groups: Record<string, MaterialConfig[]> = {}
  for (const cfg of materialConfigs) {
    if (HIDDEN_MATERIAL_TYPES.has(cfg.type)) continue
    if (!groups[cfg.category]) groups[cfg.category] = []
    groups[cfg.category].push(cfg)
  }
  return groups
}

export function getConfig(type: string): MaterialConfig | undefined {
  return materialConfigs.find((c) => c.type === type)
}

/**
 * DevExtreme 图表类控件没有 height/width prop，尺寸统一走 size: { height, width }。
 * 这里根据生成的全量属性元数据自动识别这类控件（有 size 且无 height/width 的组件）。
 */
const SIZE_BASED_TYPES = new Set(
  Object.entries(dxPropMeta)
    .filter(
      ([, props]) =>
        props.some((p) => p.name === 'size') &&
        !props.some((p) => p.name === 'height') &&
        !props.some((p) => p.name === 'width'),
    )
    .map(([type]) => type),
)

/**
 * 计算实际绑定到组件上的 props。
 * 对图表类控件，把扁平的 height / width 配置合并进 size 对象后传给组件。
 * 当传入自由画布节点尺寸时，会同时覆盖 width / height / size，让内部控件随外层容器缩放。
 */
export function resolveNodeProps(
  type: string,
  props: Record<string, unknown>,
  node?: Pick<ComponentSchema, 'width' | 'height'> | null,
): Record<string, unknown> {
  const base: Record<string, unknown> = { ...props }
  const metaProps = dxPropMeta[type] ?? []
  const hasWidth = metaProps.some((p) => p.name === 'width') || ['image', 'button', 'input', 'switch'].includes(type)
  const hasHeight = metaProps.some((p) => p.name === 'height') || ['image', 'table'].includes(type)

  if (node) {
    if (SIZE_BASED_TYPES.has(type)) {
      const rawSize = base.size
      const size: Record<string, unknown> =
        rawSize && typeof rawSize === 'object' && !Array.isArray(rawSize)
          ? { ...(rawSize as Record<string, unknown>) }
          : {}
      if (typeof node.width === 'number') size.width = node.width
      if (typeof node.height === 'number') size.height = node.height
      base.size = size
    } else {
      if (hasWidth && typeof node.width === 'number') base.width = node.width
      if (hasHeight && typeof node.height === 'number') base.height = node.height
    }
  }

  if (!SIZE_BASED_TYPES.has(type)) return base

  const result: Record<string, unknown> = {}
  const size: Record<string, unknown> = {}
  const rawSize = base.size
  if (rawSize && typeof rawSize === 'object' && !Array.isArray(rawSize)) {
    Object.assign(size, rawSize)
  }
  for (const [key, value] of Object.entries(base)) {
    if (key === 'height' || key === 'width') {
      if (value !== undefined && value !== null && value !== '') size[key] = value
    } else {
      result[key] = value
    }
  }
  if (Object.keys(size).length) result.size = size
  return result
}
