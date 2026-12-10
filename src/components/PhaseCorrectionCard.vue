<script setup>
// Phase correction dashboard card: the plugin's state in a tile as small as the Phoenix one. On shows the newest
// verified change per motor; a calibration or verification shows its point and the time left, with Stop. The
// switch turns the correction on and off; a tap on the status opens the plugin's own panel (Phase correction page).
import { computed, onMounted, watch } from 'vue';
import Icon from './Icon.vue';
import Toggle from './Toggle.vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import { isPrinting } from '../store';
import { go } from '../router';
import {
  pcStatus,
  pcState,
  pcResults,
  loadPcResults,
  pcCanToggle,
  pcToggle,
  pcStop,
  pcStuckPause,
  pcClearPause,
} from '../phaseCorrection';
import { t } from '../i18n';

const s = computed(pcStatus);
const view = computed(() => pcState(s.value, pcResults.value));
const canToggle = computed(() => pcCanToggle(s.value, isPrinting.value));
onMounted(loadPcResults);
// a finished verification writes a new report
watch(() => s.value.last_report, loadPcResults);
</script>
<template>
  <section class="card pcc">
    <div class="card-h">
      <CardTitle :text="t('Phase correction')" icon="l:activity" />
      <CardCollapse />
    </div>
    <div class="st" :class="view.tone" role="status">
      <button class="tap" :aria-label="t('Phase correction')" @click="go('phasecorrection')">
        <span class="ic"
          ><Icon :name="view.icon" :size="18" :stroke="2.4" :class="{ spin: view.icon === 'refresh' }"
        /></span>
        <b class="ti">{{ t(view.title) }}</b>
        <span v-if="view.sub" class="sub mono">{{ view.sub }}</span>
      </button>
      <div v-if="s.progress" class="bar" :aria-label="t('Progress')">
        <i :style="{ width: view.pct + '%' }"></i>
      </div>
      <button v-if="s.progress" class="btn sm dgb" @click="pcStop">
        <Icon name="stop" :size="14" />{{ t('Stop') }}
      </button>
      <button
        v-else-if="pcStuckPause()"
        class="btn sm wnb"
        :data-tip="
          t('The printer is paused without a print. Phase correction refuses its commands until the pause is cleared.')
        "
        @click="pcClearPause"
      >
        <Icon name="pause" :size="14" />{{ t('Clear pause') }}
      </button>
      <label v-else-if="canToggle" class="sw">
        <span class="mu">{{ t('Correction') }}</span>
        <Toggle :model-value="!!s.enabled" :label="t('Correction')" @update:model-value="pcToggle" />
      </label>
    </div>
  </section>
</template>
<style scoped>
/* the card shrinks as a whole (data-scale); a leftover pixel must not bring up a scrollbar */
:global(.vgl-item .cell > .card.pcc) {
  overflow: hidden;
}
.pcc :deep(.ctt) {
  max-width: calc(100% - 28px);
}
.st {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 2px 4px 4px;
  text-align: center;
  --tone: var(--mu);
}
.st.ok {
  --tone: var(--ok);
}
.st.wn {
  --tone: var(--wn);
}
.st.dg {
  --tone: var(--dg);
}
.st.ac {
  --tone: var(--ac);
}
.tap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 2px 6px;
  border: 0;
  border-radius: 10px;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.tap:hover {
  background: var(--s2);
}
.ic {
  width: 34px;
  height: 34px;
  border-radius: 17px;
  display: grid;
  place-items: center;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 14%, var(--s2));
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--tone) 35%, transparent);
}
.ti {
  font-size: 14px;
}
.sub {
  font-size: 11.5px;
  color: var(--mu);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bar {
  width: min(160px, 90%);
  height: 4px;
  border-radius: 2px;
  background: var(--s2);
  overflow: hidden;
}
.bar i {
  display: block;
  height: 100%;
  background: var(--ac);
  transition: width 0.4s;
}
.btn.sm {
  margin-top: 2px;
  height: 30px;
  padding: 0 12px;
  font-size: 12.5px;
  gap: 6px;
}
.dgb {
  color: var(--dg);
}
.wnb {
  color: var(--wn);
}
.sw {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
  font-size: 12.5px;
}
</style>
