// the IDEX filament card's data (idex.js), with what a RatOS IDEX printer reports
import { describe, it, expect } from 'vitest';
import { idexMode, idexParts, idexShows, spoolPct, placeIdexCard, cameraUrls } from '../src/idex.js';

describe('IDEX', () => {
  it('reads the mode and the toolhead in use', () => {
    expect(idexMode({ carriage_0: 'PRIMARY', carriage_1: 'INACTIVE' })).toEqual({ mode: 'single', active: 0 });
    expect(idexMode({ carriage_0: 'INACTIVE', carriage_1: 'PRIMARY' })).toEqual({ mode: 'single', active: 1 });
    expect(idexMode({ carriage_0: 'PRIMARY', carriage_1: 'MIRROR' })).toEqual({ mode: 'mirror', active: 0 });
    expect(idexMode(undefined)).toEqual({ mode: 'single', active: 0 });
  });
  it('offers only what the printer has', () => {
    const none = idexParts(['dual_carriage', 'extruder1'], new Set());
    expect(Object.values(none).some(Boolean)).toBe(false);
    const p = idexParts(
      ['AFC_lane T0', 'AFC_lane T1', 'gcode_macro IDEX_PARK'],
      new Set(['CHANGE_TOOL', 'TOOL_UNLOAD']),
    );
    expect([p.lanes, p.load, p.park, p.join]).toEqual([true, true, true, false]);
  });
  it('shows its parts by default or as set', () => {
    expect([idexShows(undefined, 'mode'), idexShows({}, 'vaoc')]).toEqual([true, false]);
    expect([idexShows({ mode: false }, 'mode'), idexShows({ vaoc: true }, 'vaoc')]).toEqual([false, true]);
  });
  it('finds the nozzle camera on the printer', () => {
    const loc = new URL('http://idex.local/');
    const both = ['http://idex.local/webcam/?action=stream', 'http://idex.local:82/webcam/?action=stream'];
    expect(cameraUrls('', loc)).toEqual(both);
    expect(cameraUrls('http://idex.local', new URL('http://vc4.local/'))).toEqual(both);
  });
  it('works out what is left of a spool', () => {
    expect(spoolPct(250, 500)).toBe(50);
    expect([spoolPct(250, 0), spoolPct(null, 500), spoolPct(600, 500)]).toEqual([null, null, 100]);
  });
  it('takes the place of the MMU card, or goes on top', () => {
    const a = { i: 'temps', x: 0, y: 0, w: 6, h: 8 };
    expect(placeIdexCard([{ i: 'mmu', x: 6, y: 2, w: 6, h: 7 }, a])[0]).toEqual({ i: 'idex', x: 6, y: 2, w: 6, h: 9 });
    expect(placeIdexCard([a]).map((x) => [x.i, x.y])).toEqual([
      ['idex', 0],
      ['temps', 9],
    ]);
    const done = placeIdexCard([a]);
    expect(placeIdexCard(done)).toBe(done);
  });
});
