import { describe, it, expect } from 'vitest';
import { hhCandidates, hhInstalled } from '../src/hhConsole.js';

const loc = (href) => new URL(href);

describe('Happy Hare Console', () => {
  it("is known from Moonraker's update manager", () => {
    expect(hhInstalled({ version_info: { 'happy-hare-console': {} } })).toBe(true);
    expect(hhInstalled({ version_info: { 'happy-hare': {} } })).toBe(false);
    expect(hhInstalled(null)).toBe(false);
  });
  it('is looked for on the ports its installer uses, on the selected printer', () => {
    expect(hhCandidates('', loc('http://salad.local/'))[0]).toBe('http://salad.local:8090/');
    const c = hhCandidates('192.168.0.209:7125', loc('http://vc4.local/'));
    expect([c[0], c.at(-1)]).toEqual(['http://192.168.0.209:8090/', 'http://192.168.0.209:8095/']);
  });
});
