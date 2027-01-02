<script setup>
// An MMU unit's enclosure, drawn around its gates when it has a heater or a sensor (Happy Hare, mmuDryer.js): the air
// inside, the drying cycle with its time left, and the vent's flap on the top edge, which opens when Happy Hare opens
// it. Without either, only the gates.
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import Modal from './Modal.vue';
import Toggle from './Toggle.vue';
import { state, S, gcode, klippyNow, fmtTime } from '../store';
import { envName } from '../envSensor';
import { dryerConfig, dryerState, dryingPlan, heaterCommand, ventOpen } from '../mmuDryer';
import { t } from '../i18n';
const props = defineProps({ unit: Object, gates: Array, many: Boolean });

const m = computed(() => S('mmu'));
const u = computed(() => props.unit);
const heaters = computed(() => u.value.heaters.filter((h) => h && state.objects.includes(h)));
const sensors = computed(() => u.value.sensors.filter((s) => s && state.objects.includes(s)));
const show = computed(() => heaters.value.length > 0 || sensors.value.length > 0);
const has = computed(() => Object.keys(state.commands || {}).some((c) => c.toUpperCase() === 'MMU_HEATER'));

// the air: with a sensor per gate that of the gate in use, else of the first one
const sensor = computed(() => (u.value.perGate && u.value.sensors[m.value.gate - u.value.first]) || sensors.value[0]);
const air = computed(() => {
  const s = S(sensor.value || heaters.value[0] || ''),
    e = S(envName(state.objects, sensor.value) || '');
  return { temp: s.temperature ?? e.temperature, hum: s.humidity ?? e.humidity };
});
const outside = computed(() => {
  const o = state.settings.cardOpts?.mmu?.outside;
  if (!o || !state.objects.includes(o)) return null;
  return S(o).humidity ?? S(envName(state.objects, o)).humidity ?? null;
});

const states = computed(() => (m.value.drying_state || []).slice(u.value.first, u.value.first + u.value.n));
const now = computed(() =>
  dryerState(
    states.value,
    heaters.value.map((h) => S(h).target || 0),
  ),
);
const on = computed(() => now.value === 'drying' || now.value === 'heating');
const cycle = computed(() => (now.value === 'drying' && m.value.drying?.[u.value.i]) || null);
const clock = ref(klippyNow());
let timer;
watch(
  on,
  (v) => {
    clearInterval(timer);
    clock.value = klippyNow();
    if (v) timer = setInterval(() => (clock.value = klippyNow()), 5000);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearInterval(timer));
const left = computed(() =>
  cycle.value?.end_time != null && clock.value != null ? Math.max(0, cycle.value.end_time - clock.value) : null,
);
const done = computed(() => {
  const c = cycle.value;
  return left.value != null && c.end_time > c.start_time
    ? Math.max(0, Math.min(100, 100 - (left.value / (c.end_time - c.start_time)) * 100))
    : null;
});
const vent = computed(
  () =>
    u.value.vent &&
    now.value === 'drying' &&
    ventOpen(
      state.console.map((l) => String(l.message)),
      u.value.name,
    ),
);

// ---- starting a cycle, filled in with what Happy Hare would choose
const open = ref(false);
const cfg = computed(() => dryerConfig(S('configfile'), u.value.name));
const picked = ref([]); // gates, with a heater for each
const inside = computed(() => props.gates.filter((g) => g.status !== 0));
const plan = computed(() =>
  dryingPlan(u.value.perGate ? inside.value.filter((g) => picked.value.includes(g.id)) : inside.value, cfg.value),
);
const f = ref({});
function fill() {
  f.value = {
    temp: plan.value.temp,
    hours: +(plan.value.time / 60).toFixed(1),
    humidity: cfg.value.humidity,
    vent: cfg.value.vent,
    rotate: false,
  };
}
function start() {
  picked.value = inside.value.map((g) => g.id);
  fill();
  open.value = true;
}
function pick(id) {
  picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id];
  fill();
}
const ok = computed(() => {
  const v = f.value;
  return v.temp > 0 && v.hours > 0 && v.humidity >= 0 && (!u.value.perGate || picked.value.length > 0);
});
// Turning the spools needs an eSpooler, and the gate's filament end fastened to the spool
const canTurn = computed(() => (m.value.espooler || []).slice(u.value.first, u.value.first + u.value.n).some(Boolean));
const unitArg = computed(() => (props.many ? u.value.i : null));
function send(o) {
  open.value = false;
  gcode(heaterCommand({ unit: unitArg.value, ...o })).catch(() => {}); // gcode() reports a failure
}
// one enclosure: never above what the most sensitive filament in it takes
const temp = computed(() => Math.min(f.value.temp, plan.value.temp));
const gatesArg = computed(() => (u.value.perGate ? [...picked.value].sort((a, b) => a - b) : null));
const dry = () =>
  send({
    temp: temp.value,
    time: f.value.hours * 60,
    humidity: f.value.humidity,
    vent: u.value.vent && f.value.vent >= 0 ? f.value.vent : null,
    rotate: f.value.rotate,
    gates: gatesArg.value,
  });
const hold = () => send({ hold: true, temp: temp.value, gates: gatesArg.value });
</script>

<template>
  <slot v-if="!show" />
  <div v-else class="dry" :class="{ on, vent }">
    <template v-if="u.vent">
      <i class="flap"></i>
      <span v-if="vent" class="vt"><Icon name="wind" :size="14" />{{ t('Vent open') }}</span>
    </template>
    <div class="air">
      <b v-if="many && u.label" class="un">{{ u.label }}</b>
      <span v-if="air.hum != null" :data-tip="t('Humidity inside the MMU')"
        ><Icon name="drop2" :size="14" />{{ Math.round(air.hum) }} %</span
      >
      <span v-if="air.temp != null" :data-tip="t('Temperature inside the MMU')"
        ><Icon name="thermo" :size="14" />{{ Math.round(air.temp) }} °C</span
      >
      <span v-if="outside != null" class="mu">{{ t('Outside {h} %', { h: Math.round(outside) }) }}</span>
      <span class="sp"></span>
      <b v-if="on" class="hot"><Icon name="flame" :size="14" />{{ now === 'drying' ? t('Drying') : t('Heater on') }}</b>
      <span v-else-if="now === 'done'" class="mu">{{ t('Drying finished') }}</span>
      <span
        v-if="left != null"
        :data-tip="
          cycle.humidity_target != null ? t('Stops early at {h} % humidity', { h: cycle.humidity_target }) : null
        "
        >{{ t('{time} left', { time: fmtTime(left) }) }}</span
      >
      <template v-if="has && heaters.length">
        <button v-if="on" class="btn sm" @click="send({ stop: true })">{{ t('Stop') }}</button>
        <button v-else class="btn sm" :disabled="m.enabled === false" @click="start">{{ t('Dry filament') }}</button>
      </template>
    </div>
    <slot />
    <div v-if="done != null" class="pb"><i :style="{ width: done + '%' }"></i></div>

    <Modal v-if="open" :title="t('Dry filament')" width="460px" @close="open = false">
      <div v-if="u.perGate" class="fr">
        <span class="mu">{{ t('Gates to dry') }}</span>
        <div class="seg multi">
          <button v-for="g in inside" :key="g.id" :class="{ on: picked.includes(g.id) }" @click="pick(g.id)">
            {{ g.label }} {{ g.material }}
          </button>
        </div>
      </div>
      <div class="ff">
        <label
          ><span class="mu">{{ t('Temperature') }} (°C)</span
          ><input v-model.number="f.temp" type="number" class="input" min="20" :max="plan.temp"
        /></label>
        <template v-if="sensors.length">
          <label
            ><span class="mu">{{ t('Time (hours)') }}</span
            ><input v-model.number="f.hours" type="number" class="input" min="0.5" step="0.5"
          /></label>
          <label v-if="air.hum != null"
            ><span class="mu">{{ t('Stop at humidity (%)') }}</span
            ><input v-model.number="f.humidity" type="number" class="input" min="0" max="100"
          /></label>
          <label v-if="u.vent"
            ><span class="mu">{{ t('Open the vent every (minutes)') }}</span
            ><input v-model.number="f.vent" type="number" class="input" min="0"
          /></label>
        </template>
      </div>
      <p class="note" :class="{ hi: f.temp > plan.temp }">
        {{
          plan.gate
            ? t('At most {temp} °C: {material} in gate {gate} takes no more', {
                temp: plan.temp,
                material: plan.gate.material || t('Unknown'),
                gate: plan.gate.label,
              })
            : t('At most {temp} °C', { temp: plan.temp })
        }}
      </p>
      <div v-if="canTurn && sensors.length" class="tr">
        <div>
          <b>{{ t('Turn the spools of empty gates') }}</b>
          <div class="mu">{{ t('Their filament has to be out of the MMU, its end fastened to the spool.') }}</div>
        </div>
        <Toggle v-model="f.rotate" :label="t('Turn the spools of empty gates')" />
      </div>
      <template #foot>
        <button class="btn lg" :class="{ acc: !sensors.length }" :disabled="!ok" @click="hold">
          {{ t('Only heat') }}
        </button>
        <button v-if="sensors.length" class="btn lg acc" :disabled="!ok" @click="dry">{{ t('Start drying') }}</button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.dry {
  --edge: color-mix(in srgb, var(--mu2) 45%, var(--s2));
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 10px 10px;
  border: 2px solid var(--edge);
  border-radius: 12px;
  transition:
    background 0.6s,
    border-color 0.6s;
}
.dry.on {
  --edge: color-mix(in srgb, var(--wn) 75%, var(--s1));
  background: color-mix(in srgb, var(--wn) 7%, transparent);
}
.dry:has(.flap) {
  margin-top: 20px;
}
.flap {
  position: absolute;
  top: -2px;
  right: 24px;
  width: 64px;
  height: 4px;
  border-radius: 2px;
  background: var(--edge);
  box-shadow: 0 0 0 1px var(--s1);
  transform-origin: right;
  transition: transform 0.8s ease-in-out;
}
.vent .flap {
  background: var(--ok);
  transform: rotate(18deg);
}
.vt {
  position: absolute;
  top: -21px;
  right: 96px;
  font-size: 12px;
  color: var(--ok);
}
.air {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-height: 28px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.air > span,
.air > b,
.vt {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}
.sp {
  flex: 1;
}
.air .btn {
  margin-left: auto;
}
.hot {
  color: var(--wn);
}
.mu {
  color: var(--mu);
}
.pb {
  height: 4px;
  border-radius: 2px;
  background: var(--s3);
  overflow: hidden;
}
.pb i {
  display: block;
  height: 100%;
  background: var(--wn);
}
.fr {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;
}
.fr .seg {
  flex-wrap: wrap;
}
.ff {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
.ff label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}
.note {
  margin: 12px 0 0;
  font-size: 13px;
  color: var(--mu);
}
.note.hi {
  color: var(--wn);
}
.tr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 14px;
  font-size: 13px;
}
@media (prefers-reduced-motion: reduce) {
  .flap {
    transition: none;
  }
}
</style>
