// consoleFilters.js: what the console leaves out, and the patterns it does not use
import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.mock('../src/store', async () => {
  const { reactive } = await import('vue');
  return { state: reactive({ settings: {} }) };
});
const { state } = await import('../src/store');
const { filteredOut, unusablePattern } = await import('../src/consoleFilters');

const use = (rx) => (state.settings.consoleFilters = [{ id: 'a', name: 'x', rx, on: true }]);
beforeEach(() => {
  state.settings = { consoleFilters: [] };
});

describe('console filters', () => {
  it('hides the lines a pattern matches, text or regular expression', () => {
    use('SET_GCODE_VARIABLE\n^echo: t\\d');
    expect(filteredOut('SET_GCODE_VARIABLE MACRO=X')).toBe(true);
    expect(filteredOut('echo: t5 ready')).toBe(true);
    expect(filteredOut('G28')).toBe(false);
  });
  it('a pattern that matches an empty text is not used', () => {
    for (const rx of ['|', 'a?', '.*', '()', '.', '\\S', '[\\s\\S]', '(?=.)']) {
      expect(unusablePattern(rx)).toBe(true);
      use(rx);
      expect(filteredOut('G28')).toBe(false);
    }
  });
  it('a nested repeat is not used, so it cannot freeze the page', () => {
    for (const rx of [
      '(a+)+$',
      '(\\w*)*',
      '(?:x+){2,}',
      '(a|a)+$',
      '(.*a){20}$',
      '(\\w+\\s?)+$',
      '((a+))+$',
      '(a+b?)+$',
      '.*.*.*.*=x',
    ])
      expect(unusablePattern(rx)).toBe(true);
    // what filters normally look like stays usable
    for (const rx of ['TIMELAPSE', '^echo: t\\d+', 'B:.*T0:', '^// .*', 'a\\)+', '[)+]x', 'x{2,5}'])
      expect(unusablePattern(rx)).toBe(false);
    use('(a+)+$');
    const t0 = Date.now();
    expect(filteredOut('a'.repeat(28) + '!')).toBe(false);
    expect(Date.now() - t0).toBeLessThan(100);
  });
  it('an invalid regular expression is matched as text', () => {
    expect(unusablePattern('[abc')).toBe(false);
    use('[abc');
    expect(filteredOut('x [abc y')).toBe(true);
  });
  it('a change to the filters applies at once', () => {
    use('G28');
    expect(filteredOut('G28')).toBe(true);
    state.settings.consoleFilters[0].on = false;
    expect(filteredOut('G28')).toBe(false);
  });
});
