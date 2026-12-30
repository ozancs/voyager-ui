// The Phoenix module's recovery, simulated: used by the fake Moonraker (mock.js) and by the standalone recovery demo.
// phoenixSim() returns the command handler; the state lives in status.phoenix, which decides whether it answers like
// Phoenix 0.5 (it has a `recovery` object) or like an older one. Temperatures rise much faster than on a printer.
import { demoPreview } from './phoenixFixtures';
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const PHASE = {
  offer: 'detected',
  checks: 'detected',
  ready: 'detected',
  warming: 'preparing',
  lifting: 'preparing',
  homing: 'preparing',
  parking: 'preparing',
  parked: 'prepared',
  heating: 'heating',
  heated: 'prepared',
  primed: 'prepared',
  countdown: 'prepared',
  returning: 'returning',
  resumed: 'recording',
};
const BEFORE_LIFT = ['offer', 'checks', 'ready'];
const PARKED = ['parked', 'heated', 'primed'];
const MOVING = ['lifting', 'homing', 'parking', 'returning'];
const WAITING = ['warming', 'heating', 'countdown'];
const POSITION_WARNINGS = ['xy_not_homed', 'xy_uncertain', 'lift_interrupted', 'z_unheld'];
// the six checks of Phoenix 0.4: four always read true, two mirror the new ones
const LEGACY_CHECKS = {
  bed_attached: 'part_attached',
  path_clear: 'path_clear',
  axes_unmoved: null,
  plate_unmoved: null,
  nozzle_free: null,
  uncertainty_accepted: null,
};
const LIFT = 5; // mm
const TICK = 500;
const ROOM = 24;
const RATE = { extruder: 14, heater_bed: 4, 'heater_generic chamber': 2 }; // °C per tick

// settle is the module's default (autopilot_settle), in seconds
export function phoenixSim(status, { pushStatus, emitLines, settle = 15 }) {
  const p = () => status.phoenix;
  const r = () => p().recovery;
  const modern = 'recovery' in p(); // null while nothing waits, so the key decides
  const say = (text) => emitLines(['// Phoenix: ' + text]);
  const setTarget = (name, target) => pushStatus({ [name]: { target } });

  setInterval(() => {
    for (const [name, rate] of Object.entries(RATE)) {
      const { temperature, target } = status[name];
      const goal = Math.max(target, ROOM);
      const next = temperature < goal ? Math.min(goal, temperature + rate) : Math.max(goal, temperature - 1);
      if (next !== temperature) pushStatus({ [name]: { temperature: next } });
    }
    if (r()) tick();
  }, TICK);

  // ---- Phoenix 0.5: one stage after the other, as in phoenix_recovery.py ----
  const stop = r()?.blocker || null; // a hard stop of the scenario; "another print" comes and goes
  let inspected = true; // false for a moment after another resume point was picked
  let holding = {}; // targets the current wait relies on
  let deadline = 0;
  let resumeWhenHeated = false;
  let priming = false;
  let moving = false; // the head really moves; until then a movement stage can be cancelled
  let plan = null;
  let error = null; // why the last step ended early

  const seconds = () => Date.now() / 1000;
  const temperature = (name) => status[name].temperature;
  const reached = (name, goal) => temperature(name) >= goal - 2;
  const saved = () => {
    const { nozzle, bed, extras } = r().temps;
    const all = { extruder: nozzle.saved, heater_bed: bed.saved };
    for (const x of extras) all[x.name] = x.saved;
    return Object.fromEntries(Object.entries(all).filter(([, goal]) => goal));
  };
  const temps = () => {
    const read = (name, goal) => ({ current: temperature(name), target: status[name].target, saved: goal });
    const { nozzle, bed, extras } = r().temps;
    return {
      nozzle: read('extruder', nozzle.saved),
      bed: read('heater_bed', bed.saved),
      extras: extras.map((x) => ({ name: x.name, ...read(x.name, x.saved) })),
    };
  };
  const printing = () => ['printing', 'paused'].includes(status.print_stats.state);
  const waiting = ({ stage, mode }) => WAITING.includes(stage) || (mode === 'auto' && stage === 'heated');
  const isBusy = (stage) => (moving && MOVING.includes(stage)) || priming;
  // why Auto pilot is not offered; null when it is
  function refusal({ blocker, warnings }) {
    if (blocker) return { code: 'blocked', text: blocker.text };
    if (!inspected) return { code: 'checking', text: 'Phoenix is still checking the saved print.' };
    return POSITION_WARNINGS.map((code) => warnings.find((w) => w.code === code)).find(Boolean) ?? null;
  }
  // the resting stage that an ended wait, or a movement that has not begun, falls back to
  function restingStage({ stage, mode, heated, primed }) {
    if (['warming', 'lifting'].includes(stage)) return 'ready';
    if (!waiting({ stage, mode }) && !MOVING.includes(stage)) return stage;
    return !heated ? 'parked' : primed ? 'primed' : 'heated';
  }
  function allowed({ stage, mode, blocker }) {
    const guided = mode !== 'auto';
    const hot = guided && ['heated', 'primed'].includes(stage);
    const can = {
      recover: BEFORE_LIFT.includes(stage),
      lift: stage === 'ready',
      heat: guided && stage === 'parked',
      prime: hot,
      resume: hot,
      cancel: waiting({ stage, mode }) || MOVING.includes(stage),
    };
    const free = !blocker && !isBusy(stage);
    return Object.fromEntries(Object.entries(can).map(([action, ok]) => [action, free && ok]));
  }
  // every change of the recovery goes through here: the rest of the status follows from it
  function set(patch, more = {}) {
    if (patch.stage) error = null;
    if (more.error) error = more.error;
    const next = { ...r(), ...patch, temps: temps() };
    const resumed = next.stage === 'resumed';
    next.blocker =
      stop ||
      (!resumed && printing()
        ? {
            code: 'print_running',
            text: 'Another print is running. This one can be recovered only while nothing else prints.',
          }
        : null);
    const refused = refusal(next);
    next.autopilot_available = !refused;
    next.autopilot_reason = refused?.text ?? null;
    next.autopilot_reason_code = refused?.code ?? null;
    next.can = allowed(next);
    const phase = next.blocker ? 'blocked' : PHASE[next.stage];
    const ticked = (id) => next.checklist.find((c) => c.id === id).checked;
    pushStatus({
      phoenix: {
        recovery: next,
        phase,
        busy: isBusy(next.stage),
        recovery_available: phase === 'detected',
        checks: Object.fromEntries(
          Object.entries(LEGACY_CHECKS).map(([old, id]) => [old, !resumed && (id === null || ticked(id))]),
        ),
        plan: BEFORE_LIFT.includes(next.stage) || resumed ? null : plan,
        ...more,
        error: next.blocker?.text ?? error,
        revision: p().revision + (Object.keys(patch).length ? 1 : 0),
      },
    });
  }
  // raises a target; a higher one set by the user stays
  function heatTo(name, goal) {
    if (status[name].target < goal) setTarget(name, goal);
    holding[name] = goal;
  }
  // a wait that cannot go on ends in the stage before it, in Guided, and says why
  function fail(message, heated) {
    resumeWhenHeated = false;
    set({ stage: restingStage({ ...r(), heated }), heated, mode: 'guided', countdown: null }, { error: message });
    emitLines(['!! Phoenix: ' + message]);
  }

  function tick() {
    const { stage } = r();
    if (stage === 'resumed') {
      if (['complete', 'cancelled'].includes(status.print_stats.state)) forget();
      else set({});
      return;
    }
    inspected = true;
    if (!waiting(r())) return set({});
    if (printing()) return fail('Another print is running.', r().heated);
    const lowered = Object.keys(holding).find((name) => status[name].target < holding[name] - 0.5);
    if (lowered) return fail(`The target of ${lowered} was lowered, so Phoenix stopped waiting.`, false);
    if (stage === 'warming' && reached('extruder', r().release_temp)) return lift();
    if (stage === 'heating') return watchHeating();
    if (stage === 'heated' && seconds() >= deadline) {
      const { autopilot_countdown } = r();
      deadline = seconds() + autopilot_countdown;
      return set({ stage: 'countdown', countdown: Math.ceil(autopilot_countdown) });
    }
    if (stage === 'countdown') {
      if (seconds() >= deadline) return comeBack();
      return set({ countdown: Math.ceil(deadline - seconds()) });
    }
    set({});
  }

  function makePlan() {
    const [x, y, z] = p().assumed_position;
    const target = p().checkpoints[p().selected_index].machine_position;
    const top = z + LIFT;
    return {
      assumed: [x, y, z],
      lift: [x, y, top],
      park: [...(p().profile_ready ? p().setup.park : [x, y]), top],
      above_target: [target[0], target[1], top],
      target,
      clearance: LIFT,
      clearance_reduced: false,
      position_source: p().analysis.position_source,
    };
  }
  function startLift() {
    holding = {};
    plan = makePlan();
    const { heater_bed: bed } = saved();
    if (bed) heatTo('heater_bed', bed);
    if (reached('extruder', r().release_temp)) return lift();
    heatTo('extruder', r().release_temp);
    set({ stage: 'warming' });
  }
  // The stage is shown a moment before the head moves; Cancel and Discard still win then
  async function beginMove(stage, patch = {}) {
    set({ stage, ...patch });
    await wait(0);
    if (r()?.stage !== stage) return false;
    moving = true;
    set({ stage });
    return true;
  }
  async function lift() {
    if (!(await beginMove('lifting'))) return;
    await wait(2500);
    if (p().home_xy !== 'off') {
      set({ stage: 'homing' });
      await wait(4000);
    }
    set({ stage: 'parking' });
    if (p().profile_ready) await wait(2500);
    moving = false;
    set({ stage: 'parked' });
    say('parked. Z was not homed; it keeps the saved height.');
    if (r().mode === 'auto' && r().autopilot_available) startHeating();
    else set({ mode: 'guided' });
  }
  // Bed and chamber first: the nozzle would drip at the park point meanwhile
  function startHeating() {
    holding = {};
    for (const [name, goal] of Object.entries(saved())) if (name !== 'extruder') heatTo(name, goal);
    set({ stage: 'heating', heated: false });
  }
  function watchHeating() {
    const { extruder: nozzle, ...others } = saved();
    if (!Object.entries(others).every(([name, goal]) => reached(name, goal))) return set({});
    if (nozzle) heatTo('extruder', nozzle);
    if (nozzle && !reached('extruder', nozzle)) return set({});
    if (resumeWhenHeated) return comeBack();
    deadline = seconds() + settle;
    set({ heated: true, stage: r().primed ? 'primed' : 'heated' });
  }
  async function comeBack() {
    resumeWhenHeated = false;
    if (!(await beginMove('returning', { heated: true, countdown: null }))) return;
    await wait(4500);
    pushStatus({ print_stats: { state: 'printing' } });
    // an older point was chosen: the newer ones are gone, a second recovery must not jump forward to them
    const checkpoints = p()
      .checkpoints.slice(p().selected_index)
      .map((c, index) => ({ ...c, index }));
    moving = false;
    set({ stage: 'resumed' }, { checkpoints, selected_index: 0 });
    say('print resumed.');
  }
  // discarded, or the recovered print ended
  function forget() {
    pushStatus({
      phoenix: {
        phase: 'idle',
        busy: false,
        job_id: null,
        filename: null,
        file_size: null,
        recovery_available: false,
        checkpoints: [],
        selected_index: 0,
        assumed_position: null,
        plan: null,
        error: null,
        ...(modern && {
          recovery: null,
          checks: Object.fromEntries(Object.keys(LEGACY_CHECKS).map((k) => [k, false])),
        }),
        revision: p().revision + 1,
      },
    });
  }

  function recoveryCommand(name, S) {
    if (name === 'DISCARD') {
      if (p().busy) refuse('Phoenix is still working. Wait for the current step to finish.');
      if (!/CONFIRM=1$/.test(S)) refuse('Use PHOENIX_DISCARD CONFIRM=1 to forget this recovery');
      forget();
      return 'ok';
    }
    if (!STEPS[name]) return undefined;
    // a movement holds the printer's command queue, so Cancel is answered only when it has ended
    if (name === 'CANCEL' && moving) return wait(100).then(() => recoveryCommand(name, S));
    if (p().busy) refuse('Phoenix is still working. Wait for the current step to finish.');
    if (!r() || r().stage === 'resumed') refuse('There is no interrupted print to recover.');
    return STEPS[name](S) ?? 'ok';
  }
  const refuse = (message) => {
    throw { code: 400, message: 'Phoenix 0.5.0: ' + message };
  };
  function need(...stages) {
    const { blocker, mode, stage } = r();
    if (blocker) refuse(blocker.text);
    if (mode === 'auto' && !BEFORE_LIFT.includes(stage))
      refuse('Auto pilot is running. Stop it first with PHOENIX_CANCEL.');
    if (stages.includes(stage)) return;
    if (['offer', 'checks'].includes(stage) && stages.includes('ready'))
      refuse('Confirm the two checks first: the part is stuck to the bed and nothing is in the way.');
    if (BEFORE_LIFT.includes(stage)) refuse('Lift and park the nozzle first.');
    refuse(`This step is not available now (stage: ${stage}).`);
  }
  const checklistStage = (list) => (list.every((c) => c.checked) ? 'ready' : 'checks');
  const checkAll = (checked) => r().checklist.map((c) => ({ ...c, checked }));
  const STEPS = {
    RECOVER(S) {
      need(...BEFORE_LIFT);
      if (!/MODE=AUTO/.test(S)) return void set({ mode: 'guided', stage: checklistStage(r().checklist) });
      if (!/CONFIRM=1/.test(S)) refuse('Auto pilot moves and heats by itself. Confirm with CONFIRM=1.');
      if (!r().autopilot_available) refuse('Auto pilot is not available: ' + r().autopilot_reason);
      set({ mode: 'auto', checklist: checkAll(true) });
      startLift();
    },
    CHECK(S) {
      need(...BEFORE_LIFT);
      const [, item, value] = S.match(/ITEM=(\w+) VALUE=([01])$/) || refuse('Unknown checklist item');
      const id = item.toLowerCase();
      const checklist = r().checklist.map((c) =>
        c.id === (LEGACY_CHECKS[id] ?? id) ? { ...c, checked: value === '1' } : c,
      );
      set({ mode: 'guided', checklist, stage: checklistStage(checklist) });
    },
    SELECT(S) {
      need(...BEFORE_LIFT);
      const index = Number(S.match(/INDEX=(\d+)$/)?.[1]);
      const point = p().checkpoints[index];
      if (!point) refuse('Checkpoint index out of range');
      if (!point.selectable) refuse('That point is on a lower layer.');
      inspected = false;
      const stage = r().stage === 'offer' ? 'offer' : 'checks';
      set({ checklist: checkAll(false), stage }, { selected_index: index, resume_preview: demoPreview(point) });
    },
    LIFT() {
      need('ready');
      startLift();
    },
    HEAT() {
      need(...PARKED);
      startHeating();
    },
    async PRIME(S) {
      need(...PARKED);
      const length = Number(S.match(/LENGTH=(-?[\d.]+)/)?.[1] ?? 10);
      priming = true;
      set({});
      await wait(1500);
      priming = false;
      const { heated } = r();
      const primed = r().primed || length > 0;
      set({ primed, stage: !heated ? 'parked' : primed ? 'primed' : 'heated' });
      return 'ok';
    },
    // one command is enough for older interfaces: it heats first when that is still needed
    RESUME() {
      need(...PARKED);
      const { extruder, heater_bed } = saved();
      if (r().heated && reached('extruder', extruder ?? 0) && reached('heater_bed', heater_bed ?? 0)) {
        if (extruder) heatTo('extruder', extruder);
        if (heater_bed) heatTo('heater_bed', heater_bed);
        return void comeBack();
      }
      resumeWhenHeated = true;
      startHeating();
    },
    // a wait, or a movement that has not begun, ends at once; the heaters stay on
    CANCEL() {
      if (!r().can.cancel) refuse('There is nothing to cancel.');
      resumeWhenHeated = false;
      set({ mode: 'guided', countdown: null, stage: restingStage(r()) });
    },
  };
  STEPS.PREPARE = STEPS.LIFT;

  // ---- Phoenix before 0.5: phases with delays ----
  function legacyCommand(name, S) {
    const fail = (message) => {
      throw { code: 400, message };
    };
    let m;
    if (name === 'SELECT' && (m = S.match(/INDEX=(\d+)$/))) {
      if (p().phase !== 'detected') fail('PHOENIX_SELECT is only available while an interrupted print is detected');
      if (+m[1] >= p().checkpoints.length) fail('No such checkpoint');
      const checks = Object.fromEntries(Object.keys(p().checks).map((k) => [k, false]));
      pushStatus({ phoenix: { selected_index: +m[1], checks, revision: p().revision + 1 } });
    } else if (name === 'DISCARD' && /CONFIRM=1$/.test(S)) {
      forget();
    } else if (name === 'CHECK' && (m = S.match(/ITEM=(\w+) VALUE=([01])$/))) {
      if (p().phase !== 'detected') fail('Checks can only change while an interrupted print is detected');
      const k = m[1].toLowerCase();
      if (!(k in p().checks)) fail('Unknown check');
      pushStatus({ phoenix: { checks: { ...p().checks, [k]: m[2] === '1' }, revision: p().revision + 1 } });
    } else if (name === 'HOME_XY' && (m = S.match(/MODE=(G28|OFF) CONFIRM=1$/))) {
      pushStatus({ phoenix: { home_xy: m[1].toLowerCase(), revision: p().revision + 1 } });
    } else if (name === 'PREPARE') {
      if (p().phase !== 'detected') fail('Nothing to prepare');
      if (!p().profile_ready) fail('Recovery profile is not ready: review park_x, park_y and clearance in phoenix.cfg');
      if (!Object.values(p().checks).every(Boolean)) fail('All checks must be confirmed first');
      const [x, y, z] = p().assumed_position;
      const target = p().checkpoints[p().selected_index].machine_position;
      pushStatus({ phoenix: { phase: 'preparing', busy: true } });
      say('lifting and parking');
      return wait(3000).then(() => {
        const plan = {
          assumed: [x, y, z],
          lift: [x, y, z + 5],
          park: [10, 10, z + 5],
          above_target: [target[0], target[1], z + 5],
          target,
        };
        pushStatus({ phoenix: { phase: 'prepared', busy: false, plan } });
        say('parked. Clean the nozzle, then resume.');
        return 'ok';
      });
    } else if (name === 'RESUME') {
      if (p().phase !== 'prepared') fail('Recovery is not prepared');
      if (!/CLEANED=1/.test(S) || !/PATH_CLEAR=1/.test(S)) fail('CLEANED=1 and PATH_CLEAR=1 are required');
      pushStatus({ phoenix: { phase: 'heating', busy: true } });
      setTimeout(() => pushStatus({ phoenix: { phase: 'returning' } }), 4000);
      setTimeout(() => {
        pushStatus({
          phoenix: { phase: 'recording', busy: false, recovery_available: false },
          print_stats: { state: 'printing' },
        });
      }, 7000);
    } else return undefined;
    return 'ok';
  }

  // answers a recovery command; undefined for every other PHOENIX_ command
  return (S) => {
    const name = S.match(/^PHOENIX_(\w+)/)?.[1];
    return modern ? recoveryCommand(name, S) : legacyCommand(name, S);
  };
}
