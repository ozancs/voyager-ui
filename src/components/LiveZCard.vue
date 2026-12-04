<script setup>
// Small card for the first layer: live X / Y / Z, the Z offset and baby-step buttons. Meant for the print layout,
// where the full Toolhead card takes too much room.
import { computed } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import LiveZControls, { saveZOffset } from './LiveZControls.vue';
import { S } from '../store';
import { t } from '../i18n';
const gm = computed(() => S('gcode_move'));
const th = computed(() => S('toolhead'));
const pos = computed(() => gm.value.gcode_position || th.value.position || [0, 0, 0, 0]);
const zoff = computed(() => gm.value.homing_origin?.[2] ?? 0);
const save = saveZOffset;
</script>
<template>
  <section class="card lz">
    <div class="card-h">
      <CardTitle :text="t('Live Z')" />
      <div class="acts">
        <button
          class="btn"
          :disabled="!zoff"
          :data-tip="t('Write the offset to the config (needs SAVE_CONFIG)')"
          @click="save"
        >
          {{ t('Save') }}
        </button>
      </div>
      <CardCollapse />
    </div>
    <div class="pos mono">
      <span v-for="(a, i) in ['X', 'Y', 'Z']" :key="a"
        ><i>{{ a }}</i
        >{{ (pos[i] ?? 0).toFixed(a === 'Z' ? 3 : 1) }}</span
      >
    </div>
    <LiveZControls />
  </section>
</template>
<style scoped>
.lz {
  gap: 10px;
}
.pos {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
}
.pos span {
  display: flex;
  gap: 6px;
  align-items: baseline;
}
.pos i {
  font-style: normal;
  font-size: 11px;
  color: var(--mu);
  font-weight: 600;
}
</style>
