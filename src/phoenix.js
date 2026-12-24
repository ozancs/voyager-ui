// Phoenix print recovery (a separate Klipper module, github: phoenix-for-klipper). Shown only on printers that
// have the `phoenix` object; its status arrives with the rest of the subscription (every listed object is
// subscribed in store.js). The UI only reads that status and sends the module's own commands, one per button:
// opening a toast, the wizard or a step never moves, heats or resumes anything.
// API v1 contract: phoenix-for-klipper/docs/API.md.
import { computed, watch, ref, onMounted, onBeforeUnmount } from 'vue';
import { state, S, gcode, toast, closeToast, notify, unnotify } from './store';
import { currentHost } from './printers';
import { t } from './i18n';

export const API = 1;
export const CHECKS = Object.freeze([
  'bed_attached',
  'axes_unmoved',
  'plate_unmoved',
  'nozzle_free',
  'path_clear',
  'uncertainty_accepted',
]);
// the two checks of Phoenix 0.5
export const RECOVERY_CHECKS = Object.freeze(['part_attached', 'path_clear']);

export const ph = computed(() => S('phoenix'));
export const hasPhoenix = computed(() => (state.objects || []).includes('phoenix'));
// an api_version this UI was not written for: show what it says, send nothing
export const phoenixKnown = computed(() => ph.value.api_version === API);

// ---- commands: built only from fixed words and checked numbers, never from file names or error text ----
export function checkCommand(item, checked) {
  if (![...CHECKS, ...RECOVERY_CHECKS].includes(item) || typeof checked !== 'boolean')
    throw new Error('Invalid checklist input');
  return `PHOENIX_CHECK ITEM=${item} VALUE=${checked ? 1 : 0}`;
}
export function selectCommand(index) {
  if (!Number.isSafeInteger(index) || index < 0) throw new Error('Invalid checkpoint index');
  return `PHOENIX_SELECT INDEX=${index}`;
}
export const allChecked = (s) => CHECKS.every((k) => s?.checks?.[k] === true);
export function canPrepare(s) {
  return (
    s?.api_version === API &&
    s.phase === 'detected' &&
    !s.busy &&
    !!s.profile_ready &&
    allChecked(s) &&
    s.home_xy !== 'needs_choice'
  );
}
export function canResume(s, cleaned, pathClear) {
  return s?.api_version === API && s.phase === 'prepared' && !s.busy && cleaned === true && pathClear === true;
}
// setup (backend 0.2, same API): the park point and the slicer acknowledgement; idle only, no motion or heat
export const SETUP_RECHECK = 'PHOENIX_SETUP PROMPT=0';
export const SETUP_SLICER = 'PHOENIX_SETUP_SLICER CONFIRM=1';
export function setupProfileCommand(s, { x, y, clearance, useCurrent = false, confirmed = false }) {
  if (s?.api_version !== API || s.phase !== 'idle' || s.busy || confirmed !== true) {
    throw new Error('Setup requires idle state and explicit profile confirmation');
  }
  const xy = useCurrent ? [] : [x, y];
  if (xy.some((v) => !Number.isFinite(v))) throw new Error('Invalid park coordinates');
  if (!Number.isFinite(clearance) || clearance <= 0) throw new Error('Invalid clearance');
  return `PHOENIX_SETUP_PROFILE ${useCurrent ? 'USE_CURRENT=1' : `X=${x} Y=${y}`} CLEARANCE=${clearance} CONFIRM=1`;
}
export const openSetup = () => (state.phoenixSetupOpen = true);
// empty-bed demo (backend 0.3): PHOENIX_DEMO itself does not move; the module shows its own guided dialog (the
// action:prompt dialog Voyager already renders) and every movement waits for a button there. `demo` is separate from
// the real recovery: the real phase stays idle, so no power-loss alert is ever raised for it.
export const DEMO = 'PHOENIX_DEMO';
export const demoOn = computed(() => !!ph.value.demo?.phase && ph.value.demo.phase !== 'off');
export const canDemo = (s) => s?.api_version === API && !!s.demo && s.phase === 'idle' && !s.busy;
export function openDemo() {
  state.phoenixSetupOpen = false;
  gcode(DEMO).catch(() => {}); // a refusal (printing, heaters on...) comes back from the module as an error toast
}
export const PREPARE = 'PHOENIX_PREPARE';
// Phoenix 0.4.16: a record saved by an older Phoenix cannot show which settings changed. The operator confirms
// that steppers, kinematics and travel limits are the same before ACCEPT_CONFIG=1 is sent; never sent on its own.
export function prepareCommand(s, configReviewed = false) {
  if (!canPrepare(s)) throw new Error('Recovery preparation is not ready');
  if (s.config_review_needed === true) {
    if (configReviewed !== true) throw new Error('Confirm the changed printer configuration first');
    return `${PREPARE} ACCEPT_CONFIG=1`;
  }
  return PREPARE;
}
// Phoenix 0.4.16, printers with homing_override: the owner says once whether G28 X Y homes only X and Y.
// Saved with the park point on the printer; never moves anything.
export function homeXYCommand(mode) {
  if (!['g28', 'off'].includes(mode)) throw new Error('Invalid homing choice');
  return `PHOENIX_HOME_XY MODE=${mode.toUpperCase()} CONFIRM=1`;
}
export const RESUME = 'PHOENIX_RESUME CLEANED=1 PATH_CLEAR=1';
export const DISCARD = 'PHOENIX_DISCARD CONFIRM=1';

// ---- recovery in Phoenix 0.5 and newer: `status.recovery` ----
// The module says which stage it is in and what it accepts right now (`can`); the page never works that out itself.
export const hasRecovery = computed(() => phoenixKnown.value && 'recovery' in ph.value);
export const canRecovery = (s, action) => s?.api_version === API && s.recovery?.can?.[action] === true;
function allow(s, action) {
  if (!canRecovery(s, action)) throw new Error('Recovery does not accept this step now');
}
// Auto pilot moves and heats by itself, so it is only built after the user confirmed the part and the path
export function recoverCommand(s, mode, confirmed = false) {
  allow(s, 'recover');
  if (mode === 'guided') return 'PHOENIX_RECOVER MODE=GUIDED';
  if (mode !== 'auto') throw new Error('Invalid recovery mode');
  if (s.recovery.autopilot_available !== true || confirmed !== true) throw new Error('Auto pilot is not confirmed');
  return 'PHOENIX_RECOVER MODE=AUTO CONFIRM=1';
}
const STAGE_COMMANDS = {
  lift: 'PHOENIX_LIFT',
  heat: 'PHOENIX_HEAT',
  resume: 'PHOENIX_RESUME',
  cancel: 'PHOENIX_CANCEL',
};
export function stageCommand(s, action) {
  if (!Object.hasOwn(STAGE_COMMANDS, action)) throw new Error('Invalid recovery step');
  allow(s, action);
  return STAGE_COMMANDS[action];
}
export function primeCommand(s, length) {
  allow(s, 'prime');
  if (![10, -2].includes(length)) throw new Error('Invalid prime length');
  return `PHOENIX_PRIME LENGTH=${length}`;
}
// The column of steps. What the printer accepts now decides the current one, so a wait that was cancelled shows its
// button again whatever stage it reports; while something runs nothing is accepted and the stage decides.
const STEPS = { guided: ['check', 'lift', 'heat', 'prime', 'print'], auto: ['lift', 'heat', 'clean', 'print'] };
const STEP_AT = {
  offer: 'check',
  checks: 'check',
  ready: 'lift',
  warming: 'lift',
  lifting: 'lift',
  homing: 'lift',
  parking: 'lift',
  parked: 'heat',
  heating: 'heat',
  heated: 'prime',
  primed: 'print',
  countdown: 'prime',
  returning: 'print',
};
// Auto pilot has no checks and does not prime: it cleans the nozzle instead
const AUTO_STEP = { check: 'lift', prime: 'clean' };
function currentStep({ mode, stage, heated, primed, can = {} }) {
  if (mode === 'auto') return stage === 'primed' ? 'clean' : AUTO_STEP[STEP_AT[stage]] || STEP_AT[stage];
  if (heated && (can.prime || can.resume)) return primed ? 'print' : 'prime';
  if (can.heat) return 'heat';
  if (can.lift) return 'lift';
  return STEP_AT[stage];
}
export function recoverySteps(recovery) {
  const steps = STEPS[recovery.mode === 'auto' ? 'auto' : 'guided'];
  // a stage this page does not know counts as the first step: Cancel stays on screen in any case
  const now = recovery.stage === 'resumed' ? steps.length : Math.max(0, steps.indexOf(currentStep(recovery)));
  return steps.map((id, i) => ({ id, state: i < now ? 'done' : i === now ? 'now' : 'next' }));
}

// ---- the alert: once per printer + job + phase + error ----
// Kept in sessionStorage, so a reload, a reconnect or a status update does not bring the same toast back; a new
// job, another phase or another printer (another address) does.
const SEEN = 'voyager-ui-phoenix-seen';
function seen() {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SEEN) || '[]'));
  } catch {
    return new Set();
  }
}
function remember(key) {
  const s = seen();
  s.add(key);
  try {
    sessionStorage.setItem(SEEN, JSON.stringify([...s].slice(-50)));
  } catch {}
}
let toastId = null;
export const openWizard = () => (state.phoenixOpen = true);
// what the Phoenix card and the Phoenix tile above the dashboard show: one view per situation, tone (colour + icon,
// never colour alone), title, the line under it, and the action (act) or the Setup link. Call in a component's setup.
export function usePhoenixView() {
  const p = ph;
  const now = ref(Date.now() / 1000);
  let tm;
  onMounted(() => (tm = setInterval(() => (now.value = Date.now() / 1000), 1000)));
  onBeforeUnmount(() => clearInterval(tm));
  const last = computed(() => (p.value.checkpoints || [])[0] || null);
  const since = computed(() => {
    if (!last.value?.saved_at) return '';
    const s = Math.max(0, now.value - last.value.saved_at);
    return s < 90 ? t('{n} s ago', { n: Math.round(s) }) : t('{n} min ago', { n: Math.round(s / 60) });
  });
  const setupDone = computed(() => p.value.setup?.complete !== false);
  const GOING = ['preparing', 'prepared', 'heating', 'returning'];
  // one view per situation: tone (colour + icon, never colour alone), title, the line under it, the button
  return computed(() => {
    const s = p.value;
    if (!phoenixKnown.value)
      return { tone: 'mu', icon: 'info', title: t('Unsupported version'), sub: 'API ' + (s.api_version ?? '?') };
    if (s.phase === 'detected')
      return {
        tone: 'wn',
        icon: 'warn',
        title: t('Interrupted print'),
        sub: s.filename || '',
        act: [t('Review recovery'), openWizard],
      };
    if (s.phase === 'blocked')
      return {
        tone: 'dg',
        icon: 'warn',
        title: t('Needs attention'),
        sub: '',
        act: [t('Review recovery'), openWizard],
      };
    if (GOING.includes(s.phase))
      return { tone: 'ac', icon: 'refresh', title: t('Recovering'), sub: '', act: [t('Open'), openWizard] };
    if (demoOn.value)
      return { tone: 'ac', icon: 'play', title: t('Demo'), sub: t('Not a real print'), act: [t('Open'), openDemo] };
    if (s.phase === 'recording')
      return {
        tone: 'ok',
        icon: 'check',
        title: t('Recording'),
        sub: last.value
          ? t('Saved {when}', { when: since.value }) + ' · Z ' + Number(last.value.gcode_position?.[2] ?? 0).toFixed(2)
          : t('Waiting for the first save'),
      };
    if (!setupDone.value)
      return {
        tone: 'wn',
        icon: 'wrench',
        title: t('Setup needed'),
        sub: t('Prints are not protected yet'),
        act: [t('Finish setup'), openSetup],
      };
    return { tone: 'ok', icon: 'check', title: t('Ready'), sub: t('Records your next print'), link: true };
  });
}

export function startPhoenix() {
  watch(
    () => {
      const s = ph.value;
      return hasPhoenix.value && s.api_version != null ? [s.api_version, s.phase, s.job_id, s.error] : null;
    },
    (v) => {
      if (!v) return;
      const [ver, phase, job, err] = v;
      // a recovery already under way (after a reload or on another device): a way back into the wizard
      const going = ['preparing', 'prepared', 'heating', 'returning'].includes(phase);
      if (!going && !['detected', 'blocked'].includes(phase)) {
        // recovered, discarded or a new print: the old alert has nothing left to say
        unnotify('phoenix:');
        if (toastId) closeToast(toastId);
        toastId = null;
        return;
      }
      const key = JSON.stringify([currentHost() || location.host, job, going ? 'going' : phase, err || '']);
      const blocked = phase === 'blocked';
      const msg = blocked
        ? t('Print recovery needs attention')
        : going
          ? t('Print recovery in progress')
          : t('Interrupted print detected');
      const hint =
        ver !== API
          ? t('Phoenix API version {v} is not supported by this Voyager version.', { v: ver })
          : blocked
            ? err || t('Recovery stopped. Review the printer before doing anything else.')
            : going
              ? t('Open it to see the current step.')
              : t('Possible power loss or restart. Review the print before recovering it.');
      const action = { label: t('Review recovery'), run: openWizard };
      unnotify('phoenix:');
      notify('phoenix:' + key, msg + ': ' + hint, blocked ? 'error' : going ? 'info' : 'warn', action);
      if (seen().has(key)) return;
      remember(key);
      if (toastId) closeToast(toastId);
      toastId = null;
      if (state.phoenixOpen) return; // the wizard is open and already shows it
      toastId = toast(msg, blocked ? 'error' : going ? 'info' : 'warn', { hint, ms: 0, action });
    },
    { immediate: true },
  );
}
