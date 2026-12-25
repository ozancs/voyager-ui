<script setup>
// The warnings of a print recovery, one box each: the translated sentence, and under it the names Phoenix gives.
defineProps({ warnings: { type: Array, required: true } });
</script>
<template>
  <div v-for="w in warnings" :key="w.code" class="note">
    <span>{{ w.text }}</span>
    <span v-if="w.detail" class="mu">{{ w.detail }}</span>
    <span v-if="w.advice">{{ w.advice }}</span>
  </div>
</template>
<style scoped>
.note {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border-radius: var(--rb);
  background: color-mix(in srgb, var(--wn) 12%, var(--s2));
  overflow-wrap: anywhere;
}
</style>
