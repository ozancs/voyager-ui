import { describe, it, expect, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { readSnapshots } from './phoenixSnapshots';

globalThis.window ||= {};
vi.mock('../src/store', async () => {
  const { reactive, computed } = await import('vue');
  const state = reactive({ connected: true, klippy: 'ready', objects: ['phoenix'], status: {}, printing: false });
  return {
    state,
    S: (name) => state.status[name] || {},
    isPrinting: computed(() => state.printing),
    gcode: vi.fn(),
    setHeater: vi.fn(),
    toast: vi.fn(),
    closeToast: vi.fn(),
    notify: vi.fn(),
    unnotify: vi.fn(),
    fmtDate: (v) => String(v),
    fmtClock: (v) => String(v),
    prettyName: (v) => v,
  };
});
vi.mock('../src/i18n', () => ({
  t: (s, values = {}) => s.replace(/\{(\w+)\}/g, (whole, name) => values[name] ?? whole),
}));
vi.mock('../src/printers', () => ({ currentHost: () => '' }));

const { state } = await import('../src/store');
const phoenix = await import('../src/phoenix.js');
const { PHOENIX_FIXTURES } = await import('../src/demo/phoenixFixtures.js');
const { default: PhoenixWizard } = await import('../src/components/PhoenixWizard.vue');
const { default: PhoenixCard } = await import('../src/components/PhoenixCard.vue');
const { default: tr } = await import('../src/locales/tr.js');

const snapshots = readSnapshots(fileURLToPath(new URL('./fixtures/phoenix', import.meta.url)));
const demo = Object.entries(PHOENIX_FIXTURES)
  .filter(([, status]) => 'recovery' in status)
  .map(([name, status]) => ({ name: 'demo: ' + name, status }));

// stage: the step in Guided, the step in Auto pilot
const STEP = {
  checks: ['check'],
  ready: ['lift'],
  warming: ['lift', 'lift'],
  lifting: ['lift', 'lift'],
  homing: ['lift', 'lift'],
  parking: ['lift', 'lift'],
  parked: ['heat', 'heat'],
  heating: ['heat', 'heat'],
  heated: ['prime', 'clean'],
  primed: ['print'],
  countdown: ['prime', 'clean'],
  returning: ['print', 'print'],
};
function expectedScreen({ phase, recovery }) {
  if (!recovery) return { idle: 'none', starting: 'starting', recording: 'recording', blocked: 'attention' }[phase];
  if (recovery.blocker) return 'blocked';
  return { offer: 'offer', resumed: 'running' }[recovery.stage] || 'steps';
}
const TITLE = {
  detected: 'Interrupted print',
  preparing: 'Recovering',
  prepared: 'Recovering',
  heating: 'Recovering',
  returning: 'Recovering',
  recording: 'Recording',
  blocked: 'Needs attention',
};
async function render(component, status) {
  state.status.phoenix = status;
  const context = {};
  const html = await renderToString(createSSRApp(component), context);
  return html + Object.values(context.teleports || {}).join('');
}

it('has recorded statuses to check against', () => expect(snapshots.length).toBeGreaterThan(0));

describe.each([...snapshots, ...demo])('Phoenix status, $name', ({ status }) => {
  const recovery = status.recovery;
  it('leads to the right screen, step and texts', () => {
    const screen = phoenix.recoveryScreen(status);
    expect(screen).toBe(expectedScreen(status));
    if (screen === 'steps') {
      const steps = phoenix.recoverySteps(recovery);
      const step = STEP[recovery.stage][recovery.mode === 'auto' ? 1 : 0];
      expect(steps.filter((s) => s.state === 'now').map((s) => s.id)).toEqual([step]);
    }
    for (const w of recovery?.warnings || []) {
      const { text, detail } = phoenix.warningText(w);
      expect(tr).toHaveProperty([keyOf(text)]);
      if (['config_changed', 'xy_not_homed'].includes(w.code) && !/old Phoenix/.test(w.text))
        expect(detail).toBeTruthy();
      if (w.position) expect(phoenix.recoveryWarnings(status).map((x) => x.code)).toContain(w.code);
    }
    if (recovery?.blocker) expect(tr).toHaveProperty([keyOf(phoenix.blockerText(recovery.blocker).text)]);
    if (recovery) {
      expect(!phoenix.autopilotReason(recovery)).toBe(recovery.autopilot_available);
      // from `resumed` on the status shows the setting again, no longer what this recovery does
      if (screen !== 'running') expect(phoenix.homesXY(status)).toBe(status.home_xy !== 'off');
      for (const action of ['recover', 'lift', 'heat', 'prime', 'resume', 'cancel'])
        expect(phoenix.canRecovery(status, action)).toBe(recovery.can[action]);
    }
    const view = phoenix.phoenixView(status);
    if (TITLE[status.phase]) expect(view.title).toBe(TITLE[status.phase]);
  });
  it('is drawn by the new window and by the card', async () => {
    const html = await render(PhoenixWizard, status);
    expect(html).not.toMatch(/undefined|NaN|\[object/);
    expect(html).not.toContain('What is not known for sure'); // the window for an older Phoenix
    expect(html).toContain('Close');
    if (recovery?.stage === 'resumed') expect(html).toContain('The print is running again');
    expect(await render(PhoenixCard, status)).not.toMatch(/undefined|NaN|\[object/);
  });
});

it('says how to go on when an older Phoenix lost the position', async () => {
  const { status } = snapshots.find((s) => s.status.recovery?.blocker?.code === 'position_lost');
  const { text, hint, final } = phoenix.blockerText(status.recovery.blocker);
  expect(final).toBe(false);
  expect(tr).toHaveProperty([hint]);
  const html = await render(PhoenixWizard, status);
  for (const part of ['This print cannot be recovered right now', text, hint, 'Delete recovery record'])
    expect(html).toContain(part);
});

// the numbers in a sentence are filled in after the lookup
const NUMBERS = /up to [\d.?]+ mm|only [\d.?]+ mm/g;
const keyOf = (text) => text.replace(NUMBERS, (part) => part.replace(/[\d.?]+/, '{n}'));

it('gives a Phoenix without the recovery status the older window', async () => {
  for (const name of ['detected', 'prepared', 'blocked', 'review']) {
    expect('recovery' in PHOENIX_FIXTURES[name]).toBe(false);
    const html = await render(PhoenixWizard, PHOENIX_FIXTURES[name]);
    expect(html).toMatch(/Interrupted print detected|Clean and prime|Phoenix stopped this recovery/);
  }
});
