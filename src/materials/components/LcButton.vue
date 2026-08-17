<script setup lang="ts">
import DxButton from 'devextreme-vue/button'

withDefaults(
  defineProps<{
    text?: string
    type?: 'normal' | 'default' | 'success' | 'danger'
    stylingMode?: 'contained' | 'outlined' | 'text'
    width?: number
    disabled?: boolean
  }>(),
  {
    text: '按钮',
    type: 'default',
    stylingMode: 'contained',
    width: 120,
    disabled: false,
  },
)
</script>

<template>
  <DxButton
    class="lc-button"
    :text="text"
    :type="type"
    :styling-mode="stylingMode"
    :width="width"
    :disabled="disabled"
  />
</template>

<style scoped>
.lc-button {
  display: inline-block;
}
</style>
