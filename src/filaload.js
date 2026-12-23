// Filaload (Ozan's filament loader with several gates): when Klipper has the [filaload] section, its web panel gets
// a page and a dashboard card. The panel is served by Filaload's own bridge (port 8787) and the bridge takes
// commands only from its own page, with its own checks (path clear, one job at a time), so Voyager shows the panel in
// a frame instead of sending motor commands itself.
// The bridge answers only "/", so what to show goes in the hash: #card (the filament path alone, for the card) and
// #tab=N (the page on one of its tabs).
import { computed } from 'vue';
import { state, S } from './store';
import { api } from './api/moonraker';

export const hasFilaload = computed(() => state.objects.includes('filaload'));

// the address in [filaload_sensors]; without it (or when it only says "this machine") the selected printer's host
export function panelBase(cfg, host, loc = globalThis.location) {
  const own = String(cfg?.bridge_host || '').trim();
  const local = !own || /^(localhost|127\.|0\.0\.0\.0)/.test(own);
  const name = local ? new URL('http://' + (host || loc.host)).hostname : own;
  return `http://${name}:${Number(cfg?.bridge_port) || 8787}/`;
}
export const filaloadUrl = computed(() => panelBase(S('configfile').settings?.filaload_sensors, api.host));

// how many inlets see filament, or null while the controller is not connected
export const inlets = computed(() => {
  const s = S('filaload_sensors');
  if (!s.online || !Array.isArray(s.inlet)) return null;
  return { n: s.inlet.filter(Boolean).length, of: s.inlet.length };
});
