import { describe, it, expect } from 'vitest';
import { Moonraker } from '../src/api/moonraker.js';

describe('request timeouts', () => {
  it('waits hours for G-code, so a long PID tune or heat soak is not reported as failed', () => {
    expect(Moonraker.timeoutFor('printer.gcode.script')).toBeGreaterThanOrEqual(3 * 3600_000);
  });
  it('keeps the shorter limits for updates and plain requests', () => {
    expect(Moonraker.timeoutFor('machine.update.klipper')).toBe(30 * 60_000);
    expect(Moonraker.timeoutFor('server.info')).toBe(30_000);
  });
});
