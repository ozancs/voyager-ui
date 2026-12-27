import { describe, it, expect } from 'vitest';
import { topTempChoices, toggleTopTemp, topTempsShown } from '../src/topTemps';

const CH = 'temperature_sensor chamber';
const one = ['extruder', 'heater_bed', CH];
const two = ['extruder', 'extruder1', 'heater_bed', CH];

describe('top bar temperatures', () => {
  it('shows the hotend in use and the bed until something is picked', () => {
    expect(topTempsShown(null, one, one, 'extruder')).toEqual({ main: ['extruder', 'heater_bed'], extra: [] });
    expect(topTempsShown(null, two, two, 'extruder1').main).toEqual(['extruder1', 'heater_bed']);
  });
  it('adds a sensor to the default, and takes it off again', () => {
    const picked = toggleTopTemp(null, CH);
    expect(topTempsShown(picked, one, one, 'extruder')).toEqual({ main: ['extruder', 'heater_bed'], extra: [CH] });
    expect(toggleTopTemp(picked, CH)).toEqual(['hotend', 'heater_bed']);
  });
  it('can show nothing, and leaves out a sensor the printer no longer has', () => {
    expect(topTempsShown([], one, one, 'extruder')).toEqual({ main: [], extra: [] });
    expect(topTempsShown([CH], ['extruder'], ['extruder'], 'extruder').extra).toEqual([]);
  });
  it('lists each extruder only when there are several, and shows none twice', () => {
    expect(topTempChoices(one, one)).toEqual(['hotend', 'heater_bed', CH]);
    expect(topTempChoices(two, two)).toEqual(['hotend', 'heater_bed', 'extruder', 'extruder1', CH]);
    expect(topTempsShown(['hotend', 'extruder1'], two, two, 'extruder1')).toEqual({ main: ['extruder1'], extra: [] });
  });
});
