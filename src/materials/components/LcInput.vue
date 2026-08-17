<script setup lang="ts">
import DxTextBox from 'devextreme-vue/text-box'

withDefaults(
  defineProps<{
    placeholder?: string
    value?: string
    mode?: 'text' | 'email' | 'password' | 'tel'
    width?: number
    disabled?: boolean
    readOnly?: boolean
  }>(),
  {
    placeholder: '请输入',
    value: '',
    mode: 'text',
    width: 240,
    disabled: false,
    readOnly: false,
  },
)
</script>

<template>
  <DxTextBox
    class="lc-input"
    :placeholder="placeholder"
    :value="value"
    :mode="mode"
    :width="width"
    :disabled="disabled"
    :read-only="readOnly"
  />
</template>

<style scoped>
.lc-input {
  display: inline-block;
}
</style>
