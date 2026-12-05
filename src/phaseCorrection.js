// Klipper phase correction (github.com/tetsu97/klipper-phase-correction): step-timing correction of the stepper
// motors' periodic error, calibrated with the accelerometer. Its web panel (calibrate, verify, reports) is a page
// that its installer serves at /phase-correction/ next to Mainsail or Fluidd. Voyager shows it on a page of its own
// when the printer has the plugin ([phase_correction] in the config). The installer only adds the page to the
// Mainsail and Fluidd nginx sites: on Voyager's own address it needs the same line, which the page explains when
// it is missing there.
import { ref, computed } from 'vue';
import { state } from './store';
import { api } from './api/moonraker';

export const hasPhaseCorrection = computed(() => state.objects.includes('phase_correction'));
// the panel's address on the selected printer, in Voyager's light or dark (it follows Mainsail's otherwise)
export const panelUrl = () => api.url('/phase-correction/');

// served: true / false when it could be checked (the same address as this page), null when not (another printer
// selected: its pages cannot be read from here, the frame shows whatever is there)
export const panelServed = ref(null);
export async function checkPanel() {
  const url = panelUrl();
  panelServed.value = null;
  if (new URL(url, location.href).origin !== location.origin) return;
  try {
    const r = await fetch(url, { cache: 'no-store' });
    panelServed.value = r.ok && /phase correction/i.test(await r.text());
  } catch {
    panelServed.value = false;
  }
}
