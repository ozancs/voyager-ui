// The temperatures in the top bar (Settings > Appearance > Top bar). settings.topTemps is a list of Klipper objects,
// where HOTEND stands for the extruder in use, or null for the default: the hotend and the bed. Pure functions.
export const HOTEND = 'hotend';
export const DEFAULT_TOP_TEMPS = [HOTEND, 'heater_bed'];

// what can be picked: the hotend in use, the bed, then every other sensor in the user's order. With one extruder it
// is the hotend, with several each can also be picked on its own.
export function topTempChoices(sorted, objects) {
  const ext = sorted.filter((n) => /^extruder\d*$/.test(n));
  return [
    ...(ext.length || objects.includes('extruder') ? [HOTEND] : []),
    ...(objects.includes('heater_bed') ? ['heater_bed'] : []),
    ...sorted.filter((n) => n !== 'heater_bed' && (ext.length > 1 || !ext.includes(n))),
  ];
}
// the list with one of them switched on or off
export function toggleTopTemp(picked, name) {
  const cur = picked || DEFAULT_TOP_TEMPS;
  return cur.includes(name) ? cur.filter((n) => n !== name) : [...cur, name];
}
// what the bar shows: the hotend and bed (main), then the rest (extra). Sensors the printer no longer has are left out.
export function topTempsShown(picked, sorted, objects, activeExtruder) {
  const on = picked || DEFAULT_TOP_TEMPS;
  const main = [];
  if (on.includes(HOTEND) && objects.includes(activeExtruder)) main.push(activeExtruder);
  if (on.includes('heater_bed') && objects.includes('heater_bed')) main.push('heater_bed');
  return { main, extra: sorted.filter((n) => on.includes(n) && !main.includes(n) && n !== 'heater_bed') };
}
