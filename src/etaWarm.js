// The warm-up before the first extrusion (heating, homing, probing: the start macro). Klipper's print time starts
// with the first extrusion, so the smart ETA, built on print times, adds this on top while the start macro runs.

// this printer's usual warm-up from its last finished prints (total minus print time; the median leaves out the odd
// print that was paused). null with fewer than 3 prints to go by.
export function learnWarm(jobs) {
  const w = (jobs || [])
    .filter((j) => j.status === 'completed' && j.print_duration > 60)
    .slice(0, 15)
    .map((j) => (j.total_duration || 0) - j.print_duration)
    .filter((x) => x > 5 && x < 2 * 3600)
    .sort((a, b) => a - b);
  return w.length >= 3 ? w[Math.floor(w.length / 2)] : null;
}

// what is left of it now: only while printing and nothing extruded yet (print time 0). Running longer than usual,
// nothing is left and the finish moves on as it always did. null when it does not apply.
export function warmLeft(warm, ps, printState) {
  if (!warm || printState !== 'printing' || (ps.print_duration || 0) > 0) return null;
  return Math.max(0, warm - (ps.total_duration || 0));
}
