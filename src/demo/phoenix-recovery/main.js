// Entry of the standalone recovery demo: the real wizard and store against a simulated printer, built into one HTML
// file that opens without a server (npm run build:phoenix-demo). The scenario is in the address (#recover-config), so
// Restart is a reload. There is no Moonraker: api.gcode is answered here and the status is written to the store.
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/onest/400.css';
import '@fontsource/onest/500.css';
import '@fontsource/onest/600.css';
import '@fontsource/onest/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import { createApp, watch } from 'vue';
import '../../style.css';
import '../../panel.css';
import { api } from '../../api/moonraker';
import { i18n, loadLang } from '../../i18n';
import { state } from '../../store';
import { PHOENIX_FIXTURES } from '../phoenixFixtures';
import { phoenixSim } from '../phoenixSim';
import DemoPage from './DemoPage.vue';

const scenario = Object.hasOwn(PHOENIX_FIXTURES, location.hash.slice(1)) ? location.hash.slice(1) : 'recover';
const DEMO_SETTLE = 5; // seconds; a printer waits 15 by default
const heater = (temperature) => ({ temperature, target: 0, can_extrude: true });
state.connected = true;
state.klippy = 'ready';
state.objects = ['phoenix', 'extruder', 'heater_bed', 'heater_generic chamber'];
state.status = {
  phoenix: structuredClone(PHOENIX_FIXTURES[scenario]),
  extruder: heater(26),
  heater_bed: heater(24),
  'heater_generic chamber': heater(24),
  print_stats: { state: 'error' },
  configfile: { settings: { extruder: { max_temp: 300 } } },
};
// kept over Restart, as the language is
const THEME = 'phoenix-demo-theme';
try {
  state.settings.theme = localStorage.getItem(THEME) || state.settings.theme;
} catch {}
watch(
  () => state.settings.theme,
  (theme) => {
    try {
      localStorage.setItem(THEME, theme);
    } catch {}
  },
);
state.phoenixOpen = true;

const pushStatus = (o) => {
  for (const [k, v] of Object.entries(o)) Object.assign(state.status[k], v);
};
const phoenix = phoenixSim(state.status, { pushStatus, emitLines: () => {}, settle: DEMO_SETTLE });
api.gcode = async (script) => {
  // the wizard for older modules heats the nozzle with the normal heater command
  const heat = script.match(/^SET_HEATER_TEMPERATURE HEATER=extruder TARGET=(\d+)$/);
  if (heat) pushStatus({ extruder: { target: +heat[1] } });
  else if (script === 'TURN_OFF_HEATERS')
    pushStatus({ extruder: { target: 0 }, heater_bed: { target: 0 }, 'heater_generic chamber': { target: 0 } });
  else await phoenix(script);
};

loadLang(i18n.lang).then(() => createApp(DemoPage, { scenario, settle: DEMO_SETTLE }).mount('#app'));
