<script setup>
// Filaload's own web panel inside Voyager, like the Lightspeed page. The side menu shows this page only when
// Klipper has the filaload module. #/filaload/5 opens the panel on that tab (the dashboard card sends people there).
import { computed } from 'vue';
import Icon from '../components/Icon.vue';
import { filaloadUrl } from '../filaload';
import { route } from '../router';
import { t } from '../i18n';
const src = computed(() => filaloadUrl.value + (/^[0-6]$/.test(route.arg) ? '#tab=' + route.arg : ''));
</script>
<template>
  <div class="flp">
    <div class="tbar">
      <span class="grow"></span>
      <a class="btn sm" :href="src" target="_blank" rel="noopener"
        ><Icon name="ext" :size="14" />{{ t('Open in a new tab') }}</a
      >
    </div>
    <iframe :src="src" title="Filaload" class="frame"></iframe>
  </div>
</template>
<style scoped>
.flp {
  flex: 1 1 0;
  min-height: 420px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.tbar {
  display: flex;
}
.frame {
  flex: 1;
  min-height: 0;
  width: 100%;
  border: 0;
  border-radius: var(--r);
  background: #101316;
}
</style>
