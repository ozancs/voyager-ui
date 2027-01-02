// A printer with two X carriages (IDEX: Klipper's [dual_carriage]), for the IDEX filament card. RatOS gives it the
// mode macros (IDEX_SINGLE, IDEX_COPY, IDEX_MIRROR), the parking positions and the spool options; everything the
// printer does not have is left out of the card.

// what the card can show: [key, label, on without options, what the printer needs for it (idexParts)]
export const IDEX_PARTS = [
  ['mode', 'Mode switch', true, 'modes'],
  ['draw', 'Printer drawing', true, ''],
  ['top', 'Drawing from above', false, ''],
  ['cam', 'Camera during automatic VAOC', true, 'cam'],
  ['name', 'Filament name', true, 'lanes'],
  ['weight', 'Grams left', true, 'lanes'],
  ['temp', 'Nozzle temperature', false, ''],
  ['load', 'Load and unload', true, 'load'],
  ['join', 'Join spools', true, 'join'],
  ['swap', 'Swap toolheads', true, 'swap'],
  ['first', 'Separate first layers', true, 'first'],
  ['park', 'Park', false, 'park'],
  ['vaoc', 'Run VAOC', false, 'vaoc'],
  ['offset', 'T1 offset', false, 'offset'],
];
export const idexShows = (o, key) => o?.[key] ?? !!IDEX_PARTS.find(([k]) => k === key)?.[2];

// what this printer has, from its object list and its commands (names in capitals)
export function idexParts(objects, commands) {
  const has = (o) => objects.includes(o);
  const cmd = (c) => commands.has(c) || has('gcode_macro ' + c);
  return {
    modes: ['IDEX_SINGLE', 'IDEX_COPY', 'IDEX_MIRROR'].every(cmd),
    lanes: has('AFC_lane T0') && has('AFC_lane T1'),
    load: has('AFC_lane T0') && has('AFC_lane T1') && cmd('CHANGE_TOOL') && cmd('TOOL_UNLOAD'),
    join: cmd('JOIN_SPOOLS') && has('gcode_macro _IDEX_JOIN_SPOOLS'),
    swap: cmd('REMAP_TOOLHEADS') && has('gcode_macro _IDEX_REMAP_TOOLHEADS'),
    first: has('idex_first_layers'),
    park: cmd('IDEX_PARK'),
    vaoc: cmd('VAOC_AUTO'),
    offset: has('save_variables'),
    cam: has('vaoc_auto'),
  };
}

// single, copy or mirror, and the toolhead in use (T0 in copy and mirror, which T1 follows)
export function idexMode(dc) {
  const c1 = String(dc?.carriage_1 || '').toLowerCase();
  if (c1 === 'copy' || c1 === 'mirror') return { mode: c1, active: 0 };
  return { mode: 'single', active: c1 === 'primary' ? 1 : 0 };
}

// RatOS's nozzle camera: always crowsnest's first one, on the printer's web server, or on the RatOS configurator's
// port when this site does not pass cameras on
export function cameraUrls(webBase, loc) {
  const own = new URL(webBase || loc.origin, loc.origin);
  const other = new URL(own);
  other.port = '82';
  return [...new Set([own.origin, other.origin])].map((u) => u + '/webcam/?action=stream');
}

// the part of a spool that is left, 0-100, or null when its full weight is not known
export const spoolPct = (left, full) =>
  full > 0 && Number.isFinite(left) ? Math.max(0, Math.min(100, (left / full) * 100)) : null;

// the first dashboard of a printer with the filament plugin: this card in the place of the MMU card, which would
// show the same two spools, or on top when there is none
export function placeIdexCard(layout, size = { w: 6, h: 9 }) {
  if (layout.some((x) => x.i === 'idex')) return layout;
  const mmu = layout.find((x) => x.i === 'mmu');
  if (mmu) return layout.map((x) => (x === mmu ? { ...x, i: 'idex', h: Math.max(x.h, size.h) } : x));
  return [{ i: 'idex', x: 0, y: 0, ...size }, ...layout.map((x) => ({ ...x, y: x.y + size.h }))];
}
