<script setup>
// Klipper phase correction's own web panel inside Voyager (calibrate, verify, enable, reports), like the
// Wobblescope page. The side menu shows this page only when the printer has the plugin (phaseCorrection.js).
import { computed, onMounted } from 'vue';
import { panelUrl, panelServed, checkPanel } from '../phaseCorrection';
import { state } from '../store';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';

// embedded: inside the Calibrations page's Phase correction tab, at a fixed height instead of filling a page
defineProps({ embedded: Boolean });
// the panel in Voyager's light or dark (on its own it follows Mainsail's)
const src = computed(
  () => panelUrl() + '?theme=' + (state.themeTick, document.documentElement.dataset.theme || 'dark'),
);
onMounted(checkPanel);
// Voyager's nginx site is voyager-ui on a single printer but voyager-ui-<instance> when the installer set up
// several, so the command picks the site that listens on the port this page came from (the plain name when none
// does, e.g. behind a proxy).
const port = location.port || (location.protocol === 'https:' ? '443' : '80');
const cmd =
  `S=$(grep -lE 'listen +([0-9.]+:)?${port};' /etc/nginx/sites-available/voyager-ui* 2>/dev/null | head -n1); ` +
  'NGINX_SITE=${S:-/etc/nginx/sites-available/voyager-ui} NO_NAVI=1 ~/klipper-phase-correction/web/install-panel.sh';
</script>
<template>
  <div class="pcp" :class="{ embedded }">
    <div class="tbar">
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
