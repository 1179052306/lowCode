<script setup lang="ts">
import { computed, onMounted } from 'vue'

import RendererNode from '@/components/renderer/RendererNode.vue'
import { designerStore, importSchema } from '@/store/designer'
import { loadLatestPage } from '@/store/persistence'

/** 新标签页打开时 store 为空，需从 localStorage 恢复 */
onMounted(() => {
  if (!designerStore.schema.length) {
    const page = loadLatestPage()
    if (page) importSchema(page)
  }
  designerStore.previewMode = true
})

const pageStyle = computed(() => ({
  background: designerStore.pageCss.background || '#ffffff',
  minHeight: '100vh',
}))
</script>

<template>
  <div class="preview" :style="pageStyle">
    <div v-if="!designerStore.schema.length" class="preview-empty">
      暂无页面配置，请返回设计器配置后保存并重新预览
    </div>
    <RendererNode
      v-for="node in designerStore.schema"
      :key="node.id"
      :node="node"
      :positioned="false"
    />
  </div>
</template>

<style scoped>
.preview {
  width: 100%;
  min-height: 100vh;
  box-sizing: border-box;
}
.preview-empty {
  color: #c0c4cc;
  text-align: center;
  padding: 120px 0;
  font-size: 14px;
}
</style>
