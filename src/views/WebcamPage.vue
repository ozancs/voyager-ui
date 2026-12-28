<script setup>
// Webcam page: one camera large, or all of them side by side ("All cameras", the default when there is more than
// one). Click a camera in the grid to open it on its own.
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue';
import FoldCard from '../components/FoldCard.vue';
import CardCollapse from '../components/CardCollapse.vue';
import { bestGrid } from '../camGrid';
import Icon from '../components/Icon.vue';
import Toggle from '../components/Toggle.vue';
import WebcamView from '../components/WebcamView.vue';
import TimelapsePanel from '../components/TimelapsePanel.vue';
import TimelapseSettings from '../components/TimelapseSettings.vue';
import CrowsnestCard from '../components/CrowsnestCard.vue';
import CamOverlay from '../components/CamOverlay.vue';
import PipView from '../components/PipView.vue';
import PrintShots from '../components/PrintShots.vue';
import { pipConf, setPip } from '../pip';
import { shots, loadShots } from '../endShot';
import { state, printState, prettyName } from '../store';
import { camLight, lightIsOn, toggleLight } from '../camLight';
import { api } from '../api/moonraker';
import { route } from '../router';
import { tl } from '../timelapse';
import { t } from '../i18n';
const cams = computed(() => state.webcams.filter((w) => w.enabled !== false));
const opts = () => (state.settings.cardOpts ||= {});
// '' = all cameras, 'timelapse' = the timelapse panel, otherwise a camera name. Remembered between visits.
const TL = '\u0000timelapse'; // cannot clash with a camera name
const PIP = '\u0000pip'; // picture in picture: two cameras in one frame
const SHOTS = '\u0000shots'; // the pictures kept at the end of each print
const sel = ref(route.arg === 'timelapse' ? TL : (opts().camPage ?? ''));
watch(sel, (v) => {
  opts().camPage = v;
});
function takeAnchor() {
  if (state.anchor?.startsWith('cam:')) {
    sel.value = state.anchor.slice(4);
    state.anchor = '';
  } else if (state.anchor?.startsWith('timelapse:')) sel.value = TL; // the panel takes the anchor from there
}
onMounted(takeAnchor);
watch(() => state.anchor, takeAnchor);
watch(
  () => route.arg,
  (a) => a === 'timelapse' && (sel.value = TL),
);
const lapse = computed(() => sel.value === TL && tl.has);
const pip = computed(() => sel.value === PIP && cams.value.length > 1);
const shotsOn = computed(() => sel.value === SHOTS);
const panel = computed(() => lapse.value || pip.value || shotsOn.value);
const all = computed(() => !panel.value && cams.value.length > 1 && !cams.value.some((w) => w.name === sel.value));
onMounted(loadShots);
// PiP choices: the small camera is never the big one (picking the big one there swaps them)
const pipMain = computed(() => cams.value.find((w) => w.name === pipConf.value.main)?.name || cams.value[0]?.name);
const pipSmall = computed(
  () =>
    cams.value.find((w) => w.name === pipConf.value.small && w.name !== pipMain.value)?.name ||
    cams.value.find((w) => w.name !== pipMain.value)?.name,
);
function pickMain(n) {
  if (n === pipSmall.value) setPip('small', pipMain.value);
  setPip('main', n);
}
function pickSmall(n) {
  if (n === pipMain.value) setPip('main', pipSmall.value);
  setPip('small', n);
}
const CORNERS = [
  ['tl', 'Top left'],
  ['tr', 'Top right'],
  ['bl', 'Bottom left'],
  ['br', 'Bottom right'],
];
const SIZES = [
  ['s', 'Small'],
  ['m', 'Medium'],
  ['l', 'Large'],
];
// All cameras: the grid fills the card, with the column count that gives each picture the most room (a 16:9
// picture in each cell), so two cameras sit side by side as large as the page allows, like Mainsail's
const cgEl = ref(null);
const cgSize = ref([0, 0]);
let cgObs;
watch(cgEl, (el) => {
  cgObs?.disconnect();
  if (!el) return;
  cgObs = new ResizeObserver(([e]) => (cgSize.value = [e.contentRect.width, e.contentRect.height]));
  cgObs.observe(el);
});
onBeforeUnmount(() => cgObs?.disconnect());
const cgStyle = computed(() => {
  const n = cams.value.length;
  const [w, h] = cgSize.value;
  const { cols, rows } = bestGrid(n, w, h, 10, 34);
  return {
    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
  };
});
const cam = computed(() => cams.value.find((w) => w.name === sel.value) || cams.value[0] || null);
// the same light switch as on the dashboard camera card (camLight.js: chosen per camera in Settings > Cameras)
const light = computed(() => camLight(cam.value?.name));
const lightOn = computed(() => lightIsOn(light.value));
const wrap = ref(null);
// older Safari on iPad and Mac has only the webkit-prefixed calls. An iPhone has none for a page element, so there the
// camera fills the screen inside the page instead (fixed over everything, with its own Close button): a phone held
// sideways then shows it as big as the screen allows, and a tall camera fills a phone held upright.
const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
// Computers have it as a button of its own (Full window): the camera fills the browser window, whatever its size.
const pageFull = ref(false);
function full() {
  const el = wrap.value;
  if (canFull) (el?.requestFullscreen || el?.webkitRequestFullscreen)?.call(el);
  else pageFull.value = true;
}
// in full screen the Fullscreen button has nothing left to do (Esc leaves it)
const isFull = ref(false);
const onFull = () => (isFull.value = !!(document.fullscreenElement || document.webkitFullscreenElement));
const FS_EVENTS = ['fullscreenchange', 'webkitfullscreenchange'];
// Orca Slicer's device tab and other embedded browsers have no Esc key or browser bar to leave full screen, so a
// Close button is shown in every full screen, not only the one inside the page
function leave() {
  if (pageFull.value) pageFull.value = false;
  else (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
}
const onKey = (e) => e.key === 'Escape' && pageFull.value && (pageFull.value = false);
onMounted(() => {
  FS_EVENTS.forEach((e) => document.addEventListener(e, onFull));
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  FS_EVENTS.forEach((e) => document.removeEventListener(e, onFull));
  window.removeEventListener('keydown', onKey);
});
// the print shown over the picture while one runs (button in the header turns it off, remembered)
const info = computed(() => opts().camInfo !== false);
const printing = computed(() => ['printing', 'paused'].includes(printState.value));
function snapshot(c) {
  if (c) window.open(api.url(c.snapshot_url), '_blank', 'noopener');
}
</script>
<template>
  <div class="split" style="min-height: calc(var(--main-h, 100vh) - 105px)">
    <section class="card grow" :class="{ pagefull: pageFull, natfull: isFull }" ref="wrap">
      <div class="card-h">
        <h2>
          {{
            lapse
              ? t('Timelapse')
              : pip
                ? t('Picture in picture')
                : shotsOn
                  ? t('Print pictures')
                  : all
                    ? t('All cameras')
                    : cam?.name || t('Camera')
          }}
        </h2>
        <div v-if="pageFull || isFull" class="acts close">
          <button class="btn" @click="leave"><Icon name="x" :size="16" :stroke="2.4" />{{ t('Close') }}</button>
        </div>
        <div v-if="pip && !isFull && !pageFull" class="acts">
          <button v-if="canFull" class="btn" @click="pageFull = true">
            <Icon name="l:maximize" :size="16" :stroke="2.4" />{{ t('Full window') }}</button
          ><button class="btn" @click="full"><Icon name="ext" :size="16" :stroke="2.4" />{{ t('Fullscreen') }}</button>
        </div>
        <div v-else-if="!panel && !pageFull" class="acts">
          <button
            v-if="!all && light"
            class="btn ibtn"
            :class="{ on: lightOn }"
            :aria-label="lightOn ? t('Light off') : t('Light on')"
            :aria-pressed="lightOn"
            :data-tip="prettyName(light)"
            @click="toggleLight(light)"
          >
            <Icon name="bulb" :size="17" :stroke="2.4" /></button
          ><button
            v-if="!all && printing"
            class="btn"
            :class="{ on: info }"
            :aria-pressed="info"
            @click="opts().camInfo = !info"
          >
            <Icon name="info" :size="16" :stroke="2.4" />{{ t('Print info') }}</button
          ><button v-if="!all" class="btn" :disabled="!cam" @click="snapshot(cam)">
            <Icon name="snap" :size="16" :stroke="2.4" />{{ t('Snapshot') }}</button
          ><button v-if="canFull && !isFull" class="btn" @click="pageFull = true">
            <Icon name="l:maximize" :size="16" :stroke="2.4" />{{ t('Full window') }}</button
          ><button v-if="!isFull" class="btn" @click="full">
            <Icon name="ext" :size="16" :stroke="2.4" />{{ t('Fullscreen') }}
          </button>
        </div>
      </div>
      <TimelapsePanel v-if="lapse" />
      <PipView v-else-if="pip" />
      <PrintShots v-else-if="shotsOn" />
      <div v-else-if="all" ref="cgEl" class="cg" :style="cgStyle">
        <div v-for="w in cams" :key="w.name" class="ct">
          <WebcamView :cam="w" />
          <div class="ctb">
            <b>{{ w.name }}</b
            ><button class="btn sm" @click="sel = w.name">{{ t('Open') }}</button>
          </div>
        </div>
      </div>
      <div v-else class="one">
        <WebcamView :cam="cam" audio />
        <CamOverlay v-if="info" />
      </div>
    </section>
    <div class="side-col">
      <FoldCard page="webcam" id="cams" phone>
        <section class="card">
          <div class="card-h">
            <h2>{{ t('Cameras') }}</h2>
            <CardCollapse />
          </div>
          <div v-if="!cams.length" class="empty">
            {{ t('No webcams. Add one in Mainsail or moonraker.conf ([webcam] section).') }}
          </div>
          <button v-if="cams.length > 1" class="cm" :class="{ on: all }" @click="sel = ''">
            <Icon name="grid" :size="18" />
            <div class="col" style="gap: 2px">
              <b>{{ t('All cameras') }}</b
              ><span class="mono mu" style="font-size: 11px">{{ t('{n} side by side', { n: cams.length }) }}</span>
            </div>
          </button>
          <button
            v-for="w in cams"
            :key="w.name"
            class="cm"
            :class="{ on: !all && !panel && w.name === cam?.name }"
            @click="sel = w.name"
          >
            <Icon name="camera" :size="18" />
            <div class="col" style="gap: 2px">
              <b>{{ w.name }}</b
              ><span class="mono mu" style="font-size: 11px">{{ w.service }} · {{ w.target_fps }} fps</span>
            </div>
          </button>
          <button v-if="cams.length > 1" class="cm" :class="{ on: pip }" @click="sel = PIP">
            <Icon name="pip" :size="18" />
            <div class="col" style="gap: 2px">
              <b>{{ t('Picture in picture') }}</b
              ><span class="mono mu" style="font-size: 11px">{{ t('Two cameras in one picture') }}</span>
            </div>
          </button>
          <button v-if="tl.has" class="cm" :class="{ on: lapse }" @click="sel = TL">
            <Icon name="video" :size="18" />
            <div class="col" style="gap: 2px">
              <b>{{ t('Timelapse') }}</b
              ><span class="mono mu" style="font-size: 11px">{{
                tl.settings?.enabled
                  ? tl.frames
                    ? t('{n} frames', { n: tl.frames })
                    : t('recording the next print')
                  : t('off')
              }}</span>
            </div>
          </button>
          <button
            v-if="shots.ids.length || state.settings.endShot !== false"
            class="cm"
            :class="{ on: shotsOn }"
            @click="sel = SHOTS"
          >
            <Icon name="image" :size="18" />
            <div class="col" style="gap: 2px">
              <b>{{ t('Print pictures') }}</b
              ><span class="mono mu" style="font-size: 11px">{{
                shots.ids.length ? t('{n} pictures', { n: shots.ids.length }) : t('the end of each print')
              }}</span>
            </div>
          </button>
        </section>
      </FoldCard>
      <FoldCard page="webcam" id="pip" phone>
        <section v-if="pip" class="card">
          <div class="card-h">
            <h2>{{ t('Picture in picture') }}</h2>
            <CardCollapse />
          </div>
          <span class="lb">{{ t('Large picture') }}</span>
          <div class="seg wrap">
            <button v-for="w in cams" :key="w.name" :class="{ on: w.name === pipMain }" @click="pickMain(w.name)">
              {{ w.name }}
            </button>
          </div>
          <span class="lb">{{ t('Small picture') }}</span>
          <div class="seg wrap">
            <button v-for="w in cams" :key="w.name" :class="{ on: w.name === pipSmall }" @click="pickSmall(w.name)">
              {{ w.name }}
            </button>
          </div>
          <span class="lb">{{ t('Corner') }}</span>
          <div class="seg g2">
            <button
              v-for="[k, n] in CORNERS"
              :key="k"
              :class="{ on: (pipConf.corner || 'tr') === k }"
              @click="setPip('corner', k)"
            >
              {{ t(n) }}
            </button>
          </div>
          <span class="lb">{{ t('Size') }}</span>
          <div class="seg">
            <button
              v-for="[k, n] in SIZES"
              :key="k"
              :class="{ on: (pipConf.size || 'm') === k }"
              @click="setPip('size', k)"
            >
              {{ t(n) }}
            </button>
          </div>
          <label class="row tg"
            ><span>{{ t('Print info') }}</span
            ><Toggle
              :model-value="pipConf.info !== false"
              :label="t('Print info')"
              @update:model-value="setPip('info', $event)"
          /></label>
          <span class="mu" style="font-size: 12px">{{
            t(
              'Progress, layer, speed, flow and temperatures over the picture while a print runs. Fullscreen hides the rest of the page, for recording or streaming.',
            )
          }}</span>
        </section>
      </FoldCard>
      <FoldCard page="webcam" id="lapse" phone>
        <section v-if="lapse" class="card">
          <div class="card-h">
            <h2>{{ t('Timelapse settings') }}</h2>
            <CardCollapse />
          </div>
          <TimelapseSettings />
        </section>
      </FoldCard>
      <FoldCard page="webcam" id="stream" phone>
        <section v-if="cam && !all && !panel" class="card">
          <div class="card-h">
            <h2>{{ t('Stream') }}</h2>
            <CardCollapse />
          </div>
          <div class="kv">
            <span class="mu">{{ t('Stream') }}</span
            ><span class="mono">{{ cam.stream_url }}</span>
          </div>
          <div class="kv">
            <span class="mu">{{ t('Snapshot') }}</span
            ><span class="mono">{{ cam.snapshot_url }}</span>
          </div>
          <div class="kv">
            <span class="mu">{{ t('Flip / rotate') }}</span
            ><span class="mono"
              >{{ cam.flip_horizontal ? 'H ' : '' }}{{ cam.flip_vertical ? 'V ' : '' }}{{ cam.rotation || 0 }}°</span
            >
          </div>
        </section>
      </FoldCard>
      <CrowsnestCard v-if="!panel" />
    </div>
  </div>
</template>
<style scoped>
/* full screen inside the page (iPhone, and Full window on a computer): the camera card over everything, edge to edge, clear of the notch */
.pagefull {
  position: fixed;
  inset: 0;
  z-index: 900;
  border-radius: 0;
  background: #000;
  gap: 8px;
  padding: max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom))
    max(8px, env(safe-area-inset-left));
}
.pagefull .one {
  border-radius: 0;
}
/* picture in picture takes the whole screen too, like in the browser's own full screen */
.pagefull :deep(.pip) {
  flex: 1;
  align-self: stretch;
  width: auto !important;
  aspect-ratio: auto !important;
  border-radius: 0;
}
/* Close on the left: on the right it sat where E-STOP is once the camera closes, and a second tap of a lagging phone
   would stop the print */
.pagefull .card-h {
  justify-content: flex-start;
}
.natfull .card-h {
  justify-content: flex-start;
}
.pagefull .card-h .acts.close,
.natfull .card-h .acts.close {
  order: -1;
  margin-left: 0;
}
.natfull .card-h .acts:not(.close) {
  margin-left: auto;
}
.one {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-radius: 8px;
  overflow: hidden;
}
.cm {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: transparent;
  border: 1px solid var(--bd);
  border-radius: 10px;
  text-align: left;
  color: var(--tx);
}
.cm.on {
  background: var(--s2);
  border-color: var(--ac);
}
.mu {
  color: var(--mu);
}
.lb {
  font-size: 12px;
  color: var(--mu);
  margin-bottom: -6px;
}
.seg.wrap {
  flex-wrap: wrap;
}
/* the four corners as two rows, like the corners they stand for */
.seg.g2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
.tg {
  justify-content: space-between;
  font-size: 13px;
}
.kv {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}
.kv .mono {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cg {
  flex: 1;
  min-height: 0;
  display: grid;
  gap: 10px;
}
/* narrow screen: one under the other, each picture 16:9, the page scrolls */
@media (max-width: 900px) {
  .cg {
    grid-template-columns: 1fr !important;
    grid-template-rows: none !important;
  }
  .ct .wc {
    flex: none;
    aspect-ratio: 16 / 9;
  }
}
.ct {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  min-height: 0;
}
.ct .wc {
  min-height: 120px;
}
.ctb {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}
</style>
