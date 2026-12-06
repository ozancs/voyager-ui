<script setup>
// Picture in picture: one camera fills the frame, a second one sits small in a corner, and the print (progress,
// layer, speed, flow, temperatures) can be laid over the top left. Made for recording the screen or streaming a
// print: the nozzle camera and the whole printer in one picture. Which camera goes where, the corner, the small
// picture's size and the print info are set in the side card (PipSettings) and kept in cardOpts.pip.
import { computed } from 'vue';
import WebcamView from './WebcamView.vue';
import { state, S, printState, progress, printTimes, layerInfo, fmtTime, activeExtruder } from '../store';
import { pipConf } from '../pip';
import { t } from '../i18n';

const cams = computed(() => state.webcams.filter((w) => w.enabled !== false));
const conf = pipConf;
const main = computed(() => cams.value.find((w) => w.name === conf.value.main) || cams.value[0] || null);
const small = computed(
  () =>
    cams.value.find((w) => w.name === conf.value.small && w.name !== main.value?.name) ||
    cams.value.find((w) => w.name !== main.value?.name) ||
    null,
);

const active = computed(() => ['printing', 'paused'].includes(printState.value));
const mr = computed(() => S('motion_report'));
const speed = computed(() => (mr.value.live_velocity != null ? Math.round(mr.value.live_velocity) + ' mm/s' : '--'));
const flow = computed(() => {
  const v = mr.value.live_extruder_velocity;
  if (v == null) return '--';
  const d = +(S('configfile').settings?.extruder?.filament_diameter || 1.75);
  return (Math.max(0, v) * Math.PI * (d / 2) ** 2).toFixed(1) + ' mm³/s';
});
const temp = (o) => {
  const s = S(o);
  if (s.temperature == null) return null;
  return Math.round(s.temperature) + '°' + (s.target > 0 ? ' / ' + Math.round(s.target) + '°' : '');
};
const rows = computed(() =>
  [
    [t('Layer'), layerInfo.value.labels ? layerInfo.value.labels.cur + ' / ' + layerInfo.value.labels.total : null],
    [t('Speed'), speed.value],
    [t('Flow'), flow.value],
    [t('Hotend'), temp(activeExtruder.value)],
    [t('Bed'), temp('heater_bed')],
    [t('Left'), printTimes.value.left ? fmtTime(printTimes.value.left) : null],
  ].filter(([, v]) => v),
);
const file = computed(() => (S('print_stats').filename || '').split('/').pop());
</script>

<template>
  <div class="pip">
    <WebcamView v-if="main" :cam="main" :overlay="false" class="big" />
    <div v-if="small" class="sm" :class="['c-' + (conf.corner || 'tr'), 's-' + (conf.size || 'm')]">
      <WebcamView :cam="small" :overlay="false" />
    </div>
    <div v-if="conf.info !== false && active" class="inf" :class="{ right: (conf.corner || 'tr') === 'tl' }">
      <div class="hd">
        <b class="mono">{{ (progress * 100).toFixed(1) }}%</b>
        <span class="fn">{{ file }}</span>
        <span v-if="printState === 'paused'" class="ps">{{ t('Paused') }}</span>
      </div>
      <div class="pb"><i :style="{ width: progress * 100 + '%' }"></i></div>
      <div class="kv">
        <template v-for="[k, v] in rows" :key="k"
          ><span>{{ k }}</span
          ><b class="mono">{{ v }}</b></template
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
/* a 16:9 frame (what a screen recording or a stream is), as large as the page allows; in full screen it takes the
   whole screen. The big picture fills it, letterboxed when its camera has another shape. */
.pip {
  position: relative;
  flex: none;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: calc(var(--main-h, 100vh) - 170px);
  border-radius: 8px;
  overflow: hidden;
  background: #000;
}
:fullscreen .pip {
  flex: 1;
  aspect-ratio: auto;
  max-height: none;
}
.big {
  position: absolute;
  inset: 0;
}
.big :deep(img),
.big :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
/* the small picture: a fixed share of the frame's width, in the chosen corner, with a thin light edge so it
   stands apart from the big picture behind it */
.sm {
  position: absolute;
  z-index: 3;
  border-radius: 8px;
  overflow: hidden;
  box-shadow:
    0 0 0 2px rgba(255, 255, 255, 0.75),
    0 6px 24px rgba(0, 0, 0, 0.5);
  aspect-ratio: 16 / 9;
  background: #000;
}
.sm :deep(img),
.sm :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.s-s {
  width: 22%;
}
.s-m {
  width: 30%;
}
.s-l {
  width: 40%;
}
.c-tr {
  top: 12px;
  right: 12px;
}
.c-tl {
  top: 12px;
  left: 12px;
}
.c-br {
  bottom: 12px;
  right: 12px;
}
.c-bl {
  bottom: 12px;
  left: 12px;
}
/* the print, top left (top right when the small picture is there): light text on a dark glass, whatever the theme */
.inf {
  position: absolute;
  z-index: 2;
  top: 12px;
  left: 12px;
  width: min(270px, 45%);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: #f1f2f4;
  background: rgba(10, 11, 13, 0.62);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  border-radius: 10px;
  pointer-events: none;
  font-size: 12px;
}
.inf.right {
  left: auto;
  right: 12px;
}
.hd {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
}
.hd b {
  font-size: 18px;
}
.fn {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #cfd3d8;
}
.ps {
  font-weight: 600;
  color: #f5c451;
}
.pb {
  height: 3px;
  border-radius: 2px;
  background: rgba(255, 255, 255, 0.22);
  overflow: hidden;
}
.pb i {
  display: block;
  height: 100%;
  background: var(--ac);
}
.kv {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px 12px;
}
.kv span {
  color: #b9bdc3;
}
.kv b {
  text-align: right;
  font-weight: 600;
}
</style>
