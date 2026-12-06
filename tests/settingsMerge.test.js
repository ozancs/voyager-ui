import { describe, it, expect } from 'vitest';
import { mergeSettingsRecord } from '../src/deviceLayoutStorage';

describe('mergeSettingsRecord', () => {
  it("keeps another screen's newer value when this screen saves something else", () => {
    const base = { theme: 'dark', camLights: {}, issues: [] };
    const db = { theme: 'dark', camLights: { Chamber: 'gcode_macro CAM_LIGHT' }, issues: [] };
    const mine = { theme: 'dark', camLights: {}, issues: ['x'] };
    const r = mergeSettingsRecord(db, mine, base);
    expect(r.value).toEqual({ theme: 'dark', camLights: { Chamber: 'gcode_macro CAM_LIGHT' }, issues: ['x'] });
    expect(r.changed).toEqual(['issues']);
    expect(r.theirs).toEqual(['camLights']);
  });
  it("this screen's change wins on the key it changed, and a removed key is removed", () => {
    const base = { a: 1, b: 2, gone: true };
    const db = { a: 5, b: 2, gone: true, c: 3 };
    const mine = { a: 9, b: 2 };
    const r = mergeSettingsRecord(db, mine, base);
    expect(r.value).toEqual({ a: 9, b: 2, c: 3 });
    expect(r.changed.sort()).toEqual(['a', 'gone']);
    expect(r.theirs).toEqual(['c']);
  });
  it('nothing changed here: the record is left as it is', () => {
    const r = mergeSettingsRecord({ a: 2 }, { a: 1 }, { a: 1 });
    expect(r.changed).toEqual([]);
    expect(r.value).toEqual({ a: 2 });
  });
  it('without a base or a record, this screen wins (as before)', () => {
    expect(mergeSettingsRecord(null, { a: 1 }, { a: 0 }).value).toEqual({ a: 1 });
    expect(mergeSettingsRecord({ a: 2 }, { a: 1 }, null).value).toEqual({ a: 1 });
  });
});
