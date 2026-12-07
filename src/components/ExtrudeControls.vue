<script setup>
// Extrude and retract with a chosen length and speed, the temperature check (Klipper refuses to extrude below
// min_extrude_temp) and, with details, what that comes out of the nozzle as. The Extruder card and the More
// print controls card.
import { computed, ref } from 'vue';
import Icon from './Icon.vue';
import { state, S, gcode, printState, activeExtruder } from '../store';
import { t } from '../i18n';
defineProps({ details: { type: Boolean, default: true }, compact: Boolean });
const amounts = computed(() =>
  [...(state.settings.control?.extAmounts || [5, 10, 25, 50, 100])]
    .map(Number)
    .filter((x) => x > 0)
    .sort((a, b) => a - b),
);
const feeds = computed(() =>
  [...(state.settings.control?.extFeeds || [1, 2, 5, 10])]
    .map(Number)
    .filter((x) => x > 0)
    .sort((a, b) => a - b),
);
const len = ref(amounts.value[Math.floor(amounts.value.length / 2)] || 25);
const feed = ref(feeds.value[Math.floor(feeds.value.length / 2)] || 5);
const ext = activeExtruder;
const e = computed(() => S(ext.value));
// what the chosen length and speed make at the nozzle: filament area against the nozzle's
const out = computed(() => {
  const c = S('configfile').settings?.[ext.value] || {};
  const fd = +c.filament_diameter || 1.75,
    nd = +c.nozzle_diameter || 0.4;
  const area = Math.PI * (fd / 2) ** 2;
  return {
    len: Math.round(len.value * (fd / nd) ** 2),
    vol: +(feed.value * area).toFixed(1),
    nd,
  };
});
// Retract and Extrude stay off while the print is moving, but work while it is paused (purge, filament change)
const moving = computed(() => printState.value === 'printing');
function move(dir) {
  gcode(
    `SAVE_GCODE_STATE NAME=_ui_ext\nM83\nG1 E${dir * len.value} F${feed.value * 60}\nRESTORE_GCODE_STATE NAME=_ui_ext`,
  );
}
</script>
<template>
  <!-- compact: the two choices side by side, smaller buttons -->
  <div v-if="compact" class="ecc">
    <div class="g2 ch">
      <div class="col" style="gap: 4px">
        <span class="lbl">{{ t('Length (mm)') }}</span>
        <div class="seg sm">
          <button v-for="v in amounts" :key="v" :class="{ on: len === v }" @click="len = v">{{ v }}</button>
        </div>
      </div>
      <div class="col" style="gap: 4px">
        <span class="lbl">{{ t('Feedrate (mm/s)') }}</span>
        <div class="seg sm">
          <button v-for="v in feeds" :key="v" :class="{ on: feed === v }" @click="feed = v">{{ v }}</button>
        </div>
      </div>
    </div>
    <div class="g2">
      <button class="btn" style="height: 34px" :disabled="!e.can_extrude || moving" @click="move(-1)">
        <Icon name="unload" :size="16" :stroke="2.4" style="color: var(--ac)" />{{ t('Retract') }}
      </button>
      <button class="btn acc" style="height: 34px" :disabled="!e.can_extrude || moving" @click="move(1)">
        <Icon name="load" :size="16" :stroke="2.4" />{{ t('Extrude') }}
      </button>
    </div>
  </div>
  <div v-else class="exc">
    <div class="g2">
      <div class="col" style="gap: 6px">
        <span class="lbl">{{ t('Length (mm)') }}</span>
        <div class="seg">
          <button v-for="v in amounts" :key="v" :class="{ on: len === v }" @click="len = v">{{ v }}</button>
        </div>
      </div>
      <div class="col" style="gap: 6px">
        <span class="lbl">{{ t('Feedrate (mm/s)') }}</span>
        <div class="seg">
          <button v-for="v in feeds" :key="v" :class="{ on: feed === v }" @click="feed = v">{{ v }}</button>
        </div>
      </div>
    </div>
    <div v-if="!e.can_extrude" class="mu" style="font-size: 12px">
      {{ t('Heat the nozzle above min_extrude_temp to extrude.') }}
    </div>
    <div class="g2">
      <button
        class="btn lg"
        style="height: 42px; font-size: 15px"
        :disabled="!e.can_extrude || moving"
        @click="move(-1)"
      >
        <Icon name="unload" :stroke="2.4" style="color: var(--ac)" />{{ t('Retract') }}
      </button>
      <button
        class="btn lg acc"
        style="height: 42px; font-size: 15px"
        :disabled="!e.can_extrude || moving"
        @click="move(1)"
      >
        <Icon name="load" :stroke="2.4" />{{ t('Extrude') }}
      </button>
    </div>
    <div v-if="details" class="mu out mono">
      {{ t('Extrusion: about {len} mm at {vol} mm³/s through a {nd} mm nozzle', out) }}
    </div>
  </div>
</template>
<style scoped>
.ecc {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ecc .lbl {
  text-align: center;
}
/* the two choices go under each other when the card is too narrow for five lengths beside four speeds (a phone) */
.ecc .ch {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
  row-gap: 8px;
}
.seg.sm button {
  height: 30px;
  font-size: 12px;
}
/* its rows are the card's own rows (the Extruder card spreads them over its height); wrap it to keep them together */
.exc {
  display: contents;
}
.g2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.mu {
  color: var(--mu);
}
.out {
  font-size: 11.5px;
  text-align: center;
}
</style>
