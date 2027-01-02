// Talking to aldis, the firmware updater that runs as a Moonraker agent (FirmwareCard), and reading what it says.

export const askAldis = (api, method, args = null) =>
  api.call('server.extensions.request', { agent: 'aldis', method, arguments: args });

// Moonraker answers "Agent aldis RPC error" and puts aldis's own error inside it
export const aldisError = (e) => e?.data?.message || e?.message || String(e);

// v2026.12.00-0-g122c70c8 -> v2026.12.00; commits past a release stay: v0.13.0-770
export const shortVersion = (v) =>
  String(v || '')
    .replace(/-g[0-9a-f]+(-dirty)?$/, '')
    .replace(/-0$/, '');

// "v2026.12.00 → v2027.01.00", or the version alone. Only Klipper's own firmware follows the host: what the version
// of another board (a Beacon) is compared with is only in aldis's message
export function firmwareLine(b, host) {
  const now = shortVersion(b.running_version);
  const next = shortVersion(host?.checkout_version || host?.software_version);
  return b.state === 'update_available' && /^v/.test(now) && next && next !== now ? `${now} → ${next}` : now;
}

// Where each board of a run is: { <name>: { phase, message, now } }. names: the boards it was started for, when known
export function boardSteps(run, names = []) {
  const out = {};
  if (!run) return out;
  for (const name of names) out[name] = { phase: 'wait', message: '', now: false };
  let last = null;
  for (const m of run.messages || []) {
    if (!m.mcu) continue;
    // the next board has its turn: what was flashed and checked before it is done
    if (last && last !== m.mcu && ['verify', 'reconnect'].includes(out[last].phase)) out[last].phase = 'done';
    out[m.mcu] = { phase: m.phase, message: m.message, now: false };
    last = m.mcu;
  }
  if (last && out[last].phase !== 'done') out[last].now = true;
  return out;
}
