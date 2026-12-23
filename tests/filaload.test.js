// Filaload (filaload.js): where its panel is, and what the card says about the inlets
import { describe, it, expect, vi } from 'vitest';
const status = vi.hoisted(() => ({}));
vi.mock('../src/store', async () => {
  const { reactive } = await import('vue');
  return { state: reactive({ objects: [] }), S: (k) => status[k] || {} };
});
import { panelBase } from '../src/filaload.js';

const loc = new URL('http://printer-a.local:8000');
describe('filaload', () => {
  it('uses the bridge address from Klipper', () => {
    expect(panelBase({ bridge_host: '192.168.1.60', bridge_port: 9000 }, '', loc)).toBe('http://192.168.1.60:9000/');
  });
  it.each([undefined, {}, { bridge_host: '127.0.0.1' }, { bridge_host: 'localhost' }])(
    'falls back to the selected printer for %o',
    (cfg) => {
      expect(panelBase(cfg, '', loc)).toBe('http://printer-a.local:8787/');
      expect(panelBase(cfg, 'printer-b.local:7125', loc)).toBe('http://printer-b.local:8787/');
    },
  );
  it('counts the inlets only while the controller is connected', async () => {
    vi.resetModules();
    status.filaload_sensors = { online: false, inlet: [null, null, null, null] };
    expect((await import('../src/filaload.js')).inlets.value).toBe(null);
    vi.resetModules();
    status.filaload_sensors = { online: true, inlet: [true, false, true, false] };
    expect((await import('../src/filaload.js')).inlets.value).toEqual({ n: 2, of: 4 });
  });
});
