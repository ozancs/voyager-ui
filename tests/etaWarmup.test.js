// the smart ETA's warm-up (etaWarm.js): the time before the first extrusion, learned from past prints that heated
// the same way
import { describe, it, expect } from 'vitest';
import { learnWarm, warmFor, headStart, warmLeft } from '../src/etaWarm.js';

const job = (warm, chamber, bed = 100, filename = 'x.gcode', status = 'completed') => ({
  status,
  filename,
  total_duration: 3000 + warm,
  print_duration: 3000,
  metadata: { chamber_temp: chamber, first_layer_bed_temp: bed },
});
const hist = learnWarm([
  job(300, 0, 60),
  job(320, 0, 60),
  job(900, 50),
  job(1000, 50),
  job(1500, 60),
  job(1700, 60),
  job(2500, 70),
  job(50, 0, 60, 'x.gcode', 'cancelled'),
]);

describe('smart ETA: the warm-up before the first extrusion', () => {
  it('learns from finished prints only, with their chamber and bed', () => {
    expect(hist).toHaveLength(7);
    expect(hist[2]).toMatchObject({ warm: 900, chamber: 50, bed: 100 });
  });
  it('goes by prints that heated the chamber the same', () => {
    expect(warmFor(hist, 'a.gcode', { chamber_temp: 60 })).toMatchObject({ warm: 1700, basis: 'chamber', chamber: 60 });
    expect(warmFor(hist, 'a.gcode', { chamber_temp: 50 }).warm).toBe(1000);
  });
  it('without chamber heating only by prints without it', () => {
    expect(warmFor(hist, 'a.gcode', { first_layer_bed_temp: 60 })).toMatchObject({ warm: 320, chamber: 0 });
    expect(warmFor(learnWarm([job(900, 50), job(1000, 50)]), 'a.gcode', {})).toBeNull();
  });
  it('between the nearest chamber temperatures printed at', () => {
    expect(warmFor(hist, 'a.gcode', { chamber_temp: 55 })).toMatchObject({
      warm: 1350,
      basis: 'between',
      lo: 50,
      hi: 60,
    });
    expect(warmFor(hist, 'a.gcode', { chamber_temp: 80 })).toMatchObject({ warm: 2500, basis: 'below', lo: 70 });
    expect(warmFor(learnWarm([job(900, 50)]), 'a.gcode', { chamber_temp: 40 })).toBeNull();
  });
  it('the same file heated the same way wins', () => {
    const h = learnWarm([job(1200, 60, 100, 'a.gcode'), ...[job(1500, 60), job(1700, 60)]]);
    expect(warmFor(h, 'a.gcode', { chamber_temp: 60 })).toMatchObject({ warm: 1200, basis: 'file' });
  });
  it('is what is left of it while the start macro runs', () => {
    expect(warmLeft(300, { print_duration: 0, total_duration: 100 }, 'printing')).toBe(200);
    expect(warmLeft(300, { print_duration: 0, total_duration: 400 }, 'printing')).toBe(0);
    expect(warmLeft(300, { print_duration: 5, total_duration: 100 }, 'printing')).toBeNull();
    expect(warmLeft(300, { print_duration: 0, total_duration: 100 }, 'paused')).toBeNull();
    expect(warmLeft(null, { print_duration: 0, total_duration: 100 }, 'printing')).toBeNull();
  });
  it('does not take a long pause of an earlier print of the file for its warm-up', () => {
    const meta = { first_layer_bed_temp: 60 };
    const paused = learnWarm([job(3000, 0, 60, 'a.gcode'), job(240, 0, 60), job(250, 0, 60), job(245, 0, 60)]);
    expect(warmFor(paused, 'a.gcode', meta)).toMatchObject({ warm: 245, basis: 'chamber' });
    // somewhat longer is the file's own
    const own = learnWarm([job(400, 0, 60, 'a.gcode'), job(240, 0, 60), job(250, 0, 60)]);
    expect(warmFor(own, 'a.gcode', meta)).toMatchObject({ warm: 400, basis: 'file' });
  });
  it('shrinks the chamber share by the head start of a chamber already warm', () => {
    const h = learnWarm([job(300, 0), job(320, 0), job(1500, 60), job(1700, 60)]);
    const meta = { chamber_temp: 60, first_layer_bed_temp: 100 };
    const w = warmFor(h, 'a.gcode', meta); // 1700, of which 320 without the chamber
    expect(headStart(w, h, 'a.gcode', meta, 22)).toBe(w); // cold: as learned
    expect(headStart(w, h, 'a.gcode', meta, 60)).toMatchObject({ warm: 320, from: 60 }); // at target: no chamber share
    expect(headStart(w, h, 'a.gcode', meta, 42.5).warm).toBe(Math.round(320 + 1380 * 0.5));
    expect(headStart(w, h, 'a.gcode', { first_layer_bed_temp: 100 }, 50)).toBe(w); // no chamber asked for
  });
});
