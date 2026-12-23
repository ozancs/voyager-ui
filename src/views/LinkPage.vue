<script setup>
// A link of the printer's Mainsail theme (themeLinks.js), e.g. RatOS's Configurator or VAOC: its page in a frame,
// Voyager's menu beside it. A link the theme opens in a new tab gets a button for that instead.
import { computed } from 'vue';
import { route } from '../router';
import { linkFor, linkUrl, themeLinks } from '../themeLinks';
import { state } from '../store';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';

const link = computed(() => (themeLinks.value, linkFor(route.name)));
const src = computed(() => (link.value ? linkUrl(link.value) : ''));
</script>
<template>
  <div class="lp">
    <template v-if="link">
      <div class="tbar">
        <b class="ttl">{{ link.title }}</b>
        <span class="grow"></span>
        <a class="btn sm" :href="src" target="_blank" rel="noopener"
          ><Icon name="ext" :size="14" />{{ t('Open in a new tab') }}</a
        >
      </div>
      <div v-if="link.newTab" class="none">
        <a class="btn" :href="src" target="_blank" rel="noopener"
          ><Icon name="ext" :size="16" />{{ t('Open {name}', { name: link.title }) }}</a
        >
      </div>
      <iframe
        v-else
        :key="src"
        :src="src"
        :title="link.title"
        class="frame"
        allow="clipboard-write; fullscreen"
      ></iframe>
    </template>
    <div v-else class="none mu">
      {{ state.connected ? t('This printer has no such page.') : t('Connecting…') }}
    </div>
  </div>
</template>
<style scoped>
.lp {
  flex: 1 1 0;
  min-height: 420px;
  height: calc(var(--main-h, 100vh) - 48px);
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
.ttl {
  font-size: 15px;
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
</style>
