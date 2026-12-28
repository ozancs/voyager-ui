<script setup>
// Happy Hare Console inside Voyager, like the Wobblescope page. The side menu shows this page only when the printer
// has it (hhConsole.js finds it).
import { hasHhConsole, hhUrl, hhUrls, hhChecked, pickHh, findHhConsole } from '../hhConsole';
import { currentHost } from '../printers';
import { state } from '../store';
import Icon from '../components/Icon.vue';
import { t } from '../i18n';
const portOf = (u) => new URL(u).port;
</script>
<template>
  <div class="hhc">
    <div class="tbar">
      <!-- another program can answer on one of these ports too -->
      <div v-if="hhUrls.length > 1" class="seg" role="group" :aria-label="t('Port')">
        <button
          v-for="u in hhUrls"
          :key="u"
          :class="{ on: u === hhUrl }"
          :aria-pressed="u === hhUrl"
          :data-tip="t('Port')"
          @click="pickHh(u)"
        >
          {{ portOf(u) }}
        </button>
      </div>
      <span class="grow"></span>
      <a v-if="hhUrl" class="btn sm" :href="hhUrl" target="_blank" rel="noopener"
        ><Icon name="ext" :size="14" />{{ t('Open in a new tab') }}</a
      >
    </div>
    <iframe
      v-if="hhUrl"
      :key="hhUrl"
      :src="hhUrl"
      title="Happy Hare Console"
      class="frame"
      allow="clipboard-write; fullscreen"
    ></iframe>
    <div v-else-if="hhChecked && hasHhConsole" class="none">
      <b>{{ t('Happy Hare Console is installed but does not answer.') }}</b>
      <span class="mu">{{ t('Voyager looks for it on ports 8090 to 8095 of the printer.') }}</span>
      <button class="btn" @click="findHhConsole(currentHost())">{{ t('Try again') }}</button>
    </div>
    <!-- only once the update list is in: until then it is not known -->
    <div v-else-if="state.updStatus && !hasHhConsole" class="none mu">
      {{ t('Happy Hare Console is not installed on this printer.') }}
    </div>
  </div>
</template>
<style scoped>
.hhc {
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
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 40px 16px;
  text-align: center;
}
</style>
