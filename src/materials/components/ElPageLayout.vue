<script setup lang="ts">
/**
 * 布局容器包装组件 — 基于 Element Plus Container Layout
 * 单一控件，属性面板配置 header/aside/main/footer 的显示与尺寸
 *
 * el-container：外层容器。当子元素中包含 el-header 或 el-footer 时，
 * 全部子元素会垂直上下排列，否则会水平左右排列。
 *
 * el-header：顶栏容器  el-aside：侧边栏容器
 * el-main：主要区域容器  el-footer：底栏容器
 */
defineProps<{
  showHeader?: boolean
  headerHeight?: string
  headerBg?: string
  showAside?: boolean
  asideWidth?: string
  asideBg?: string
  showFooter?: boolean
  footerHeight?: string
  footerBg?: string
  mainBg?: string
  mainPadding?: string
}>()
</script>

<template>
  <div class="lc-page-layout">
    <slot />
  </div>
</template>

<style scoped>
.lc-page-layout {
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
}

/* container-content 纵向排列各区域 */
.lc-page-layout :deep(.container-content) {
  display: flex;
  flex-direction: column;
  gap: 0;
  width: 100%;
  height: 100%;
}

/* body 区域：aside + main 横向排列 */
.lc-page-layout :deep([data-section="body"]) > .container-content {
  flex-direction: row !important;
  gap: 0;
  height: 100%;
}

/* aside 固定宽度 */
.lc-page-layout :deep([data-section="aside"]) {
  flex: 0 0 auto;
}

/* main 占满剩余空间 */
.lc-page-layout :deep([data-section="main"]) {
  flex: 1;
  min-width: 0;
}

/* header / footer 固定高度 */
.lc-page-layout :deep([data-section="header"]),
.lc-page-layout :deep([data-section="footer"]) {
  flex-shrink: 0;
}
</style>
