import { describe, it, expect } from 'vitest';
import { aldisError, boardSteps, firmwareLine, shortVersion } from '../src/aldis.js';

describe('aldis firmware updates', () => {
  it('shortens versions', () => {
    expect(shortVersion('v2026.12.00-0-g122c70c8')).toBe('v2026.12.00');
    expect(shortVersion('v0.13.0-770-gce7002bed')).toBe('v0.13.0-770');
    expect(shortVersion('v0.13.0-770-gce7002bed-dirty')).toBe('v0.13.0-770');
    expect(shortVersion(null)).toBe('');
  });
  it('shows what an update brings', () => {
    const host = { checkout_version: 'v2027.01.00-0-gd13618c6' };
    const b = { running_version: 'v2026.12.00-0-g122c70c8', state: 'update_available' };
    expect(firmwareLine(b, host)).toBe('v2026.12.00 → v2027.01.00');
    expect(firmwareLine({ ...b, state: 'current' }, host)).toBe('v2026.12.00');
    expect(firmwareLine({ running_version: 'Beacon 2.1.0', state: 'update_available' }, host)).toBe('Beacon 2.1.0');
    expect(firmwareLine({ running_version: null, state: 'not_responding' }, host)).toBe('');
  });
  it('follows a run', () => {
    const m = (mcu, phase) => ({ mcu, phase, message: phase });
    const run = { messages: [m(null, 'stop-klipper'), m('mmu', 'build')] };
    expect(boardSteps(run, ['mmu', 'H36'])).toMatchObject({
      mmu: { phase: 'build', now: true },
      H36: { phase: 'wait', now: false },
    });
    run.messages.push(m('mmu', 'flash'), m('mmu', 'verify'), m('H36', 'build'));
    expect(boardSteps(run, ['mmu', 'H36'])).toMatchObject({
      mmu: { phase: 'done', now: false },
      H36: { phase: 'build', now: true },
    });
    // a page opened later does not know what it was started for
    expect(Object.keys(boardSteps(run))).toEqual(['mmu', 'H36']);
    expect(boardSteps(null)).toEqual({});
  });
  it("gives aldis's reason for a refusal", () => {
    expect(aldisError({ message: 'Agent aldis RPC error', data: { message: 'update already running' } })).toBe(
      'update already running',
    );
    expect(aldisError(new Error('timeout'))).toBe('timeout');
  });
});
