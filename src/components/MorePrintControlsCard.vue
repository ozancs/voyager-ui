<script setup>
// More print controls: what is changed during a print in one card. Speed factor and flow as on the Print controls
// card, then the Z offset with its baby steps (Live Z) and extrude / retract with a length and speed (Extruder),
// kept short: the extruder's temperature is in the card's title bar, speed and flow have -/+ without sliders and a small
// button beside their names puts the value back (Live Z's asks first). Its options bring the sliders back, stack speed
// and flow, and turn the Live Z and Extruder parts off.
import { computed } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import SpeedFlow from './SpeedFlow.vue';
import LiveZControls from './LiveZControls.vue';
import ExtrudeControls from './ExtrudeControls.vue';
import { t } from '../i18n';
import { state, S, activeExtruder } from '../store';
const o = computed(() => state.settings.cardOpts?.printplus || {});
const e = computed(() => S(activeExtruder.value));
</script>
<template>
  <section class="card spread mpc">
    <div class="card-h">
      <CardTitle :text="t('More print controls')" />
      <span
        v-if="o.extrude !== false"
        class="chip"
        :style="{ color: e.can_extrude ? 'var(--mu)' : 'var(--wn)' }"
        :data-tip="t('Extruder')"
        ><i></i>{{ e.temperature?.toFixed(1) }}° / {{ e.target?.toFixed(0) }}°</span
      >
      <CardCollapse />
    </div>
    <SpeedFlow resets :stack="!!o.stack" :slider="!!o.sliders" />
    <div v-if="o.livez !== false" class="part">
      <LiveZControls compact />
    </div>
    <div v-if="o.extrude !== false" class="part">
      <ExtrudeControls compact :details="false" />
    </div>
  </section>
</template>
<style scoped>
.card {
  overflow: auto;
}
/* each part under a thin line */
.part {
  padding-top: 10px;
  border-top: 1px solid var(--bd);
}
</style>
