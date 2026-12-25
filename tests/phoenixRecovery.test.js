import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fileURLToPath } from 'node:url';
import { readSnapshots } from './phoenixSnapshots';

vi.mock('../src/store', () => ({
  state: {},
  S: () => ({}),
  gcode: vi.fn(),
  toast: vi.fn(),
  closeToast: vi.fn(),
  notify: vi.fn(),
  unnotify: vi.fn(),
}));
vi.mock('../src/printers', () => ({ currentHost: () => '' }));
vi.mock('../src/i18n', () => ({
  t: (s, values = {}) => s.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole),
}));

const {
  checkCommand,
  selectCommand,
  canRecovery,
  recoverCommand,
  stageCommand,
  primeCommand,
  recoverySteps,
  recoveryScreen,
  recoveryWarnings,
  warningText,
  blockerText,
  autopilotReason,
  errorText,
  recordingNotes,
  homesXY,
  heatingPart,
  canDiscard,
  phoenixView,
  heatersOn,
  startsLifted,
  isWorking,
} = await import('../src/phoenix.js');
const { PHOENIX_FIXTURES } = await import('../src/demo/phoenixFixtures.js');
const { phoenixSim } = await import('../src/demo/phoenixSim.js');

const status = (can, more = {}) => ({ api_version: 1, recovery: { can, autopilot_available: true, ...more } });

describe('Phoenix recovery commands', () => {
  it('builds a command only while the printer accepts it', () => {
    const all = status({ lift: true, heat: true, resume: true, cancel: true });
    expect(['lift', 'heat', 'resume', 'cancel'].map((a) => stageCommand(all, a))).toEqual([
      'PHOENIX_LIFT',
      'PHOENIX_HEAT',
      'PHOENIX_RESUME',
      'PHOENIX_CANCEL',
    ]);
    expect(() => stageCommand(status({ lift: false }), 'lift')).toThrow();
    expect(() => stageCommand(status({ 'lift\nG28': true }), 'lift\nG28')).toThrow();
    expect(() => stageCommand(status({ constructor: true }), 'constructor')).toThrow();
    expect(canRecovery({ ...all, api_version: 2 }, 'lift')).toBe(false);
    expect(canRecovery({ api_version: 1 }, 'lift')).toBe(false);
  });
  it('starts Auto pilot only when it is offered and confirmed', () => {
    const ok = status({ recover: true });
    expect(recoverCommand(ok, 'guided')).toBe('PHOENIX_RECOVER MODE=GUIDED');
    expect(recoverCommand(ok, 'auto', true)).toBe('PHOENIX_RECOVER MODE=AUTO CONFIRM=1');
    expect(() => recoverCommand(ok, 'auto')).toThrow();
    expect(() => recoverCommand(status({ recover: true }, { autopilot_available: false }), 'auto', true)).toThrow();
    expect(() => recoverCommand(status({ recover: false }), 'guided')).toThrow();
    expect(() => recoverCommand(ok, 'AUTO CONFIRM=1', true)).toThrow();
  });
  it('primes and retracts fixed lengths only', () => {
    const ok = status({ prime: true });
    expect(primeCommand(ok, 10)).toBe('PHOENIX_PRIME LENGTH=10');
    expect(primeCommand(ok, -2)).toBe('PHOENIX_PRIME LENGTH=-2');
    expect(() => primeCommand(ok, 50)).toThrow();
    expect(() => primeCommand(status({}), 10)).toThrow();
  });
  it('knows the two new checks', () => {
    expect(checkCommand('part_attached', true)).toBe('PHOENIX_CHECK ITEM=part_attached VALUE=1');
    expect(checkCommand('path_clear', false)).toBe('PHOENIX_CHECK ITEM=path_clear VALUE=0');
    expect(() => checkCommand('part_attached VALUE=1', true)).toThrow();
  });
});

describe('Phoenix recovery steps', () => {
  const now = (mode, stage) => recoverySteps({ mode, stage }).find((s) => s.state === 'now')?.id;
  it('follows the stage in both modes', () => {
    expect(['checks', 'ready', 'homing', 'parked', 'heating', 'heated', 'primed'].map((s) => now('guided', s))).toEqual(
      ['check', 'lift', 'lift', 'heat', 'heat', 'prime', 'print'],
    );
    expect(['warming', 'parking', 'heating', 'heated', 'countdown', 'returning'].map((s) => now('auto', s))).toEqual([
      'lift',
      'lift',
      'heat',
      'clean',
      'clean',
      'print',
    ]);
  });
  it('shows the button again when a cancelled wait keeps its stage', () => {
    const at = (stage, can, more) =>
      recoverySteps({ mode: 'guided', stage, can, ...more }).find((s) => s.state === 'now').id;
    expect(at('warming', { lift: true })).toBe('lift');
    expect(at('heating', { heat: true })).toBe('heat');
    expect(at('countdown', { prime: true, resume: true, heat: true }, { heated: true })).toBe('prime');
    expect(at('heated', { prime: true, resume: true }, { heated: true, primed: true })).toBe('print');
  });
  it('always has a current step, also for a stage it does not know', () => {
    for (const mode of [null, 'guided', 'auto'])
      for (const s of ['offer', 'checks', 'primed', 'countdown', 'something_new']) expect(now(mode, s)).toBeTruthy();
  });
  it('marks everything done once the print is back', () => {
    for (const mode of ['guided', 'auto'])
      expect(recoverySteps({ mode, stage: 'resumed' }).every((s) => s.state === 'done')).toBe(true);
  });
});

// The sentences are the ones in phoenix_recovery.py, phoenix_restore.py and phoenix_homing.py
describe('Phoenix warnings, blockers and errors', () => {
  const w = (code, text) => warningText({ code, text });
  it('keeps the names and numbers of the module', () => {
    expect(w('config_changed', 'Changed since the saved print: [printer], [stepper_x].').detail).toBe(
      '[printer], [stepper_x]',
    );
    expect(w('config_changed', 'This record is from an old Phoenix version and cannot show whether …')).toEqual({
      text: 'This record is from an older Phoenix. It cannot show whether the printer settings changed.',
      detail: '',
      advice: 'You can continue if you did not change the motion settings of the printer since.',
    });
    expect(w('accessory_missing', 'No longer on this printer, so not restored: heater_generic x, fan.').detail).toBe(
      'heater_generic x, fan',
    );
    expect(
      w('exclusion_skipped', 'Excluded objects that cannot be excluded again and will be printed: a_1.').detail,
    ).toBe('a_1');
    expect(w('heater_slow', 'heater_generic c did not reach 60 C in 10 minutes. The print …').detail).toBe(
      'heater_generic c',
    );
    expect(
      w('clearance_reduced', 'Close to the top of the Z travel: the nozzle passes only 1.4 mm above …').text,
    ).toContain('only 1.4 mm');
    expect(w('lift_interrupted', 'Klipper restarted … The print may continue up to 5.0 mm too high.').text).toContain(
      'up to 5.0 mm',
    );
    expect(w('state_partial', 'The setting of pressure advance could not be restored.').detail).toBe(
      'pressure advance',
    );
    const rest = 'The saved position is used, so do not move the head.';
    for (const [why, detail] of [
      [' (home_xy: False)', 'Homing is switched off in the Phoenix configuration (home_xy: False).'],
      [', as chosen with PHOENIX_HOME_XY', 'Homing was switched off with PHOENIX_HOME_XY.'],
      ...[
        ['also homes Z', 'also homes Z'],
        ['sets the Z position', 'sets the Z position'],
        ['moves Z down', 'moves Z down'],
        ['cannot be read', 'cannot be read'],
        ['runs PROBE_ACCURACY', 'runs PROBE_ACCURACY'],
      ].map(([risk, says]) => [
        `, because your homing macro ${risk} and X/Y are sensorless`,
        `The homing macro ${says}, and X and Y have no endstop switches.`,
      ]),
      [', for a new reason', 'for a new reason'],
    ])
      expect(w('xy_not_homed', `X and Y are not homed${why}. ${rest}`).detail).toBe(detail);
  });
  it('shows the text of a code it does not know', () => {
    expect(w('new_code', 'Something new.')).toEqual({ text: 'Something new.', detail: '', advice: '' });
    expect(w('constructor', 'x').text).toBe('x');
    expect(blockerText({ code: 'new_code', text: 'Stop.' }).text).toBe('Stop.');
  });
  it('says what a blocker is about', () => {
    const b = (code, text) => blockerText({ code, text });
    expect(b('file_missing', 'a b.gcode is no longer on the printer.').detail).toBe('a b.gcode');
    expect(b('file_missing', 'The G-code file cannot be read: no access.').detail).toBe('no access');
    expect(b('file_changed', 'a.gcode is not the file that was being printed.').detail).toBe('a.gcode');
    expect(b('no_room', 'There is not enough Z travel left to lift the nozzle: only 0.40 mm above …').text).toContain(
      'only 0.40 mm',
    );
    expect(b('out_of_range', 'The saved X position (310.00) is outside the travel limits …').detail).toBe(
      'X position (310.00)',
    );
    expect(b('z_changed', 'XY homing lowered Z.').detail).toBe('XY homing lowered Z.');
  });
  it('explains why Auto pilot is off', () => {
    expect(autopilotReason({ autopilot_available: true })).toBe('');
    const reason = (autopilot_reason_code, more) =>
      autopilotReason({ autopilot_reason_code, autopilot_reason: 'New reason.', ...more });
    expect(reason('xy_not_homed')).toMatch(/X and Y are not homed. Use Guided/);
    expect(reason('checking')).toContain('still checking');
    expect(reason('blocked', { blocker: { code: 'print_running', text: 'x' } })).toMatch(/^Another/);
    expect(reason('new_code')).toBe('New reason.');
    const lowered = (name) =>
      errorText(`The target of ${name} was lowered, so Phoenix stopped waiting.`, 'Heat', () => 'Chamber');
    expect(lowered('heater_bed')).toBe('The bed heater was turned down, so heating stopped. Press Heat to go on.');
    expect(lowered('heater_generic chamber')).toMatch(/^Chamber was turned down/);
    // Klipper adds where the move would have ended
    expect(errorText('The homing routine tried to lower the nozzle: 5.000 5.000 20.100 [0.000]')).toMatch(
      /Phoenix stopped it. Start the recovery again.$/,
    );
    expect(errorText('Klipper has shut down. Restart it to recover the print.')).toMatch(
      /^Klipper has shut down. Rest/,
    );
    expect(errorText('Anything else')).toBe('Anything else');
  });
  it('homes X and Y unless the status or a warning says otherwise', () => {
    const at = (home_xy, ...codes) => homesXY({ home_xy, recovery: { warnings: codes.map((code) => ({ code })) } });
    expect([at('g28'), at('macro', 'z_unheld', 'lift_interrupted')]).toEqual([true, true]);
    expect([at('off'), at('g28', 'xy_not_homed'), at('g28', 'xy_uncertain')]).toEqual([false, false, false]);
  });
  it('shows during the steps what the person at the printer needs', () => {
    const recovery = {
      stage: 'heating',
      warnings: ['config_changed', 'heater_slow', 'storage_failed', 'z_unheld'].map((code) => ({
        code,
        text: '',
        position: code === 'z_unheld',
      })),
    };
    const codes = (stage, phase) => recoveryWarnings({ phase, recovery: { ...recovery, stage } }).map((x) => x.code);
    expect(codes('offer', 'detected')).toHaveLength(4);
    expect(codes('heating', 'heating')).toEqual(['heater_slow', 'storage_failed', 'z_unheld']);
    expect(codes('resumed', 'recording')).toEqual(['z_unheld']);
  });
});

describe('Phoenix without a recovery', () => {
  it('finds the heaters that are still on, but not a fan', () => {
    const on = { target: 60 };
    expect(
      heatersOn({ extruder: { target: 0 }, heater_bed: on, 'heater_generic c': on, 'temperature_fan mcu': on }),
    ).toEqual(['heater_bed', 'heater_generic c']);
    expect(heatersOn({})).toEqual([]);
  });
  it('knows a head that is already up, and when the printer goes on by itself', () => {
    const at = (z, more) => ({ assumed_position: [0, 0, z], checkpoints: [{ machine_position: [0, 0, 20] }], ...more });
    // a Z-hop is not a lift; once the lift has begun its plan says where it started
    expect([at(20.6), at(25), at(25, { plan: { assumed: [0, 0, 20] } }), {}].map(startsLifted)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    const works = (stage, mode = 'guided') => isWorking({ phase: 'x', recovery: { stage, mode } });
    expect(['ready', 'parked', 'heated', 'offer', 'resumed'].some((s) => works(s))).toBe(false);
    expect(['warming', 'homing', 'heating'].every((s) => works(s)) && works('heated', 'auto')).toBe(true);
  });
  it('has a screen for every phase, also when `recovery` is null', () => {
    const at = (phase) => recoveryScreen({ api_version: 1, phase, recovery: null });
    expect(['idle', 'starting', 'recording', 'blocked', 'detected', undefined].map(at)).toEqual([
      'none',
      'starting',
      'recording',
      'attention',
      'none',
      'none',
    ]);
    expect(recoveryScreen({})).toBe('none');
    expect(recoveryWarnings({ phase: 'idle', recovery: null })).toEqual([]);
  });
  it('offers Discard only when the printer takes it', () => {
    const at = (stage, more) => ({ phase: 'detected', recovery: { stage }, ...more });
    expect(['offer', 'ready', 'heating', 'countdown'].every((s) => canDiscard(at(s), false))).toBe(true);
    expect(canDiscard(at('lifting'), false) || canDiscard(at('returning'), false)).toBe(false);
    expect(canDiscard(at('resumed', { phase: 'recording' }), false)).toBe(false);
    expect(canDiscard(at('heated', { busy: true }), false)).toBe(false);
    expect(canDiscard({ phase: 'blocked', recovery: null }, true)).toBe(false);
    expect(canDiscard({ phase: 'blocked', recovery: null }, false)).toBe(true);
    expect(canDiscard({ phase: 'idle', recovery: null }, false)).toBe(false);
  });
  it('shows on the card what is not recorded, one line per reason', () => {
    const notes = (recording_warning, recording_warning_codes) =>
      recordingNotes({ recording_warning, recording_warning_codes });
    expect(notes(null, [])).toEqual([]);
    expect(recordingNotes(PHOENIX_FIXTURES['recording-warning'])).toEqual([
      'Skew correction is not restored in a recovery.',
      'A fan or heater could not be read and is not restored in a recovery.',
    ]);
    expect(notes('Checkpoints cannot be saved: x.', ['storage_failed'])).toEqual([
      'Recovery points cannot be saved. Phoenix keeps trying.',
    ]);
    // a code this page does not know: the module's text, once and complete
    expect(notes('Skew. Something new.', ['skew', 'new_code'])).toEqual(['Skew. Something new.']);
    expect(notes('Something new.')).toEqual(['Something new.']);
    const view = (phase) =>
      phoenixView({ phase, recording_warning: 'Recording has …', recording_warning_codes: ['not_started'] });
    expect(view('starting')).toMatchObject({
      tone: 'ac',
      notes: ['Recording has not started yet. Phoenix keeps trying.'],
    });
    expect(view('recording').tone).toBe('ok');
  });
  it('names the part of the heating', () => {
    const at = (bed, nozzleTarget, chamber = 40) =>
      heatingPart({
        nozzle: { current: 150, target: nozzleTarget, saved: 240 },
        bed: { current: bed, target: 80, saved: 80 },
        extras: [{ current: chamber, target: 40, saved: 40 }],
      });
    expect([at(50, 150), at(80, 150, 20), at(79, 150), at(80, 240)]).toEqual(['bed', 'bed', 'soak', 'nozzle']);
  });
});

// the demo printer is what the wizard is reviewed against, so its flow is checked from the offer to the print
describe('Phoenix recovery on the demo printer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const printer = (name) => {
    const st = {
      phoenix: structuredClone(PHOENIX_FIXTURES[name]),
      extruder: { temperature: 26, target: 0 },
      heater_bed: { temperature: 24, target: 0 },
      'heater_generic chamber': { temperature: 24, target: 0 },
      print_stats: { state: 'error' },
    };
    const seen = [];
    const statuses = [];
    const pushStatus = (o) => {
      for (const [k, v] of Object.entries(o)) Object.assign(st[k], v);
      const stage = st.phoenix.recovery?.stage;
      if (stage && seen.at(-1) !== stage) seen.push(stage);
      if (stage && o.phoenix) statuses.push(structuredClone(st.phoenix));
    };
    return {
      st,
      seen,
      statuses,
      send: phoenixSim(st, { pushStatus, emitLines: () => {} }),
      r: () => st.phoenix.recovery,
    };
  };
  it('walks the guided steps', async () => {
    const { st, seen, send, r } = printer('recover');
    send(recoverCommand(st.phoenix, 'guided'));
    expect(() => stageCommand(st.phoenix, 'lift')).toThrow();
    send(checkCommand('part_attached', true));
    send(checkCommand('path_clear', true));
    send(stageCommand(st.phoenix, 'lift'));
    await vi.advanceTimersByTimeAsync(30000);
    expect(r().stage).toBe('parked');
    send(stageCommand(st.phoenix, 'heat'));
    await vi.advanceTimersByTimeAsync(30000);
    expect(r()).toMatchObject({ stage: 'heated', heated: true, primed: false });
    send(primeCommand(st.phoenix, 10));
    await vi.advanceTimersByTimeAsync(3000);
    expect(r().primed).toBe(true);
    send(stageCommand(st.phoenix, 'resume'));
    await vi.advanceTimersByTimeAsync(10000);
    expect(st.phoenix.phase).toBe('recording');
    expect(seen).toEqual(
      'checks ready warming lifting homing parking parked heating heated primed returning resumed'.split(' '),
    );
  });
  it('runs Auto pilot to the print, and Cancel hands over to Guided', async () => {
    const auto = printer('recover');
    auto.send(recoverCommand(auto.st.phoenix, 'auto', true));
    await vi.advanceTimersByTimeAsync(100000);
    expect(auto.r().stage).toBe('resumed');
    expect(auto.seen).toContain('countdown');
    expect(auto.seen).not.toContain('primed');

    const stopped = printer('recover');
    stopped.send(recoverCommand(stopped.st.phoenix, 'auto', true));
    while (stopped.r().stage !== 'countdown') await vi.advanceTimersByTimeAsync(500);
    stopped.send(stageCommand(stopped.st.phoenix, 'cancel'));
    await vi.advanceTimersByTimeAsync(30000);
    expect(stopped.r()).toMatchObject({ mode: 'guided', stage: 'heated', countdown: null });
    expect(stopped.st.extruder.target).toBe(240);
  });
  it('stops Auto pilot in the middle of a movement once that has ended', async () => {
    const p = printer('recover');
    p.send(recoverCommand(p.st.phoenix, 'auto', true));
    while (p.r().stage !== 'homing') await vi.advanceTimersByTimeAsync(500);
    expect(() => stageCommand(p.st.phoenix, 'cancel')).toThrow(); // the window offers no Cancel now
    p.send('PHOENIX_CANCEL'); // from the console, or sent just before the movement began
    expect(p.r()).toMatchObject({ mode: 'auto', stage: 'homing' });
    await vi.advanceTimersByTimeAsync(20000);
    expect(p.r()).toMatchObject({ mode: 'guided', stage: 'parked' });
  });
  it('cancels or discards a movement that has not begun', async () => {
    const p = printer('recover');
    p.st.extruder.temperature = 200; // nothing to warm, so the lift comes at once
    guided(p);
    p.send('PHOENIX_LIFT');
    expect(p.r()).toMatchObject({ stage: 'lifting', can: { cancel: true } });
    expect(p.st.phoenix.busy).toBe(false);
    p.send(stageCommand(p.st.phoenix, 'cancel'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(p.r()).toMatchObject({ stage: 'ready', mode: 'guided' });

    p.send('PHOENIX_LIFT');
    await vi.advanceTimersByTimeAsync(30000);
    p.send('PHOENIX_HEAT');
    await vi.advanceTimersByTimeAsync(60000);
    p.send('PHOENIX_RESUME');
    p.send(stageCommand(p.st.phoenix, 'cancel'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(p.r()).toMatchObject({ stage: 'heated', heated: true });
    p.send('PHOENIX_RESUME');
    p.send('PHOENIX_DISCARD CONFIRM=1');
    await vi.advanceTimersByTimeAsync(5000);
    expect(p.st.phoenix).toMatchObject({ phase: 'idle', busy: false, recovery: null });
  });
  it('counts down as long as the printer is set to', async () => {
    const p = printer('recover');
    p.r().autopilot_countdown = 25;
    p.send(recoverCommand(p.st.phoenix, 'auto', true));
    while (p.r().stage !== 'countdown') await vi.advanceTimersByTimeAsync(500);
    expect(p.r().countdown).toBe(25);
    await vi.advanceTimersByTimeAsync(24000);
    expect(p.r().stage).toBe('countdown');
  });
  it('stays discarded while the heaters are still climbing', async () => {
    const { st, send } = printer('recover');
    send(recoverCommand(st.phoenix, 'auto', true));
    await vi.advanceTimersByTimeAsync(1000);
    expect(st.phoenix.recovery.stage).toBe('warming');
    send('PHOENIX_DISCARD CONFIRM=1');
    await vi.advanceTimersByTimeAsync(60000);
    expect(st.phoenix).toMatchObject({ phase: 'idle', recovery: null, job_id: null, checkpoints: [] });
    expect(() => send('PHOENIX_LIFT')).toThrow();
  });
  it('does not home when the printer cannot, and does not offer Auto pilot then', async () => {
    const { st, seen, send } = printer('recover-nohome');
    expect(() => recoverCommand(st.phoenix, 'auto', true)).toThrow();
    send(recoverCommand(st.phoenix, 'guided'));
    send(checkCommand('part_attached', true));
    send(checkCommand('path_clear', true));
    send(stageCommand(st.phoenix, 'lift'));
    await vi.advanceTimersByTimeAsync(30000);
    expect(seen).toContain('parked');
    expect(seen).not.toContain('homing');
  });
  const guided = (p) => {
    p.send(recoverCommand(p.st.phoenix, 'guided'));
    p.send(checkCommand('part_attached', true));
    p.send(checkCommand('path_clear', true));
  };
  it('heats the nozzle last', async () => {
    const p = printer('recover');
    guided(p);
    p.send('PHOENIX_LIFT');
    await vi.advanceTimersByTimeAsync(30000);
    p.send('PHOENIX_HEAT');
    while (p.st.extruder.target < 240) {
      expect(p.st.extruder.target).toBe(150);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(p.st.heater_bed.temperature).toBeGreaterThanOrEqual(78);
    expect(p.st['heater_generic chamber'].temperature).toBeGreaterThanOrEqual(38);
    expect(p.r().stage).toBe('heating');
  });
  it('ends a wait when a heater is lowered, in the stage before it', async () => {
    const p = printer('recover');
    guided(p);
    p.send('PHOENIX_LIFT');
    p.st.heater_bed.target = 0;
    await vi.advanceTimersByTimeAsync(500);
    expect(p.r().stage).toBe('ready');
    expect(p.st.phoenix.error).toContain('heater_bed');

    const auto = printer('recover');
    auto.send(recoverCommand(auto.st.phoenix, 'auto', true));
    while (auto.r().stage !== 'countdown') await vi.advanceTimersByTimeAsync(500);
    auto.st.extruder.target = 100;
    await vi.advanceTimersByTimeAsync(500);
    expect(auto.r()).toMatchObject({ stage: 'parked', mode: 'guided', heated: false, countdown: null });
  });
  it('asks for both checks again after another resume point was picked', async () => {
    const p = printer('recover');
    guided(p);
    p.send(selectCommand(1));
    expect(p.r()).toMatchObject({ stage: 'checks', autopilot_available: false });
    expect(p.r().checklist.some((c) => c.checked)).toBe(false);
    expect(autopilotReason(p.r())).toContain('still checking');
    await vi.advanceTimersByTimeAsync(500);
    expect(p.r().autopilot_available).toBe(true);
    expect(() => p.send(selectCommand(3))).toThrow(); // a lower layer
  });
  it('waits while another print runs', async () => {
    const p = printer('recover');
    p.st.print_stats.state = 'printing';
    await vi.advanceTimersByTimeAsync(500);
    expect(p.st.phoenix.phase).toBe('blocked');
    expect(p.r().blocker.code).toBe('print_running');
    expect(phoenixView(p.st.phoenix).tone).toBe('mu');
    p.st.print_stats.state = 'complete';
    await vi.advanceTimersByTimeAsync(500);
    expect(p.st.phoenix).toMatchObject({ phase: 'detected', error: null });
  });
  it('stays at resumed until the recovered print ends', async () => {
    const p = printer('recover');
    p.send(recoverCommand(p.st.phoenix, 'auto', true));
    await vi.advanceTimersByTimeAsync(200000);
    expect(recoveryScreen(p.st.phoenix)).toBe('running');
    p.st.print_stats.state = 'complete';
    await vi.advanceTimersByTimeAsync(500);
    expect(p.st.phoenix).toMatchObject({ phase: 'idle', recovery: null });
  });
  it('is parked where the lift ended without a park point, and heats before it resumes when needed', async () => {
    const p = printer('recover-nopark');
    guided(p);
    p.send('PHOENIX_LIFT');
    await vi.advanceTimersByTimeAsync(30000);
    expect(p.st.phoenix.plan.park.slice(0, 2)).toEqual(p.st.phoenix.assumed_position.slice(0, 2));
    p.send('PHOENIX_RESUME CLEANED=1 PATH_CLEAR=1');
    expect(p.r().stage).toBe('heating');
    await vi.advanceTimersByTimeAsync(60000);
    expect(p.r().stage).toBe('resumed');
  });

  // everything that follows from the stage has to be what the real module reports at the same stage
  it('reports each stage like the module', async () => {
    const shape = ({ recovery: r, ...s }) => ({
      phase: s.phase,
      busy: s.busy,
      recovery_available: s.recovery_available,
      plan: s.plan === null ? null : Object.keys(s.plan).sort(),
      checks: Object.values(s.checks).filter(Boolean).length,
      ticked: r.checklist.filter((c) => c.checked).length,
      can: r.can,
      heated: r.heated,
      primed: r.primed,
      keys: Object.keys(r).sort(),
    });
    const key = ({ busy, recovery: r }) =>
      [r.mode, r.stage, busy, r.primed, r.checklist.filter((c) => c.checked).length].join(' ');
    const directory = fileURLToPath(new URL('./fixtures/phoenix', import.meta.url));
    const real = new Map(
      readSnapshots(directory)
        .filter(({ name, status: s }) => /^(guided|autopilot)\.json/.test(name) && s.recovery)
        // Phoenix leaves Auto pilot for a moment when the recovered print ends
        .filter(({ name, status: s }) => !(name.startsWith('autopilot') && s.recovery.mode === 'guided'))
        .map(({ status: s }) => [key(s), shape(s)]),
    );
    const p = printer('recover');
    guided(p);
    p.send('PHOENIX_LIFT');
    await vi.advanceTimersByTimeAsync(30000);
    p.send('PHOENIX_HEAT');
    await vi.advanceTimersByTimeAsync(60000);
    for (const length of [10, -2]) {
      p.send(primeCommand(p.st.phoenix, length));
      await vi.advanceTimersByTimeAsync(3000);
    }
    p.send('PHOENIX_RESUME');
    await vi.advanceTimersByTimeAsync(10000);
    const auto = printer('recover');
    auto.send(recoverCommand(auto.st.phoenix, 'auto', true));
    await vi.advanceTimersByTimeAsync(200000);
    const compared = new Set();
    for (const s of [...p.statuses, ...auto.statuses]) {
      if (!real.has(key(s))) continue;
      expect(shape(s), key(s)).toEqual(real.get(key(s)));
      compared.add(key(s));
    }
    expect([...real.keys()].filter((k) => !compared.has(k) && !k.startsWith(' offer'))).toEqual([]);
  });
});
