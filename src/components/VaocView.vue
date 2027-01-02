<script setup>
// The automatic VAOC (T1's offset measured with the nozzle camera) in the IDEX filament card while it runs: the
// camera's picture, the circles it found on the nozzle and the current step, from the plugin's vaoc_auto object.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { S } from '../store';
import { api } from '../api/moonraker';
import { cameraUrls } from '../idex';
import { t } from '../i18n';

const v = computed(() => S('vaoc_auto').view || {});
const busy = computed(() => !!S('vaoc_auto').busy);
const size = computed(() => (v.value.size?.length === 2 ? v.value.size : [1920, 1080]));
const circles = computed(() => (busy.value ? v.value.circles || [] : []));
const text = computed(() => (busy.value ? v.value.step : v.value.result) || t('Automatic VAOC'));

const img = ref(null);
const gone = ref(false); // no picture from the last address tried
let turn = 0,
  timer = 0;
const urls = cameraUrls(api.webBase, window.location);
function play() {
  gone.value = false;
  if (img.value) img.value.src = urls[turn % urls.length] + '&t=' + Date.now();
}
// no picture: the next address, a little later
function failed() {
  gone.value = true;
  turn++;
  clearTimeout(timer);
  timer = setTimeout(play, 1500);
}
onMounted(play);
onBeforeUnmount(() => {
  clearTimeout(timer);
  // an MJPEG stream goes on loading after its picture is gone unless its address is taken away
  if (img.value) {
    img.value.onerror = null;
    img.value.removeAttribute('src');
  }
});
</script>

<template>
  <div class="vv" :class="{ bad: v.failed }">
    <img ref="img" :class="{ gone }" :alt="t('VAOC camera')" @error="failed" />
    <svg :viewBox="`0 0 ${size[0]} ${size[1]}`" aria-hidden="true">
      <path class="mid" :d="`M${size[0] / 2} 0V${size[1]}M0 ${size[1] / 2}H${size[0]}`" />
      <circle v-for="(c, i) in circles" :key="i" :cx="c.x" :cy="c.y" :r="c.r" />
      <path
        v-if="circles[0]"
        class="at"
        :d="`M${circles[0].x - 22} ${circles[0].y}h44M${circles[0].x} ${circles[0].y - 22}v44`"
      />
    </svg>
    <div class="cap" role="status"><i v-if="busy"></i>{{ text }}</div>
  </div>
</template>

<style scoped>
.vv {
  position: relative;
  overflow: hidden;
  background: #0d0e10;
}
.vv > img,
.vv > svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.vv > img.gone {
  visibility: hidden;
}
svg {
  fill: none;
  stroke: #3ddc68;
  stroke-width: 5;
  pointer-events: none;
}
.mid {
  stroke: rgba(255, 255, 255, 0.3);
  stroke-width: 2;
}
.cap {
  position: absolute;
  left: 8px;
  bottom: 8px;
  max-width: calc(100% - 16px);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 7px;
  background: rgba(0, 0, 0, 0.72);
  color: #fff;
  font-size: 12.5px;
}
.cap i {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #3ddc68;
  animation: vv-on 1s infinite alternate;
}
.bad .cap {
  color: #ffb4a8;
}
@keyframes vv-on {
  to {
    opacity: 0.35;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cap i {
    animation: none;
  }
}
</style>
