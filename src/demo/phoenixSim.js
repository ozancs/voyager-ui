// The Phoenix module's recovery, simulated: used by the fake Moonraker (mock.js) and by the standalone recovery demo.
// phoenixSim() returns the command handler; the state lives in status.phoenix, which decides whether it answers like
// Phoenix 0.5 (it has a `recovery` object) or like an older one. Temperatures rise much faster than on a printer.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const fail = (message) => {
  throw { code: 400, message };
};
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
const MOVING = ['lifting', 'homing', 'parking', 'returning'];
const SETTLE = 5; // seconds; the module's default is 15
const COUNTDOWN = 10;
const TICK = 500;
const RATE = { extruder: 14, heater_bed: 4, 'heater_generic chamber': 2 }; // °C per tick

export function phoenixSim(status, { pushStatus, emitLines }) {
  const p = () => status.phoenix;
  const r = () => p().recovery;
  const say = (text) => emitLines(['// Phoenix: ' + text]);
  const setTarget = (name, target) => pushStatus({ [name]: { target } });

  // the heaters climb to their targets; the recovery object repeats the numbers, like the module does
  const temps = () => {
    const read = (saved, name) => ({ current: status[name].temperature, target: status[name].target, saved });
    const { nozzle, bed, extras } = r().temps;
    return {
      nozzle: read(nozzle.saved, 'extruder'),
      bed: read(bed.saved, 'heater_bed'),
      extras: extras.map((x) => ({ name: x.name, ...read(x.saved, x.name) })),
    };
  };
  setInterval(() => {
    let changed = false;
    for (const [name, rate] of Object.entries(RATE)) {
      const h = status[name];
      if (h.temperature >= h.target - 0.5) continue;
      pushStatus({ [name]: { temperature: Math.min(h.target, h.temperature + rate) } });
      changed = true;
    }
    if (changed && r() && p().phase !== 'idle') set({}); // idle: the recovery was discarded
  }, TICK);
  const reached = (name, goal) => status[name].temperature >= goal - 2;

  // ---- Phoenix 0.5: one stage after the other ----
  function set(patch) {
    const next = { ...r(), ...patch, temps: temps() };
    const { stage, mode, blocker } = next;
    const guided = mode !== 'auto';
    const before = ['offer', 'checks', 'ready'].includes(stage);
    const hot = ['heated', 'primed'].includes(stage);
    next.can = {
      recover: before && !blocker,
      lift: stage === 'ready' && guided,
      heat: stage === 'parked' && guided,
      prime: hot && guided,
      resume: hot && guided,
      cancel: guided ? ['warming', 'heating'].includes(stage) : !before && !['returning', 'resumed'].includes(stage),
    };
    const ticked = (id) => next.checklist.find((c) => c.id === id).checked;
    pushStatus({
      phoenix: {
        recovery: next,
        phase: blocker ? 'blocked' : PHASE[stage],
        busy: MOVING.includes(stage),
        checks: { ...p().checks, bed_attached: ticked('part_attached'), path_clear: ticked('path_clear') },
        revision: p().revision + 1,
      },
    });
  }
  const homes = () => !r().warnings.some((w) => w.code === 'xy_not_homed');
  // Cancel ends a wait: it raises the number, and whatever was waiting sees that it is no longer the current one
  let run = 0;
  async function until(done) {
    const mine = run;
    while (mine === run && !done()) await wait(TICK);
    return mine === run;
  }
  async function lift() {
    setTarget('heater_bed', r().temps.bed.saved);
    if (!reached('extruder', r().release_temp)) {
      setTarget('extruder', r().release_temp);
      set({ stage: 'warming' });
      if (!(await until(() => reached('extruder', r().release_temp)))) return;
    }
    for (const [stage, ms] of [['lifting', 2500], ...(homes() ? [['homing', 4000]] : []), ['parking', 2500]]) {
      set({ stage });
      await wait(ms);
    }
    set({ stage: 'parked' });
    say('parked');
  }
  async function heat() {
    const saved = [
      ['extruder', r().temps.nozzle.saved],
      ['heater_bed', r().temps.bed.saved],
      ...r().temps.extras.map((x) => [x.name, x.saved]),
    ];
    for (const [name, goal] of saved) setTarget(name, goal);
    set({ stage: 'heating' });
    if (await until(() => saved.every(([name, goal]) => reached(name, goal)))) set({ stage: 'heated', heated: true });
  }
  async function resume() {
    set({ stage: 'returning', countdown: null });
    await wait(4500);
    pushStatus({ print_stats: { state: 'printing' } });
    set({ stage: 'resumed' });
    say('print resumed');
  }
  async function autopilot() {
    const at = (stage) => r().mode === 'auto' && r().stage === stage;
    await lift();
    if (at('parked')) await heat();
    if (!at('heated')) return;
    const mine = run;
    await wait(SETTLE * 1000);
    for (let left = COUNTDOWN; left > 0 && mine === run; left--) {
      set({ stage: 'countdown', countdown: left });
      await wait(1000);
    }
    if (mine === run) await resume();
  }
  const NEEDS = { LIFT: 'lift', HEAT: 'heat', PRIME: 'prime', RESUME: 'resume', CANCEL: 'cancel', RECOVER: 'recover' };
  function recoveryCommand(name, S) {
    if (NEEDS[name] && !r().can[NEEDS[name]]) fail(`PHOENIX_${name} is not available now`);
    let m;
    if (name === 'RECOVER' && /MODE=GUIDED/.test(S)) {
      set({ mode: 'guided', stage: r().checklist.every((c) => c.checked) ? 'ready' : 'checks' });
    } else if (name === 'RECOVER') {
      if (!/MODE=AUTO CONFIRM=1/.test(S)) fail('Auto pilot needs CONFIRM=1');
      if (!r().autopilot_available) fail(r().autopilot_reason);
      set({ mode: 'auto', stage: 'ready', checklist: r().checklist.map((c) => ({ ...c, checked: true })) });
      autopilot();
    } else if (name === 'CHECK' && (m = S.match(/ITEM=(\w+) VALUE=([01])$/))) {
      const checklist = r().checklist.map((c) => (c.id === m[1].toLowerCase() ? { ...c, checked: m[2] === '1' } : c));
      set({ checklist, stage: checklist.every((c) => c.checked) ? 'ready' : 'checks' });
    } else if (name === 'LIFT') lift();
    else if (name === 'HEAT') heat();
    else if (name === 'RESUME') resume();
    else if (name === 'PRIME') {
      const primed = r().primed || !/LENGTH=-/.test(S);
      return wait(1500).then(() => {
        set({ primed, stage: primed ? 'primed' : 'heated' });
        return 'ok';
      });
    } else if (name === 'CANCEL') {
      run++;
      // a movement that has started is finished first; a wait ends at once
      const back = { warming: 'ready', heating: 'parked', countdown: 'heated' }[r().stage];
      set({ mode: 'guided', countdown: null, ...(back && { stage: back }) });
    } else return undefined;
    return 'ok';
  }

  // ---- Phoenix before 0.5: phases with delays ----
  function legacyCommand(name, S) {
    let m;
    if (name === 'CHECK' && (m = S.match(/ITEM=(\w+) VALUE=([01])$/))) {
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
    let m;
    if (name === 'SELECT' && (m = S.match(/INDEX=(\d+)$/))) {
      if (p().phase !== 'detected') fail('PHOENIX_SELECT is only available while an interrupted print is detected');
      if (+m[1] >= p().checkpoints.length) fail('No such checkpoint');
      const checks = Object.fromEntries(Object.keys(p().checks).map((k) => [k, false]));
      pushStatus({ phoenix: { selected_index: +m[1], checks, revision: p().revision + 1 } });
      return 'ok';
    }
    if (name === 'DISCARD' && /CONFIRM=1$/.test(S)) {
      run++;
      pushStatus({
        phoenix: {
          phase: 'idle',
          job_id: null,
          filename: null,
          recovery_available: false,
          checkpoints: [],
          plan: null,
          error: null,
        },
      });
      return 'ok';
    }
    return r() ? recoveryCommand(name, S) : legacyCommand(name, S);
  };
}
