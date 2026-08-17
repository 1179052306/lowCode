<script setup lang="ts">
import DxSwitch from 'devextreme-vue/switch'

withDefaults(
  defineProps<{
    value?: boolean
    disabled?: boolean
  }>(),
  {
    value: false,
    disabled: false,
  },
)
</script>

<template>
  <DxSwitch class="lc-switch" :value="value" :disabled="disabled" />
</template>

<style scoped>
.lc-switch {
  display: inline-block;
}
</style>
