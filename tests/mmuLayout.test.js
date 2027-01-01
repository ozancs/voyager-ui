import { describe, it, expect } from 'vitest';
import { gateLayout, filamentWay, roundLine } from '../src/mmuLayout.js';

describe('MMU card layout', () => {
  it('gives every gate count tiles that fit', () => {
    const of = (n, w) => Object.values(gateLayout(n, w)).join(' ');
    expect(of(2, 880)).toBe('all 2 1');
    expect(of(4, 880)).toBe('all 4 1');
    expect(of(4, 640)).toBe('big 4 1');
    expect(of(8, 640)).toBe('small 8 1');
    expect(of(12, 640)).toBe('small 6 2');
    expect(of(4, 300)).toBe('small 4 1');
    expect(of(8, 300)).toBe('small 4 2');
  });
  it('leads the filament around the other tiles', () => {
    const at = { y: 50, under: 70, last: 70, inX: 40, toX: 54, toY: 120 };
    // the first gate: straight down
    expect(filamentWay({ x: 40, ...at })).toBe('M40 50L40 113Q40 120 47 120L54 120');
    // another one: back to the left under the box
    expect(filamentWay({ x: 240, ...at })).toMatch(/^M240 50L240 60Q240 70 230 70L50 70Q40 70 40 80/);
    // the upper row: through the gap beside the tile
    expect(filamentWay({ x: 240, ...at, gapX: 280 })).toContain('280');
    // an upper unit: past the one below, on its left
    expect(filamentWay({ x: 240, ...at, side: 6, last: 170, toY: 220 })).toMatch(/L16 70Q6 70 6 80L6 210/);
  });
  it('keeps corners round only as far as there is room', () => {
    expect(
      roundLine([
        [0, 0],
        [0, 4],
        [50, 4],
      ]),
    ).toBe('M0 0L0 2Q0 4 2 4L50 4');
  });
});
