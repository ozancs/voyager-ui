// camLight.js: which light a camera's button switches (chosen per camera, else the first light by name) and macro lights
import { describe, it, expect, beforeEach, vi } from 'vitest';
vi.mock('../src/store', async () => {
  const { reactive } = await import('vue');
  const state = reactive({ objects: [], settings: {}, status: {} });
  return {
    state,
    S: (o) => state.status[o] || {},
    gcode: async () => {},
    shortName: (o) => o.split(' ').slice(1).join(' '),
    toast: () => {},
  };
});
import { state } from '../src/store';
import { camLight, lightChoices, lightIsOn, isMacroLight } from '../src/camLight.js';

describe('camLight', () => {
  beforeEach(() => {
    state.objects = [
      'extruder',
      'neopixel mmu_leds',
      'output_pin chamber_light',
      'output_pin _hidden',
      'gcode_macro CAM_LIGHT',
      'gcode_macro PRINT_START',
    ];
    state.status = {
      'gcode_macro CAM_LIGHT': { light: 1 },
      'gcode_macro PRINT_START': {},
      'output_pin chamber_light': { value: 0 },
    };
    state.settings.camLights = {};
  });
  it('picks the first light by name when nothing is chosen, as before', () => {
    expect(camLight('Nozzle')).toBe('neopixel mmu_leds');
  });
  it('uses the light chosen for that camera, or none', () => {
    state.settings.camLights = { Nozzle: 'gcode_macro CAM_LIGHT', Chamber: 'none' };
    expect(camLight('Nozzle')).toBe('gcode_macro CAM_LIGHT');
    expect(camLight('Chamber')).toBe(null);
    expect(camLight('Other')).toBe('neopixel mmu_leds');
  });
  it('falls back to automatic when the chosen light is gone', () => {
    state.settings.camLights = { Nozzle: 'led gone' };
    expect(camLight('Nozzle')).toBe('neopixel mmu_leds');
  });
  it('lists Klipper lights and macros with a light variable, not hidden pins or other macros', () => {
    expect(lightChoices()).toEqual(['neopixel mmu_leds', 'output_pin chamber_light', 'gcode_macro CAM_LIGHT']);
    expect(isMacroLight('gcode_macro PRINT_START')).toBe(false);
  });
  it('reads a macro light from its variable', () => {
    expect(lightIsOn('gcode_macro CAM_LIGHT')).toBe(true);
    expect(lightIsOn('output_pin chamber_light')).toBe(false);
  });
});
