import { describe, it, expect, vi } from 'vitest';

vi.mock('../src/store', () => ({ S: () => ({}) })); // controls.js reads printer objects through the store
import { typedValue } from '../src/controls.js';

describe('typedValue', () => {
  it('reads a comma as the decimal point and keeps the step', () => {
    expect(typedValue('0,5', 0, 1, 0.1)).toBe(0.5);
    expect(typedValue('47', 0, 100, 5)).toBe(45);
  });
  it('keeps the value inside min and max', () => {
    expect(typedValue('250', 0, 100, 1)).toBe(100);
    expect(typedValue('-3', 0, 100, 1)).toBe(0);
  });
  it('gives null for an empty or unreadable box instead of the minimum', () => {
    expect(typedValue('', 10, 100, 1)).toBe(null);
    expect(typedValue('  ', 10, 100, 1)).toBe(null);
    expect(typedValue('abc', 10, 100, 1)).toBe(null);
  });
});
