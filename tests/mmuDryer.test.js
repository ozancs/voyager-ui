// the dryer of a Happy Hare MMU (mmuDryer.js)
import { describe, it, expect } from 'vitest';
import { dryerConfig, dryerState, dryingData, dryingPlan, heaterCommand, mmuUnits, ventOpen } from '../src/mmuDryer.js';
import { envName } from '../src/envSensor.js';

const gate = (id, material, status = 1) => ({ id, label: String(id), material, status });

describe('MMU dryer', () => {
  it('reads the units and what each has', () => {
    const objects = ['temperature_sensor mmu_Chamber', 'heater_generic mmu_heater'];
    const one = { num_units: 1, unit_0: { name: 'mmu', num_gates: 4, first_gate: 0 } };
    expect(mmuUnits(one, 4)[0]).toMatchObject({ n: 4, heaters: [''], sensors: [''], vent: false });
    // names without their type, as older versions give them
    Object.assign(one.unit_0, {
      environment_sensor: '"mmu_Chamber"',
      filament_heater: 'mmu_heater',
      vent_servo: 'x y',
    });
    expect(mmuUnits(one, 4, objects)[0]).toMatchObject({
      heaters: ['heater_generic mmu_heater'],
      sensors: ['temperature_sensor mmu_Chamber'],
      vent: true,
      perGate: false,
    });
    const two = {
      num_units: 2,
      unit_0: { num_gates: 4 },
      unit_1: { num_gates: 8, filament_heaters: ['a b', '', 'c d'] },
    };
    expect(mmuUnits(two, 12).map((u) => [u.first, u.n, u.perGate])).toEqual([
      [0, 4, false],
      [4, 8, true],
    ]);
    expect(mmuUnits(undefined, 6).map((u) => [u.first, u.n])).toEqual([[0, 6]]);
  });
  it("reads Happy Hare's drying table and settings", () => {
    const text = "{\n 'pla' : (50, 300),\n\t'abs-gf': (75, 300),\n 'pps-cf': (90, 600)\n}";
    expect(dryingData(text)).toEqual({ PLA: [50, 300], 'ABS-GF': [75, 300], 'PPS-CF': [90, 600] });
    const v4 = {
      config: {
        mmu_parameters: { drying_data: text },
        'mmu_unit_parameters mmu': { heater_max_temp: '95', heater_default_dry_humidity: '15' },
      },
    };
    expect(dryerConfig(v4, 'mmu')).toMatchObject({ max: 95, humidity: 15, temp: 45, time: 300 });
    const v3 = { settings: { mmu: { heater_max_temp: 70, heater_default_humidity: 20, drying_data: text } } };
    expect(dryerConfig(v3, 'mmu')).toMatchObject({ max: 70, humidity: 20, data: { PLA: [50, 300] } });
    expect(dryerConfig(undefined, 'x').data).toEqual({});
  });
  it('dries at what the most sensitive filament takes, for the longest time', () => {
    const cfg = { data: { ASA: [65, 300], 'PPS-CF': [90, 600], PC: [75, 600] }, max: 70, temp: 45, time: 300 };
    const p = dryingPlan([gate(0, 'ASA'), gate(1, 'PPS-CF')], cfg);
    expect([p.temp, p.time, p.gate.id]).toEqual([65, 600, 0]);
    expect(dryingPlan([gate(0, 'pc')], cfg).temp).toBe(70);
    // an unknown filament counts with the defaults, an empty gate not at all
    expect(dryingPlan([gate(0, 'ASA'), gate(1, '', -1)], cfg).temp).toBe(45);
    expect(dryingPlan([gate(0, 'ASA'), gate(1, '', 0)], cfg).temp).toBe(65);
    expect(dryingPlan([], cfg)).toEqual({ temp: 45, time: 300, gate: null });
  });
  it('sends the command', () => {
    expect(heaterCommand({ stop: true })).toBe('MMU_HEATER STOP=1');
    expect(heaterCommand({ unit: 1, temp: 65, time: 600, humidity: 15, vent: 20 })).toBe(
      'MMU_HEATER UNIT=1 DRY=1 TEMP=65 TIMER=600 HUMIDITY=15 VENT_INTERVAL=20',
    );
    expect(heaterCommand({ hold: true, temp: 50, time: 600, gates: [0, 2] })).toBe('MMU_HEATER TEMP=50 GATES=0,2');
  });
  it('tells what the dryer does', () => {
    expect(dryerState(['active', 'active'], [65])).toBe('drying');
    expect(dryerState(['complete', 'queued'], [0])).toBe('drying');
    expect(dryerState(['', ''], [50])).toBe('heating');
    expect(dryerState(['complete', ''], [0])).toBe('done');
    expect(dryerState(['cancelled', ''], [0])).toBe('off');
    expect(dryerState([], [])).toBe('off');
  });
  it('follows the vent in the console', () => {
    const open = 'MMU: Opening MMU vent on mmu for 240s (vent servo)...';
    expect(ventOpen([open], 'mmu')).toBe(true);
    expect(ventOpen([open], 'other')).toBe(false);
    expect(ventOpen([open, 'Closing MMU vent on mmu (vent servo)...'], 'mmu')).toBe(false);
    expect(ventOpen([], 'mmu')).toBe(false);
  });
  it("finds a sensor's humidity on its chip", () => {
    expect(envName(['bme280 box'], 'temperature_sensor box')).toBe('bme280 box');
    expect(envName([], 'temperature_sensor box')).toBe('temperature_sensor box');
  });
});
