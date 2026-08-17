<script setup lang="ts">
withDefaults(
  defineProps<{
    src?: string
    alt?: string
    width?: number
    height?: number
    borderRadius?: number
  }>(),
  {
    src: "data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='160'%3E%3Crect width='100%25' height='100%25' fill='%23e8e8e8'/%3E%3Ctext x='50%25' y='50%25' text-anchor='middle' dominant-baseline='middle' font-size='16' fill='%23999'%3E图片%3C/text%3E%3C/svg%3E",
    alt: '图片',
    width: 320,
    height: 160,
    borderRadius: 0,
  },
)
</script>

<template>
  <img
    class="lc-image"
    :src="src"
    :alt="alt"
    :style="{ width: width + 'px', height: height + 'px', borderRadius: borderRadius + 'px' }"
  />
</template>

<style scoped>
.lc-image {
  object-fit: cover;
  display: block;
}
</style>
