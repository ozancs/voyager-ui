<script setup>
// Dashboard card for Filaload (Add card, when the printer has it): the filament path of its panel. A click on a
// gate, a tube or the toolhead opens the panel's own menu there (load, unload, preload, eject, choose spool).
// The arrow opens the full panel. What needs the panel's settings tabs opens the Filaload page on that tab.
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import Icon from './Icon.vue';
import { state } from '../store';
import { t } from '../i18n';
import { go } from '../router';
import { filaloadUrl, inlets } from '../filaload';

const frame = ref(null);
// the panel is always dark; in Voyager's dark theme it takes the colour of the card around it
const el = ref(null);
const bg = ref('');
function readBg() {
  const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(el.value ? getComputedStyle(el.value).backgroundColor : '');
  const rgb = m ? m.slice(1).map(Number) : null;
  bg.value = rgb && Math.max(...rgb) < 70 ? rgb.map((x) => x.toString(16).padStart(2, '0')).join('') : '';
}
const src = computed(() => filaloadUrl.value + '#card' + (bg.value ? '&bg=' + bg.value : ''));
function onMessage(e) {
  if (!frame.value || e.source !== frame.value.contentWindow || e.data?.filaload !== 'open') return;
  const tab = Number(e.data.tab);
  go('filaload', tab >= 1 && tab <= 6 ? String(tab) : '');
}
const ready = ref(false);
onMounted(() => {
  readBg();
  ready.value = true;
  window.addEventListener('message', onMessage);
});
onBeforeUnmount(() => window.removeEventListener('message', onMessage));
</script>
<template>
  <section ref="el" class="card flc" data-self-fit>
    <div class="card-h">
      <CardTitle :text="t('Filament path')" />
      <div class="acts">
        <span class="mu sm">{{ inlets ? t('{n} / {of} at inlet', inlets) : t('Sensors offline') }}</span>
        <a
          class="btn clear ibtn sm"
          :href="filaloadUrl"
          target="_blank"
          rel="noopener"
          :aria-label="t('Open Filaload')"
          :data-tip="t('Open Filaload')"
          @click.prevent="go('filaload')"
          ><Icon name="ext" :size="15" :stroke="2.4"
        /></a>
      </div>
      <CardCollapse />
    </div>
    <iframe
      v-if="ready"
      ref="frame"
      :key="src"
      :src="src"
      :title="t('Filament path')"
      class="frame"
      :inert="state.editDash || state.locked || undefined"
    ></iframe>
  </section>
</template>
<style scoped>
.flc {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.frame {
  flex: 1;
  min-height: 0;
  width: 100%;
  border: 0;
  border-radius: 8px;
}
/* phone: all four gates without scrolling inside the card */
@media (max-width: 700px) {
  .flc {
    height: auto !important;
    max-height: none !important;
  }
  .frame {
    flex: none;
    height: 424px;
  }
}
.frame[inert] {
  pointer-events: none;
}
.sm {
  font-size: 12px;
}
</style>
