<script setup>
// Speed factor (M220) and flow (M221): slider, -/+ and a typed value. The slider shows the value while dragging and
// sends it when released; a typed value is sent on Enter, Esc or leaving the field puts the current value back.
// Used by the Print controls card and, when that card is not on the dashboard, by the Machine Limits card (speed)
// and the Extruder card (flow).
import { computed, reactive } from 'vue';
import Rng from './Rng.vue';
import Icon from './Icon.vue';
import { S, gcode } from '../store';
import { t } from '../i18n';
// resets: "100%" buttons; only: 'speed' or 'flow'; stack: one under the other however wide; slider off: the name above
// a value between large -/+, tapping the name puts the value back to 100%
defineProps({
  resets: Boolean,
  only: { type: String, default: '' },
  stack: Boolean,
  slider: { type: Boolean, default: true },
});
const lv = reactive({ speed: null, flow: null }); // value under the thumb while dragging
const gm = computed(() => S('gcode_move'));
const speed = computed(() => Math.round((gm.value.speed_factor ?? 1) * 100));
const flow = computed(() => Math.round((gm.value.extrude_factor ?? 1) * 100));
function setSpeed(v) {
  if (v === '' || isNaN(v)) return;
  v = Math.max(1, Math.min(500, Math.round(v)));
  gcode(`M220 S${v}`);
}
function setFlow(v) {
  if (v === '' || isNaN(v)) return;
  v = Math.max(1, Math.min(300, Math.round(v)));
  gcode(`M221 S${v}`);
}
</script>
<template>
  <div v-if="!slider" class="sf bare" :class="{ stack }">
    <div
      v-for="f in [
        only !== 'flow' && {
          k: 'speed',
          name: t('Speed'),
          v: speed,
          set: setSpeed,
          d: 5,
          dn: t('Speed -5%'),
          up: t('Speed +5%'),
        },
        only !== 'speed' && {
          k: 'flow',
          name: t('Flow'),
          v: flow,
          set: setFlow,
          d: 1,
          dn: t('Flow -1%'),
          up: t('Flow +1%'),
        },
      ].filter(Boolean)"
      :key="f.k"
      class="bf"
    >
      <!-- the name is only a name (a stray tap on it must not change the print); back to 100% is its own button -->
      <div class="nmr">
        <span class="nm">{{ f.name }}</span
        ><button
          v-if="f.v !== 100"
          class="btn clear sm rs2"
          :aria-label="t('Back to 100%')"
          :data-tip="t('Back to 100%')"
          @click="f.set(100)"
        >
          <Icon name="refresh" :size="12" />100%
        </button>
      </div>
      <div class="row">
        <button class="btn ibtn pm" :aria-label="f.dn" @click="f.set(f.v - f.d)">
          <Icon name="minus" :size="18" :stroke="2.6" /></button
        ><input
          class="mono nv"
          type="number"
          :value="f.v"
          :aria-label="f.name"
          @keydown.enter="
            f.set($event.target.value === '' ? '' : +$event.target.value);
            $event.target.blur();
          "
          @keydown.esc.stop="$event.target.blur()"
          @blur="$event.target.value = f.v"
        /><button class="btn ibtn pm" :aria-label="f.up" @click="f.set(f.v + f.d)">
          <Icon name="plus" :size="18" :stroke="2.6" />
        </button>
      </div>
    </div>
  </div>
  <div v-else class="sf" :class="{ stack }">
    <div v-if="only !== 'flow'" class="fac">
      <div class="row" style="justify-content: space-between; gap: 6px">
        <span class="nl" style="margin-right: auto">{{ t('Speed factor') }}</span
        ><label class="nb"
          ><input
            class="mono"
            type="number"
            :value="lv.speed ?? speed"
            @keydown.enter="
              setSpeed($event.target.value === '' ? '' : +$event.target.value);
              $event.target.blur();
            "
            @keydown.esc.stop="$event.target.blur()"
            @blur="$event.target.value = speed"
            :aria-label="t('Speed factor')"
          />%</label
        ><button v-if="resets" class="btn clear rs" :class="{ at: speed === 100 }" @click="setSpeed(100)">100%</button>
      </div>
      <div class="row">
        <button class="btn clear ibtn sm" :aria-label="t('Speed -5%')" @click="setSpeed(speed - 5)">
          <Icon name="minus" :size="16" :stroke="2.6" /></button
        ><Rng
          :value="speed"
          :min="10"
          :max="300"
          :step="5"
          :label="t('Speed factor')"
          @live="lv.speed = $event"
          @commit="setSpeed($event)"
        /><button class="btn clear ibtn sm" :aria-label="t('Speed +5%')" @click="setSpeed(speed + 5)">
          <Icon name="plus" :size="16" :stroke="2.6" />
        </button>
      </div>
    </div>
    <div v-if="only !== 'speed'" class="fac">
      <div class="row" style="justify-content: space-between; gap: 6px">
        <span class="nl" style="margin-right: auto">{{ t('Flow') }}</span
        ><label class="nb"
          ><input
            class="mono"
            type="number"
            :value="lv.flow ?? flow"
            @keydown.enter="
              setFlow($event.target.value === '' ? '' : +$event.target.value);
              $event.target.blur();
            "
            @keydown.esc.stop="$event.target.blur()"
            @blur="$event.target.value = flow"
            :aria-label="t('Flow')"
          />%</label
        ><button v-if="resets" class="btn clear rs" :class="{ at: flow === 100 }" @click="setFlow(100)">100%</button>
      </div>
      <div class="row">
        <button class="btn clear ibtn sm" :aria-label="t('Flow -1%')" @click="setFlow(flow - 1)">
          <Icon name="minus" :size="16" :stroke="2.6" /></button
        ><Rng
          :value="flow"
          :min="50"
          :max="150"
          :label="t('Flow')"
          @live="lv.flow = $event"
          @commit="setFlow($event)"
        /><button class="btn clear ibtn sm" :aria-label="t('Flow +1%')" @click="setFlow(flow + 1)">
          <Icon name="plus" :size="16" :stroke="2.6" />
        </button>
      </div>
    </div>
  </div>
</template>
<style scoped>
/* without sliders: the name (a reset when not at 100%) above a narrow value between large -/+ */
.bf {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}
.bf .row {
  gap: 6px;
}
.nmr {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
}
.nm {
  font-size: 13px;
  font-weight: 600;
  color: var(--mu);
}
.rs2 {
  height: 24px;
  padding: 0 6px;
  gap: 3px;
  font-size: 11.5px;
  color: var(--ac);
}
.pm {
  width: 38px;
  height: 32px;
}
.nv {
  width: 52px;
  height: 32px;
  text-align: center;
  background: var(--s2);
  border: 1px solid var(--bd);
  border-radius: 8px;
  padding: 0 2px;
  font-size: 14px;
  font-weight: 600;
  outline: none;
  -moz-appearance: textfield;
}
.nv::-webkit-inner-spin-button {
  -webkit-appearance: none;
}
.nv:focus {
  border-color: var(--ac);
}
.sf {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
}
.sf.stack {
  grid-template-columns: 1fr;
}
.rs {
  height: 26px;
  padding: 0 8px;
  font-size: 11.5px;
}
.rs.at {
  visibility: hidden;
}
.fac {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.nl {
  font-size: 13px;
  font-weight: 600;
}
.nb {
  display: flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  color: var(--mu);
}
.nb input {
  width: 64px;
  height: 30px;
  text-align: right;
  background: var(--s2);
  border: 1px solid var(--bd);
  border-radius: 8px;
  padding: 0 8px;
  font-size: 14px;
  font-weight: 600;
  outline: none;
  -moz-appearance: textfield;
}
.nb input::-webkit-inner-spin-button {
  -webkit-appearance: none;
}
.nb input:focus {
  border-color: var(--ac);
}
</style>
