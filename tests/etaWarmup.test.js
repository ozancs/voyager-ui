// the smart ETA's warm-up (etaWarm.js): the time before the first extrusion, learned from past prints
import { describe, it, expect } from 'vitest';
import { learnWarm, warmLeft } from '../src/etaWarm.js';

const job = (total, print, status = 'completed') => ({ status, total_duration: total, print_duration: print });

describe('smart ETA: the warm-up before the first extrusion', () => {
  it('learns the median of the last finished prints', () => {
    expect(learnWarm([job(4000, 3700), job(2400, 2000), job(9000, 3000), job(1300, 1000)])).toBe(400);
  });
  it('needs three prints, and leaves out cancelled ones', () => {
    expect(learnWarm([job(4000, 3700), job(2400, 2000), job(500, 100, 'cancelled')])).toBeNull();
    expect(learnWarm(null)).toBeNull();
  });
  it('is what is left of it while the start macro runs', () => {
    expect(warmLeft(300, { print_duration: 0, total_duration: 100 }, 'printing')).toBe(200);
    expect(warmLeft(300, { print_duration: 0, total_duration: 400 }, 'printing')).toBe(0);
  });
  it('does not apply once printing started, when paused, or without history', () => {
    expect(warmLeft(300, { print_duration: 5, total_duration: 100 }, 'printing')).toBeNull();
    expect(warmLeft(300, { print_duration: 0, total_duration: 100 }, 'paused')).toBeNull();
    expect(warmLeft(null, { print_duration: 0, total_duration: 100 }, 'printing')).toBeNull();
  });
});
