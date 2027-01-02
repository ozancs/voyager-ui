// What an IDEX printer has printed so far, for its drawing: every part at its place on the bed, as high as it is by
// now, in the filament of the toolhead that prints it. The parts are the slicer's labelled objects (exclude_object);
// a file without labels shows where filament came out since the page was opened. In copy and mirror mode the file is
// printed twice: RatOS moves it a quarter of the bed to the left for T0, and T1 prints the same on the other half.
// The separate first layers plugin (idex_first_layers) prints both halves one after the other, in single mode.

const CELL = 6; // mm, the grid for a file without labels
const LATE = 0.7; // mm: opened in the middle of a print, what is below was not seen
const TRAIL = 10; // stretches of the path that stay

const inside = (o, x, y) => x >= o.x0 - 1 && x <= o.x1 + 1 && y >= o.y0 - 1 && y <= o.y1 + 1;
// T1's X when T0 is at x
const mate = (mode, bed, x) => (mode === 'mirror' ? bed - x : x + bed / 2);

function outline(o) {
  const c = o.center;
  const p =
    o.polygon?.length > 2
      ? o.polygon
      : c
        ? [
            [c[0] - 5, c[1] - 5],
            [c[0] + 5, c[1] - 5],
            [c[0] + 5, c[1] + 5],
            [c[0] - 5, c[1] + 5],
          ]
        : null;
  return p && { name: o.name, pts: p };
}

// createIdexPrint()(r) -> { parts, cells, trail, z }, for each report r:
//   file; on: past the first extrusion of a print; mode: single, copy, mirror; phase: idle, t0, t1 (separate first
//   layers); tool: the toolhead that prints; laying: filament comes out; x, y, z: where it is; tx, gx: X of the
//   printer and of the file for the last command read; objects: exclude_object's; bed: printable X; shift: what the
//   file is moved by for T0 in copy and mirror mode
export function createIdexPrint() {
  let file, seen, cells, trail, z, twin, late, prev;
  const reset = (f) => {
    file = f;
    seen = {}; // the height each part was last printed at, by toolhead and name
    cells = new Map(); // the same for a file without labels, by toolhead and place
    trail = [];
    z = 0;
    twin = ''; // copy or mirror, also while the first layers are printed one toolhead at a time
    late = null;
    prev = null;
  };
  let id = 0;
  reset();

  return function update(r) {
    if (!r.on) reset(r.file);
    else if (r.file !== file) reset(r.file);
    if (!r.on) {
      // the mode is set before the first extrusion
      if (r.mode !== 'single') twin = r.mode;
      return { parts: [], cells: [], trail, z: 0 };
    }
    const alone = r.phase === 't0' || r.phase === 't1';
    if (r.mode !== 'single') twin = r.mode;
    else if (r.phase === 't1' && !twin) {
      // opened while T1 prints its first layers: its place tells the mode
      const x0 = r.gx + r.shift;
      if (Math.abs(r.tx - mate('copy', r.bed, x0)) < 3) twin = 'copy';
      else if (Math.abs(r.tx - mate('mirror', r.bed, x0)) < 3) twin = 'mirror';
    }
    const twice = r.mode !== 'single' || alone;
    const tools = r.mode !== 'single' ? [0, 1] : [r.tool];
    const at = (i) => (r.mode !== 'single' && i ? mate(r.mode, r.bed, r.x) : r.x);

    // every part of every toolhead, at its place
    const objs = (r.objects || []).map(outline).filter(Boolean);
    const all = objs.flatMap((o) =>
      (twice ? [0, 1] : [null]).map((i) => {
        const pts = !twice ? o.pts : o.pts.map(([x, y]) => [i ? mate(twin, r.bed, x + r.shift) : x + r.shift, y]);
        const xs = pts.map((p) => p[0]),
          ys = pts.map((p) => p[1]);
        return {
          key: (i ?? '') + ':' + o.name,
          name: o.name,
          tool: i,
          pts,
          x0: Math.min(...xs),
          x1: Math.max(...xs),
          y0: Math.min(...ys),
          y1: Math.max(...ys),
        };
      }),
    );

    const now = r.laying && Number.isFinite(r.x) && Number.isFinite(r.y) ? { x: r.x, y: r.y, tool: r.tool } : null;
    if (now) {
      z = r.z;
      late ??= z > LATE;
      const from = prev && prev.tool === now.tool ? prev : null;
      const far = from ? Math.hypot(now.x - from.x, now.y - from.y) : 0;
      for (const i of tools) {
        for (const o of all)
          if ((o.tool ?? i) === i && inside(o, at(i), r.y))
            seen[o.key] = { z: Math.max(z, seen[o.key]?.z || 0), tool: i };
        if (!objs.length) {
          // the way since the last report, when it is too short to be a travel move in between
          const n = far > 0 && far < 40 ? Math.ceil(far / (CELL / 2)) : 0;
          for (let k = 0; k <= n; k++) {
            const f = n ? k / n : 1;
            const px = n ? from.x + (now.x - from.x) * f : now.x,
              py = n ? from.y + (now.y - from.y) * f : now.y;
            const cx = Math.floor((i && r.mode !== 'single' ? mate(r.mode, r.bed, px) : px) / CELL),
              cy = Math.floor(py / CELL);
            cells.set(`${i} ${cx} ${cy}`, { tool: i, x: cx * CELL, y: cy * CELL, z });
          }
        }
      }
      if (far > 0.5)
        trail = [
          ...trail,
          ...tools.map((i) => ({
            id: ++id,
            tool: i,
            a: [i && r.mode !== 'single' ? mate(r.mode, r.bed, from.x) : from.x, from.y],
            b: [at(i), now.y],
          })),
        ].slice(-TRAIL * tools.length);
    }
    prev = now;

    const parts = all.map(({ key, ...o }) => {
      const s = seen[key];
      // printed a moment ago: as high as the rest. Left behind (one object after the other): as high as it was
      const h = s ? (z - s.z <= 1 ? Math.max(s.z, z) : s.z) : late ? z : 0;
      return { ...o, tool: o.tool ?? s?.tool ?? r.tool, h };
    });
    return { parts, cells: [...cells.values()], trail, z };
  };
}

// the cells of a file without labels, seen from the front: [{ tool, x0, x1, h }]
export function idexColumns(cells) {
  const out = [];
  for (const tool of [0, 1]) {
    const cols = new Map();
    for (const c of cells) if (c.tool === tool) cols.set(c.x, Math.max(c.z, cols.get(c.x) || 0));
    let last = null;
    for (const [x, h] of [...cols].sort((a, b) => a[0] - b[0])) {
      // a column missed between two reports is no gap
      if (last && x - last.x1 <= CELL * 2) {
        last.x1 = x + CELL;
        last.h = Math.max(last.h, h);
      } else out.push((last = { tool, x0: x, x1: x + CELL, h }));
    }
  }
  return out;
}
export const IDEX_CELL = CELL;
