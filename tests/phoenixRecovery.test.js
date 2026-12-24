import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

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
vi.mock('../src/i18n', () => ({ t: (s) => s }));

const { checkCommand, canRecovery, recoverCommand, stageCommand, primeCommand, recoverySteps } =
  await import('../src/phoenix.js');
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
    const pushStatus = (o) => {
      for (const [k, v] of Object.entries(o)) Object.assign(st[k], v);
      const stage = st.phoenix.recovery.stage;
      if (seen.at(-1) !== stage) seen.push(stage);
    };
    return { st, seen, send: phoenixSim(st, { pushStatus, emitLines: () => {} }), r: () => st.phoenix.recovery };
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
    await vi.advanceTimersByTimeAsync(80000);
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
  it('stays discarded while the heaters are still climbing', async () => {
    const { st, send } = printer('recover');
    send(recoverCommand(st.phoenix, 'auto', true));
    await vi.advanceTimersByTimeAsync(1000);
    expect(st.phoenix.recovery.stage).toBe('warming');
    send('PHOENIX_DISCARD CONFIRM=1');
    await vi.advanceTimersByTimeAsync(60000);
    expect(st.phoenix.phase).toBe('idle');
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
});
