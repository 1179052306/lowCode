<script setup lang="ts">
withDefaults(
  defineProps<{
    text?: string
    fontSize?: number
    color?: string
    fontWeight?: 'normal' | 'bold'
    align?: 'left' | 'center' | 'right'
  }>(),
  {
    text: '文本内容',
    fontSize: 14,
    color: '#333333',
    fontWeight: 'normal',
    align: 'left',
  },
)
</script>

<template>
  <div
    class="lc-text"
    :style="{ fontSize: fontSize + 'px', color, fontWeight, textAlign: align }"
  >
    {{ text }}
  </div>
</template>

<style scoped>
.lc-text {
  line-height: 1.6;
  word-break: break-all;
}
</style>
