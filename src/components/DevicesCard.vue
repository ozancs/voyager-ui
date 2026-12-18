<script setup>
// Fans, output pins, LEDs and filament sensors as a list (Mainsail's "Miscellaneous" panel). As Devices Customizable
// (custom) the card lists the devices picked in its own options, in their order, whatever Settings hides, and
// can leave out its title row (in a tabs card the tab names it).
import { computed, reactive, ref } from 'vue';
import CardTitle from './CardTitle.vue';
import Rng from './Rng.vue';
import Icon from './Icon.vue';
import CardCollapse from './CardCollapse.vue';
import Toggle from './Toggle.vue';
import Popover from './Popover.vue';
import LedPicker from './LedPicker.vue';
import LightspeedSwatch from './LightspeedSwatch.vue';
import LightspeedPop from './LightspeedPop.vue';
import { stripsOf, lsStrips, parseEffect, switchStrip } from '../lightspeed';
import { state, S, devices, prettyName, shortName, setFan, gcode, sensorRunout } from '../store';
import { t } from '../i18n';
import { devOrder } from '../devOrder';

const props = defineProps({ custom: { type: Boolean, default: false } });
const list = computed(() => {
  const all = devices.value.filter((d) => d.kind !== 'spoolman');
  if (!props.custom) return all.filter((d) => !state.settings.devices.hidden.includes(d.id));
  const o = state.settings.cardOpts?.devicesx || {};
  return devOrder(all, o).filter((d) => !(o.off || []).includes(d.id));
});
const live = reactive({}); // value under the thumb while a slider is being dragged
const pct = (v) => Math.round((v || 0) * 100);
const cfg = (id) => S('configfile').settings?.[id.toLowerCase()] || {};
let tm = {};
function later(id, fn) {
  clearTimeout(tm[id]);
  tm[id] = setTimeout(fn, 250);
}
function fan(d, v) {
  later(d.id, () => setFan(d.id, v));
}
function pin(d, v) {
  const sc = cfg(d.id).scale || 1;
  later(d.id, () => gcode(`SET_PIN PIN=${shortName(d.id)} VALUE=${((v / 100) * sc).toFixed(3)}`));
}
const pinVal = (d) => Math.round((S(d.id).value || 0) * 100); // Klipper reports 0..1 whatever the scale
const ledOn = (id) => (S(id).color_data?.[0] || []).some((x) => x > 0.001);
function led(id, on) {
  gcode(`SET_LED LED=${shortName(id)} RED=${on ? 1 : 0} GREEN=${on ? 1 : 0} BLUE=${on ? 1 : 0} SYNC=0 TRANSMIT=1`);
}
// the swatch next to an LED's switch shows its colour and opens the colour picker
const ledHex = (id) => {
  const [r = 0, g = 0, b = 0, w = 0] = S(id).color_data?.[0] || [];
  return (
    '#' +
    [r, g, b]
      .map((x) =>
        Math.round(Math.min(1, x + w) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
const picking = ref(null); // { id, el }
function ledSet(id, [r, g, b], w) {
  const wh = w != null ? ` WHITE=${w.toFixed(3)}` : '';
  gcode(
    `SET_LED LED=${shortName(id)} RED=${r.toFixed(3)} GREEN=${g.toFixed(3)} BLUE=${b.toFixed(3)}${wh} SYNC=0 TRANSMIT=1`,
  ).catch(() => {});
}
// a light Lightspeed drives: its strips; the swatch shows the effect and opens the Lightspeed pop-up
const lsOf = (d) => (d.ls ? [d.ls] : ['led', 'pin'].includes(d.kind) ? stripsOf(d.id) : []);
const lsOn = (d) =>
  lsOf(d).some((n) => {
    const s = lsStrips.value[n];
    return s && !s.disabled && parseEffect(s.effect)[0] !== 'off';
  });
const lsPick = ref(null); // { strips, el }
function sensor(id, on) {
  gcode(`SET_FILAMENT_SENSOR SENSOR=${shortName(id)} ENABLE=${on ? 1 : 0}`);
}
const ICON = { fan: 'fan', pin: 'bulb', led: 'bulb', filament: 'sensor' };
</script>

<template>
  <section class="card">
    <div v-if="!(custom && state.settings.cardOpts?.devicesx?.title === false)" class="card-h">
      <CardTitle :text="t('Devices')" />
      <CardCollapse />
    </div>
    <div class="list">
      <div v-for="d in list" :key="d.id" class="dv">
        <Icon :name="ICON[d.kind]" :size="18" class="ic" :class="d.kind" />
        <span class="nm">{{ prettyName(d.id) }}</span>
        <template v-if="d.kind === 'fan'">
          <Rng
            v-if="d.controllable"
            :value="pct(S(d.id).speed)"
            :label="prettyName(d.id)"
            @input="fan(d, $event)"
            @live="live[d.id] = $event"
          />
          <span v-else class="grow mu sm au">{{ t('auto') }}</span>
          <b class="mono v">{{ live[d.id] ?? pct(S(d.id).speed) }}%</b>
        </template>
        <template v-else-if="lsOf(d).length"
          ><span class="grow"></span
          ><button
            class="lsb"
            :aria-label="t('Lightspeed')"
            :data-tip="t('Lightspeed')"
            @click="lsPick = lsPick?.el === $event.currentTarget ? null : { strips: lsOf(d), el: $event.currentTarget }"
          >
            <LightspeedSwatch :strips="lsOf(d)" :glow="false" /></button
          ><Toggle
            :model-value="lsOn(d)"
            :label="prettyName(d.id)"
            @update:model-value="(v) => lsOf(d).forEach((n) => switchStrip(n, v))"
        /></template>
        <template v-else-if="d.kind === 'pin'">
          <template v-if="cfg(d.id).pwm">
            <Rng :value="pinVal(d)" :label="prettyName(d.id)" @input="pin(d, $event)" @live="live[d.id] = $event" />
            <b class="mono v">{{ live[d.id] ?? pinVal(d) }}%</b>
          </template>
          <template v-else
            ><span class="grow"></span
            ><Toggle
              :model-value="!!S(d.id).value"
              :label="prettyName(d.id)"
              @update:model-value="(v) => pin(d, v ? 100 : 0)"
          /></template>
        </template>
        <template v-else-if="d.kind === 'led'"
          ><span class="grow"></span
          ><button
            class="swb"
            :style="{ background: ledOn(d.id) ? ledHex(d.id) : 'var(--s2)' }"
            :aria-label="t('Color')"
            :title="t('Color')"
            @click="picking = picking?.id === d.id ? null : { id: d.id, el: $event.currentTarget }"
          ></button
          ><Toggle :model-value="ledOn(d.id)" :label="prettyName(d.id)" @update:model-value="(v) => led(d.id, v)"
        /></template>
        <template v-else-if="d.kind === 'filament'">
          <span v-if="sensorRunout(d.id)" class="grow sm mono" style="color: var(--wn)">{{
            t('runout: {done} / {of} mm', {
              done: Math.round(sensorRunout(d.id).done),
              of: Math.round(sensorRunout(d.id).of),
            })
          }}</span>
          <span
            v-else-if="S(d.id).filament_detected !== undefined"
            class="grow sm"
            :style="{ color: S(d.id).filament_detected ? null : 'var(--wn)' }"
            >{{ S(d.id).filament_detected ? t('Detected') : t('Empty') }}</span
          >
          <!-- a sensor that does not report filament (some plugin sensors): only whether it is on -->
          <span v-else class="grow sm">{{ S(d.id).enabled === false ? t('Disabled') : t('Active') }}</span>
          <!-- SET_FILAMENT_SENSOR only knows Klipper's own sensors -->
          <Toggle
            v-if="!d.custom && S(d.id).enabled !== undefined"
            :model-value="!!S(d.id).enabled"
            :label="prettyName(d.id)"
            @update:model-value="(v) => sensor(d.id, v)"
          />
        </template>
      </div>
      <Popover v-if="picking" :anchor="picking.el" :width="380" @close="picking = null">
        <span class="lbl">{{ prettyName(picking.id) }}</span>
        <LedPicker :id="picking.id" @set="(c, w) => ledSet(picking.id, c, w)" @close="picking = null" />
      </Popover>
      <Popover v-if="lsPick" :anchor="lsPick.el" :width="300" @close="lsPick = null">
        <LightspeedPop :strips="lsPick.strips" />
      </Popover>
      <div v-if="!list.length" class="empty">{{ t('No fans, pins or LEDs found') }}</div>
    </div>
  </section>
</template>

<style scoped>
.lsb {
  display: flex;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
  border-radius: 6px;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: auto;
  min-height: 0;
  flex: 1;
}
.dv {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 42px;
  padding: 0 4px;
  border-bottom: 1px solid var(--bd);
}
.dv:last-child {
  border-bottom: none;
}
.swb {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border-radius: 13px;
  border: 2px solid var(--bd);
}
.ic {
  flex-shrink: 0;
  color: var(--mu);
}

.nm {
  width: 36%;
  min-width: 70px;
  font-weight: 600;
  font-size: 13.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rng {
  flex: 1;
  min-width: 60px;
}
.v {
  width: 44px;
  text-align: right;
  font-size: 13px;
}
.mu {
  color: var(--mu);
}
/* a narrow card: "auto" gives way to the value instead of running into it */
.au {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.sm {
  font-size: 12.5px;
}
</style>
