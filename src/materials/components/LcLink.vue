<script setup lang="ts">
withDefaults(
  defineProps<{
    text?: string
    href?: string
    target?: '_blank' | '_self'
    color?: string
    fontSize?: number
  }>(),
  {
    text: '链接',
    href: 'https://cn.vuejs.org',
    target: '_blank',
    color: '#337ab7',
    fontSize: 14,
  },
)
</script>

<template>
  <a class="lc-link" :href="href" :target="target" :style="{ color, fontSize: fontSize + 'px' }">
    {{ text }}
  </a>
</template>

<style scoped>
.lc-link {
  text-decoration: none;
  cursor: pointer;
}
.lc-link:hover {
  text-decoration: underline;
}
</style>
