<script setup>
// The printer's terminal (Voyager Terminal, ttyd behind Voyager's web server): a login shell, or KIAUH. Every
// session asks for the printer user's Linux password. New session starts the chosen one again.
import { ref, computed } from 'vue';
import { t } from '../i18n';
import { termBase, termKiauh, termChecked, terminalUrl } from '../terminal';
import Icon from '../components/Icon.vue';

// KIAUH first when the printer has it, until a choice is made (the search may finish after the page opened)
const picked = ref('');
const mode = computed(() => picked.value || (termKiauh.value ? 'kiauh' : 'shell'));
const session = ref(0);
const src = computed(() => (termBase.value ? terminalUrl(termBase.value, mode.value) : ''));
function pick(m) {
  picked.value = m;
  session.value++;
}
</script>
<template>
  <div class="trm">
    <div class="tbar">
      <div v-if="termKiauh" class="seg" role="radiogroup" :aria-label="t('Terminal')">
        <button
          class="btn sm"
          role="radio"
          :aria-checked="mode === 'kiauh'"
          :class="{ on: mode === 'kiauh' }"
          @click="pick('kiauh')"
        >
          KIAUH
        </button>
        <button
          class="btn sm"
          role="radio"
          :aria-checked="mode === 'shell'"
          :class="{ on: mode === 'shell' }"
          @click="pick('shell')"
        >
          {{ t('Shell') }}
        </button>
      </div>
      <span class="mu hint">{{ t("Log in with the printer user's Linux password.") }}</span>
      <button class="btn sm" :title="t('New session')" @click="session++">
        <Icon name="refresh" :size="14" />{{ t('New session') }}
      </button>
    </div>
    <iframe
      v-if="src"
      :key="src + session"
      :src="src"
      :title="t('Terminal')"
      class="frame"
      allow="clipboard-read; clipboard-write"
    ></iframe>
    <div v-else-if="termChecked" class="mu none">{{ t('This printer has no Voyager Terminal installed.') }}</div>
  </div>
</template>
<style scoped>
.trm {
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
  flex-wrap: wrap;
}
.tbar .seg {
  flex: none;
}
.hint {
  flex: 1;
  min-width: 0;
  font-size: 12px;
}
.tbar > .btn {
  gap: 6px;
}
.frame {
  flex: 1;
  min-height: 0;
  width: 100%;
  border: 0;
  border-radius: var(--r);
  background: #141618;
}
.none {
  padding: 24px;
  text-align: center;
}
</style>
