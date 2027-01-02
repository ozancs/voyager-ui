<script setup>
// Happy Hare filament status, one strip like Happy Hare's own Mainsail panel but laid out left to right:
//   the MMU (pre-gate, gear and gate sensors, encoder) → bowden with the sync feedback buffer → the toolhead
//   (extruder and toolhead sensors, nozzle, temperature). The filament is drawn in the gate's colour up to where
//   Happy Hare says it is (filament_pos, the sensors and bowden_progress, worked out the way Mainsail does).
// Sensors: filled = sees filament, ring = empty, grey = disabled; "H" marks where the filament was homed.
import { computed, reactive, ref, onMounted, onBeforeUnmount } from 'vue';
import { S } from '../store';
import { t } from '../i18n';
const props = defineProps({ mmu: Object, color: String, lead: { type: Number, default: 0 } }); // lead: px on the left where the filament comes in

// filament_pos: 0 unloaded, 1 homed at gate, 2 start of bowden, 3 in bowden, 4 end of bowden, 5 homed at entry,
// 6 homed at extruder, 7 in extruder entry, 8 at toolhead sensor, 9 in extruder, 10 loaded (at nozzle)
// x along the strip in % of its width
const WIDE = {
  UNKNOWN: 1,
  BEFORE_PRE_GATE: 3,
  PRE_GATE: 7,
  AFTER_PRE_GATE: 10,
  GEAR: 14,
  AFTER_GEAR: 17.5,
  GATE: 21,
  AFTER_GATE: 24,
  ENCODER: 27.5,
  START_BOWDEN: 33,
  MID_BOWDEN: 50,
  END_BOWDEN: 74,
  EXTRUDER: 77,
  EXTRUDER_ENTRANCE: 80.5,
  BEFORE_TOOLHEAD: 83,
  TOOLHEAD: 86,
  COOLING_TUBE: 90,
  NOZZLE_START: 94,
  TIP: 98.5,
  BUFFER: 62,
};
// a narrow card spreads the MMU sensors out, puts every other name above the tube and gives the bowden less room
const NARROW = {
  ...WIDE,
  PRE_GATE: 6,
  AFTER_PRE_GATE: 9,
  GEAR: 15,
  AFTER_GEAR: 19,
  GATE: 24,
  AFTER_GATE: 28,
  ENCODER: 33,
  START_BOWDEN: 38,
  MID_BOWDEN: 52,
  END_BOWDEN: 73,
  EXTRUDER: 76,
  EXTRUDER_ENTRANCE: 79,
  BEFORE_TOOLHEAD: 82,
  TOOLHEAD: 87,
  BUFFER: 58,
};
const P = reactive({ ...WIDE });
const root = ref(null);
const narrow = ref(false);
let ro;
onMounted(() => {
  ro = new ResizeObserver(([e]) => {
    narrow.value = e.contentRect.width < 560;
    Object.assign(P, narrow.value ? NARROW : WIDE);
  });
  ro.observe(root.value);
});
onBeforeUnmount(() => ro?.disconnect());

const m = computed(() => props.mmu || {});
const sensors = computed(() => m.value.sensors || {});
const has = (k) => k in sensors.value;
const sens = (k) => sensors.value[k]; // true / false / null (disabled) / undefined (none)
const settings = computed(() => S('configfile').settings?.mmu || {});
const forceHoming = computed(() => +(S('configfile').config?.mmu?.extruder_force_homing ?? 0) === 1);
const gateEndstop = computed(() => settings.value.gate_homing_endstop);
const pos = computed(() => m.value.filament_pos ?? 0);
const bypass = computed(() => m.value.gate === -2);

const endOfBowden = computed(() => {
  if (typeof sens('toolhead') === 'boolean' && !forceHoming.value) return P.END_BOWDEN;
  const e = settings.value.extruder_homing_endstop ?? 'none';
  if (['none', 'collision', 'mmu_gear_touch', 'filament_compression'].includes(e)) return P.EXTRUDER_ENTRANCE;
  if (e === 'extruder') return P.EXTRUDER;
  return P.END_BOWDEN;
});
// where the filament ends (Mainsail's MmuFilamentStatus logic)
const fill = computed(() => {
  const p = pos.value;
  if (bypass.value) {
    if (p === 7) return P.BEFORE_TOOLHEAD;
    if (p === 8) return P.TOOLHEAD;
    if (p === 9) return P.COOLING_TUBE;
    if (p === 10) return P.NOZZLE_START;
    if (sens('toolhead') === true) return P.TOOLHEAD;
    if (sens('extruder') === true) return P.EXTRUDER;
    if (sens('mmu_gear') === true) return P.AFTER_GEAR;
    if (sens('mmu_pre_gate') === true) return P.AFTER_PRE_GATE;
    return P.BEFORE_PRE_GATE;
  }
  if (p <= 0) {
    if (sens('mmu_gear') === true) return P.AFTER_GEAR;
    if (sens('mmu_pre_gate') === true) return P.AFTER_PRE_GATE;
    return P.BEFORE_PRE_GATE;
  }
  if (p === 1) {
    const e = gateEndstop.value;
    return e === 'mmu_gear' ? P.GEAR : e === 'mmu_gate' ? P.GATE : e === 'extruder' ? P.EXTRUDER : P.AFTER_GATE;
  }
  const bp = m.value.bowden_progress ?? -1;
  if ((p === 2 || p === 3) && bp >= 0) return P.START_BOWDEN + ((endOfBowden.value - P.START_BOWDEN) * bp) / 100;
  if (p === 2) return P.START_BOWDEN;
  if (p === 3) return P.MID_BOWDEN;
  if (p === 4) return endOfBowden.value;
  if (p === 5) return P.EXTRUDER;
  if (p === 6) return P.EXTRUDER_ENTRANCE;
  if (p === 7) return P.BEFORE_TOOLHEAD;
  if (p === 8) return P.TOOLHEAD;
  if (p === 9) return sens('toolhead') === false ? P.BEFORE_TOOLHEAD : P.COOLING_TUBE;
  if (p === 10) return P.TIP;
  return P.UNKNOWN;
});

const multiGear = computed(() => {
  const mm = S('mmu_machine') || {};
  const u = mm['unit_' + (m.value.unit ?? 0)] || mm.unit_0;
  return !!u?.multi_gear;
});
// the sensors along the path; a sensor Happy Hare doesn't report is left out
const dots = computed(() => {
  const out = [
    ['mmu_pre_gate', P.PRE_GATE, t('Pre-gate'), false],
    ['mmu_gear', P.GEAR, t('Gear'), gateEndstop.value === 'mmu_gear' && pos.value === 1],
    [
      'mmu_gate',
      P.GATE,
      multiGear.value ? t('Hub (Gate)') : t('Gate'),
      gateEndstop.value === 'mmu_gate' && pos.value === 1,
    ],
    ['extruder', P.EXTRUDER, t('Extruder'), pos.value === 5],
    ['toolhead', P.TOOLHEAD, t('Toolhead'), pos.value === 8],
  ];
  // older Happy Hare called the gate sensor "gate"
  if (!has('mmu_gate') && has('gate')) out[2][0] = 'gate';
  return out
    .filter(([k]) => has(k))
    .map(([k, x, l, h]) => ({
      k,
      x,
      l,
      h,
      up: narrow.value && ['mmu_pre_gate', 'mmu_gate', 'gate', 'toolhead'].includes(k),
      s: sens(k) == null ? 'off' : sens(k) ? 'on' : 'open',
    }));
});
const enc = computed(() => m.value.encoder || null);
const encPos = computed(() => Math.round(enc.value?.encoder_pos ?? 0));
const encHomed = computed(() => gateEndstop.value === 'encoder' && pos.value === 2);

// sync feedback buffer
const sfState = computed(() => m.value.sync_feedback_state);
const hasBuffer = computed(() => !!sfState.value && sfState.value !== 'unavailable');
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
const bias = computed(() => num(m.value.sync_feedback_bias_modelled) ?? num(m.value.sync_feedback_bias_raw));
const biasCol = computed(() => {
  const a = Math.abs(bias.value ?? 0);
  return a >= 0.8 ? 'var(--dg)' : a >= 0.5 ? 'var(--wn)' : 'var(--ac)';
});
const bufActive = computed(() => hasBuffer.value && m.value.sync_feedback_enabled !== false && pos.value >= 4);
const stateLbl = computed(
  () =>
    ({ compressed: t('Compression'), tension: t('Tension'), neutral: t('Neutral') })[sfState.value] ||
    (sfState.value === 'disabled' || sfState.value === 'inactive' ? t('Off') : ''),
);
const piston = computed(() => Math.max(-1, Math.min(1, bias.value ?? 0)) * 11); // px, + = compression (towards the extruder)

// nozzle temperature of the extruder in use
const ext = computed(() => S(S('toolhead').extruder || 'extruder') || {});
const temp = computed(() => (num(ext.value.temperature) != null ? Math.round(ext.value.temperature) + '°C' : ''));

const moving = computed(() => m.value.action && m.value.action !== 'Idle');
const status = computed(() => {
  const x = m.value;
  const ps = x.print_state;
  const cap = { complete: 'Complete', error: 'Error', cancelled: 'Cancelled', started: 'Started' }[ps];
  if (cap) return t(cap);
  const mm = (num(x.filament_position) ?? 0).toFixed(1);
  if (x.action === 'Loading' || x.action === 'Unloading') return `${t(x.action)}: ${mm} mm`;
  if (moving.value) return t(x.action);
  if (ps === 'printing') {
    const n = x.num_toolchanges ?? 0;
    const total = x.slicer_tool_map?.total_toolchanges ?? 0;
    return total > 0 ? t('Printing ({n}/{total} swaps)', { n, total }) : t('Printing ({n} swaps)', { n });
  }
  return x.filament && x.filament !== 'Unloaded' ? t('Filament: {mm} mm', { mm }) : t('Filament: unloaded');
});
const fc = computed(() => props.color || 'var(--tx)');
const IN = computed(() => (props.lead ? 0 : 0.5));
const pc = (x) => x + '%';
// "Hub (Gate)" shows as "Hub" with "(Gate)" under it, so it doesn't run into the encoder
const split = (l) => {
  const i = l.search(/\s*[(（]/);
  return i > 0 ? [l.slice(0, i), l.slice(i).trim()] : [l, ''];
};
</script>

<template>
  <div ref="root" class="mp" :class="{ nr: narrow, led: lead }" :style="{ paddingLeft: lead + 'px' }">
    <div class="st mono" :class="{ mv: moving }">{{ status }}</div>
    <div class="trk" :data-mid="narrow ? 31 : 27">
      <i class="tube" :style="{ left: pc(IN), width: pc(P.NOZZLE_START - IN) }"></i>
      <i class="noz" :style="{ left: pc(P.NOZZLE_START) }"></i>
      <i
        class="fil"
        :class="{ mv: moving }"
        :style="{ left: pc(IN), width: pc(Math.min(fill, P.NOZZLE_START) - IN), background: fc }"
      ></i>
      <i v-if="fill >= P.TIP" class="nozf" :style="{ left: pc(P.NOZZLE_START), borderLeftColor: fc }"></i>
      <span class="bl mu">{{ t('bowden') }}</span>

      <span
        v-for="d in dots"
        :key="d.k"
        class="stn"
        :style="{ left: pc(d.x) }"
        :title="d.l + ': ' + (d.s === 'on' ? t('filament') : d.s === 'open' ? t('empty') : t('Off'))"
      >
        <b v-if="d.h" class="h" :class="{ dn: d.up }">H</b>
        <i class="dot" :class="d.s"></i>
        <span class="lb" :class="{ off: d.s === 'off', up: d.up }"
          >{{ split(d.l)[0] }}<small v-if="split(d.l)[1]">{{ split(d.l)[1] }}</small></span
        >
      </span>
      <span v-if="enc" class="stn" :style="{ left: pc(P.ENCODER) }" :title="t('Encoder') + ': ' + encPos + ' mm'">
        <b v-if="encHomed" class="h">H</b>
        <i class="dot enc" :class="{ off: enc.enabled === false }"></i>
        <span class="lb" :class="{ off: enc.enabled === false }"
          >{{ t('Encoder') }} <small class="mono">{{ encPos < 10000 ? encPos + ' mm' : encPos }}</small></span
        >
      </span>

      <span
        v-if="hasBuffer"
        class="buf"
        :style="{ left: pc(P.BUFFER) }"
        :data-tip="t('Filament buffer between the MMU and the extruder')"
      >
        <span class="bv mono" :style="{ color: biasCol }"
          >{{ bias == null ? '—' : (bias > 0 ? '+' : '') + bias.toFixed(2) }}
          <small v-if="bufActive && stateLbl">{{ stateLbl }}</small></span
        >
        <i class="box"><i class="pst" :style="{ transform: `translateX(${piston}px)`, background: biasCol }"></i></i>
        <span class="ends mu"><span>T</span><span>C</span></span>
      </span>

      <span class="tmp mono" :class="{ cold: ext.can_extrude === false }" :style="{ left: pc(P.TIP) }">{{ temp }}</span>
    </div>
  </div>
</template>

<style scoped>
.mp {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.st {
  font-size: 12px;
  color: var(--mu);
  text-align: center;
}
.st.mv {
  color: var(--wn);
}
.trk {
  position: relative;
  height: 76px;
}
.trk > i,
.trk > span {
  position: absolute;
  display: block;
}
/* the tube runs through the middle; sensors sit on it, their names under it */
.tube {
  top: 22px;
  height: 10px;
  border-radius: 5px;
  background: var(--s3);
  box-shadow: inset 0 0 0 1px var(--bd);
}
.fil {
  top: 24px;
  height: 6px;
  border-radius: 3px;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35); /* a dark filament still shows on the dark tube */
  transition: width 0.5s ease-in;
}
.fil.mv {
  animation: pulse 1.2s ease-in-out infinite;
}
@keyframes pulse {
  50% {
    opacity: 0.55;
  }
}
.led .tube,
.led .fil {
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}
.noz,
.nozf {
  top: 17px;
  width: 0;
  height: 0;
  border-top: 10px solid transparent;
  border-bottom: 10px solid transparent;
  border-left: 16px solid var(--s3);
}
.nozf {
  top: 22px;
  border-top-width: 5px;
  border-bottom-width: 5px;
  border-left-width: 10px;
}
.bl {
  left: 45%;
  top: 38px;
  font-size: 10px;
  transform: translateX(-50%);
}
.stn {
  top: 0;
  width: 0;
}
.dot {
  position: absolute;
  top: 19px;
  left: -8px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.5px solid var(--mu);
  background: var(--s1);
  display: block;
}
.dot.on {
  background: var(--ok);
  border-color: var(--ok);
}
.dot.off {
  border-color: var(--mu2);
  opacity: 0.5;
}
.dot.enc {
  border-color: var(--ac);
}
.dot.enc::after {
  content: '';
  position: absolute;
  left: 3px;
  top: 4px;
  width: 5px;
  height: 5px;
  border-right: 1.5px solid var(--ac);
  border-top: 1.5px solid var(--ac);
  transform: rotate(45deg);
}
.dot.enc.off,
.dot.enc.off::after {
  border-color: var(--mu2);
}
.h {
  position: absolute;
  top: 1px;
  left: 0;
  transform: translateX(-50%);
  font-size: 11px;
}
.lb {
  position: absolute;
  top: 40px;
  left: 0;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 11px;
  color: var(--tx);
  text-align: center;
  line-height: 1.15;
}
.lb small {
  display: block;
  font-size: 10px;
  color: var(--mu);
}
.lb.off {
  color: var(--mu2);
}
/* the buffer: a box on the tube, its piston moves right on compression and left on tension */
.buf {
  top: 0;
  width: 0;
}
.buf .box {
  position: absolute;
  top: 15px;
  left: -21px;
  width: 42px;
  height: 24px;
  border-radius: 5px;
  border: 1.5px solid var(--mu);
  background: color-mix(in srgb, var(--s1) 55%, transparent);
  display: block;
}
.pst {
  position: absolute;
  left: 18px;
  top: 2px;
  width: 4px;
  height: 17px;
  border-radius: 2px;
  display: block;
  transition: transform 0.25s ease;
}
.bv {
  position: absolute;
  top: -2px;
  left: 0;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: 11px;
  font-weight: 600;
}
.bv small {
  font-weight: 400;
  color: var(--mu);
}
.ends {
  position: absolute;
  top: 42px;
  left: -21px;
  width: 42px;
  display: flex;
  justify-content: space-between;
  font-size: 9px;
}
.tmp {
  top: 44px;
  transform: translateX(-100%);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.tmp.cold {
  color: var(--mu);
}
/* a phone: no room left beside the buffer's value */
@container (max-width: 380px) {
  .bl {
    display: none;
  }
}
/* narrow cards: every other name above the tube, so nothing is left out */
.nr .trk {
  height: 72px;
}
.nr .tube {
  top: 26px;
}
.nr .fil {
  top: 28px;
}
.nr .noz {
  top: 21px;
}
.nr .nozf {
  top: 26px;
}
.nr .dot {
  top: 23px;
  width: 14px;
  height: 14px;
  left: -7px;
}
.nr .dot.enc::after {
  left: 2px;
  top: 3.5px;
}
.nr .lb {
  top: 42px;
  font-size: 10px;
}
.nr .lb.up {
  top: 1px;
}
.nr .h {
  top: 8px;
}
.nr .h.dn {
  top: 41px;
}
.nr .bl {
  left: 41%;
  top: 2px;
}
.nr .buf .box {
  top: 20px;
}
.nr .bv {
  top: 1px;
  font-size: 10px;
}
.nr .ends {
  top: 46px;
}
.nr .tmp {
  top: 42px;
  font-size: 10px;
}
</style>
