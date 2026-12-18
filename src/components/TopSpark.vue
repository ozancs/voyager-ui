<script setup>
// Speed and flow over the last minute, drawn over the top bar's print pill: the newest at the right, by the
// progress, the oldest half way along the pill. Each line has its own scale (its highest in that minute). Samples
// go into the same buffer as the Speed & Flow card (window.__speedFlow). Once a second, light on slow tablets: it
// adds a sample only while the card is not sampling (four times a second) itself, so the two never double up.
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { S } from '../store';
import { t } from '../i18n';
import { printPreview as pv } from '../printPreview';

const SPAN = 60; // seconds drawn
const KEEP = 300; // seconds kept, as the card keeps them
const buf = (window.__speedFlow ||= []);
const pts = ref([]);
function sample() {
  const now = Date.now() / 1000;
  const last = buf[buf.length - 1];
  // the card samples too while it is on screen: then its samples are the newest and nothing is added here
  if (!last || now - last[0] >= 0.5) {
    const mr = S('motion_report');
    const d = +(S('configfile').settings?.extruder?.filament_diameter || 1.75);
    buf.push([
      now,
      Math.abs(mr.live_velocity || 0),
      Math.max(0, mr.live_extruder_velocity || 0) * Math.PI * (d / 2) ** 2,
    ]);
    while (buf.length && buf[0][0] < now - KEEP) buf.shift();
  }
  pts.value = buf.filter((p) => p[0] >= now - SPAN - 1);
}
// the example print while the printing layout is edited: a made-up minute
function example() {
  const now = Date.now() / 1000;
  return Array.from({ length: 121 }, (_, i) => {
    const x = i / 120;
    return [now - SPAN + x * SPAN, 150 + 60 * Math.sin(x * 19) + 25 * Math.sin(x * 47), 12 + 5 * Math.sin(x * 23 + 1)];
  });
}
let timer;
// it ends before the pill's own buttons (the queue) and the progress, and hides while the pill is too narrow for
// it (a crowded top bar), rather than running into the file name
const root = ref(null);
const roomy = ref(true);
const endPx = ref(92);
let ro = null;
function measure() {
  const pill = root.value?.parentElement;
  if (!pill) return;
  const r = pill.getBoundingClientRect();
  const ends = [...pill.children]
    .filter((c) => c.matches('button, .ppg'))
    .map((c) => c.getBoundingClientRect().left)
    .filter((x) => x > r.left + r.width / 2);
  endPx.value = Math.round(r.right - Math.min(r.right - 92, ...ends));
  roomy.value = r.width / 2 - endPx.value - 78 >= 120;
}
onMounted(() => {
  sample();
  timer = setInterval(sample, 1000);
  const pill = root.value?.parentElement;
  if (pill && typeof ResizeObserver === 'function') {
    ro = new ResizeObserver(measure);
    ro.observe(pill);
    [...pill.children].forEach((c) => ro.observe(c));
  }
  measure();
});
onBeforeUnmount(() => {
  clearInterval(timer);
  ro?.disconnect();
});

const W = 300,
  H = 100;
const data = computed(() => (pv.value ? example() : pts.value));
function line(l, i) {
  if (l.length < 2) return '';
  const t1 = l[l.length - 1][0],
    t0 = t1 - SPAN;
  const max = Math.max(1, ...l.map((p) => p[i])) * 1.1;
  return l
    .map((p, n) => {
      const x = ((p[0] - t0) / SPAN) * W;
      const y = H - 8 - (p[i] / max) * (H - 16);
      return (n ? 'L' : 'M') + x.toFixed(1) + ',' + y.toFixed(1);
    })
    .join('');
}
// the two paths, rebuilt only when the samples change (once a second)
const speedPath = computed(() => line(data.value, 1));
const flowPath = computed(() => line(data.value, 2));
const now = computed(() => data.value[data.value.length - 1] || [0, 0, 0]);
const tip = computed(
  () =>
    `${t('Speed')} ${Math.round(now.value[1])} mm/s · ${t('Flow')} ${now.value[2].toFixed(1)} mm³/s (${t('last minute')})`,
);
</script>

<template>
  <svg
    ref="root"
    v-show="roomy"
    class="tsp"
    :style="{ '--ppw': endPx + 'px' }"
    :viewBox="`0 0 ${W} ${H}`"
    preserveAspectRatio="none"
    aria-hidden="true"
    :data-tip="tip"
  >
    <path :d="speedPath" class="s1" vector-effect="non-scaling-stroke" />
    <path :d="flowPath" class="s2" vector-effect="non-scaling-stroke" />
  </svg>
  <!-- the newest values, each in its line's colour, at the lines' right end -->
  <span v-show="roomy" class="tsv mono" :style="{ '--ppw': endPx + 'px' }" :data-tip="tip"
    ><b class="s1">{{ Math.round(now[1]) }}<small> mm/s</small></b
    ><b class="s2">{{ now[2].toFixed(1) }}<small> mm³/s</small></b></span
  >
</template>

<style scoped>
/* from half way along the pill to the progress, behind the text */
.tsp,
.tsv {
  --tsvw: 78px; /* the values' room, between the lines and the progress */
}
.tsp {
  position: absolute !important;
  top: 4px;
  bottom: 6px;
  left: 50%;
  width: calc(50% - var(--ppw, 90px) - var(--tsvw));
  height: calc(100% - 10px);
  pointer-events: none;
  overflow: visible;
  /* fades in from the left, so it never ends in a hard edge */
  mask-image: linear-gradient(to right, transparent, #000 18%);
  -webkit-mask-image: linear-gradient(to right, transparent, #000 18%);
}
.tsp path {
  fill: none;
  stroke-width: 1.6;
  stroke-linejoin: round;
  opacity: 0.6;
}
.tsp .s1 {
  stroke: var(--cool);
}
.tsp .s2 {
  stroke: var(--heat);
}
/* speed over flow, small, just before the progress */
.tsv {
  position: absolute !important;
  top: 50%;
  right: var(--ppw, 90px);
  width: var(--tsvw);
  padding-right: 10px;
  box-sizing: border-box;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  line-height: 1.15;
  pointer-events: auto;
}
.tsv b {
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.tsv small {
  font-size: 9.5px;
  font-weight: 600;
}
.tsv .s1 {
  color: var(--cool);
}
.tsv .s2 {
  color: var(--heat);
}
</style>
