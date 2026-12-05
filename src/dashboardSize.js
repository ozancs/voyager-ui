// A stable logical canvas preserves card positions and proportions on resize.
// Below 40%, switch to the independent stacked layout rather than unreadable controls. Down to it the grid stays:
// a layout arranged on a full screen still shows as a grid in half of the same screen (a common way to use it).
export function dashboardSize(available, savedWidth) {
  const reference = Number.isFinite(savedWidth) && savedWidth >= 600 && savedWidth <= 6000 ? savedWidth : 1200;
  const room = Math.max(0, Number(available) || 0);
  const width = Math.max(reference, room);
  const scale = room ? Math.min(1, room / width) : 1;
  return { width, scale, grid: room >= 700 && scale >= 0.4 };
}
