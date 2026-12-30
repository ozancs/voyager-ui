// Only draw the preview belonging to this exact file cursor. The status of
// the selected record and the worker result can arrive in separate updates.
export function resumePath(preview, point) {
  if (!preview || !point || preview.id !== point.id || preview.offset !== point.offset) return null;
  const [x, y] = point.gcode_position || [];
  const { before, after } = preview;
  if (![x, y].every(Number.isFinite) || !Array.isArray(before) || !Array.isArray(after)) return null;
  const all = [...before, ...after];
  if (
    !all.length ||
    all.length > 180 ||
    !all.every((s) => Array.isArray(s) && s.length === 5 && s.every(Number.isFinite))
  )
    return null;
  const xs = [x],
    ys = [y];
  for (const [a, b, c, d] of all) {
    xs.push(a, c);
    ys.push(b, d);
  }
  const left = Math.min(...xs),
    top = Math.max(...ys);
  const w = Math.max(...xs) - left,
    h = top - Math.min(...ys);
  const scale = Math.min(264 / Math.max(w, 1), 164 / Math.max(h, 1));
  const project = (a, b) =>
    [150 + (a - left - w / 2) * scale, 100 + (top - b - h / 2) * scale].map((v) => +v.toFixed(2));
  // Separate subpaths preserve gaps. Travel moves get a dashed stroke.
  const groups = {};
  function draw(lines, tone) {
    for (const [a, b, c, d, e] of lines) {
      const key = tone + (e ? '' : ' travel');
      groups[key] = (groups[key] || '') + 'M' + project(a, b) + 'L' + project(c, d);
    }
  }
  draw(after, 'later');
  draw(before.slice(0, -1), 'earlier');
  draw(before.slice(-1), 'last');
  return { groups, marker: project(x, y), x, y, info: preview };
}
