// configNav.js: the folder the Machine page's file browser and the Config files page's tree share
import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.mock('../src/store', async () => {
  const { reactive } = await import('vue');
  return { state: reactive({ cache: {} }) };
});
const { state } = await import('../src/store');
const { navRoot, navDir, openDirsOf, showDir, closeDir, parentsOf, dirOf } = await import('../src/configNav');

beforeEach(() => {
  state.cache = {};
});

describe('config folder shared by the Machine page and the Config files page', () => {
  it('starts at the top of config', () => {
    expect([navRoot(), navDir()]).toEqual(['config', '']);
    expect([...openDirsOf('config')]).toEqual(['']);
  });
  it('a folder opened on one page is open, with its parents, on the other', () => {
    showDir('config', 'Custom/extras');
    expect(navDir()).toBe('Custom/extras');
    expect([...openDirsOf('config')].sort()).toEqual(['', 'Custom', 'Custom/extras']);
  });
  it('closing a folder closes the ones in it and moves both pages to its parent', () => {
    showDir('config', 'Custom/extras');
    showDir('config', 'RatOS');
    showDir('config', 'Custom/extras');
    closeDir('config', 'Custom');
    expect([...openDirsOf('config')].sort()).toEqual(['', 'RatOS']);
    expect(navDir()).toBe('');
  });
  it('each root keeps its own open folders', () => {
    showDir('config', 'Custom');
    showDir('config_examples', 'boards');
    expect(navRoot()).toBe('config_examples');
    expect(openDirsOf('config').has('Custom')).toBe(true);
    expect(openDirsOf('config_examples').has('Custom')).toBe(false);
  });
  it('paths', () => {
    expect(parentsOf('a/b/c')).toEqual(['a', 'a/b', 'a/b/c']);
    expect(parentsOf('')).toEqual([]);
    expect(dirOf('Custom/extras/fans.cfg')).toBe('Custom/extras');
    expect(dirOf('printer.cfg')).toBe('');
  });
});
