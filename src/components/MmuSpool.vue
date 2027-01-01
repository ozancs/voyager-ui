<script setup>
// A filament spool from the side: as much filament on it as is left (pct, by area as on a real one). A light edge
// keeps a dark filament visible.
import { computed } from 'vue';
const props = defineProps({ color: String, pct: Number, empty: Boolean });
const HUB = 11,
  FULL = 25.5;
const r = computed(() => Math.sqrt(HUB ** 2 + (Math.max(4, props.pct ?? 70) / 100) * (FULL ** 2 - HUB ** 2)));
</script>
<template>
  <svg class="sp" viewBox="0 0 60 60" aria-hidden="true">
    <circle cx="30" cy="30" r="28.5" class="side" :class="{ empty }" />
    <template v-if="!empty">
      <circle cx="30" cy="30" :r="r" class="fil" :style="{ fill: color || 'var(--mu2)' }" />
    </template>
    <circle cx="30" cy="30" r="10" class="hub" />
  </svg>
</template>
<style scoped>
.sp {
  flex: none;
  display: block;
}
.side {
  fill: var(--s3);
  stroke: color-mix(in srgb, var(--tx) 30%, var(--s3));
  stroke-width: 1.5;
}
.side.empty {
  fill: none;
  stroke-dasharray: 5 4;
}
.fil {
  stroke: color-mix(in srgb, var(--tx) 60%, transparent);
  stroke-width: 1.5;
  transition: r 0.5s;
}
.hub {
  fill: var(--s1);
  stroke: color-mix(in srgb, var(--tx) 30%, var(--s3));
  stroke-width: 1.5;
}
</style>
