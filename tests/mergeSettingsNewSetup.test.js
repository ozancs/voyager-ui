import { describe, it, expect } from 'vitest';
import { isSavedSettings } from '../src/deviceLayoutStorage';

describe('isSavedSettings', () => {
  it('what readStoredSettings returns for an empty database is a new setup', () => {
    expect(isSavedSettings({ migratedCarbon: true, deviceLayouts: {} })).toBe(false);
    expect(isSavedSettings({})).toBe(false);
    expect(isSavedSettings(null)).toBe(false);
  });
  it('any saved setting or device layout counts as saved', () => {
    expect(isSavedSettings({ migratedCarbon: true, deviceLayouts: {}, theme: 'dark' })).toBe(true);
    expect(isSavedSettings({ migratedCarbon: true, deviceLayouts: { tab: { data: {} } } })).toBe(true);
  });
});
