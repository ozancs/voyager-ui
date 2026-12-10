// Klipper phase correction in the demo (not part of the public demo: set localStorage voyager-ui-phase-demo to 1).
// The plugin's status object as its docs describe it (docs/status.md), a verification report per motor, and its
// commands: ENABLE / DISABLE switch it, CALIBRATE / VERIFY run a short pretend measurement with progress.

export const PC_DIR = 'config/phase_correction';
export const PC_REPORT = 'verify-20261209-101500.json';

export const pcFixture = () => ({
  version: '0.16.0',
  enabled: true,
  active: { stepper_x: true, stepper_y: true },
  steppers: ['stepper_x', 'stepper_y'],
  harmonics: [1, 2, 4],
  groups: {},
  trim: {},
  calibrating: null,
  profile: '~/printer_data/config/phase_correction/profile.json',
  profile_ok: true,
  profile_problems: {},
  profile_error: null,
  forced: false,
  saved: '2026-12-09 10:02:11',
  broken: null,
  progress: null,
  recent: [],
  last_report: PC_REPORT,
  last_run: null,
  previous: '2026-12-02 18:40:05',
  results_root: 'config',
  results_path: 'phase_correction',
  checks: { numpy: true, accelerometer: true, auto_enable: true },
});

// the parts of a verification report the panels read: the headline change per motor
export const pcReport = () => ({
  type: 'verify',
  schema: 3,
  arms: ['off', 'on'],
  by_arm: {
    on: {
      stepper_x: { disp_harm: { total: { change: -0.86 } }, disp_band: { total: { change: -0.21 } } },
      stepper_y: { disp_harm: { total: { change: -0.79 } }, disp_band: { total: { change: -0.17 } } },
    },
  },
});

export const PC_HELP = {
  PHASE_CORRECTION_CALIBRATE: 'Measure the motor error and build the correction tables',
  PHASE_CORRECTION_VERIFY: 'Compare the motors with the correction off and on',
  PHASE_CORRECTION_STATUS: 'Phase correction state',
  PHASE_CORRECTION_ENABLE: 'Enable phase correction',
  PHASE_CORRECTION_DISABLE: 'Disable phase correction',
  PHASE_CORRECTION_RESTORE: 'Swap the profile with the previous one',
};

let stopAsked = false;
export const pcStopDemo = () => {
  stopAsked = true;
  return {};
};

// a G-code line starting with PHASE_CORRECTION_; returns a promise for the measurements (they hold the queue)
export function pcDemoCmd(S, status, { pushStatus, emitLines }) {
  const pc = status.phase_correction;
  const fail = (msg) => {
    throw new Error(msg);
  };
  if (/^PHASE_CORRECTION_ENABLE\b/.test(S)) {
    if (!pc.saved) fail('phase_correction: no calibration');
    pushStatus({ phase_correction: { enabled: true, active: { stepper_x: true, stepper_y: true } } });
    emitLines(['// phase_correction: enabled on stepper_x, stepper_y']);
    return 'ok';
  }
  if (/^PHASE_CORRECTION_DISABLE\b/.test(S)) {
    pushStatus({ phase_correction: { enabled: false, active: { stepper_x: false, stepper_y: false } } });
    emitLines(['// phase_correction: disabled']);
    return 'ok';
  }
  if (/^PHASE_CORRECTION_(STATUS|RESTORE)\b/.test(S)) {
    emitLines([
      `// phase_correction ${pc.version}: ${pc.enabled ? 'enabled' : 'disabled'}, profile saved ${pc.saved}`,
      '// stepper_x: corrected, harmonics 1, 2, 4',
      '// stepper_y: corrected, harmonics 1, 2, 4',
    ]);
    return 'ok';
  }
  const m = S.match(/^PHASE_CORRECTION_(CALIBRATE|VERIFY)\b/);
  if (!m) fail(`Unknown command:"${S.split(' ')[0]}"`);
  if (!status.toolhead.homed_axes.includes('x')) fail('phase_correction: home all axes first (G28)');
  const mode = m[1] === 'CALIBRATE' ? 'calibration' : 'verification';
  const steppers = /STEPPER=(\S+)/.exec(S)?.[1] ? [/STEPPER=(\S+)/.exec(S)[1]] : pc.steppers;
  const total = 6;
  const plan = steppers.flatMap((s) => Array.from({ length: total }, (_, i) => [s, i + 1]));
  stopAsked = false;
  return new Promise((res) => {
    let k = 0;
    const tick = () => {
      if (stopAsked || k >= plan.length) {
        const ok = !stopAsked;
        pushStatus({
          phase_correction: {
            progress: null,
            calibrating: null,
            last_run: { mode, stepper: null, ok, stopped: !ok, error: null, report: ok ? PC_REPORT : null },
            ...(ok && mode === 'calibration' ? { saved: new Date().toISOString().slice(0, 19).replace('T', ' ') } : {}),
          },
        });
        emitLines([ok ? `// phase_correction: ${mode} finished` : `// phase_correction: ${mode} stopped`]);
        return res('ok');
      }
      const [s, i] = plan[k++];
      const speed = Math.round(10 * 1.6 ** (i - 1));
      pushStatus({
        phase_correction: {
          calibrating: mode === 'calibration' ? s : null,
          progress: { mode, stepper: s, index: i, total, speed, dir: 1, eta: (plan.length - k) * 3, elapsed: k * 3 },
        },
      });
      emitLines([`// phase_correction: ${s} point ${i}/${total} at ${speed} mm/s`]);
      setTimeout(tick, 3000);
    };
    tick();
  });
}
