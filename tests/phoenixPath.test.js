import { it, expect } from 'vitest';
import { resumePath } from '../src/phoenixPath';
import { PHOENIX_FIXTURES, demoPreview } from '../src/demo/phoenixFixtures';

const {
  checkpoints: [a, b],
  resume_preview: preview,
} = PHOENIX_FIXTURES.recover;
it('rejects an old cursor, legacy data and malformed segments', () => {
  expect(resumePath(preview, b)).toBeNull();
  expect(resumePath({ ...preview, offset: 1 }, a)).toBeNull();
  expect(resumePath(null, a)).toBeNull();
  expect(resumePath({ ...preview, after: [[1, 2, NaN, 3, 0]] }, a)).toBeNull();
});
it('keeps travel distinct from extrusion and updates the selected marker', () => {
  const first = resumePath(preview, a),
    second = resumePath(demoPreview(b), b);
  expect(first.groups['last travel']).toContain('L' + first.marker);
  expect(second.groups.last).toContain('L' + second.marker);
  expect(second.marker).not.toEqual(first.marker);
  expect(first.info.hop).toBe(0.6);
  expect(second.info.hop).toBeNull();
});
it('keeps equal scales and positive Y up even for disconnected moves', () => {
  const p = resumePath(
    {
      ...preview,
      before: [],
      after: [
        [0, 0, 10, 10, 1],
        [10, 0, 0, 10, 1],
      ],
    },
    { ...a, gcode_position: [5, 5, 1] },
  );
  expect(p.marker).toEqual([150, 100]);
  expect(p.groups.later).toEqual('M68,182L232,18M232,182L68,18');
});
