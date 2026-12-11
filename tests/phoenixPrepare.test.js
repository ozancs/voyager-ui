import { describe, it, expect, vi } from 'vitest';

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

const { CHECKS, canPrepare, prepareCommand, homeXYCommand } = await import('../src/phoenix.js');

const ready = {
  api_version: 1,
  phase: 'detected',
  busy: false,
  profile_ready: true,
  checks: Object.fromEntries(CHECKS.map((k) => [k, true])),
};

describe('Phoenix prepare command', () => {
  it('sends the plain command when nothing needs review', () => {
    expect(prepareCommand(ready)).toBe('PHOENIX_PREPARE');
  });
  it('sends ACCEPT_CONFIG=1 only after the operator confirmed the changed configuration', () => {
    const review = { ...ready, config_review_needed: true };
    expect(() => prepareCommand(review)).toThrow();
    expect(prepareCommand(review, true)).toBe('PHOENIX_PREPARE ACCEPT_CONFIG=1');
  });
  it('waits for a homing choice in [phoenix]', () => {
    expect(canPrepare({ ...ready, home_xy: 'needs_choice' })).toBe(false);
    expect(canPrepare({ ...ready, home_xy: 'g28' })).toBe(true);
    expect(homeXYCommand('g28')).toBe('PHOENIX_HOME_XY MODE=G28 CONFIRM=1');
    expect(homeXYCommand('off')).toBe('PHOENIX_HOME_XY MODE=OFF CONFIRM=1');
    expect(() => homeXYCommand('G28 Z')).toThrow();
  });
});
