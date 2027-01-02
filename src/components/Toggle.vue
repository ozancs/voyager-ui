<script setup>
// On/off switch bound with v-model.
defineProps({ modelValue: Boolean, label: String, disabled: Boolean });
const emit = defineEmits(['update:modelValue']);
</script>
<template>
  <button
    type="button"
    class="toggle"
    :class="{ on: modelValue }"
    :aria-pressed="modelValue"
    :aria-label="label"
    :disabled="disabled"
    @click.stop="emit('update:modelValue', !modelValue)"
  >
    <span></span>
  </button>
</template>
