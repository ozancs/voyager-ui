<script setup>
// Wobblescope inside Voyager, like the Lightspeed and PA Sensei pages: resonance tests, input shaper, belts and
// axes map, run and analysed by Wobblescope itself. The side menu shows this page only when the printer has
// Wobblescope (wobblescope.js finds it).
import { wobbleUrl, wobbleChecked } from '../wobblescope';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';
</script>
<template>
  <div class="wbs">
    <div class="tbar">
      <span class="grow"></span>
      <a v-if="wobbleUrl" class="btn sm" :href="wobbleUrl" target="_blank" rel="noopener"
        ><Icon name="ext" :size="14" />{{ t('Open in a new tab') }}</a
      >
    </div>
    <iframe v-if="wobbleUrl" :src="wobbleUrl" title="Wobblescope" class="frame" allow="clipboard-write"></iframe>
    <div v-else-if="wobbleChecked" class="mu none">{{ t('Wobblescope is not installed on this printer.') }}</div>
  </div>
</template>
<style scoped>
.wbs {
  flex: 1 1 0;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  gap: 8px;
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
  background: #17191a;
}
.none {
  padding: 40px 0;
  text-align: center;
}
</style>
