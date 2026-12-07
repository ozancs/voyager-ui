// The column count for n pictures in a w x h box that gives each one the most room: every cell holds a picture of
// the given shape (contain), each cell also carries a caption row of capH px, and the cells are gap px apart. When
// two choices are close (within 10 %), the one with fewer rows wins: side by side reads better than stacked.
export function bestGrid(n, w, h, gap = 10, capH = 0, aspect = 16 / 9) {
  if (n <= 1) return { cols: 1, rows: 1 };
  if (!(w > 0 && h > 0)) return { cols: Math.min(n, 2), rows: Math.ceil(n / Math.min(n, 2)) };
  let best = { cols: 1, rows: n, area: -1 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cw = (w - gap * (cols - 1)) / cols;
    const ch = (h - gap * (rows - 1)) / rows - capH;
    if (cw <= 0 || ch <= 0) continue;
    const pw = Math.min(cw, ch * aspect);
    const area = pw * (pw / aspect);
    if (area >= best.area * 0.9) best = { cols, rows, area: Math.max(area, best.area) };
  }
  return { cols: best.cols, rows: best.rows };
}

// The scale a picture of the given shape (width / height) needs after a 90° / 270° turn to stay inside a w x h box
// it was first fitted into (contain). A landscape camera in a landscape box shrinks (1 / aspect); in a box that has
// the turned shape (a portrait frame for a camera mounted on its side) it grows to fill it.
export function turnedScale(aspect, w, h) {
  if (!(aspect > 0)) return 1;
  if (!(w > 0 && h > 0)) return aspect > 1 ? 1 / aspect : 1;
  const [pw, ph] = w / h > aspect ? [h * aspect, h] : [w, w / aspect];
  return Math.min(w / ph, h / pw);
}
