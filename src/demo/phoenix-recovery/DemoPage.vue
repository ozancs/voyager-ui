<script setup>
// The page around the wizard in the standalone recovery demo: which printer to play, language, theme and Restart.
import { onMounted, ref } from 'vue';
import Icon from '../../components/Icon.vue';
import PhoenixWizard from '../../components/PhoenixWizard.vue';
import { state } from '../../store';
import { i18n, setLang } from '../../i18n';
import { openWizard } from '../../phoenix';

defineProps({ scenario: { type: String, required: true }, settle: { type: Number, required: true } });
const SCENARIOS = {
  recover: 'Normal',
  'recover-config': 'Settings changed',
  'recover-old': 'Old record',
  'recover-nohome': 'X/Y not homed',
  'recover-nopark': 'No park point',
  'recover-paused': 'Power cut in a pause',
  'recover-blocked': 'Blocked',
  detected: 'Older Phoenix',
};
// the dialog starts under the bar, however many rows it takes, as it does under the top bar of the real page
const bar = ref(null);
onMounted(() =>
  new ResizeObserver(() =>
    document.documentElement.style.setProperty('--tb-bottom', bar.value.offsetHeight + 'px'),
  ).observe(bar.value),
);
// things that happen at the printer during a recovery
const bedOff = () => (state.status.heater_bed.target = 0);
const otherPrint = () => {
  const { print_stats } = state.status;
  print_stats.state = print_stats.state === 'printing' ? 'complete' : 'printing';
};
function play(name) {
  location.hash = name;
  location.reload();
}
</script>
<template>
  <header ref="bar" class="demo-bar">
    <b>Phoenix recovery demo</b>
    <div class="seg">
      <button v-for="(label, name) in SCENARIOS" :key="name" :class="{ on: name === scenario }" @click="play(name)">
        {{ label }}
      </button>
    </div>
    <div class="seg">
      <button @click="bedOff">Turn the bed heater off</button>
      <button :class="{ on: state.status.print_stats.state === 'printing' }" @click="otherPrint">Print running</button>
    </div>
    <small>Simulation: heating is faster, and Auto pilot settles for {{ settle }} s (a printer: 15 s)</small>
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
small {
  color: var(--mu);
}
@media (max-width: 760px) {
  /* one row that scrolls sideways: the dialog needs the height */
  .demo-bar {
    flex-wrap: nowrap;
    overflow-x: auto;
    white-space: nowrap;
  }
  .demo-bar > * {
    flex: none;
  }
}
main {
  height: 100vh;
  display: grid;
  place-items: center;
}
</style>
