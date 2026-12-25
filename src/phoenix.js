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

// ---- what the module says, in the user's language ----
// Phoenix writes plain English and gives warnings and blockers a stable code. The sentence is picked by the code; the
// names and numbers inside the module's text are kept as `detail` (or put into the sentence). A code this page does
// not know shows the module's text as it comes.
const part = (text, pattern) => String(text ?? '').match(pattern)?.[1] || '';
// the reasons of phoenix_homing.py, as whole sentences
const HOMING_RISKS = [
  [/also homes Z/, () => t('The homing macro also homes Z, and X and Y have no endstop switches.')],
  [/sets the Z position/, () => t('The homing macro sets the Z position, and X and Y have no endstop switches.')],
  [/moves Z down/, () => t('The homing macro moves Z down, and X and Y have no endstop switches.')],
  [/cannot be read/, () => t('The homing macro cannot be read, and X and Y have no endstop switches.')],
  [
    /homing macro runs (\S+)/,
    (name) => t('The homing macro runs {name}, and X and Y have no endstop switches.', { name }),
  ],
  [/home_xy: False/, () => t('Homing is switched off in the Phoenix configuration (home_xy: False).')],
  [/PHOENIX_HOME_XY/, () => t('Homing was switched off with PHOENIX_HOME_XY.')],
];
function noHomingReason(text) {
  for (const [pattern, sentence] of HOMING_RISKS) {
    const found = String(text).match(pattern);
    if (found) return sentence(found[1]);
  }
  return part(text, /not homed(?:, | \()(.+?)\)?\. The saved/);
}
export const noParkText = (homes) =>
  homes
    ? t('No park point is saved. After homing the head stays where homing leaves it; clean the nozzle there.')
    : t('No park point is saved. The head stays above the part; clean the nozzle there.');
const WARNINGS = {
  config_changed: (s) =>
    /old Phoenix version/.test(s)
      ? {
          text: t('This record is from an older Phoenix. It cannot show whether the printer settings changed.'),
          advice: t('You can continue if you did not change the motion settings of the printer since.'),
        }
      : {
          text: t('The printer settings changed since this print. It continues with the new ones.'),
          detail: part(s, /: (.+)\.$/),
          advice: t('You can continue if the axes still move the way they did.'),
        },
  mesh_not_exact: () => ({
    text: t('The bed mesh of this print could not be restored exactly. The closest one is used.'),
  }),
  state_partial: () => ({ text: t('A few saved print settings are unknown to this Klipper and are left out.') }),
  accessory_missing: (s) => ({
    text: t('A heater or fan of this print no longer exists and is skipped.'),
    detail: part(s, /not restored: (.+)\.$/),
  }),
  exclusion_skipped: (s) => ({
    text: t('An object you excluded could not be excluded again. It will be printed.'),
    detail: part(s, /printed: (.+)\.$/),
  }),
  xy_not_homed: (s) => ({
    text: t('X and Y are not homed on this printer. The saved position is used, so do not move the head by hand.'),
    detail: noHomingReason(s),
  }),
  xy_uncertain: () => ({
    text: t('Klipper restarted while the head was moving sideways. The print may continue in the wrong place.'),
  }),
  lift_interrupted: (s) => ({
    text: t('Klipper restarted while the nozzle was moving up or down. The print may continue up to {n} mm too high.', {
      n: part(s, /up to ([\d.]+) mm/) || '?',
    }),
  }),
  z_unheld: () => ({
    text: t(
      'The motors were off while the nozzle was above the print. Check that the nozzle is still above the part before you continue. If the bed or the gantry sank, delete the record.',
    ),
  }),
  no_park_point: (s, homes) => ({ text: noParkText(homes) }),
  clearance_reduced: (s) => ({
    text: t('The print is close to the top of the Z travel. The nozzle passes only {n} mm above it.', {
      n: part(s, /only ([\d.]+) mm/) || '?',
    }),
  }),
  heater_slow: (s) => ({
    text: t('A heater did not get warm enough in time. The print continues without waiting for it.'),
    detail: part(s, /^(.+?) did not reach/),
  }),
  storage_failed: () => ({
    text: t('The recovery state cannot be saved to disk. After a restart Phoenix would not know how far it got.'),
  }),
  // recorded with the print; the dashboard card shows the same lines while it is being printed
  skew: () => ({ text: t('Skew correction is not restored in a recovery.') }),
  thermal_z: () => ({ text: t('Thermal Z adjustment: a recovered print can sit slightly off.') }),
  bed_tilt: () => ({ text: t('A bed tilt calibration that was not saved is lost after a restart.') }),
  mesh_offset: () => ({ text: t('The bed mesh offset is not restored in a recovery.') }),
  extra_axis: () => ({ text: t('The position of the extra axis is not restored in a recovery.') }),
  accessory_unreadable: () => ({ text: t('A fan or heater could not be read and is not restored in a recovery.') }),
};
export function warningText({ code, text } = {}, homes = true) {
  // a setting that failed while the print was being put back; the same sentence under several codes
  const setting = part(text, /^The setting of (.+) could not be restored/);
  if (setting) return { text: t('A setting of this print could not be restored.'), detail: setting, advice: '' };
  const known = Object.hasOwn(WARNINGS, code) ? WARNINGS[code](text, homes) : { text: text || code };
  return { detail: '', advice: '', ...known };
}

const DELETE_ONLY = () => t('This record can only be deleted.');
const AFTER_RESTART = () => t('Fix the cause and restart Klipper, or delete the record.');
const SAME_FILE = () => t('Put the original file back and you can recover it here.');
const BLOCKERS = {
  no_checkpoint: () => ({
    text: t('The print stopped before Phoenix saved a recovery point.'),
    hint: DELETE_ONLY(),
  }),
  file_missing: (s) => ({
    text: t('The G-code file is no longer on the printer.'),
    detail: part(s, /^(.+) is no longer/) || part(s, /cannot be read: (.+)\.$/),
    hint: SAME_FILE(),
  }),
  file_changed: (s) => ({
    text: t('The G-code file is not the one that was being printed.'),
    detail: part(s, /^(.+) is not the file/),
    hint: SAME_FILE(),
  }),
  record_invalid: (s) => ({ text: t('The saved record cannot be used.'), detail: s, hint: DELETE_ONLY() }),
  unsupported_printer: (s) => ({
    text: t('Phoenix cannot recover prints on this printer.'),
    detail: s,
    hint: AFTER_RESTART(),
  }),
  no_room: (s) => ({
    text: t('There is not enough Z travel left to lift the nozzle: only {n} mm above the print.', {
      n: part(s, /only ([\d.]+) mm/) || '?',
    }),
    hint: AFTER_RESTART(),
  }),
  out_of_range: (s) => ({
    text: t('The saved position is outside the travel limits of the printer.'),
    detail: part(s, /saved (\w position \(.+?\))/),
    hint: AFTER_RESTART(),
  }),
  z_changed: (s) => ({
    text: t('Homing X and Y changed the Z position, so the height of the print is lost.'),
    detail: s,
    hint: DELETE_ONLY(),
  }),
  z_homing: () => ({
    text: t('The homing routine of this printer tried to home Z above the print. Phoenix stopped it.'),
    hint: DELETE_ONLY(),
  }),
  position_lost: () => ({
    text: t(
      'Klipper stopped while an older Phoenix was moving the head. The X and Y position is lost, and X and Y cannot be homed.',
    ),
    hint: t(
      'If homing X and Y is switched off, switch it on: set home_xy: True under [phoenix] in the config and restart Klipper, or run PHOENIX_HOME_XY MODE=G28 CONFIRM=1 in the console. Otherwise delete the record.',
    ),
  }),
  print_running: () => ({
    text: t('Another print is running. This one can be recovered only while nothing else prints.'),
  }),
};
export function blockerText({ code, text } = {}) {
  const known = Object.hasOwn(BLOCKERS, code) ? BLOCKERS[code](text) : { text: text || code, hint: AFTER_RESTART() };
  return { detail: '', hint: '', final: known.hint === DELETE_ONLY(), ...known };
}
export const otherPrintRuns = (s) => s?.recovery?.blocker?.code === 'print_running';

// why Auto pilot is off, by the module's code; a warning about the position itself is shown in full above it
const NO_AUTOPILOT = {
  checking: () => t('Phoenix is still checking the saved print.'),
  xy_not_homed: () => t('Not available: X and Y are not homed. Use Guided.'),
  xy_uncertain: () => t('Not available: the position is not certain. Use Guided.'),
  lift_interrupted: () => t('Not available: the height is not certain. Use Guided.'),
  z_unheld: () => t('Not available: the height is not certain. Use Guided.'),
};
export function autopilotReason(recovery) {
  const { autopilot_available, autopilot_reason: reason, autopilot_reason_code: code, blocker } = recovery || {};
  if (autopilot_available) return '';
  if (blocker) return blockerText(blocker).text;
  return NO_AUTOPILOT[code]?.() || reason || t('Not available for this print.');
}

// why the last step ended early; the module's other errors are shown as they come. `button`: what to press next
export function errorText(error, button = '', heaterName = (name) => name) {
  if (!error) return '';
  const heater = part(error, /^The target of (.+) was lowered/);
  if (heater === 'heater_bed')
    return t('The bed heater was turned down, so heating stopped. Press {button} to go on.', { button });
  if (heater === 'extruder')
    return t('The nozzle heater was turned down, so heating stopped. Press {button} to go on.', { button });
  if (heater)
    return t('{name} was turned down, so heating stopped. Press {button} to go on.', {
      name: heaterName(heater),
      button,
    });
  if (/^The motors were switched off/.test(error)) return t('The motors were switched off. Start the recovery again.');
  if (/^The homing routine tried to lower the nozzle/.test(error))
    return t(
      'The homing routine of this printer tried to lower the nozzle. Phoenix stopped it. Start the recovery again.',
    );
  if (/^Klipper has shut down/.test(error)) return t('Klipper has shut down. Restart it, then recover the print.');
  return error;
}

// what is wrong with the recording, or what of this print is not recorded: one line per code
const RECORDING_NOTES = {
  not_started: () => t('Recording has not started yet. Phoenix keeps trying.'),
  storage_failed: () => t('Recovery points cannot be saved. Phoenix keeps trying.'),
  sample_skipped: () => t('The last recovery point was skipped. Phoenix keeps trying.'),
  skew: () => WARNINGS.skew().text,
  thermal_z: () => WARNINGS.thermal_z().text,
  bed_tilt: () => WARNINGS.bed_tilt().text,
  mesh_offset: () => WARNINGS.mesh_offset().text,
  extra_axis: () => WARNINGS.extra_axis().text,
  accessory_unreadable: () => WARNINGS.accessory_unreadable().text,
};
export function recordingNotes(s) {
  const { recording_warning: warning, recording_warning_codes: codes } = s || {};
  if (!warning) return [];
  // the module's text covers all of its codes, so one unknown code shows it instead of the lines
  const known = codes?.length && codes.every((code) => Object.hasOwn(RECORDING_NOTES, code));
  return known ? codes.map((code) => RECORDING_NOTES[code]()) : [warning];
}

// ---- which screen the recovery window shows ----
// `recovery` is null while Phoenix is idle, starting or records an ordinary print; it stays at `resumed` until the
// recovered print ends. `attention`: Phoenix is blocked, but not because of the waiting print.
export function recoveryScreen(s) {
  const recovery = s?.recovery;
  if (recovery?.blocker) return 'blocked';
  if (s?.phase === 'blocked') return 'attention';
  if (s?.phase === 'recording') return recovery ? 'running' : 'recording';
  if (s?.phase === 'starting') return 'starting';
  if (!recovery || !s.phase || s.phase === 'idle') return 'none';
  return recovery.stage === 'offer' ? 'offer' : 'steps';
}
export const homesXY = (s) =>
  s?.home_xy !== 'off' && !(s?.recovery?.warnings || []).some((w) => ['xy_not_homed', 'xy_uncertain'].includes(w.code));
// Once the steps have begun only what matters at the printer stays: the position, and what turns up on the way. When
// the print runs again, what could not be put back.
const SHOWN_LATER = {
  steps: ['heater_slow', 'storage_failed'],
  running: ['exclusion_skipped', 'state_partial', 'accessory_missing', 'mesh_not_exact'],
};
export function recoveryWarnings(s) {
  const later = SHOWN_LATER[recoveryScreen(s)];
  return (s?.recovery?.warnings || [])
    .filter((w) => !later || w.position || later.includes(w.code))
    .map((w) => ({ ...w, ...warningText(w, homesXY(s)) }));
}
// not while the head moves, and not during another print: the module refuses both
const MOVING = ['lifting', 'homing', 'parking', 'returning'];
export function canDiscard(s, printing) {
  if (s?.busy || printing || otherPrintRuns(s)) return false;
  const screen = recoveryScreen(s);
  return (
    ['blocked', 'attention', 'offer'].includes(screen) || (screen === 'steps' && !MOVING.includes(s.recovery.stage))
  );
}
// The head can already be up before the lift: parked for a pause, or left there by a recovery that was interrupted.
// A Z-hop is far below a millimetre above the last point.
export function startsLifted(s) {
  const z = s?.plan?.assumed?.[2] ?? s?.assumed_position?.[2];
  const print = s?.checkpoints?.[0]?.machine_position?.[2];
  return z - print > 1;
}
// something goes on without a click, so closing the window changes nothing
export const isWorking = (s) =>
  recoveryScreen(s) === 'steps' &&
  (!!s.busy || s.recovery.mode === 'auto' || ['warming', 'heating', 'countdown', ...MOVING].includes(s.recovery.stage));
export const isMoving = (s) => MOVING.includes(s?.recovery?.stage);
// the heaters that TURN_OFF_HEATERS switches off, by their object names
export const heatersOn = (objects) =>
  Object.keys(objects || {}).filter(
    (name) => /^(extruder\d*|heater_bed|heater_generic .+)$/.test(name) && objects[name]?.target > 0,
  );
// Heating goes bed and chamber, then the bed soak, then the nozzle, so that it does not drip meanwhile
export function heatingPart({ nozzle, bed, extras = [] } = {}) {
  if (!nozzle?.saved || nozzle.target >= nozzle.saved - 0.5) return 'nozzle';
  if ([bed, ...extras].some((h) => h?.saved && h.current < h.saved - 2)) return 'bed';
  return bed?.saved ? 'soak' : 'nozzle';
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
  return computed(() => phoenixView(p.value, { known: phoenixKnown.value, since: since.value, demo: demoOn.value }));
}
const GOING = ['preparing', 'prepared', 'heating', 'returning'];
// one view per situation: tone (colour + icon, never colour alone), title, the line under it, the button, and while
// recording the notes about what a recovery could not bring back
export function phoenixView(s, { known = true, since = '', demo = false } = {}) {
  if (!known)
    return { tone: 'mu', icon: 'info', title: t('Unsupported version'), sub: 'API ' + (s.api_version ?? '?') };
  if (s.phase === 'detected')
    return {
      tone: 'wn',
      icon: 'warn',
      title: t('Interrupted print'),
      sub: s.filename || '',
      act: [t('Review recovery'), openWizard],
    };
  // the interrupted print only waits here, nothing needs attention
  if (otherPrintRuns(s))
    return {
      tone: 'mu',
      icon: 'info',
      title: t('Interrupted print'),
      sub: s.filename || '',
      act: [t('Open'), openWizard],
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
  if (demo)
    return { tone: 'ac', icon: 'play', title: t('Demo'), sub: t('Not a real print'), act: [t('Open'), openDemo] };
  if (s.phase === 'starting')
    return {
      tone: 'ac',
      icon: 'refresh',
      title: t('Phoenix is starting…'),
      sub: '',
      notes: recordingNotes(s),
      link: true,
    };
  const last = (s.checkpoints || [])[0];
  if (s.phase === 'recording')
    return {
      tone: 'ok',
      icon: 'check',
      title: t('Recording'),
      sub: last
        ? t('Saved {when}', { when: since }) + ' · Z ' + Number(last.gcode_position?.[2] ?? 0).toFixed(2)
        : t('Waiting for the first save'),
      notes: recordingNotes(s),
    };
  if (s.setup?.complete === false)
    return {
      tone: 'wn',
      icon: 'wrench',
      title: t('Setup needed'),
      sub: t('Prints are not protected yet'),
      act: [t('Finish setup'), openSetup],
    };
  return { tone: 'ok', icon: 'check', title: t('Ready'), sub: t('Records your next print'), link: true };
}

function blockedHint(error) {
  const { blocker } = ph.value.recovery || {};
  return (
    (blocker && blockerText(blocker).text) ||
    error ||
    t('Recovery stopped. Review the printer before doing anything else.')
  );
}
export function startPhoenix() {
  watch(
    () => {
      const s = ph.value;
      if (!hasPhoenix.value || s.api_version == null) return null;
      // an interrupted print that waits for another one to finish is not a problem to alert about
      return [s.api_version, otherPrintRuns(s) ? 'waiting' : s.phase, s.job_id, s.error];
    },
    (v) => {
      if (!v) return;
      const [ver, phase, job, err] = v;
      // a recovery already under way (after a reload or on another device): a way back into the wizard
      const going = GOING.includes(phase);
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
            ? blockedHint(err)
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
