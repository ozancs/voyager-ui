<script setup>
// Picture in picture: one camera fills the frame, a second one sits small in a corner, and the print (progress,
// layer, speed, flow, temperatures) can be laid over the top left. Made for recording the screen or streaming a
// print: the nozzle camera and the whole printer in one picture. Which camera goes where, the corner, the small
// picture's size and the print info are set in the side card (PipSettings) and kept in cardOpts.pip.
import { computed, ref, watch } from 'vue';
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

// the frame and the small box take their camera's own shape (a camera on its side gives a portrait frame, like a
// phone video), measured from the picture; 16:9 until the first frame. A new camera is measured again.
const mainA = ref(0);
const smallA = ref(0);
watch(
  () => main.value?.name,
  () => (mainA.value = 0),
);
watch(
  () => small.value?.name,
  () => (smallA.value = 0),
);
const frameStyle = computed(() => {
  const a = mainA.value || 16 / 9;
  return { aspectRatio: a, width: `min(100%, calc((var(--main-h, 100vh) - 170px) * ${a}))` };
});
// a portrait frame is too narrow to share its top: the print goes across it, on the side away from the small picture
const tall = computed(() => mainA.value > 0 && mainA.value < 1);
// the small box's longer side is the chosen share of the frame's longer side, also for a portrait camera
const smallStyle = computed(() => {
  const a = smallA.value || 16 / 9;
  const p = { s: 22, m: 30, l: 40 }[conf.value.size || 'm'] || 30;
  const long = `${p / 100} * max(100cqw, 100cqh)`;
  return a >= 1
    ? { aspectRatio: a, width: `min(calc(${long}), 60cqw, calc(60cqh * ${a}))` }
    : { aspectRatio: a, height: `min(calc(${long}), 60cqh, calc(60cqw / ${a}))` };
});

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
  <div class="pip" :style="frameStyle">
    <WebcamView v-if="main" :cam="main" :overlay="false" class="big" @aspect="(a) => (mainA = a)" />
    <div v-if="small" class="sm" :class="'c-' + (conf.corner || 'tr')" :style="smallStyle">
      <WebcamView :cam="small" :overlay="false" @aspect="(a) => (smallA = a)" />
    </div>
    <div
      v-if="conf.info !== false && active"
      class="inf"
      :class="[
        tall ? { tall: true, low: (conf.corner || 'tr')[0] === 't' } : { right: (conf.corner || 'tr') === 'tl' },
        'k-' + (conf.corner || 'tr')[0],
      ]"
    >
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
/* a frame of the big camera's shape (16:9 for most, portrait for a camera on its side), as large as the page
   allows (frameStyle); in full screen it takes the whole screen. The small box is sized from it (container units). */
.pip {
  position: relative;
  flex: none;
  align-self: center;
  container-type: size;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
}
:fullscreen .pip {
  flex: 1;
  align-self: stretch;
  width: auto !important;
  aspect-ratio: auto !important;
}
.big {
  position: absolute;
  inset: 0;
}
.big,
.sm :deep(.wc) {
  min-height: 0; /* the camera box's own 200px floor left a black band under a small picture */
}
.sm :deep(.wc) {
  position: absolute;
  inset: 0;
}
.big :deep(img),
.big :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
/* the small picture: in the chosen corner, its size from smallStyle, with a thin light edge so it stands apart
   from the big picture behind it */
.sm {
  position: absolute;
  z-index: 3;
  border-radius: 8px;
  overflow: hidden;
  box-shadow:
    0 0 0 2px rgba(255, 255, 255, 0.75),
    0 6px 24px rgba(0, 0, 0, 0.5);
  background: #000;
}
.sm :deep(img),
.sm :deep(video) {
  width: 100%;
  height: 100%;
  object-fit: contain; /* the box already has the camera's shape; cover would crop a turned camera */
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
.inf.tall {
  width: auto;
  right: 12px;
  max-width: 360px;
}
.inf.tall.low {
  top: auto;
  bottom: 12px;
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
/* a small frame (a phone): a smaller box that covers less of the picture */
@container (max-width: 480px) {
  .inf {
    top: 8px;
    left: 8px;
    padding: 6px 8px;
    gap: 4px;
    font-size: 10.5px;
    border-radius: 8px;
  }
  .inf.right,
  .inf.tall {
    right: 8px;
  }
  .inf.tall.low {
    bottom: 8px;
  }
  .hd b {
    font-size: 14px;
  }
  .kv {
    gap: 2px 8px;
  }
  /* a narrow frame has no room beside the small picture: the box goes to the other edge, top or bottom */
  .inf.k-t:not(.tall) {
    top: auto;
    bottom: 8px;
    width: min(240px, 70%);
  }
  /* across a portrait camera the box has the width for two columns of readings, so it is half as tall */
  .inf.tall .kv {
    grid-template-columns: auto 1fr auto 1fr;
  }
}
</style>
