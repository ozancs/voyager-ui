<script setup>
// IDEX filament (a printer with two X carriages): the mode, both toolheads on their rail with the filament that goes
// into them, and per toolhead its spool, what is left of it, and load / unload. The filament part comes from the
// AFC_lane objects T0 and T1 when the printer has them. Its options (the gear in Customize, cardOpts.idex, idex.js)
// pick the parts. What moves the printer needs a second click and is locked while it prints.
import { computed, ref, watch, onBeforeUnmount } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import Icon from './Icon.vue';
import Toggle from './Toggle.vue';
import VaocView from './VaocView.vue';
import { state, S, gcode, isPrinting, mmuLocked } from '../store';
import { idexParts, idexShows, idexMode, spoolPct } from '../idex';
import { createIdexTracker } from '../idexTrack';
import { createIdexPrint, idexColumns, IDEX_CELL } from '../idexPrint';
import { t } from '../i18n';

const TOOLS = [0, 1];
// RatOS's own names of its modes, as in its macros: not translated
const MODES = [
  ['single', 'Single'],
  ['copy', 'Copy'],
  ['mirror', 'Mirror'],
];
const there = computed(() =>
  idexParts(state.objects, new Set(Object.keys(state.commands || {}).map((c) => c.toUpperCase()))),
);
const o = computed(() => state.settings.cardOpts?.idex);
const show = (key, need = key) => idexShows(o.value, key) && (!need || there.value[need]);

// ---- the printer
const num = (v, d) => (Number.isFinite(+v) && v !== null && v !== '' ? +v : d);
const now = computed(() => idexMode(S('dual_carriage')));
const both = computed(() => now.value.mode !== 'single');
const homed = computed(() => /x/.test(S('toolhead').homed_axes || ''));
const homedAll = computed(() => ['x', 'y', 'z'].every((a) => (S('toolhead').homed_axes || '').includes(a)));
const cfg = (s) => S('configfile').settings?.[s] || {};
const bed = computed(() => num(S('gcode_macro RatOS').printable_x_max, num(cfg('stepper_x').position_max, 300)));
const bedY = computed(() => num(S('gcode_macro RatOS').printable_y_max, num(cfg('stepper_y').position_max, bed.value)));
const park = computed(() => [
  num(S('gcode_macro T0').parking_position, num(cfg('stepper_x').position_min, -60)),
  num(S('gcode_macro T1').parking_position, num(cfg('dual_carriage').position_max, bed.value + 60)),
]);
// the least distance between both toolheads: what the config sets, or what Klipper works out from the rails' ends
const gap = computed(() => {
  const a = cfg('stepper_x'),
    b = cfg('dual_carriage');
  const d = num(
    b.safe_distance,
    Math.min(Math.abs(a.position_min - b.position_min), Math.abs(a.position_max - b.position_max)),
  );
  return Number.isFinite(d) ? Math.max(20, Math.min(80, d)) : 50;
});
// where both are, followed from Klipper's reports (idexTrack.js)
const track = createIdexTracker();
const at = ref([...park.value]);
// and what they have printed (idexPrint.js)
const followPrint = createIdexPrint();
const print = ref({ parts: [], cells: [], trail: [], z: 0 });
const atY = ref(null);
watch(
  [() => S('motion_report'), () => S('toolhead'), () => S('dual_carriage'), park],
  () => {
    const m = S('motion_report'),
      th = S('toolhead');
    const printing = isPrinting.value && S('print_stats').print_duration > 0;
    const x = track({
      ...now.value,
      x: m.live_position?.[0],
      v: m.live_velocity,
      accel: Math.max(num(th.max_accel, 0), num(cfg('printer').max_accel, 5000)),
      est: th.estimated_print_time,
      queued: th.print_time,
      homed: homed.value,
      printing,
      park: park.value,
      bed: bed.value,
      gap: gap.value,
    });
    if (x[0] !== at.value[0] || x[1] !== at.value[1]) at.value = x;
    const [lx, ly, lz] = m.live_position || [];
    if (Number.isFinite(ly)) atY.value = ly;
    if (!printing && !print.value.z && !print.value.parts.length) {
      followPrint({ on: false, mode: now.value.mode });
      return;
    }
    print.value = followPrint({
      file: S('print_stats').filename,
      on: printing,
      mode: now.value.mode,
      phase: S('idex_first_layers').phase || 'idle',
      tool: both.value || Math.abs(x[0] - lx) <= Math.abs(x[1] - lx) ? 0 : 1,
      laying: m.live_extruder_velocity > 0.01,
      x: lx,
      y: ly,
      z: lz,
      tx: th.position?.[0],
      gx: S('gcode_move').gcode_position?.[0],
      objects: S('exclude_object').objects,
      bed: bed.value,
      shift: state.objects.includes('gcode_macro RatOS') ? -bed.value / 4 : 0,
    });
  },
  { immediate: true, deep: true },
);
// a change of mode takes the printer some seconds: the drawing goes there more slowly too
const slow = ref(false);
let slowTimer = 0;
watch(
  () => now.value.mode,
  () => {
    clearTimeout(slowTimer);
    slow.value = true;
    slowTimer = setTimeout(() => (slow.value = false), 1000);
  },
  { flush: 'sync' },
);
onBeforeUnmount(() => clearTimeout(slowTimer));
const heads = computed(() => [0, 1].map((i) => ({ x: at.value[i], on: both.value || i === now.value.active })));
const temps = computed(() => ['extruder', 'extruder1'].map((e) => S(e)));

// ---- the filament
const lanes = computed(() =>
  TOOLS.map((i) => {
    const l = S('AFC_lane T' + i);
    const hex = String(l.color || '').replace(/^#/, '');
    const left = l.spool_id || l.weight > 0 ? num(l.weight, null) : null;
    return {
      id: 'T' + i,
      loaded: !!l.load,
      name: l.filament_name || l.material || (l.spool_id ? '#' + l.spool_id : ''),
      color: /^[0-9a-f]{6}/i.test(hex) ? '#' + hex.slice(0, 6) : 'var(--mu2)',
      left,
      pct: spoolPct(left, num(l.initial_weight, 0)),
    };
  }),
);
const grams = (g) => (g >= 1000 ? +(g / 1000).toFixed(2) + ' kg' : Math.round(g) + ' g');
const moving = computed(() => there.value.lanes && !!S('AFC').current_state && S('AFC').current_state !== 'Idle');
const canPick = computed(() => !!state.spoolman.server);
const pick = (id) => (state.spoolPick = id); // SpoolPicker.vue, for this toolhead

// ---- the drawing: X on the rail, in the units of its viewBox
const W = 406;
const span = computed(() => {
  const lo = Math.min(park.value[0], 0),
    hi = Math.max(park.value[1], bed.value);
  return { lo, k: (W - 80) / Math.max(1, hi - lo) };
});
const px = (x) => Math.max(26, Math.min(W - 26, 40 + (x - span.value.lo) * span.value.k));
const drawn = computed(() =>
  TOOLS.map((i) => {
    const x = px(heads.value[i].x),
      s = i ? W - 60 : 60;
    return { x, on: heads.value[i].on, d: `M${s} 0 C${s} 44 ${x} 30 ${x} 78` };
  }),
);
const top = computed(() => idexShows(o.value, 'top'));
// kept with the card's options (the gear in Customize has the same switch)
function flip() {
  const all = state.settings.cardOpts || (state.settings.cardOpts = {});
  if (!all.idex) all.idex = {};
  all.idex.top = !top.value;
}
const color = (i) => (there.value.lanes ? lanes.value[i].color : 'var(--mu2)');
// from the front: the nozzles stay at one height and the bed goes down as the print grows. Heights are true to the
// bed's width until the print would get too high for the card, and never too thin to be seen.
const TIP = 124,
  HIGH = 46;
const high = (z) => {
  const full = Math.max(num(state.currentMeta?.object_height, 0), print.value.z, 1);
  return z > 0 ? Math.max(4, (z / full) * Math.min(HIGH, full * span.value.k)) : 0;
};
const bedTop = computed(() => TIP + (print.value.z ? high(print.value.z) : 28));
const blocks = computed(() =>
  [...print.value.parts.filter((p) => p.h > 0), ...idexColumns(print.value.cells)].map((p) => ({
    tool: p.tool,
    x: px(p.x0),
    w: Math.max(2, px(p.x1) - px(p.x0)),
    h: high(p.h),
  })),
);
// from above: in mm of the bed, its front edge at the bottom
const TOP_H = 226;
const k = computed(() =>
  Math.min((TOP_H - 16) / bedY.value, (W - 68) / Math.max(1, park.value[1] - park.value[0], bed.value)),
);
const tx = (x) => Math.max(17, Math.min(W - 17, W / 2 + (x - bed.value / 2) * k.value));
const ty = (y) => TOP_H / 2 - (Math.max(0, Math.min(bedY.value, y)) - bedY.value / 2) * k.value;
const outlines = computed(() =>
  print.value.parts.map((p) => ({
    tool: p.tool,
    done: p.h > 0,
    out: S('exclude_object').excluded_objects?.includes(p.name),
    pts: p.pts.map(([x, y]) => `${tx(x).toFixed(1)},${ty(y).toFixed(1)}`).join(' '),
  })),
);
const spots = computed(() =>
  TOOLS.map((i) => {
    const c = (IDEX_CELL * k.value).toFixed(1);
    return print.value.cells
      .filter((s) => s.tool === i)
      .map((s) => `M${tx(s.x).toFixed(1)} ${ty(s.y).toFixed(1)}h${c}v-${c}h-${c}z`)
      .join('');
  }),
);
const trail = computed(() =>
  print.value.trail.map(({ id, a, b }) => ({
    id,
    d: `M${tx(a[0]).toFixed(1)} ${ty(a[1]).toFixed(1)}L${tx(b[0]).toFixed(1)} ${ty(b[1]).toFixed(1)}`,
  })),
);
const scene = computed(() =>
  both.value
    ? t('{mode} mode, both toolheads in use', { mode: MODES.find(([k]) => k === now.value.mode)[1] })
    : t('T{a} in use, T{b} parked', { a: now.value.active, b: 1 - now.value.active }),
);

// ---- commands: a second click within four seconds sends what moves something
const armed = ref('');
let timer = 0;
onBeforeUnmount(() => clearTimeout(timer));
function send(cmd) {
  gcode(cmd).catch(() => {});
}
function twice(cmd) {
  clearTimeout(timer);
  if (armed.value === cmd) {
    armed.value = '';
    return send(cmd);
  }
  armed.value = cmd;
  timer = setTimeout(() => (armed.value = ''), 4000);
}
const modeCmd = (k) => 'IDEX_' + k.toUpperCase();
const laneCmd = (l) => (l.loaded ? 'TOOL_UNLOAD LANE=' : 'CHANGE_TOOL LANE=') + l.id;
const moveTip = computed(() =>
  isPrinting.value ? t('Not while printing') : homedAll.value ? null : t('Home the printer first'),
);
const vaocBusy = computed(() => !!S('vaoc_auto').busy);

// while the automatic VAOC measures (at the start of a print), its camera takes the drawing's place; its result
// stays a moment, longer when it failed
const camOn = ref(false);
let camTimer = 0;
watch(
  vaocBusy,
  (on, was) => {
    clearTimeout(camTimer);
    if (on) camOn.value = true;
    else if (was) camTimer = setTimeout(() => (camOn.value = false), S('vaoc_auto').view?.failed ? 10000 : 4000);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(camTimer));
const showCam = computed(() => camOn.value && show('cam'));

// ---- the switches: RatOS keeps join and swap for the next print and refuses both in copy and mirror mode
const switches = computed(() =>
  [
    {
      key: 'join',
      label: t('Join spools'),
      tip: t('When one spool runs out, the other toolhead goes on with the print'),
      on: !!S('gcode_macro _IDEX_JOIN_SPOOLS').enabled,
      cmd: (v) => 'JOIN_SPOOLS SPOOLS=' + (v ? '0,1' : ''),
      single: true,
    },
    {
      key: 'swap',
      label: t('Swap toolheads'),
      tip: t("T0's part of the next print runs on T1, and T1's on T0"),
      on: !!S('gcode_macro _IDEX_REMAP_TOOLHEADS').enabled,
      cmd: (v) => 'REMAP_TOOLHEADS TOOLHEADS=' + (v ? '0,1' : ''),
      single: true,
    },
    {
      key: 'first',
      label: t('Separate first layers'),
      tip: t('In copy and mirror mode each toolhead prints its first layers alone'),
      on: !!S('idex_first_layers').enabled,
      cmd: (v) => 'IDEX_FIRST_LAYERS ENABLE=' + (v ? 1 : 0),
    },
  ]
    .filter((s) => show(s.key))
    .map((s) => {
      const why = isPrinting.value
        ? t('Not while printing')
        : s.single && both.value
          ? t('Not in copy or mirror mode')
          : '';
      return { ...s, off: !!why, tip: why || s.tip };
    }),
);
const offset = computed(() => {
  const v = S('save_variables').variables || {};
  if (!Number.isFinite(v.idex_xoffset) || !Number.isFinite(v.idex_yoffset)) return '';
  const z = Number.isFinite(v.idex_zoffset) ? ` Z ${v.idex_zoffset.toFixed(3)}` : '';
  return `X ${v.idex_xoffset.toFixed(3)} Y ${v.idex_yoffset.toFixed(3)}${z}`;
});
const perTool = computed(() => show('name', 'lanes') || show('weight', 'lanes') || show('temp', '') || show('load'));
</script>

<template>
  <section class="card idex">
    <div class="card-h">
      <CardTitle :text="t('Filament')" />
      <div v-if="show('mode', 'modes')" class="seg modes" role="group" :aria-label="t('Mode')" :data-tip="moveTip">
        <button
          v-for="[k, name] in MODES"
          :key="k"
          :class="{ on: now.mode === k, arm: armed === modeCmd(k) }"
          :aria-pressed="now.mode === k"
          :disabled="!!moveTip"
          @click="now.mode !== k && twice(modeCmd(k))"
        >
          {{ armed === modeCmd(k) ? t('Again') : name }}
        </button>
      </div>
      <CardCollapse />
    </div>

    <VaocView v-if="showCam" class="rail cam" />
    <div v-else-if="show('draw', '')" class="rail" :class="{ slow }">
      <svg v-if="top" :viewBox="`0 0 ${W} ${TOP_H}`" role="img" :aria-label="scene">
        <rect :x="tx(0) - 3" :y="ty(bedY) - 3" :width="bed * k + 6" :height="bedY * k + 6" rx="5" class="plate" />
        <path
          v-for="i in 5"
          :key="'g' + i"
          class="grid"
          :d="`M${tx((bed * i) / 6)} ${ty(0)}V${ty(bedY)}M${tx(0)} ${ty((bedY * i) / 6)}H${tx(bed)}`"
        />
        <path v-for="i in TOOLS" :key="'c' + i" :d="spots[i]" :style="{ fill: color(i) }" fill-opacity="0.6" />
        <polygon
          v-for="(p, i) in outlines"
          :key="'p' + i"
          :points="p.pts"
          class="part"
          :class="{ done: p.done, out: p.out }"
          :style="{ fill: color(p.tool), stroke: p.done ? color(p.tool) : 'var(--mu2)' }"
        />
        <path v-for="l in trail" :key="'l' + l.id" :d="l.d" class="trail" pathLength="1" />
        <g class="mv" :style="{ transform: `translate(0px, ${ty(atY ?? bedY / 2)}px)` }">
          <rect x="8" y="-3" :width="W - 16" height="6" rx="3" class="metal" />
          <g
            v-for="i in TOOLS"
            :key="'h' + i"
            class="mv head"
            :class="{ on: drawn[i].on, dim: !homed }"
            :style="{ transform: `translate(${tx(heads[i].x)}px, 0px)` }"
          >
            <path d="M-13 -13h26v26h-26z" />
            <rect
              v-if="there.lanes && lanes[i].loaded"
              x="-9"
              y="6"
              width="18"
              height="3.5"
              rx="1.7"
              :style="{ fill: lanes[i].color }"
            />
            <text y="2" class="sm">T{{ i }}</text>
          </g>
        </g>
      </svg>
      <svg v-else viewBox="0 0 406 186" role="img" :aria-label="scene">
        <template v-if="there.lanes">
          <template v-for="i in TOOLS" :key="'f' + i">
            <template v-if="lanes[i].loaded">
              <path :d="drawn[i].d" class="fl edge" :style="{ d: `path('${drawn[i].d}')` }" />
              <path :d="drawn[i].d" class="fl" :style="{ d: `path('${drawn[i].d}')`, stroke: lanes[i].color }" />
            </template>
          </template>
        </template>
        <rect x="14" y="84" width="378" height="8" rx="4" class="metal" />
        <g class="mv bed" :style="{ transform: `translate(0px, ${bedTop}px)` }">
          <rect
            v-for="(p, i) in blocks"
            :key="'p' + i"
            :x="p.x"
            :y="-p.h"
            :width="p.w"
            :height="p.h"
            class="block"
            :style="{ fill: color(p.tool) }"
          />
          <rect :x="px(0)" y="0" :width="px(bed) - px(0)" height="6" rx="3" class="metal" />
        </g>
        <g
          v-for="i in TOOLS"
          :key="'h' + i"
          class="mv head"
          :class="{ on: drawn[i].on, dim: !homed }"
          :style="{ transform: `translate(${drawn[i].x}px, 100px)` }"
        >
          <path d="M-23 -22h46v36h-15l-5 10h-6l-5 -10h-15z" />
          <text y="3">T{{ i }}</text>
        </g>
      </svg>
      <button
        class="btn ibtn sm vflip"
        :aria-label="t(top ? 'View from the front' : 'View from above')"
        :data-tip="t(top ? 'View from the front' : 'View from above')"
        @click="flip"
      >
        <Icon :name="top ? 'spool' : 'bed'" :size="15" />
      </button>
    </div>

    <div v-if="perTool" class="tools">
      <div v-for="i in TOOLS" :key="i" class="tool">
        <div v-if="show('name', 'lanes') || show('weight', 'lanes')" class="top">
          <component
            :is="canPick ? 'button' : 'span'"
            v-if="show('name', 'lanes')"
            class="nm"
            :class="{ mu: !lanes[i].name }"
            :data-tip="canPick ? t('Choose spool') : null"
            @click="canPick && pick(lanes[i].id)"
            >{{ lanes[i].name || t('No spool') }}</component
          >
          <span v-if="show('weight', 'lanes') && lanes[i].left != null" class="mono wt">{{
            grams(lanes[i].left)
          }}</span>
        </div>
        <div v-if="show('weight', 'lanes')" class="lv" :class="{ none: lanes[i].pct == null }">
          <i v-if="lanes[i].pct != null" :style="{ width: lanes[i].pct + '%', background: lanes[i].color }"></i>
        </div>
        <span v-if="show('temp', '')" class="mono tp"
          >T{{ i }} {{ num(temps[i].temperature, 0).toFixed(0) }}°<template v-if="temps[i].target > 0">
            / {{ temps[i].target.toFixed(0) }}°</template
          ></span
        >
        <button
          v-if="show('load')"
          class="btn"
          :class="{ arm: armed === laneCmd(lanes[i]) }"
          :disabled="mmuLocked || moving"
          :data-tip="mmuLocked ? t('Pause the print first') : null"
          @click="twice(laneCmd(lanes[i]))"
        >
          <Icon :name="lanes[i].loaded ? 'unload' : 'load'" :size="14" />{{
            armed === laneCmd(lanes[i]) ? t('Again') : t(lanes[i].loaded ? 'Unload' : 'Load') + ' ' + lanes[i].id
          }}
        </button>
      </div>
    </div>

    <div v-if="switches.length" class="sws">
      <div v-for="s in switches" :key="s.key" class="sw" :class="{ off: s.off }" :data-tip="s.tip">
        <span>{{ s.label }}</span>
        <Toggle :model-value="s.on" :label="s.label" :disabled="s.off" @update:model-value="send(s.cmd($event))" />
      </div>
    </div>

    <div v-if="show('park') || show('vaoc') || (show('offset') && offset)" class="more">
      <button
        v-if="show('park')"
        class="btn"
        :class="{ arm: armed === 'IDEX_PARK' }"
        :disabled="!!moveTip || both"
        :data-tip="moveTip || (both ? t('Not in copy or mirror mode') : null)"
        @click="twice('IDEX_PARK')"
      >
        {{ armed === 'IDEX_PARK' ? t('Again') : t('Park') }}
      </button>
      <button
        v-if="show('vaoc')"
        class="btn"
        :class="{ arm: armed === 'VAOC_AUTO' }"
        :disabled="isPrinting || vaocBusy"
        @click="twice('VAOC_AUTO')"
      >
        {{ vaocBusy ? t('Running…') : armed === 'VAOC_AUTO' ? t('Again') : t('Run VAOC') }}
      </button>
      <span v-if="show('offset') && offset" class="mono ofs">{{ t('T1 offset') }} {{ offset }}</span>
    </div>
  </section>
</template>

<style scoped>
.idex {
  gap: 12px;
}
.modes {
  background: var(--bg);
}
.modes button:disabled {
  cursor: default;
}
.modes button:disabled:not(.on) {
  color: var(--mu2);
}
.arm {
  background: color-mix(in srgb, var(--ac) 26%, var(--s2)) !important;
  color: color-mix(in srgb, var(--ac) 45%, var(--tx)) !important;
}
.rail {
  display: block;
  width: 100%;
  flex: 1 1 150px;
  min-height: 110px;
  max-height: 260px;
  background: var(--bg);
  border-radius: var(--r);
}
div.rail {
  position: relative;
}
div.rail svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.vflip {
  position: absolute;
  left: 6px;
  bottom: 6px;
}
.rail.cam {
  min-height: 150px;
}
.metal {
  fill: color-mix(in srgb, var(--mu2) 45%, var(--s2));
}
/* Klipper reports the position four times a second: the toolheads glide from one to the next */
.mv {
  transition: transform 0.26s linear;
}
.fl {
  fill: none;
  stroke-width: 4;
  stroke-linecap: round;
  transition: d 0.26s linear;
}
/* the bed goes down by a layer at a time */
.bed {
  transition-duration: 0.6s;
}
.block {
  stroke: color-mix(in srgb, var(--mu2) 55%, transparent);
  stroke-width: 0.75;
}
.plate {
  fill: var(--s1);
  stroke: color-mix(in srgb, var(--mu2) 45%, var(--s2));
  stroke-width: 1.5;
}
.grid {
  stroke: var(--bd);
  stroke-width: 1;
}
.part {
  fill-opacity: 0;
  stroke-width: 1.5;
  stroke-linejoin: round;
}
.part.done {
  fill-opacity: 0.45;
}
.part.out {
  fill-opacity: 0.12;
  stroke-dasharray: 4 3;
}
/* a new stretch of the path is drawn while the toolhead goes along it */
.trail {
  fill: none;
  stroke: var(--ac);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 1;
  animation: lay 0.26s linear;
}
@keyframes lay {
  from {
    stroke-dashoffset: 1;
  }
}
/* until the toolheads are where the new mode has them */
.slow .mv,
.slow .fl {
  transition-duration: 0.9s;
  transition-timing-function: ease-in-out;
}
/* a rim, so a filament of the background's colour is still seen */
.fl.edge {
  stroke: color-mix(in srgb, var(--mu2) 55%, transparent);
  stroke-width: 5.5;
}
.head path {
  fill: var(--s3);
  stroke: var(--mu2);
  stroke-width: 2;
}
.head .sm {
  font-size: 12px;
}
.head.on path {
  stroke: var(--ac);
}
.head.dim {
  opacity: 0.5;
}
.head text {
  fill: var(--tx);
  font: 700 15px var(--fd);
  text-anchor: middle;
}
.tools {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}
.tool {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 20px;
}
.nm {
  min-width: 0;
  padding: 0;
  background: none;
  border: 0;
  color: var(--tx);
  font: 600 13.5px var(--fd);
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
button.nm:hover {
  color: var(--ac);
}
.nm.mu,
.tp,
.wt,
.ofs {
  color: var(--mu);
}
.wt,
.tp,
.ofs {
  font-size: 12.5px;
}
.wt {
  flex: none;
  margin-left: auto;
}
.lv {
  height: 6px;
  border-radius: 3px;
  background: var(--bg);
  overflow: hidden;
  box-shadow: inset 0 0 0 1px var(--bd);
}
.lv i {
  display: block;
  height: 100%;
  border-radius: 3px;
}
.sws {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 8px 16px;
}
.sw {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  min-width: 0;
}
.sw.off > * {
  opacity: 0.5;
}
.more {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}
@media (prefers-reduced-motion: reduce) {
  .mv,
  .fl {
    transition: none;
  }
  .trail {
    animation: none;
  }
}
</style>
