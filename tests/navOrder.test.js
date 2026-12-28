// the order of the menu's pages, set by dragging in Customize (nav.js, navDrag.js)
import { describe, it, expect, vi, beforeEach } from 'vitest';
const { state, isPhone } = await vi.hoisted(async () => {
  const { reactive, ref } = await import('vue');
  return { state: reactive({ objects: [], settings: {}, editDash: false }), isPhone: ref(false) };
});
vi.mock('../src/store', () => ({ state, isPhone }));
vi.mock('../src/router', () => ({ route: { name: 'dashboard' } }));
vi.mock('../src/themeLinks', () => ({ themeNav: { value: [] } }));
vi.mock('../src/features', () => ({ healthIssues: { value: [] } }));
vi.mock('../src/wobblescope', () => ({ hasWobblescope: { value: false } }));
vi.mock('../src/phaseCorrection', () => ({ hasPhaseCorrection: { value: false } }));
vi.mock('../src/hhConsole', () => ({ hasHhConsole: { value: false } }));
const { navItems, setupItems, setNavOrder } = await import('../src/nav.js');
const { insertPlan } = await import('../src/navDrag.js');
const keys = (l) => l.value.map((x) => x[0]);

beforeEach(() => {
  state.objects = ['filaload'];
  state.settings = { menuHidden: [], navOrder: [] };
  state.editDash = false;
});
describe('menu order', () => {
  it('keeps the dashboard first and the pages in the saved order', () => {
    state.settings.navOrder = ['machine', 'dashboard', 'files'];
    expect(keys(navItems).slice(0, 4)).toEqual(['dashboard', 'machine', 'files', 'webcam']);
  });
  it('a page that is away while the others are moved keeps its place', () => {
    const l = keys(navItems).filter((k) => k !== 'dashboard');
    setNavOrder(['filaload', ...l.filter((k) => k !== 'filaload')]);
    state.objects = [];
    const now = keys(navItems).slice(1);
    setNavOrder([...now.slice(1), now[0]]);
    state.objects = ['filaload'];
    expect(keys(navItems)[1]).toBe('filaload');
    expect(keys(navItems).at(-1)).toBe(now[0]);
  });
  it('the setup pages are ordered in their own group', () => {
    setNavOrder(['config', 'quick']);
    expect(keys(setupItems)).toEqual(['config', 'quick']);
    expect(keys(navItems)).not.toContain('config');
  });
  it('Customize also lists the hidden pages', () => {
    state.settings.menuHidden = ['console'];
    expect(keys(navItems)).not.toContain('console');
    state.editDash = true;
    expect(keys(navItems)).toContain('console');
  });
});
describe('insertPlan', () => {
  const slots = [0, 1, 2, 3].map((i) => ({ id: 'abcd'[i], start: i * 44, size: 42 }));
  it('moves the pages in between one step', () => {
    expect(insertPlan(slots, 'a', 2 * 44 + 21)).toEqual({
      ids: ['b', 'c', 'a', 'd'],
      shift: { b: -44, c: -44, a: 88 },
    });
    expect(insertPlan(slots, 'd', 21).ids).toEqual(['d', 'a', 'b', 'c']);
    expect(insertPlan(slots, 'b', 44 + 21 + 10)).toEqual({ ids: ['a', 'b', 'c', 'd'], shift: {} });
  });
  it('with pages of different widths', () => {
    const w = [
      { id: 'a', start: 0, size: 100 },
      { id: 'b', start: 102, size: 50 },
    ];
    expect(insertPlan(w, 'a', 102)).toEqual({ ids: ['b', 'a'], shift: { b: -102, a: 52 } });
  });
});
