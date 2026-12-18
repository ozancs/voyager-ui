<script>
// firmware retraction on the card: [status field, SET_RETRACTION parameter, label, unit, step]
export const RET = [
  ['retract_length', 'RETRACT_LENGTH', 'Retract length', 'mm', 0.01],
  ['retract_speed', 'RETRACT_SPEED', 'Retract speed', 'mm/s', 1],
  ['unretract_extra_length', 'UNRETRACT_EXTRA_LENGTH', 'Unretract extra', 'mm', 0.01],
  ['unretract_speed', 'UNRETRACT_SPEED', 'Unretract speed', 'mm/s', 1],
];
</script>

<script setup>
// Extruder card, everything about the filament in one place like Mainsail's: flow (unless the Print controls
// card is on the dashboard), pressure advance, firmware retraction (unless its own card is there), extrude and
// retract with chosen length and speed, and the temperature check (Klipper refuses to extrude below
// min_extrude_temp). The line at the bottom says what the chosen length and speed come out of the nozzle as. As
// Extruder Customizable (custom) its options can leave out the flow slider, the firmware retraction values and its
// title row (with the temperature; in a tabs card the tab names it).
import { computed, inject } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import NumField from './NumField.vue';
import SpeedFlow from './SpeedFlow.vue';
import ExtrudeControls from './ExtrudeControls.vue';
import { state, S, gcode, extruders, activeExtruder, prettyName } from '../store';
import { t } from '../i18n';
const ext = activeExtruder;
// more than one extruder: pick the one in use. A toolchanger's T0, T1 ... macros when they exist (they park and pick
// up the tool), otherwise Klipper's ACTIVATE_EXTRUDER
function useExtruder(name, i) {
  if (name === ext.value) return;
  const tool = 'gcode_macro T' + i;
  gcode(state.objects.includes(tool) ? 'T' + i : `ACTIVATE_EXTRUDER EXTRUDER=${name}`).catch(() => {});
}
const props = defineProps({ custom: { type: Boolean, default: false } });
const own = computed(() => (props.custom ? state.settings.cardOpts?.extruderx || {} : {}));
const e = computed(() => S(ext.value));
const shown = inject('dashCards', null);
const has = (c) => !!shown?.value?.includes(c);
const showFlow = computed(() => !has('printctl') && !has('printplus') && own.value.flow !== false);
const ret = computed(() =>
  state.objects.includes('firmware_retraction') && !has('retraction') && own.value.retraction !== false
    ? S('firmware_retraction')
    : null,
);
// the values left out in Settings > Control > Extruder
const retShown = computed(() => {
  const off = state.settings.control?.retractHide || [];
  return RET.filter(([key]) => !off.includes(key));
});
</script>
<template>
  <section class="card spread">
    <div v-if="own.title !== false" class="card-h">
      <CardTitle :text="t('Extruder')" />
      <span class="chip" :style="{ color: e.can_extrude ? 'var(--mu)' : 'var(--wn)' }"
        ><i></i>{{ e.temperature?.toFixed(1) }}° / {{ e.target?.toFixed(0) }}°</span
      >
      <CardCollapse />
    </div>
    <div v-if="extruders.length > 1" class="seg exs" role="group" :aria-label="t('Active extruder')">
      <button
        v-for="(x, i) in extruders"
        :key="x"
        :class="{ on: x === ext }"
        :aria-pressed="x === ext"
        :data-tip="prettyName(x) + (S(x).temperature != null ? ' · ' + S(x).temperature.toFixed(0) + '°' : '')"
        @click="useExtruder(x, i)"
      >
        T{{ i }}
      </button>
    </div>
    <SpeedFlow v-if="showFlow" only="flow" />
    <div class="gf">
      <NumField
        :label="t('Pressure advance')"
        :model-value="e.pressure_advance"
        :step="0.005"
        :min="0"
        :decimals="4"
        @commit="gcode(`SET_PRESSURE_ADVANCE ADVANCE=${$event}`)"
      />
      <NumField
        :label="t('Smooth time')"
        unit="s"
        :model-value="e.smooth_time"
        :step="0.005"
        :min="0"
        :max="0.2"
        :decimals="3"
        @commit="gcode(`SET_PRESSURE_ADVANCE SMOOTH_TIME=${$event}`)"
      />
      <template v-if="ret">
        <NumField
          v-for="[key, cmd, label, unit, step] in retShown"
          :key="key"
          :label="t(label)"
          :model-value="ret[key]"
          :step="step"
          :decimals="step < 1 ? 2 : 0"
          :min="0"
          :unit="unit"
          @commit="(v) => gcode(`SET_RETRACTION ${cmd}=${v}`)"
        />
      </template>
    </div>
    <ExtrudeControls />
  </section>
</template>
<style scoped>
.gf {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 12px 14px;
}
</style>
