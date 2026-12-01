import { describe, it, expect } from 'vitest';
import { findChamber, thumbPath } from '../src/fleet.js';

describe('findChamber', () => {
  it('prefers the one named chamber, a heater before a sensor', () => {
    expect(findChamber(['extruder', 'temperature_sensor chamber', 'heater_generic chamber'])).toBe(
      'heater_generic chamber',
    );
    expect(
      findChamber(['temperature_sensor MMU_Chamber', 'temperature_sensor Chamber', 'temperature_sensor ChamberL']),
    ).toBe('temperature_sensor Chamber');
  });
  it('takes another chamber sensor when there is no plain one, none when nothing is named chamber', () => {
    expect(findChamber(['temperature_sensor Chamber_Top', 'fan_generic chamber_fan'])).toBe(
      'temperature_sensor Chamber_Top',
    );
    expect(findChamber(['extruder', 'heater_bed', 'output_pin Chamber_Light'])).toBe(null);
    expect(findChamber()).toBe(null);
  });
});

describe('thumbPath', () => {
  it('picks the biggest thumbnail, next to the file', () => {
    const meta = {
      thumbnails: [
        { width: 32, relative_path: '.thumbs/a-32x32.png' },
        { width: 300, relative_path: '.thumbs/a-300x300.png' },
      ],
    };
    expect(thumbPath('parts/a.gcode', meta)).toBe('parts/.thumbs/a-300x300.png');
    expect(thumbPath('a.gcode', meta)).toBe('.thumbs/a-300x300.png');
    expect(thumbPath('a.gcode', {})).toBe(null);
  });
});
