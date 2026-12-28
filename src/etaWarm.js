// The warm-up before the first extrusion (heating, homing, probing: the start macro). Klipper's print time starts
// with the first extrusion, so the smart ETA, built on print times, adds this on top while the start macro runs.
// How long it takes depends mostly on what the print heats: a chamber at 60° takes longer than at 50°, and a print
// without chamber heating far less, so it is learned from past prints that heated the same way.

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
const chamberOf = (m) => (+m?.chamber_temp > 0 ? Math.round(+m.chamber_temp) : 0);

// this printer's past warm-ups from its history (Moonraker's jobs, newest first): total minus print time, with the
// chamber and bed temperatures the file asked for. A print paused for long is left out by the cap and, among the
// rest, by taking medians.
export function learnWarm(jobs) {
  return (jobs || [])
    .filter((j) => j.status === 'completed' && j.print_duration > 60)
    .map((j) => ({
      warm: (j.total_duration || 0) - j.print_duration,
      file: j.filename,
      chamber: chamberOf(j.metadata),
      bed: +j.metadata?.first_layer_bed_temp || 0,
    }))
    .filter((s) => s.warm > 5 && s.warm < 2 * 3600)
    .slice(0, 40);
}

// the warm-up to expect for a print (its file's metadata): { warm, basis, ... } or null when the history has nothing
// close enough. In order: this file printed the same way before; past prints at the same chamber temperature (the
// ones with the same bed temperature first); for a chamber temperature not printed before, between the nearest
// ones below and above it. Prints without chamber heating only go by each other.
export function warmFor(samples, file, meta) {
  const s = samples || [];
  if (!s.length) return null;
  const c = chamberOf(meta),
    bed = +meta?.first_layer_bed_temp || 0;
  const same = s.filter((x) => Math.abs(x.chamber - c) <= 2);
  const byFile = same.filter((x) => x.file === file);
  const sameBed = same.filter((x) => Math.abs(x.bed - bed) <= 5);
  if (byFile.length) {
    const warm = median(byFile.slice(0, 3).map((x) => x.warm));
    // total minus print time holds pauses too: a file that was paused for long looks like a very long warm-up. When
    // other prints heated the same way in less than half the time, they are the better guess.
    const others = sameBed.filter((x) => x.file !== file).map((x) => x.warm);
    if (others.length < 2 || warm <= 2 * median(others)) return { warm, basis: 'file', chamber: c };
    return { warm: median(others), basis: 'chamber', chamber: c, n: others.length };
  }
  if (sameBed.length >= 2)
    return { warm: median(sameBed.map((x) => x.warm)), basis: 'chamber', chamber: c, n: sameBed.length };
  if (same.length >= 2) return { warm: median(same.map((x) => x.warm)), basis: 'chamber', chamber: c, n: same.length };
  if (!c) return null;
  // a chamber temperature not printed at: each one that was, by its median, then the nearest below and above
  const groups = {};
  for (const x of s.filter((x) => x.chamber > 0)) (groups[x.chamber] ||= []).push(x.warm);
  const temps = Object.keys(groups)
    .map(Number)
    .sort((a, b) => a - b);
  const lo = temps.filter((t) => t < c).pop(),
    hi = temps.find((t) => t > c);
  if (lo != null && hi != null) {
    const a = median(groups[lo]),
      b = median(groups[hi]);
    return { warm: Math.round(a + ((b - a) * (c - lo)) / (hi - lo)), basis: 'between', chamber: c, lo, hi };
  }
  // only lower ones: their time, which may be short (the finish then moves on as before once it runs over);
  // only higher ones would promise too late a finish, so nothing
  if (lo != null) return { warm: median(groups[lo]), basis: 'below', chamber: c, lo };
  return null;
}

// the chamber already warm when the print started (a print right after another): the chamber's share of the
// warm-up shrinks by the head start. That share is the warm-up minus what prints without chamber heating, at the
// same bed temperature, took (or all of it when there are none: a shorter guess, and a short guess only lets the
// finish move on as before). Past prints are taken to have started from room temperature.
export const ROOM = 25;
export function headStart(warm, samples, file, meta, startTemp) {
  const c = chamberOf(meta);
  if (!warm?.warm || !c || startTemp == null || startTemp <= ROOM + 2) return warm;
  const f = Math.min(1, Math.max(0, (c - startTemp) / (c - ROOM)));
  const base = Math.min(warm.warm, warmFor(samples, '', { ...meta, chamber_temp: 0 })?.warm || 0);
  return { ...warm, warm: Math.round(base + (warm.warm - base) * f), from: Math.round(startTemp) };
}

// what is left of it now: only while printing and nothing extruded yet (print time 0). Running longer than expected,
// nothing is left and the finish moves on as it always did. null when it does not apply.
export function warmLeft(warm, ps, printState) {
  if (!warm || printState !== 'printing' || (ps.print_duration || 0) > 0) return null;
  return Math.max(0, warm - (ps.total_duration || 0));
}
