// Phoenix status objects for the demo (shapes from phoenix-for-klipper/integrations/voyager/fixtures). The
// coordinates are examples, not a park or calibration setting for a real printer.
const now = Date.now() / 1000;
const cp = (index, ago, x, y, z, layer) => ({
  id: 'cp' + index,
  index,
  saved_at: now - ago,
  offset: 812400 - index * 4100,
  machine_position: [x, y, z],
  gcode_position: [x, y, z],
  layer_z: layer,
  z_above_layer: +(z - layer).toFixed(2),
  extruder_target: 240,
  bed_target: 80,
});
const base = {
  api_version: 1,
  version: '0.1.0',
  revision: 1,
  busy: false,
  recovery_available: true,
  job_id: 'phoenix-demo-job',
  filename: 'bracket_v3.gcode',
  file_size: 1835120,
  reason: 'unclean_shutdown',
  error: null,
  profile_ready: true,
  home_xy: 'g28',
  checks: {
    bed_attached: false,
    axes_unmoved: false,
    plate_unmoved: false,
    nozzle_free: false,
    path_clear: false,
    uncertainty_accepted: false,
  },
  selected_index: 0,
  checkpoints: [
    cp(0, 742, 130.4, 101.2, 20.6, 20.0),
    cp(1, 751, 128.9, 96.5, 20.0, 20.0),
    cp(2, 760, 118.2, 88.0, 20.0, 20.0),
    cp(3, 771, 102.7, 120.3, 19.8, 19.8),
  ],
  assumed_position: [130.4, 101.2, 20.6],
  plan: null,
  storage_error: null,
  journal_fallback: false,
  uncertainties: ['axes_assumed_unchanged', 'queued_motion', 'z_hop', 'sample_gap'],
  capabilities: {
    z_homing: false,
    z_hop: true,
    checkpoint_selection: true,
    arbitrary_line_selection: false,
    automatic_resume: false,
  },
};
const setup = (o = {}) => ({
  complete: true,
  profile_ready: true,
  profile_error: null,
  park: [10, 10],
  clearance: 5,
  hooks: { start: ['PRINT_START'], end: ['PRINT_END'] },
  slicer_confirmed: false,
  homed_axes: 'xyz',
  can_edit: false,
  can_use_current: false,
  can_jog: false,
  current_position: [130.4, 101.2, 20.6],
  steps: [
    { id: 'module', state: 'ok', message: 'Phoenix module loaded' },
    { id: 'printer', state: 'ok', message: 'Printer configuration supported' },
    { id: 'hooks', state: 'ok', message: 'Print hooks found/confirmed' },
    { id: 'park', state: 'ok', message: 'Park point saved' },
    { id: 'test', state: 'manual', message: 'Verify recording on a small supervised test print' },
  ],
  ...o,
});
base.setup = setup();
// the empty-bed demo object (backend 0.3), closed
base.demo = {
  phase: 'off',
  home_xy_available: true,
  park_source: 'saved_profile',
  homed_axes: 'xyz',
  heaters_off: true,
  can_start: false,
};
const idleBase = {
  ...base,
  phase: 'idle',
  recovery_available: false,
  job_id: null,
  filename: null,
  file_size: null,
  reason: '',
  checkpoints: [],
  assumed_position: null,
};
const all = Object.fromEntries(Object.keys(base.checks).map((k) => [k, true]));
const plan = {
  assumed: [130.4, 101.2, 20.6],
  lift: [130.4, 101.2, 25.6],
  park: [10, 10, 25.6],
  above_target: [130.4, 101.2, 25.6],
  target: [130.4, 101.2, 20.6],
};
export const PHOENIX_FIXTURES = {
  detected: base,
  prepared: { ...base, phase: 'prepared', recovery_available: false, checks: all, plan },
  blocked: {
    ...base,
    phase: 'blocked',
    recovery_available: false,
    checks: all,
    plan,
    error: 'Recovery was interrupted after preparation began. Position needs manual review.',
  },
};
PHOENIX_FIXTURES.detected = { ...base, phase: 'detected' };
// a record from Phoenix 0.4.15 or older after a config change: Lift and park asks for the review
PHOENIX_FIXTURES.review = { ...base, phase: 'detected', config_review_needed: true };
// idle on an empty, homed printer with setup still to do (hooks missing, no park point)
PHOENIX_FIXTURES.setup = {
  ...idleBase,
  profile_ready: false,
  setup: setup({
    complete: false,
    profile_ready: false,
    hooks: { start: ['PRINT_START'], end: [] },
    can_edit: true,
    can_use_current: true,
    can_jog: true,
    current_position: [12.5, 290.0, 30.0],
    steps: [
      { id: 'module', state: 'ok', message: 'Phoenix module loaded' },
      { id: 'printer', state: 'ok', message: 'Printer configuration supported' },
      {
        id: 'hooks',
        state: 'needs_action',
        message: 'Rerun setup to connect macros, or add PHOENIX_START/PHOENIX_END in your slicer',
      },
      { id: 'park', state: 'needs_action', message: 'Choose a clear park point on an empty bed' },
      { id: 'test', state: 'manual', message: 'Verify recording on a small supervised test print' },
    ],
  }),
};
PHOENIX_FIXTURES.ready = { ...idleBase, setup: setup({ can_edit: true, can_use_current: true, can_jog: true }) };
// a print being recorded: the newest checkpoint is a few seconds old
PHOENIX_FIXTURES.recording = { ...base, phase: 'recording', recovery_available: false, reason: '' };

// ---- Phoenix 0.5: the same interrupted print with the `recovery` object ----
const v5 = {
  ...base,
  version: '0.5.0',
  config_review_needed: false,
  recording_warning: null,
  recording_warning_codes: [],
  capabilities: { ...base.capabilities, automatic_resume: true },
};
const analysis = (applicable) => ({
  schema: 2,
  applicable,
  last_checkpoint: applicable
    ? { id: base.checkpoints[0].id, saved_at: base.checkpoints[0].saved_at, offset: base.checkpoints[0].offset }
    : null,
  assumed_position: applicable ? base.assumed_position : null,
  position_source: applicable ? { x: 'recorded', y: 'recorded', z: 'recorded' } : null,
  candidate_resume_offset: applicable ? base.checkpoints[0].offset : null,
});
export function demoPreview(point) {
  const [x, y] = point.gcode_position;
  const before = [];
  for (let i = 0; i < 3; i++) {
    const left = 99 + i,
      right = 142 - i,
      bottom = 79 + i,
      top = 116 - i;
    before.push(
      [left, bottom, right, bottom, 1],
      [right, bottom, right, top, 1],
      [right, top, left, top, 1],
      [left, top, left, bottom, 1],
    );
  }
  const hop = point.z_above_layer || null;
  before.push([101, 81, x, y, hop ? 0 : 1]);
  return {
    id: point.id,
    offset: point.offset,
    layer: 100,
    total: 228,
    layer_z: 20,
    hop,
    feature: 'Sparse infill',
    speed: hop ? 180 : 65,
    move: hop ? 'travel' : 'extrusion',
    before,
    after: [
      [x, y, 136, 87, 1],
      [136, 87, 136, 100, 1],
      [136, 100, 124, 112, 1],
      [124, 112, 112, 112, 1],
      [112, 112, 134, 90, 1],
    ],
  };
}
const recover = (o = {}, status = {}) => ({
  ...v5,
  resume_preview: demoPreview(base.checkpoints[0]),
  phase: o.blocker ? 'blocked' : 'detected',
  recovery_available: !o.blocker,
  error: o.blocker?.text ?? null,
  // the four checks that 0.5 dropped always read true
  checks: { ...all, bed_attached: false, path_clear: false },
  // an older point is offered only while it lies on the same layer
  checkpoints: base.checkpoints.map((c) => ({ ...c, selectable: c.layer_z === base.checkpoints[0].layer_z })),
  analysis: analysis(true),
  recovery: {
    mode: null,
    stage: 'offer',
    checklist: [
      { id: 'part_attached', checked: false },
      { id: 'path_clear', checked: false },
    ],
    warnings: [],
    blocker: null,
    autopilot_available: true,
    autopilot_reason: null,
    autopilot_reason_code: null,
    temps: {
      nozzle: { current: 26, target: 0, saved: 240 },
      bed: { current: 24, target: 0, saved: 80 },
      extras: [{ name: 'heater_generic chamber', current: 24, target: 0, saved: 40 }],
    },
    release_temp: 150,
    heated: false,
    primed: false,
    countdown: null,
    autopilot_countdown: 10,
    can: { recover: !o.blocker, lift: false, heat: false, prime: false, resume: false, cancel: false },
    ...o,
  },
  ...status,
});
const warned = (code, text, position = false) => ({
  warnings: [{ code, text, position }],
  ...(position && { autopilot_available: false, autopilot_reason: text, autopilot_reason_code: code }),
});
PHOENIX_FIXTURES.recover = recover();
PHOENIX_FIXTURES['recover-config'] = recover(
  warned('config_changed', 'Changed since the saved print: [stepper_x], [tmc2209 stepper_x].'),
);
PHOENIX_FIXTURES['recover-old'] = recover(
  warned(
    'config_changed',
    'This record is from an old Phoenix version and cannot show whether the printer settings changed since the print.',
  ),
);
PHOENIX_FIXTURES['recover-nohome'] = recover(
  warned(
    'xy_not_homed',
    'X and Y are not homed, because your homing macro also homes Z and X/Y are sensorless. The saved position is used, so do not move the head.',
    true,
  ),
  { home_xy: 'off' },
);
PHOENIX_FIXTURES['recover-nopark'] = recover(
  warned(
    'no_park_point',
    'No park point is saved. The head stays where it is after the lift; heat and clean the nozzle there.',
  ),
  {
    profile_ready: false,
    setup: setup({
      complete: false,
      profile_ready: false,
      steps: base.setup.steps.map((x) => (x.id === 'park' ? { ...x, state: 'needs_action' } : x)),
    }),
  },
);
// the power went while the print was paused: the head was parked above the print and nothing held it there
PHOENIX_FIXTURES['recover-paused'] = recover(
  warned(
    'z_unheld',
    'The motors were off while the nozzle was above the print. If the gantry or the bed sank meanwhile, the print continues too low or too high.',
    true,
  ),
  {
    assumed_position: [10, 10, 30.6],
    analysis: {
      ...analysis(true),
      assumed_position: [10, 10, 30.6],
      position_source: { x: 'paused', y: 'paused', z: 'paused' },
    },
  },
);
PHOENIX_FIXTURES['recover-blocked'] = recover({
  blocker: { code: 'file_changed', text: 'bracket_v3.gcode is not the file that was being printed.' },
  autopilot_available: false,
  autopilot_reason: 'bracket_v3.gcode is not the file that was being printed.',
  autopilot_reason_code: 'blocked',
});
// an ordinary print and an idle printer with Phoenix 0.5: `recovery` is there, but null
PHOENIX_FIXTURES['recording-warning'] = {
  ...v5,
  phase: 'recording',
  recovery_available: false,
  reason: '',
  recovery: null,
  analysis: { ...analysis(true), candidate_resume_offset: null },
  recording_warning:
    'This print uses skew correction, which cannot be restored on this Klipper. A fan or an extra heater could not be read. Its setting is not restored.',
  recording_warning_codes: ['skew', 'accessory_unreadable'],
};
PHOENIX_FIXTURES['idle-v5'] = {
  ...v5,
  ...PHOENIX_FIXTURES.ready,
  version: '0.5.0',
  recovery: null,
  analysis: analysis(false),
};
