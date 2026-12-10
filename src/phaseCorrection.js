// Klipper phase correction (github.com/tetsu97/klipper-phase-correction): step-timing correction of the stepper
// motors' periodic error, calibrated with the accelerometer. Its web panel (calibrate, verify, reports) is a page
// that its installer serves at /server/phase-correction/ next to Mainsail or Fluidd (/phase-correction/ before it
// moved: on https a PWA service worker answered that path with the interface's own page). Voyager shows it on a page
// of its own when the printer has the plugin ([phase_correction] in the config). The installer only adds the page to
// the Mainsail and Fluidd nginx sites: on Voyager's own address it needs the same line, which the page explains when
// it is missing there.
import { ref, computed } from 'vue';
import { state, gcode, toast } from './store';
import { t } from './i18n';
import { api } from './api/moonraker';

export const hasPhaseCorrection = computed(() => state.objects.includes('phase_correction'));
const PATHS = ['/server/phase-correction/', '/phase-correction/'];
const panelPath = ref(PATHS[0]);
// the panel's address on the selected printer. nginx serves it, not Moonraker: the web address without the login
// token, also when Voyager talks to Moonraker's own port
export const panelUrl = () => api.webBase + panelPath.value;

// served: true / false when it could be checked (the same address as this page), null when not (another printer
// selected: its pages cannot be read from here, the frame shows the current path). An older install has only the
// old path.
export const panelServed = ref(null);
export async function checkPanel() {
  panelServed.value = null;
  panelPath.value = PATHS[0];
  if (new URL(panelUrl(), location.href).origin !== location.origin) return;
  for (const p of PATHS) {
    try {
      const r = await fetch(api.webBase + p, { cache: 'no-store' });
      if (r.ok && /phase correction/i.test(await r.text())) {
        panelPath.value = p;
        panelServed.value = true;
        return;
      }
    } catch {}
  }
  panelServed.value = false;
}

// ---- the dashboard card and the Calibrations tab: the plugin's status object (docs/status.md in its repository)

export const pcStatus = () => state.status.phase_correction || {};

// what the correction is doing, in one line: tone, icon, title, and the small line under it
export function pcState(s, results = {}) {
  const p = s.progress;
  const steppers = s.steppers || [];
  const active = steppers.filter((n) => s.active?.[n]).length;
  if (s.broken) return { tone: 'dg', icon: 'warn', title: 'Error', sub: s.broken };
  if (p) {
    const eta = p.eta == null ? '' : ' · ' + fmtEta(p.eta);
    return {
      tone: 'ac',
      icon: 'refresh',
      title: p.mode === 'verification' ? 'Verifying…' : p.mode === 'calibration' ? 'Calibrating…' : 'Measuring…',
      sub: `${p.stepper || ''} ${p.index ?? ''}/${p.total ?? ''}${eta}`.trim(),
      pct: p.total ? (100 * Math.max(0, (p.index || 1) - 1)) / p.total : 0,
    };
  }
  const res = steppers
    .filter((n) => Number.isFinite(results[n]))
    .map((n) => `${n.replace(/^stepper_/, '').toUpperCase()} ${fmtPct(results[n])}`)
    .join(' · ');
  if (s.enabled)
    return { tone: 'ok', icon: 'check', title: 'On', sub: res || `${active}/${steppers.length}`, motors: true };
  if (Object.keys(s.profile_problems || {}).length)
    return { tone: 'wn', icon: 'warn', title: 'Profile mismatch', sub: Object.keys(s.profile_problems).join(', ') };
  if (!s.saved) return { tone: 'mu', icon: 'motor', title: 'Not calibrated', sub: '' };
  return { tone: 'mu', icon: 'motor', title: 'Off', sub: res };
}
export const fmtEta = (sec) => {
  const v = Math.max(0, Math.round(sec));
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
};
// a change as the plugin's panel shows it: −85 % is 85 % less motor vibration
export const fmtPct = (x) => (Number.isFinite(x) ? `${x >= 0 ? '+' : '−'}${Math.abs(100 * x).toFixed(0)} %` : '–');

// a PAUSE outside a print (a filament runout seen while a macro moved the extruder) leaves [pause_resume] paused
// with nothing printing. The plugin counts that as printing and refuses every command; CLEAR_PAUSE moves nothing.
export const pcStuckPause = () =>
  !!state.status.pause_resume?.is_paused && !['printing', 'paused'].includes(state.status.print_stats?.state);
export const pcClearPause = () => gcode('CLEAR_PAUSE');

// ENABLE refuses without tables, and both wait for the motion queue, so not while printing or measuring
export const pcCanToggle = (s, printing) =>
  !s.broken && !s.progress && !printing && !pcStuckPause() && (s.enabled || !!s.saved);
export const pcToggle = (on) => gcode(on ? 'PHASE_CORRECTION_ENABLE' : 'PHASE_CORRECTION_DISABLE');
// a running calibration holds the G-code queue: the stop goes through the plugin's own endpoint
export async function pcStop() {
  try {
    await api.call('printer.phase_correction.stop', {});
    toast(t('Stops after this point'));
  } catch (e) {
    toast(e.message, 'error');
  }
}

// the newest verified change per motor (the headline "total" of the newest verify report that has it), from the
// reports in the plugin's results folder, as the plugin's Mainsail panel reads them. { stepper_x: -0.85, ... }
export const pcResults = ref({});
const VERIFY_SCHEMA = 3;
let loading = null;
export function loadPcResults() {
  return (loading ||= readResults().finally(() => (loading = null)));
}
async function readResults() {
  const s = pcStatus();
  if (!s.results_root) return;
  const dir = !s.results_path || s.results_path === '.' ? s.results_root : `${s.results_root}/${s.results_path}`;
  const wanted = s.steppers || [];
  const found = {};
  try {
    const r = await api.call('server.files.get_directory', { path: dir, extended: false });
    const files = (r.files || [])
      .filter((f) => /^verify-.*\.json$/.test(f.filename))
      .sort((a, b) => b.modified - a.modified)
      .slice(0, 8);
    for (const f of files) {
      if (wanted.length && wanted.every((n) => n in found)) break;
      const res = await api.fetch(`/server/files/${dir}/${encodeURIComponent(f.filename)}`);
      if (!res.ok) continue;
      const d = await res.json();
      if (d?.type !== 'verify' || d?.schema !== VERIFY_SCHEMA) continue;
      // the first compared arm against the reference (off/on by default)
      const sum = d.by_arm?.[d.arms?.[1]] || {};
      for (const [n, m] of Object.entries(sum)) {
        const c = m?.disp_harm?.total?.change;
        if (!(n in found) && Number.isFinite(c)) found[n] = c;
      }
    }
  } catch {
    return;
  }
  pcResults.value = found;
}
