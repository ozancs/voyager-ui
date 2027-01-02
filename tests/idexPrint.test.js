// what the IDEX drawing shows of a print (idexPrint.js)
import { describe, it, expect } from 'vitest';
import { createIdexPrint, idexColumns } from '../src/idexPrint.js';

const sq = (name, x, y, w = 20) => ({
  name,
  center: [x, y],
  polygon: [
    [x - w, y - w],
    [x + w, y - w],
    [x + w, y + w],
    [x - w, y + w],
  ],
});
const base = {
  file: 'a.gcode',
  on: true,
  mode: 'single',
  phase: 'idle',
  tool: 0,
  laying: true,
  z: 0.2,
  bed: 300,
  shift: -75,
  objects: [sq('a', 100, 150), sq('b', 200, 150)],
};
const span = (p) => [p.x0, p.x1];

describe('IDEX print drawing', () => {
  it('shows a part once it is printed, at its place, and lets it grow', () => {
    const f = createIdexPrint();
    let r = f({ ...base, x: 100, y: 150 });
    expect(r.parts.map((p) => p.h)).toEqual([0.2, 0]);
    r = f({ ...base, x: 200, y: 150, tool: 1 });
    expect(r.parts.map((p) => [p.tool, p.h, ...span(p)])).toEqual([
      [0, 0.2, 80, 120],
      [1, 0.2, 180, 220],
    ]);
    r = f({ ...base, x: 105, y: 150, z: 0.4 });
    expect(r.parts.map((p) => p.h)).toEqual([0.4, 0.4]);
    // a purge line beside them is no part
    expect(createIdexPrint()({ ...base, x: 10, y: 5 }).parts.map((p) => p.h)).toEqual([0, 0]);
  });
  it('keeps the height of a finished part when the parts are printed one after the other', () => {
    const f = createIdexPrint();
    f({ ...base, x: 100, y: 150 });
    f({ ...base, x: 100, y: 150, z: 30 });
    expect(f({ ...base, x: 200, y: 150, z: 0.2 }).parts.map((p) => p.h)).toEqual([30, 0.2]);
    expect(f({ ...base, x: 200, y: 150, z: 40 }).parts.map((p) => p.h)).toEqual([30, 40]);
  });
  it('shows all parts when opened in the middle of a print', () => {
    expect(createIdexPrint()({ ...base, x: 100, y: 150, z: 12 }).parts.map((p) => p.h)).toEqual([12, 12]);
  });
  it('shows both halves in copy and mirror mode', () => {
    const objects = [sq('a', 120, 150)];
    const r = createIdexPrint()({ ...base, objects, mode: 'copy', x: 45, y: 150 });
    expect(r.parts.map((p) => [p.tool, p.h, ...span(p)])).toEqual([
      [0, 0.2, 25, 65],
      [1, 0.2, 175, 215],
    ]);
    const m = createIdexPrint()({ ...base, objects, mode: 'mirror', x: 45, y: 150 });
    expect(m.parts.map((p) => [p.tool, p.h, ...span(p)])).toEqual([
      [0, 0.2, 25, 65],
      [1, 0.2, 235, 275],
    ]);
  });
  it('shows separate first layers one toolhead at a time', () => {
    const objects = [sq('a', 120, 150)];
    const f = createIdexPrint();
    f({ ...base, on: false, objects, mode: 'mirror' });
    let r = f({ ...base, objects, phase: 't0', x: 45, y: 150, z: 0.6 });
    expect(r.parts.map((p) => p.h)).toEqual([0.6, 0]);
    r = f({ ...base, objects, phase: 't1', tool: 1, x: 255, y: 150 });
    expect(r.parts.map((p) => [p.h, ...span(p)])).toEqual([
      [0.6, 25, 65],
      [0.2, 235, 275],
    ]);
    r = f({ ...base, objects, mode: 'mirror', x: 45, y: 150, z: 0.8 });
    expect(r.parts.map((p) => p.h)).toEqual([0.8, 0.8]);
    // opened while T1 is alone: its place tells the mode
    const g = createIdexPrint();
    r = g({ ...base, objects, phase: 't1', tool: 1, x: 255, y: 150, tx: 255, gx: 120 });
    expect(span(r.parts[1])).toEqual([235, 275]);
    r = createIdexPrint()({ ...base, objects, phase: 't1', tool: 1, x: 195, y: 150, tx: 195, gx: 120 });
    expect(span(r.parts[1])).toEqual([175, 215]);
  });
  it('marks where filament came out in a file without labels', () => {
    const f = createIdexPrint();
    f({ ...base, objects: [], x: 60, y: 60 });
    f({ ...base, objects: [], x: 90, y: 60 });
    f({ ...base, objects: [], laying: false, x: 150, y: 60 });
    const r = f({ ...base, objects: [], x: 200, y: 60 });
    expect(idexColumns(r.cells)).toEqual([
      { tool: 0, x0: 60, x1: 96, h: 0.2 },
      { tool: 0, x0: 198, x1: 204, h: 0.2 },
    ]);
    // the path stops at a travel move
    expect(r.trail.map((s) => [s.a, s.b])).toEqual([
      [
        [60, 60],
        [90, 60],
      ],
    ]);
  });
  it('starts again with the next print', () => {
    const f = createIdexPrint();
    f({ ...base, x: 100, y: 150, z: 20 });
    expect(f({ ...base, on: false }).parts).toEqual([]);
    expect(f({ ...base, file: 'b.gcode', x: 100, y: 150 }).parts.map((p) => p.h)).toEqual([0.2, 0]);
  });
});
