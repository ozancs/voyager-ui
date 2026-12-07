import { describe, it, expect } from 'vitest';
import { bestGrid, turnedScale } from '../src/camGrid';

describe('all cameras grid', () => {
  it('puts two cameras side by side on a wide page', () => {
    expect(bestGrid(2, 1100, 700, 10, 34)).toEqual({ cols: 2, rows: 1 });
  });
  it('stacks two cameras on a tall narrow box', () => {
    expect(bestGrid(2, 500, 900, 10, 34)).toEqual({ cols: 1, rows: 2 });
  });
  it('makes four cameras a 2 x 2 grid on a usual page', () => {
    expect(bestGrid(4, 1100, 700, 10, 34)).toEqual({ cols: 2, rows: 2 });
  });
  it('three cameras in a row on a very wide page', () => {
    expect(bestGrid(3, 1800, 500, 10, 34)).toEqual({ cols: 3, rows: 1 });
  });
  it('one camera, or no size yet', () => {
    expect(bestGrid(1, 800, 600)).toEqual({ cols: 1, rows: 1 });
    expect(bestGrid(3, 0, 0)).toEqual({ cols: 2, rows: 2 });
  });
});

describe('turned camera scale', () => {
  it('shrinks a landscape camera turned in a landscape box', () => {
    expect(turnedScale(16 / 9, 1600, 900)).toBeCloseTo(9 / 16);
  });
  it('fills a portrait box with a landscape camera turned on its side', () => {
    expect(turnedScale(16 / 9, 900, 1600)).toBeCloseTo(16 / 9); // contained small, then grown to fill
  });
  it('keeps the old shrink before the box is measured', () => {
    expect(turnedScale(4 / 3, 0, 0)).toBeCloseTo(3 / 4);
  });
});
