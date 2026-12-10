<script setup>
// Klipper phase correction's own web panel inside Voyager (calibrate, verify, enable, reports), like the
// Wobblescope page. The side menu shows this page only when the printer has the plugin (phaseCorrection.js).
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { panelUrl, panelServed, checkPanel } from '../phaseCorrection';
import { state } from '../store';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';

// embedded: inside the Calibrations page's Phase correction tab, at a fixed height instead of filling a page
// bare: no toolbar of its own (the Calibrations tab row has the new-tab link) and square corners in its box
const props = defineProps({ embedded: Boolean, bare: Boolean });
// the panel in Voyager's light or dark (on its own it follows Mainsail's)
const src = computed(
  () => panelUrl() + '?theme=' + (state.themeTick, document.documentElement.dataset.theme || 'dark'),
);
onMounted(checkPanel);
// bare: the panel is as tall as its content and the page scrolls, not a second scroll bar inside the frame. This
// needs the panel on the same address as Voyager (it is, through Voyager's nginx); otherwise it keeps a fixed height.
const fitH = ref(0);
let ro = null;
let place = null;
function unfit() {
  ro?.disconnect();
  ro = null;
  if (place) {
    window.removeEventListener('scroll', place, true);
    window.removeEventListener('resize', place);
  }
  place = null;
}
function fit(e) {
  unfit();
  fitH.value = 0;
  if (!props.bare) return;
  let doc = null;
  try {
    doc = e.target.contentDocument;
  } catch {
    doc = null;
  }
  if (!doc?.body) return;
  doc.documentElement.style.overflow = 'hidden';
  const measure = () => (fitH.value = Math.ceil(doc.body.getBoundingClientRect().height));
  ro = new ResizeObserver(measure);
  ro.observe(doc.body);
  measure();
  // the panel's dialogs centre in the frame, which is now the whole panel's height: keep them in the part of the
  // frame that is on screen instead
  const css = doc.createElement('style');
  css.textContent =
    'dialog{top:var(--vy-top,0px)!important;bottom:auto!important;margin-top:24px!important;' +
    'max-height:calc(var(--vy-vh,100vh) - 48px)!important}';
  doc.head.appendChild(css);
  const frame = e.target;
  place = () => {
    const r = frame.getBoundingClientRect();
    const top = Math.max(0, -r.top);
    const vh = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
    doc.documentElement.style.setProperty('--vy-top', top + 'px');
    doc.documentElement.style.setProperty('--vy-vh', Math.max(200, vh) + 'px');
  };
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);
  place();
}
onBeforeUnmount(unfit);
// Voyager's nginx site is voyager-ui on a single printer but voyager-ui-<instance> when the installer set up
// several, so the command picks the site that listens on the port this page came from (the plain name when none
// does, e.g. behind a proxy).
const port = location.port || (location.protocol === 'https:' ? '443' : '80');
const cmd =
  `S=$(grep -lE 'listen +([0-9.]+:)?${port};' /etc/nginx/sites-available/voyager-ui* 2>/dev/null | head -n1); ` +
  'NGINX_SITE=${S:-/etc/nginx/sites-available/voyager-ui} NO_NAVI=1 ~/klipper-phase-correction/web/install-panel.sh';
</script>
<template>
  <div class="pcp" :class="{ embedded, bare, fitted: fitH > 0 }">
    <div v-if="!bare" class="tbar">
      <span class="grow"></span>
      <a v-if="panelServed !== false" class="btn sm" :href="src" target="_blank" rel="noopener"
        ><Icon name="ext" :size="14" />{{ t('Open in a new tab') }}</a
      >
    </div>
    <iframe
      v-if="panelServed !== false"
      :key="src"
      :src="src"
      :title="t('Phase correction')"
      class="frame"
      allow="clipboard-write"
      :style="fitH ? { height: fitH + 'px', flex: 'none' } : null"
      @load="fit"
    ></iframe>
    <div v-else class="none">
      <b>{{ t('The phase correction panel is not served on this address yet.') }}</b>
      <span class="mu">{{
        t("Its installer adds it to Mainsail's and Fluidd's web server only. Run this on the printer to add it here:")
      }}</span>
      <code class="mono">{{ cmd }}</code>
    </div>
  </div>
</template>
<style scoped>
.pcp {
  flex: 1 1 0;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pcp.embedded {
  flex: none;
  height: max(560px, calc(100vh - 220px));
}
.pcp.bare {
  gap: 0;
}
.pcp.fitted {
  height: auto;
  min-height: 0;
}
.pcp.bare .frame {
  border-radius: 0;
}
.tbar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
}
.grow {
  flex: 1;
}
.frame {
  flex: 1;
  min-height: 0;
  width: 100%;
  border: 0;
  border-radius: var(--r);
  background: #121212;
}
.none {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 40px 16px;
  text-align: center;
}
.none code {
  padding: 10px 14px;
  border-radius: 8px;
  background: var(--s2);
  font-size: 12.5px;
  user-select: all;
  word-break: break-all;
}
</style>
