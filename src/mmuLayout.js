// How the MMU card lays out the gates of a unit, and the way of the filament from a gate's spool to its path.

const ALL = 190, // px a tile needs for everything about its spool
  TILE = 112, // for the spool beside its tool and material
  SMALL = 66; // for the spool above them
export const GAP = 8;

// n gates in w px -> { mode, cols, rows }: 'all' (every tile tells everything), 'big' (only the one in use),
// 'small' (none, in as many rows as it takes)
export function gateLayout(n, w) {
  if (n * (ALL + GAP) - GAP <= w) return { mode: 'all', cols: n, rows: 1 };
  if ((n - 1) * (TILE + GAP) + ALL <= w) return { mode: 'big', cols: n, rows: 1 };
  const fit = Math.max(1, Math.floor((w + GAP) / (SMALL + GAP)));
  const rows = Math.ceil(n / fit);
  return { mode: 'small', cols: Math.ceil(n / rows), rows };
}

// a line through these points with round corners, as an SVG path
export function roundLine(pts, radius = 10) {
  const p = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.5);
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [a, b, c] = [p[i - 1], p[i], p[i + 1]];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]),
      lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const r = Math.min(radius, la / 2, lc / 2);
    const at = (q, l) => [b[0] + ((q[0] - b[0]) * r) / l, b[1] + ((q[1] - b[1]) * r) / l].map((v) => +v.toFixed(1));
    d += `L${at(a, la).join(' ')}Q${b[0]} ${b[1]} ${at(c, lc).join(' ')}`;
  }
  return d + `L${p.at(-1)[0]} ${p.at(-1)[1]}`;
}

// The filament's way: out of the tile, between the tiles of the rows below it, back to the left under the unit's box,
// past the units below, and into the path. All in px of the card:
//   x, y: the spool's middle, the tile's bottom; gapX: the gap beside the tile, null in the last row;
//   under: just below the unit's box; side: left of all boxes, null in the last unit; last: just below the last box;
//   inX: where the filament of the first gate comes down; toX, toY: the start of the path
export function filamentWay({ x, y, gapX, under, side, last, inX, toX, toY }) {
  const pts = [[x, y]];
  if (gapX != null) pts.push([x, y + GAP / 2], [gapX, y + GAP / 2], [gapX, under]);
  else if (side == null && Math.abs(x - inX) < 2)
    return roundLine(
      [
        [x, y],
        [x, toY],
        [toX, toY],
      ],
      14,
    );
  else pts.push([x, under]);
  const down = side ?? inX;
  if (side != null) pts.push([side, under], [side, toY]);
  else pts.push([down, last], [down, toY]);
  return roundLine([...pts, [toX, toY]]);
}
