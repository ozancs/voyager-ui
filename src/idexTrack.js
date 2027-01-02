// Where both toolheads of an IDEX printer are, for its drawing. Klipper reports one X (motion_report.live_position),
// that of the carriage moving right now, and says nothing about the other one, which stays where it was left. The
// two do not match in time either: dual_carriage changes when the command is read, up to two seconds before the
// moves in front of it are done. So:
// - in single mode each X is given to the toolhead that can have got there since the last report; the other one
//   stays where it was;
// - a change of mode moves the toolheads one after the other, there and back, quicker than it is reported. RatOS
//   ends it in the same places every time, so both go straight there and wait until its moves are done.

const AFTER = 2.5; // s after a tool change in which the toolheads may still be taking turns

// createIdexTracker()(r) -> [x of T0, x of T1], for each report r:
//   mode, active: of dual_carriage; x: the live X; v: its speed; accel: the most the printer uses (mm, s)
//   est: the time the moves are at; queued: the time up to which they are read
//   homed; printing: past the first extrusion; park: [T0, T1]; bed: printable X; gap: least distance between both
export function createIdexTracker() {
  let pos = null, // [T0, T1]
    mode = '', // the mode the drawing is in
    owner = 0, // the toolhead the last X belonged to
    since = 0, // from when
    tool = null, // the toolhead reported as active: { i, at: read at, until: moves read by then }
    pass = null, // copy or mirror seen in a single mode print: until when it may be a tool change's
    hold = null, // a change of mode under way: { from, until }
    last = null; // { v, dir, est }

  function start(r) {
    pos = [...r.park];
    mode = r.mode;
    owner = r.active;
    since = -Infinity;
    tool = { i: r.active, at: -Infinity, until: -Infinity };
    pass = hold = last = null;
  }
  const pair = (r) => [r.x, mode === 'copy' ? r.x + r.bed / 2 : r.bed - r.x];

  return function update(r) {
    if (!r.homed || !Number.isFinite(r.x)) {
      start(r);
      return [...pos];
    }
    if (!pos) start(r);
    const est = Number.isFinite(r.est) ? r.est : 0,
      queued = Number.isFinite(r.queued) ? r.queued : est;

    // copy mode for a moment inside a tool change of a single mode print: not a change of mode. It is one when it is
    // still on after the moves read with it: RatOS primes both nozzles before it starts a copy or mirror print.
    if (!(r.printing && mode === 'single' && r.mode !== 'single')) pass = null;
    else pass ||= { until: queued + 0.5 };
    const passing = !!pass && est < pass.until;
    if (pass && !passing) {
      // its moves are done: both already are where that mode has them
      mode = r.mode;
      pass = last = null;
    } else if (r.mode !== mode && !passing) {
      mode = r.mode;
      hold = { from: est, until: queued };
      tool = { i: r.active, at: est, until: queued };
      owner = r.active;
      since = est;
      if (mode === 'single') pos[1 - owner] = r.park[1 - owner];
      else pos = [r.bed / 4, (r.bed * 3) / 4];
    }
    if (hold) {
      if (!r.printing && est - hold.from < AFTER) hold.until = Math.max(hold.until, queued);
      // back to single: T1 is active for a moment while it is parked
      if (mode === 'single' && r.active !== owner) {
        owner = r.active;
        pos[1 - owner] = r.park[1 - owner];
      }
      if (est < hold.until) return [...pos];
      hold = last = null;
    }
    if (mode !== 'single') {
      pos = pair(r);
      return [...pos];
    }

    const active = passing ? tool.i : r.active;
    if (active !== tool.i) tool = { i: active, at: est, until: queued };
    const before = pos[owner];
    if (!last) owner = active;
    else {
      const dt = Math.min(2, Math.max(0.05, est - last.est)) + 0.03;
      const reach = (v0) => ((v0 + (r.v || 0)) / 2) * dt + ((r.accel || 5000) * dt * dt) / 4 + 5;
      const other = 1 - owner,
        own = Math.abs(r.x - pos[owner]) / reach(last.v),
        its = Math.abs(r.x - pos[other]) / reach(0);
      // never closer to each other than a toolhead's width, T0 always left of T1
      const blocked = owner === 0 ? r.x > pos[1] - r.gap : r.x < pos[0] + r.gap;
      const changing = passing || est < tool.until || est - tool.at < AFTER;
      // everything read is done, or no change for a while: it is the reported one
      const settled = !passing && (est > queued + 0.3 || (!changing && est - since > AFTER));
      if (settled && owner !== active) {
        // what was taken for the other one was not: that one is parked
        pos[owner] = r.park[owner];
        owner = active;
        since = est;
      } else if (!settled && its <= 1 && (blocked || own > 1 || (changing && its < own * 0.6))) {
        // left while on its way to its parking spot: it got there after the last report
        if (last.v > 20 && Math.sign(r.park[owner] - pos[owner]) === last.dir) pos[owner] = r.park[owner];
        owner = other;
        since = est;
      }
    }
    pos[owner] = r.x;
    last = { v: r.v || 0, dir: Math.sign(r.x - before) || last?.dir || 0, est };
    return [...pos];
  };
}
