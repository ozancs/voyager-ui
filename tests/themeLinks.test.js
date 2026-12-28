// the side menu links of a Mainsail theme (themeLinks.js parseNavi): RatOS's navi.json
import { describe, it, expect, vi } from 'vitest';
vi.mock('../src/store', () => ({ state: { connected: false, booted: false } }));
vi.mock('../src/api/moonraker', () => ({ api: { webBase: '', fileUrl: () => '' } }));
const { parseNavi } = await import('../src/themeLinks.js');

const RATOS = [
  { title: 'Realtime Analysis', href: '/configure/analysis', target: '', position: 81, icon: 'M9' },
  { title: 'VAOC', href: '/configure/calibration', target: '', position: 82, icon: 'M15' },
  { title: 'Configurator', href: '/configure', target: '', position: 80, icon: 'M6' },
  { title: 'Phase Correction', href: '/server/phase-correction/', target: '', position: 90 },
  { title: 'Wobblescope', href: '/wobblescope/', target: '_blank', position: 91 },
];

describe('Mainsail theme links', () => {
  it("RatOS's, in the theme's order, with Voyager's icons", () => {
    expect(parseNavi(RATOS).map((l) => [l.key, l.icon, l.title, l.href])).toEqual([
      ['link-configurator', 'wrench', 'Configurator', '/configure'],
      ['link-realtime-analysis', 'pulse', 'Realtime Analysis', '/configure/analysis'],
      ['link-vaoc', 'camera', 'VAOC', '/configure/calibration'],
    ]);
  });
  it('leaves out pages Voyager has itself and broken entries', () => {
    expect(
      parseNavi([...RATOS.slice(3), { title: 'x' }, { href: '/a' }, { title: 'js', href: 'javascript:alert(1)' }]),
    ).toEqual([]);
    expect(parseNavi(null)).toEqual([]);
    const own = ['PA Sensei', 'Lightspeed', 'Filaload', 'Happy Hare Console'];
    expect(parseNavi(own.map((title) => ({ title, href: '/x' })))).toEqual([]);
  });
  it('keeps keys unique and new-tab links as such', () => {
    const l = parseNavi([
      { title: 'Docs', href: 'https://os.ratrig.com', target: '_blank' },
      { title: 'Docs', href: '/docs' },
    ]);
    expect(l.map((x) => [x.key, x.newTab, x.icon])).toEqual([
      ['link-docs', true, 'link'],
      ['link-docs-2', false, 'link'],
    ]);
  });
});
