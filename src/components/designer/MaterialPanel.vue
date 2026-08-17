<script setup lang="ts">
import { ref, computed } from 'vue'
import { groupByCategory } from '@/materials'
import type { MaterialConfig } from '@/types/schema'

const allGroups = groupByCategory()
const searchKeyword = ref('')

/** 分类显示顺序 */
const CATEGORY_ORDER = ['布局', '表单', '操作', '基础', '数据', '图表', '导航', '弹层']

/** 根据关键字过滤后的分组 */
const filteredGroups = computed(() => {
  const kw = searchKeyword.value.trim().toLowerCase()
  if (!kw) return allGroups
  const result: Record<string, MaterialConfig[]> = {}
  for (const [category, items] of Object.entries(allGroups)) {
    const matched = items.filter(
      (item) =>
        item.title.toLowerCase().includes(kw) ||
        (item.enName && item.enName.toLowerCase().includes(kw)) ||
        item.type.toLowerCase().includes(kw),
    )
    if (matched.length) result[category] = matched
  }
  return result
})

/** 按固定顺序排列分类 */
const sortedCategories = computed(() => {
  const cats = Object.keys(filteredGroups.value)
  return CATEGORY_ORDER.filter((c) => cats.includes(c)).concat(
    cats.filter((c) => !CATEGORY_ORDER.includes(c)),
  )
})

/** 拖拽开始：把物料类型写入 dataTransfer */
function onDragStart(e: DragEvent, type: string): void {
  if (!e.dataTransfer) return
  e.dataTransfer.effectAllowed = 'copy'
  e.dataTransfer.setData('application/x-material', type)
}
</script>

<template>
  <aside class="material-panel">
    <div class="panel-title">组件库</div>
    <input
      v-model="searchKeyword"
      class="panel-search-input"
      placeholder="搜索组件（中文名/英文名）"
    />
    <div v-for="category in sortedCategories" :key="category" class="material-group">
      <div class="group-title">{{ category }}</div>
      <div class="group-items">
        <div
          v-for="item in filteredGroups[category]"
          :key="item.type"
          class="material-item"
          draggable="true"
          :title="item.enName ? `${item.title} (${item.enName})` : item.title"
          @dragstart="onDragStart($event, item.type)"
        >
          <span class="material-icon">{{ item.icon }}</span>
          <span class="material-name">{{ item.title }}</span>
          <span v-if="item.enName" class="material-en-name">{{ item.enName }}</span>
        </div>
      </div>
    </div>
    <div v-if="!sortedCategories.length" class="panel-empty">没有匹配的组件</div>
    <div class="panel-tip">拖拽组件到中间画布</div>
  </aside>
</template>

<style scoped>
.material-panel {
  width: 240px;
  flex-shrink: 0;
  background: #fff;
  border-radius: 6px;
  overflow-y: auto;
  padding: 12px;
}
.panel-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 10px;
}
.panel-search-input {
  width: 100%;
  box-sizing: border-box;
  height: 30px;
  padding: 0 8px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  font-size: 12px;
  outline: none;
  margin-bottom: 8px;
}
.panel-search-input:focus {
  border-color: #1976d2;
}
.group-title {
  font-size: 12px;
  color: #909399;
  margin: 12px 0 8px;
}
.group-items {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.material-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 8px 4px;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  cursor: grab;
  background: #fafbfc;
  transition: all 0.15s;
  user-select: none;
}
.material-item:hover {
  border-color: #1976d2;
  color: #1976d2;
  background: #f0f7ff;
}
.material-icon {
  font-size: 18px;
}
.material-name {
  font-size: 12px;
}
.material-en-name {
  font-size: 10px;
  color: #909399;
  line-height: 1;
}
.panel-empty {
  text-align: center;
  color: #c0c4cc;
  font-size: 12px;
  padding: 24px 0;
}
.panel-tip {
  margin-top: 20px;
  font-size: 12px;
  color: #c0c4cc;
  text-align: center;
}
</style>
