<script setup>
// Print Status card: thumbnail, state, layer, Z, live speed and flow, filament, times and the finish time
// estimate (click it to see how it was worked out), pause / cancel / exclude, or reprint when idle.
// Its options (the gear in Customize, cardOpts.print, printCardParts.js) pick its parts: the thumbnail, the state,
// file and progress, and which numbers in which order. Fill the card: the macro message (M117) on a line of its own
// on top (kept when there is none, so nothing moves), the numbers sized by the card's height in even rows, the
// thumbnail square and as tall as the card. Without the options it is the card it always was.
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import Modal from './Modal.vue';
import PauseAtLayer from './PauseAtLayer.vue';
import ImageZoom from './ImageZoom.vue';
import Marquee from './Marquee.vue';
import {
  state,
  S,
  printState as livePrintState,
  progress as liveProgress,
  printTimes as livePrintTimes,
  layerInfo as liveLayerInfo,
  fmtTime,
  gcode,
  toast,
  cancelPrint,
  pauseResume,
  fmtClock,
  activeExtruder,
} from '../store';
import { layerTimes, fmtLayerTime } from '../layerTimes';
import { api } from '../api/moonraker';
import { go } from '../router';
import { t } from '../i18n';
import { startPrint } from '../preprint';
import { PRINT_DEFAULT, printOrder } from '../printCardParts';
import { printPreview as pv, PREVIEW as P } from '../printPreview';
// what the card shows: the printer's, or the example print while the printing layout is edited (printPreview.js)
const printState = computed(() => (pv.value ? P.state : livePrintState.value));
const progress = computed(() => (pv.value ? P.progress : liveProgress.value));
const printTimes = computed(() =>
  pv.value ? { left: P.left, eta: Date.now() + P.left * 1000, why: {} } : livePrintTimes.value,
);
const layerInfo = computed(() => (pv.value ? { labels: P.layer } : liveLayerInfo.value));
// two roots (the card and its cancel dialog): the dashboard's class and height go to the card
defineOptions({ inheritAttrs: false });
const emit = () => {
  state.showExclude = true;
};
const ask = ref(false);
// what the card shows (cardOpts.print, set in its options on the dashboard)
const o = computed(() => ({ ...PRINT_DEFAULT, ...(state.settings.cardOpts?.print || {}) }));
const has = (k) => o.value.stats.includes(k);
// the numbers' order, as arranged in the card's options (printCardParts.js)
const ord = computed(() => printOrder(o.value));
const pos = (k) => ord.value.indexOf(k);
// anything between the macro message and the buttons
const mid = computed(() => o.value.stats.length > 0 || o.value.head);
// Fill the card sizes everything by the card's height: only in the dashboard's grid, where a card has a height of
// its own. In the phone's column a card is as tall as its content, so there it is the standard card.
const root = ref(null);
const inGrid = ref(true);
onMounted(() => (inGrid.value = !root.value?.closest('.mcell')));
const fill = computed(() => !!o.value.fill && inGrid.value);
// filling the card, the state, file and progress are the macro message's line
const band = computed(() => fill.value && o.value.head);
const zoom = ref(false); // the thumbnail shown large
const ps = computed(() =>
  pv.value
    ? {
        filename: P.filename,
        print_duration: P.printDuration,
        total_duration: P.totalDuration,
        filament_used: P.filamentUsed,
      }
    : S('print_stats'),
);
const active = computed(() => ['printing', 'paused'].includes(printState.value));
const color = computed(
  () =>
    ({ printing: 'var(--ac)', paused: 'var(--wn)', error: 'var(--dg)', complete: 'var(--bl)', cancelled: 'var(--mu)' })[
      printState.value
    ] || 'var(--mu)',
);
// what the macros say with M117 (heat soak, filament change...), until an empty M117 clears it
const msg = computed(() => (pv.value ? P.message : (S('display_status').message || '').trim()));
const thumb = computed(() => {
  if (pv.value) return null; // the example has no picture: the cube stands in
  const m = state.currentMeta;
  if (!m?.thumbnails?.length) return null;
  const t = [...m.thumbnails].sort((a, b) => b.width - a.width)[0];
  const dir = (ps.value.filename || '').split('/').slice(0, -1).join('/');
  return api.fileUrl('gcodes', (dir ? dir + '/' : '') + t.relative_path);
});
const eo = computed(() =>
  pv.value ? { objects: Array(P.objects).fill({}), excluded_objects: [] } : S('exclude_object'),
);
const remaining = computed(() => (eo.value.objects?.length || 0) - (eo.value.excluded_objects?.length || 0));
const z = computed(() => (pv.value ? P.z : (S('gcode_move').gcode_position?.[2] ?? 0)).toFixed(2));
// the model's height from the slicer, after the current Z (when the card fills its space)
const zTotal = computed(() => {
  if (!fill.value) return null;
  const h = pv.value ? P.objectHeight : state.currentMeta?.object_height;
  return h > 0 ? h.toFixed(2) : null;
});
// this layer's time and the average so far (layerTimes.js)
const lTime = computed(() => (pv.value ? { cur: P.layerTime, avg: P.layerAvg } : layerTimes.value));
// the tool in use: Happy Hare's tool and gate (with the gate's colour), AFC's lane, klipper-toolchanger's tool, or
// the extruder when there are several; none on a single extruder
// a gate's colour as Happy Hare gives it: [r, g, b] from 0 to 1, rrggbb(aa) or a colour name (as MmuCard.vue)
const rgb = (c) => {
  if (!c) return null;
  if (Array.isArray(c))
    return `rgb(${c
      .slice(0, 3)
      .map((x) => Math.round(x * 255))
      .join(',')})`;
  const h = String(c).replace(/^#/, '');
  return /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h) ? '#' + h.slice(0, 6) : c;
};
const tool = computed(() => {
  if (pv.value) return P.tool;
  if (state.objects.includes('mmu')) {
    const m = S('mmu');
    const tn = m.tool === -2 ? t('Bypass') : m.tool >= 0 ? 'T' + m.tool : '--';
    const g = m.gate;
    return {
      name: tn,
      sub: g >= 0 ? t('Gate') + ' ' + g : '',
      color: g >= 0 ? rgb(m.gate_color_rgb?.[g]) || rgb(m.gate_color?.[g]) : null,
      mat: g >= 0 ? m.gate_material?.[g] || '' : '',
    };
  }
  if (state.objects.includes('AFC')) {
    const l = S('AFC').current_load;
    return { name: l || '--', sub: '', color: null, mat: '' };
  }
  if (state.objects.includes('toolchanger')) {
    const n = S('toolchanger').tool_number;
    return { name: n >= 0 ? 'T' + n : '--', sub: '', color: null, mat: '' };
  }
  if (state.objects.filter((o) => /^extruder\d*$/.test(o)).length > 1) {
    return { name: 'T' + (+activeExtruder.value.slice(8) || 0), sub: '', color: null, mat: '' };
  }
  return null;
});
// live speed and volumetric flow from Klipper's motion_report (flow = extruder speed x filament cross section)
const mr = computed(() => S('motion_report'));
// actual / requested: the speed the G-code asks for (its F, in mm/min, times the speed factor), as Mainsail shows
const reqSpeed = computed(() => {
  if (pv.value) return P.reqSpeed;
  const g = S('gcode_move');
  return g.speed > 0 ? Math.round((g.speed / 60) * (g.speed_factor ?? 1)) : null;
});
// the actual value large, what was asked for small after it
const speed = computed(() =>
  pv.value ? P.speed : active.value && mr.value.live_velocity != null ? Math.round(mr.value.live_velocity) : null,
);
const flow = computed(() => {
  if (pv.value) return P.flow.toFixed(1) + ' mm³/s';
  const v = mr.value.live_extruder_velocity;
  if (!active.value || v == null) return '--';
  const d = +(S('configfile').settings?.extruder?.filament_diameter || 1.75);
  return (Math.max(0, v) * Math.PI * (d / 2) ** 2).toFixed(1) + ' mm³/s';
});
const slicer = computed(() =>
  pv.value ? fmtTime(P.slicer) : state.currentMeta?.estimated_time ? fmtTime(state.currentMeta.estimated_time) : '--',
);
// used / the file's total (the slicer's figure), with how far along that is
const filTotal = computed(() => (pv.value ? P.filamentTotal : state.currentMeta?.filament_total || 0));
const filament = computed(() => ((ps.value.filament_used || 0) / 1000).toFixed(2));
const filPct = computed(() =>
  filTotal.value ? Math.min(100, Math.round(((ps.value.filament_used || 0) / filTotal.value) * 100)) + '%' : null,
);
const eta = computed(() => (printTimes.value.eta ? fmtClock(printTimes.value.eta) : '--'));
// the "why" of the finish time, shown when the ETA is clicked
const showWhy = ref(false);
const why = computed(() => {
  const w = printTimes.value.why || {};
  const out = [];
  if (w.slicerLeft != null && w.prev) out.push(t('this file took {time} last time', { time: fmtTime(w.prev) }));
  else if (w.slicerLeft != null)
    out.push(
      w.k
        ? t('Slicer {time} × {k} (learned from {n} prints)', {
            time: fmtTime((w.slicerLeft / (w.k || 1)) * (w.sf || 1)),
            k: w.k.toFixed(2),
            n: w.n,
          })
        : t('Slicer {time}', { time: fmtTime(w.slicerLeft * (w.sf || 1)) }),
    );
  const wu = w.warm;
  if (wu) {
    const time = fmtTime(wu.warm);
    if (wu.basis === 'file') out.push(t('+ warm-up {time}, as this file before', { time }));
    else if (wu.basis === 'between')
      out.push(t('+ warm-up {time}, between prints at {a}° and {b}° chamber', { time, a: wu.lo, b: wu.hi }));
    else if (wu.chamber)
      out.push(
        t('+ warm-up {time}, as prints at {c}° chamber', { time, c: wu.basis === 'below' ? wu.lo : wu.chamber }),
      );
    else out.push(t('+ warm-up {time}, as prints without chamber heating', { time }));
    if (wu.from != null) out.push(t('chamber already at {n}° at the start', { n: wu.from }));
  }
  if (w.sf && Math.abs(w.sf - 1) > 0.01) out.push(t('speed {n}%', { n: Math.round(w.sf * 100) }));
  if (w.fileLeft != null) out.push(t('measured pace {time}', { time: fmtTime(w.fileLeft) }));
  if (w.slicerLeft != null && w.fileLeft != null) out.push(t('{n}% weight on pace', { n: Math.round(w.w * 100) }));
  return out;
});
// the numbers' columns: as many as fit the width at their size, then evened out over the rows they need (11 numbers
// that fit 5 a row go 4, 4, 3 rather than 5, 5, 1)
const statsEl = ref(null);
const cols = ref(0);
function fitCols() {
  const el = statsEl.value;
  if (!fill.value) return (cols.value = 0);
  const n = el?.children.length || 0;
  if (!n) return;
  const fs = parseFloat(getComputedStyle(el.querySelector('b') || el).fontSize) || 16;
  const gap = 14,
    min = fs * 7.2;
  const fit = Math.max(1, Math.floor((el.clientWidth + gap) / (min + gap)));
  cols.value = Math.ceil(n / Math.ceil(n / fit));
}
let ro = null;
watch(
  statsEl,
  (el) => {
    ro?.disconnect();
    if (!el || typeof ResizeObserver !== 'function') return;
    ro = new ResizeObserver(fitCols);
    ro.observe(el);
  },
  { flush: 'post' },
);
watch(
  () => [o.value.stats.join(), !!tool.value, fill.value],
  () => nextTick(fitCols),
);
onBeforeUnmount(() => ro?.disconnect());
function cancel() {
  ask.value = false;
  cancelPrint();
}
async function reprint() {
  const f = ps.value.filename;
  if (f) startPrint(f, { reprint: true });
}
</script>
<template>
  <section v-bind="$attrs" ref="root" class="card pc" :class="{ pcx: fill, nothumb: !o.thumb, nomid: !mid }">
    <template v-if="o.thumb">
      <button v-if="thumb" class="th zm" :aria-label="t('Show larger')" @click="zoom = true">
        <img :src="thumb" alt="" />
      </button>
      <div v-else class="th"><Icon name="cube" :size="44" :stroke="1.6" /></div>
    </template>
    <ImageZoom v-if="zoom && thumb" :src="thumb" @close="zoom = false" />
    <!-- standard: the state and file, the macro message under them, the numbers and the progress, the buttons on
         the right. Fill the card: a grid sized by the card, with one line on top for the macro message (with the
         state, the file when there is no message, and the progress as its fill) -->
    <div class="rt">
      <div class="main">
        <div v-if="o.head && !fill" class="hd row" style="gap: 10px; min-width: 0">
          <span class="chip" :style="{ color }"><i></i>{{ t(printState) }}</span>
          <span class="fn">{{ ps.filename || t('No file loaded') }}</span>
        </div>
        <div
          v-if="fill || pv || (active && msg)"
          class="hdr"
          :class="{ prog: band }"
          :style="band ? { '--p': progress * 100 + '%', '--pst': color } : null"
        >
          <span v-if="band" class="chip" :style="{ color }"><i></i>{{ t(printState) }}</span>
          <span v-if="pv" class="chip pvchip" :data-tip="t('An example print, while the printing layout is edited')">{{
            t('Preview')
          }}</span>
          <Marquee v-if="active && msg" class="msg" :text="msg" />
          <span v-else-if="band" class="fn hfn">{{ ps.filename || t('No file loaded') }}</span>
          <b v-if="band" class="mono hpc">{{ (progress * 100).toFixed(1) }}%</b>
        </div>
        <div v-if="o.stats.length || (showWhy && active)" class="grow col mid" style="gap: 10px">
          <div
            v-if="o.stats.length"
            ref="statsEl"
            class="stats"
            :style="cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : null"
          >
            <div v-if="has('layer')" :style="{ minWidth: '9ch', order: pos('layer') }">
              <span class="lbl">{{ t('Layer') }}</span
              ><b class="mono">{{ layerInfo.labels.cur }} / {{ layerInfo.labels.total }}</b>
            </div>
            <div v-if="has('z')" :style="{ minWidth: zTotal ? '13ch' : '8.5ch', order: pos('z') }">
              <span class="lbl" :data-tip="zTotal ? t('Current / the model\'s height') : null">Z</span
              ><b class="mono"
                >{{ z }}<small v-if="zTotal" class="rq"> / {{ zTotal }} mm</small><template v-else> mm</template></b
              >
            </div>
            <div v-if="has('speed')" :style="{ minWidth: '12ch', order: pos('speed') }">
              <span class="lbl" :data-tip="t('Actual / requested by the G-code')">{{ t('Speed') }}</span
              ><b class="mono"
                >{{ speed ?? '--'
                }}<small v-if="speed != null" class="rq">{{ reqSpeed != null ? ' / ' + reqSpeed : '' }} mm/s</small></b
              >
            </div>
            <div v-if="has('flow')" :style="{ minWidth: '9.5ch', order: pos('flow') }">
              <span class="lbl">{{ t('Flow') }}</span
              ><b class="mono">{{ flow }}</b>
            </div>
            <div v-if="has('filament')" :style="{ minWidth: '13ch', order: pos('filament') }">
              <span class="lbl" :data-tip="t('Used / total of the file')">{{ t('Filament') }}</span
              ><b class="mono" :data-tip="filPct"
                >{{ filament }}<small class="rq">{{ filTotal ? ' / ' + (filTotal / 1000).toFixed(2) : '' }} m</small></b
              >
            </div>
            <div v-if="has('time')" :style="{ minWidth: '7ch', order: pos('time') }">
              <span class="lbl">{{ t('Print time') }}</span
              ><b class="mono">{{ fmtTime(ps.print_duration) }}</b>
            </div>
            <div v-if="has('total')" :style="{ minWidth: '7ch', order: pos('total') }">
              <span class="lbl" :data-tip="t('Since the print started, with heating and pauses')">{{
                t('Total time')
              }}</span
              ><b class="mono">{{ fmtTime(ps.total_duration) }}</b>
            </div>
            <div v-if="has('slicer')" :style="{ minWidth: '7ch', order: pos('slicer') }">
              <span class="lbl">{{ t('Slicer') }}</span
              ><b class="mono">{{ slicer }}</b>
            </div>
            <div v-if="has('left')" :style="{ minWidth: '7ch', order: pos('left') }">
              <span class="lbl">{{ t('Left') }}</span
              ><b class="mono">{{ active ? fmtTime(printTimes.left) : '--' }}</b>
            </div>
            <div v-if="has('layertime')" :style="{ minWidth: '11ch', order: pos('layertime') }">
              <span class="lbl" :data-tip="t('This layer / the average so far')">{{ t('Layer time') }}</span
              ><b class="mono"
                >{{ active ? fmtLayerTime(lTime.cur) : '--'
                }}<small v-if="active && lTime.avg != null" class="rq"> / ⌀ {{ fmtLayerTime(lTime.avg) }}</small></b
              >
            </div>
            <div v-if="has('tool') && tool" :style="{ minWidth: '8ch', order: pos('tool') }">
              <span class="lbl">{{ t('Tool') }}</span
              ><b class="mono tool" :data-tip="tool.mat || null"
                ><i v-if="tool.color" class="sw" :style="{ background: tool.color }"></i>{{ tool.name
                }}<small v-if="tool.sub" class="rq"> · {{ tool.sub }}</small></b
              >
            </div>
            <button
              v-if="has('eta')"
              :style="{ order: pos('eta') }"
              class="etab"
              :class="{ on: showWhy }"
              :disabled="!active"
              :data-tip="active ? why.join(' · ') : ''"
              :aria-label="t('How the finish time is estimated')"
              @click="showWhy = !showWhy"
            >
              <span class="lbl">{{ t('ETA') }} <Icon name="sparkle" :size="11" :stroke="2.4" /></span
              ><b class="mono">{{ active ? '~' + eta : '--' }}</b>
            </button>
          </div>
          <div v-if="showWhy && active" class="why">{{ why.join(' · ') }}</div>
        </div>
        <div v-if="o.head && !fill" class="pbar row" style="gap: 12px">
          <div class="bar grow state" :style="{ height: '12px', '--pst': color }">
            <div :style="{ width: progress * 100 + '%' }"></div>
          </div>
          <b class="mono" style="font-size: 16px">{{ (progress * 100).toFixed(1) }}%</b>
        </div>
      </div>
      <div class="acts" :class="{ pv }" :inert="pv || null">
        <template v-if="active">
          <div class="row">
            <button v-if="printState === 'paused'" class="btn lg acc grow" @click="pauseResume('RESUME')">
              <Icon name="play" :stroke="2.4" />{{ t('Resume') }}
            </button>
            <button v-else class="btn lg grow" @click="pauseResume('PAUSE')">
              <Icon name="pause" :stroke="2.4" />{{ t('Pause') }}
            </button>
            <button class="btn lg dg grow" @click="ask = true">
              <Icon name="sq" :stroke="2.4" />{{ t('Cancel') }}
            </button>
          </div>
          <button class="btn lg out" :disabled="!eo.objects?.length" @click="emit()">
            <Icon name="excl" :size="18" :stroke="2.4" />{{ t('Exclude Object')
            }}<span v-if="eo.objects?.length" class="mono cnt">{{ remaining }}/{{ eo.objects.length }}</span>
          </button>
          <PauseAtLayer />
        </template>
        <template v-else>
          <button class="btn lg acc" @click="go('files')">
            <Icon name="file" :stroke="2.4" />{{ t('Choose file') }}
          </button>
          <button class="btn lg" :disabled="!ps.filename" @click="reprint">
            <Icon name="refresh" :stroke="2.4" />{{ t('Reprint') }}
          </button>
        </template>
      </div>
    </div>
  </section>
  <Modal v-if="ask" :title="t('Cancel print?')" @close="ask = false">
    <p style="margin: 0" class="mu">{{ t('The current print will be cancelled.') }}</p>
    <template #foot
      ><button class="btn lg" @click="ask = false">{{ t('Keep printing') }}</button
      ><button class="btn lg dgf" @click="cancel">{{ t('Cancel print') }}</button></template
    >
  </Modal>
</template>

<style scoped>
.pc {
  flex-direction: row;
  align-items: center;
  gap: 16px;
}
.th {
  width: 96px;
  height: 96px;
  flex-shrink: 0;
  border-radius: 8px;
  background: var(--s2);
  border: 1px solid var(--bd);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--mu);
  overflow: hidden;
}
.th.zm {
  padding: 0;
  cursor: zoom-in;
}
.th img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.fn {
  font-size: 20px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.msg {
  margin-top: -6px;
  font-size: 13px;
  color: var(--mu);
}
.chip {
  text-transform: capitalize;
}
.stats {
  display: flex;
  gap: 10px 24px;
  flex-wrap: wrap;
}
.stats > div {
  /* a minimum width per value (in digit widths) so the ones after it stay put while speed and flow change */
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.stats b {
  font-size: 15px;
}
.etab {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: flex-start;
  background: none;
  border: none;
  padding: 0;
  color: var(--tx);
  cursor: pointer;
}
.etab .lbl {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.etab .lbl :deep(svg) {
  color: var(--ac);
}
.etab:disabled {
  opacity: 1;
  cursor: default;
}
.etab:disabled .lbl :deep(svg) {
  display: none;
}
.etab.on b,
.etab:hover:not(:disabled) b {
  color: var(--ac);
}
.why {
  font-size: 12px;
  color: var(--mu);
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--s2);
}
.acts {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 230px;
  flex-shrink: 0;
}
.cnt {
  font-size: 11px;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--s2);
  color: var(--tx);
}
@media (max-width: 900px) {
  .pc {
    flex-wrap: wrap;
  }
  .acts {
    width: 100%;
  }
}
/* the tool's filament colour, before its name */
.tool {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.tool .sw {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--tx) 25%, transparent);
  flex-shrink: 0;
}
/* the requested / total part: smaller and quieter than the value itself */
.rq {
  font-size: 0.72em;
  font-weight: 500;
  color: var(--mu);
}
/* the standard card: the thumbnail, the state, file, macro message, numbers and progress in one column, and the
   buttons, side by side */
.pc:not(.pcx) .rt,
.pc:not(.pcx) .mid {
  display: contents;
}
.pc:not(.pcx) .main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pc:not(.pcx) .hdr {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  margin-top: -6px;
}
.pc:not(.pcx) .hdr .msg {
  flex: 1;
  min-width: 0;
  margin-top: 0;
}
/* ---- Fill the card: everything sized by the card. The thumbnail is square, as tall as the card unless that
   would take more than about a third of its width ---- */
.pcx {
  --hdh: 40px; /* the macro message's line */
  container-type: size;
  align-items: stretch;
}
.pcx .th {
  --side: min(100cqh, 38cqw);
  width: var(--side);
  height: var(--side);
  min-width: 64px;
  min-height: 64px;
  align-self: center;
}
.pcx .rt {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto minmax(0, 1fr);
  grid-template-areas:
    'hdr hdr'
    'mid acts';
  gap: 10px 16px;
}
.pcx.nomid .rt {
  grid-template-areas:
    'hdr hdr'
    'acts acts';
}
/* the parts sit in the grid directly */
.pcx .main {
  display: contents;
}
/* the macro message: one line, larger, on a quiet band that stays (empty) when there is no message */
.pcx .hdr {
  grid-area: hdr;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 8px;
  background: var(--s2);
}
.pcx .hdr .msg {
  flex: 1;
  min-width: 0;
  margin-top: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--tx);
}
/* with the state, file and progress: the line fills from the left as the progress bar, in the state's colour */
.pcx .hdr.prog {
  position: relative;
  overflow: hidden;
  background: var(--s2);
}
.pcx .hdr.prog::before,
.pcx .hdr.prog::after {
  content: '';
  position: absolute;
  left: 0;
  width: var(--p);
  pointer-events: none;
  transition: width 0.6s var(--ease-out);
}
.pcx .hdr.prog::before {
  inset-block: 0;
  background: color-mix(in srgb, var(--pst) 16%, transparent);
}
.pcx .hdr.prog::after {
  bottom: 0;
  height: 3px;
  background: var(--pst);
}
.pcx .hdr.prog > * {
  position: relative;
}
.pcx .hfn {
  flex: 1;
  min-width: 0;
  font-size: 17px;
}
.pcx .hpc {
  flex-shrink: 0;
  margin-left: auto;
  font-size: 17px;
}
.pcx .mid {
  grid-area: mid;
  justify-content: flex-start;
  min-height: 0;
  overflow: hidden;
}
.pcx .acts {
  grid-area: acts;
}
/* a short card (the standard height): the buttons take the whole height on the right */
@container (max-height: 220px) {
  .pcx .rt {
    grid-template-rows: auto auto;
    align-content: center;
    gap: 8px 16px;
    grid-template-areas:
      'hdr acts'
      'mid acts';
  }
  .pcx.nomid .rt {
    grid-template-areas: 'hdr acts';
  }
  .pcx {
    --hdh: 0px;
  }
  .pcx .hdr {
    min-height: 34px;
  }
  .pcx .hdr .msg {
    font-size: 15px;
  }
  /* the numbers keep their height here (one row of them) */
  .pcx .mid {
    min-height: min-content;
  }
}
/* a narrow card: the buttons go under the numbers instead of squeezing them */
@container (max-width: 620px) and (min-height: 221px) {
  .pcx .rt {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'hdr'
      'mid'
      'acts';
  }
  .pcx.nomid .rt {
    grid-template-areas:
      'hdr'
      'acts';
  }
  .pcx .acts {
    width: auto;
  }
}
/* the numbers in a grid of equal columns, as many per row as fit, spread over the height under the message and
   sized by the card's height (--vf: a value's size); what does not fit is cut off at the bottom */
.pcx .stats {
  --vf: clamp(15px, 5.6cqh, 24px);
  flex: 1 1 auto;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(calc(var(--vf) * 7.2), 1fr));
  align-content: space-evenly;
  gap: 8px 14px;
}
.pcx .stats b {
  font-size: var(--vf);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pcx .stats .lbl {
  font-size: max(11.5px, calc(var(--vf) * 0.6));
}
.pcx .stats > * {
  min-width: 0 !important;
}
/* the buttons grow with the card's height, a little: up to 54px tall */
.pcx .acts {
  justify-content: center;
  width: clamp(230px, 24cqw, 320px);
}
.pcx .acts :deep(.btn.lg),
.pcx .acts .btn.lg {
  height: clamp(28px, calc((100cqh - 20px - var(--hdh)) / 4.5), 54px);
  font-size: clamp(12.5px, 4.5cqh, 16px);
}
/* thumbnail and buttons only: the buttons take the rest of the card */
.pcx.nomid .acts {
  flex: 1;
  max-width: 340px;
}
/* the example print shown while the printing layout is edited: its buttons do nothing, and it is marked as such */
.acts.pv {
  pointer-events: none;
}
.pvchip {
  color: var(--wn);
  background: color-mix(in srgb, var(--wn) 14%, transparent);
}
</style>
