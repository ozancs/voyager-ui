// both toolheads of an IDEX printer from what Klipper reports (idexTrack.js), against a small printer: commands are
// read up to two seconds ahead of the moves, and the state is reported four times a second
import { describe, it, expect } from 'vitest';
import { createIdexTracker } from '../src/idexTrack.js';

const PARK = [-58.6, 360];
const BED = 300;
const ACC = 5000;

// one move from rest to rest: its length in time, and place and speed at a time in it
function move(from, to, speed) {
  const d = Math.abs(to - from),
    s = Math.sign(to - from);
  const v = Math.min(speed, Math.sqrt(d * ACC)),
    ta = v / ACC,
    tc = (d - v * ta) / v || 0;
  return {
    T: 2 * ta + tc,
    at(t) {
      if (t <= ta) return [from + (s * ACC * t * t) / 2, ACC * t];
      if (t <= ta + tc) return [from + s * ((v * ta) / 2 + v * (t - ta)), v];
      const r = Math.max(0, 2 * ta + tc - t);
      return [to - (s * ACC * r * r) / 2, ACC * r];
    },
  };
}

// cmds: ['T0'|'T1'|'copy'|'mirror'] | ['x', to, speed] | ['wait', s]
function printer(cmds, first = 0, p0 = [150, PARK[1]]) {
  let p = [...p0],
    act = first,
    mode = 'single',
    off = 0,
    end = 10;
  const moves = [],
    states = [{ t: 0, mode, active: act, queued: 10 }];
  for (const [c, a, b] of cmds) {
    const read = Math.max(states[states.length - 1].t, end - 2, 10);
    if (c === 'wait') end = Math.max(end, read) + a;
    else if (c === 'x') {
      const m = move(p[act], a, b || 400);
      const [t0, i, md, o, q] = [end, act, mode, off, [...p]];
      moves.push({
        t0,
        t1: t0 + m.T,
        see(t) {
          const [x, v] = m.at(t - t0);
          const h = [...q];
          h[i] = x;
          if (md === 'copy') h[1] = x + o;
          if (md === 'mirror') h[1] = o - x;
          return { x, v, heads: h };
        },
      });
      end = t0 + m.T;
      p = moves[moves.length - 1].see(end).heads;
    } else {
      if (c === 'copy' || c === 'mirror') {
        off = c === 'copy' ? p[1] - p[0] : p[1] + p[0];
        mode = c;
        act = 0;
      } else {
        mode = 'single';
        act = +c[1];
      }
      // the reported X changes with the carriage
      const [i, q] = [act, [...p]];
      moves.push({ t0: end, t1: end, see: () => ({ x: q[i], v: 0, heads: q }) });
    }
    states.push({ t: read, mode, active: act, queued: end });
  }
  return {
    end,
    at(t) {
      const m = moves.filter((k) => k.t0 <= t).pop();
      const now = m ? m.see(Math.min(t, m.t1)) : { x: p0[first], v: 0, heads: p0 };
      if (m && t > m.t1) now.v = 0;
      const s = states.filter((k) => k.t <= t).pop();
      return { ...now, mode: s.mode, active: s.active, queued: s.queued, est: t };
    },
  };
}

// the X taken as it is, with the mode as reported
const plain = ({ mode, active, x }) =>
  mode === 'copy' ? [x, x + BED / 2] : mode === 'mirror' ? [x, BED - x] : active ? [PARK[0], x] : [x, PARK[1]];
const DANCE = [
  ['x', 75],
  ['x', 45],
  ['x', 105],
  ['x', 75],
];
const TO_BOTH = [['T1'], ['x', 360], ['T0'], ['x', 75], ['T1'], ['x', 225]];
const run = (cmds, more, seen) => {
  const sim = printer(cmds);
  for (let phase = 0; phase < 0.25; phase += 0.02) {
    const track = createIdexTracker();
    const all = [];
    for (let t = 9 + phase; t < sim.end + 1; t += 0.25) {
      const s = sim.at(t);
      const r = { ...s, accel: ACC, homed: true, printing: false, park: PARK, bed: BED, gap: 50, ...more };
      all.push({ t, mode: s.mode, real: s.heads, got: track(r), old: plain(r) });
    }
    seen(all);
  }
};
const off = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const travel = (l) => l.slice(1).reduce((n, h, i) => n + Math.abs(h[0] - l[i][0]) + Math.abs(h[1] - l[i][1]), 0);

describe('IDEX toolhead tracking', () => {
  // [commands, printing]
  const TOOLS = {
    'a tool change': [[['x', 200], ['x', -58.6], ['T1'], ['x', 250], ['x', 120], ['wait', 1]], true],
    'two tool changes': [
      [
        ['x', 200],
        ['x', -58.6],
        ['T1'],
        ['x', 120],
        ['x', 180],
        ['wait', 1],
        ['x', 360],
        ['T0'],
        ['x', 90],
        ['wait', 1],
      ],
      true,
    ],
    'the other one left over the bed': [[['x', 20], ['wait', 3], ['T1'], ['x', 200], ['wait', 4], ['x', 280]], false],
    'a print with fast travel moves': [
      [
        ['x', 20, 600],
        ['x', 290, 600],
        ['x', 100, 600],
        ['x', 285, 600],
        ['x', 10, 600],
        ['x', 150, 600],
        ['wait', 1],
      ],
      true,
    ],
  };
  for (const [name, [cmds, printing]] of Object.entries(TOOLS))
    it('follows ' + name, () =>
      run(cmds, { printing }, (all) => {
        for (const s of all) expect(off(s.got, s.real), 'at ' + s.t).toBeLessThan(1);
      }),
    );

  const MODES = {
    'to copy': [[...TO_BOTH, ['copy'], ...DANCE, ['wait', 1]], 1],
    'to mirror': [[...TO_BOTH, ['mirror'], ...DANCE, ['wait', 1]], 1],
    'back to single': [
      [
        ...TO_BOTH,
        ['copy'],
        ...DANCE,
        ['wait', 4],
        ['x', 150],
        ['T0'],
        ['T1'],
        ['x', 360],
        ['T0'],
        ['x', 150],
        ['wait', 1],
      ],
      2,
    ],
  };
  for (const [name, [cmds, changes]] of Object.entries(MODES))
    it('goes straight ' + name, () =>
      run(cmds, {}, (all) => {
        const end = all[all.length - 1];
        expect(off(end.got, end.real)).toBeLessThan(1);
        for (const s of all) expect(s.got[1] - s.got[0]).toBeGreaterThan(50);
        // no swinging: little more than the way there and back
        expect(travel(all.map((s) => s.got))).toBeLessThan(changes * 480);
        expect(travel(all.map((s) => s.got))).toBeLessThan(travel(all.map((s) => s.old)));
      }),
    );

  it('ends right after a tool change that moves both in copy mode', () =>
    run(
      [['x', 200], ['copy'], ['x', 100], ['T1'], ['x', 180], ['T0'], ['x', -58.6], ['T1'], ['x', 90], ['wait', 1]],
      { printing: true },
      (all) => {
        const end = all[all.length - 1];
        expect(off(end.got, end.real)).toBeLessThan(1);
      },
    ));
  for (const mode of ['copy', 'mirror'])
    it(`a ${mode} print, primed in single mode: both where they print`, () => {
      const lines = Array.from({ length: 30 }, (_, i) => ['x', i % 2 ? 50 : 110, 150]);
      run(
        [
          ['x', 20],
          ['wait', 1],
          ['x', -58.6],
          ['T1'],
          ['x', 280],
          ['wait', 1],
          ['x', 225],
          ['T0'],
          ['x', 75],
          [mode],
          ...lines,
        ],
        { printing: true },
        (all) => {
          const t0 = all.find((s) => s.mode === mode).t;
          const later = all.filter((s) => s.t > t0 + 3);
          expect(later.length).toBeGreaterThan(20);
          for (const s of later) expect(off(s.got, s.real), 'at ' + s.t).toBeLessThan(1);
        },
      );
    });
  const at = { v: 0, est: 5, queued: 1, homed: true, park: PARK, bed: BED, gap: 50, active: 0 };
  it('starts with the other one parked, and again when homing is lost', () => {
    const track = createIdexTracker();
    expect(track({ ...at, mode: 'single', x: 100 })).toEqual([100, 360]);
    expect(track({ ...at, mode: 'single', x: 100, homed: false })).toEqual(PARK);
  });
  it('opened in copy or mirror mode', () => {
    expect(createIdexTracker()({ ...at, mode: 'copy', x: 80 })).toEqual([80, 230]);
    expect(createIdexTracker()({ ...at, mode: 'mirror', x: 80 })).toEqual([80, 220]);
  });
});
