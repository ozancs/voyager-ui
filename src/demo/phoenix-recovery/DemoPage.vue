<script setup>
// The page around the wizard in the standalone recovery demo: which printer to play, language, theme and Restart.
import Icon from '../../components/Icon.vue';
import PhoenixWizard from '../../components/PhoenixWizard.vue';
import { state } from '../../store';
import { i18n, setLang } from '../../i18n';
import { openWizard } from '../../phoenix';

defineProps({ scenario: { type: String, required: true } });
const SCENARIOS = {
  recover: 'Normal',
  'recover-config': 'Settings changed',
  'recover-nohome': 'X/Y not homed',
  'recover-blocked': 'Blocked',
  detected: 'Older Phoenix',
};
function play(name) {
  location.hash = name;
  location.reload();
}
</script>
<template>
  <header class="demo-bar">
    <b>Phoenix recovery demo</b>
    <div class="seg">
      <button v-for="(label, name) in SCENARIOS" :key="name" :class="{ on: name === scenario }" @click="play(name)">
        {{ label }}
      </button>
    </div>
    <span class="grow"></span>
    <div class="seg">
      <button v-for="lang in ['en', 'tr']" :key="lang" :class="{ on: i18n.lang === lang }" @click="setLang(lang)">
        {{ lang.toUpperCase() }}
      </button>
    </div>
    <div class="seg">
      <button
        v-for="(label, theme) in { dark: 'Dark', light: 'Light' }"
        :key="theme"
        :class="{ on: state.settings.theme === theme }"
        @click="state.settings.theme = theme"
      >
        {{ label }}
      </button>
    </div>
    <button class="btn" @click="play(scenario)"><Icon name="refresh" :size="16" />Restart</button>
  </header>
  <main>
    <button class="btn lg" @click="openWizard">Open the recovery window</button>
  </main>
  <PhoenixWizard v-if="state.phoenixOpen" />
</template>
<style>
/* the dialog starts under the bar, as it does under the top bar of the real page */
:root {
  --tb-bottom: 64px;
}
/* the wizard opens with the page, where the browser would draw a focus ring around the whole dialog */
.md:focus {
  outline: none;
}
</style>
<style scoped>
/* over the dialog's backdrop, so a scenario can be switched while the dialog is open */
.demo-bar {
  position: fixed;
  inset: 0 0 auto;
  z-index: 200;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 14px;
  min-height: 56px;
  padding: 8px 16px;
  background: var(--s1);
}
main {
  height: 100vh;
  display: grid;
  place-items: center;
}
</style>
