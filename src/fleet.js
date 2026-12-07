// All printers overview: reads the state of every saved printer over plain HTTP (no second websocket), every few
// seconds while the page is open. Each printer is asked with its own login token (the same one the UI keeps per
// address), never with another printer's. The printer this page is connected to comes from the live state.
import { printerList, currentHost, ownPrinter } from './printers';

const Q =
  '/printer/objects/query?webhooks&print_stats=state,filename,print_duration,info&virtual_sdcard=progress' +
  '&display_status=progress&extruder=temperature,target&heater_bed=temperature,target';

// the printer's chamber temperature, if it has one: a heater, sensor or temperature fan named chamber (exactly
// "chamber" first, a heater before a sensor), or null. "MMU Chamber" and the like only when nothing else is there.
export function findChamber(objects = []) {
  const all = objects.filter(
    (o) => /^(heater_generic|temperature_sensor|temperature_fan) /i.test(o) && /chamber/i.test(o.split(' ')[1] || ''),
  );
  const rank = (o) => (/ chamber$/i.test(o) ? 0 : 2) + (/^heater_generic /i.test(o) ? 0 : 1);
  return all.sort((a, b) => rank(a) - rank(b))[0] || null;
}
// the biggest thumbnail of a file's metadata, as the path under gcodes/ (thumbnails sit next to the file)
export function thumbPath(filename, meta) {
  const th = [...(meta?.thumbnails || [])].sort((a, b) => b.width - a.width)[0];
  if (!th) return null;
  const dir = String(filename || '')
    .split('/')
    .slice(0, -1)
    .join('/');
  return (dir ? dir + '/' : '') + th.relative_path;
}
const encPath = (p) => p.split('/').filter(Boolean).map(encodeURIComponent).join('/');

export const base = (host) => (host ? `${location.protocol}//${host}` : '');
// nginx serves webcams next to Moonraker; an address with Moonraker's own port (71xx) has them on port 80
export function webBase(host) {
  if (!host) return '';
  const [h, port] = host.split(':');
  return `${location.protocol}//${port && /^71\d\d$/.test(port) ? h : host}`;
}
// a camera of another printer as the card's live view (WebcamView) needs it: its addresses made absolute
const absUrl = (host, u) => (!u || /^https?:\/\//.test(u) ? u : webBase(host) + (u.startsWith('/') ? u : '/' + u));
export const camAt = (host, c) => ({
  ...c,
  stream_url: absUrl(host, c.stream_url || '/webcam/?action=stream'), // WebcamView's default, on that printer
  snapshot_url: absUrl(host, c.snapshot_url),
});
export function token(host) {
  try {
    return JSON.parse(localStorage.getItem('voyager-ui-auth' + (host ? '@' + host : '')) || '{}').token || '';
  } catch {
    return '';
  }
}
async function get(host, path) {
  const tok = token(host);
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(base(host) + path, {
      cache: 'no-store',
      headers: tok ? { Authorization: 'Bearer ' + tok } : {},
      signal: ctl.signal,
    });
    if (r.status === 401 || r.status === 403) return { login: true };
    if (!r.ok) return { error: r.status };
    return { result: (await r.json()).result };
  } finally {
    clearTimeout(tm);
  }
}

// the printers to show: this page's own address first, then the saved list. cur: the one connected now.
// A saved entry for the page's own machine stands in for the page's card, so one printer shows once.
export function fleetList() {
  const cur = currentHost();
  const own = ownPrinter();
  return [...(own ? [] : [{ id: '', name: '', host: '' }]), ...printerList.value].map((p) => ({
    ...p,
    cur: p.host === cur || (!cur && p === own),
  }));
}

// one printer's state: { state: 'offline' | 'login' | klippy state, status, name, cam, chamber, thumb }
export async function pollPrinter(p, known = {}) {
  try {
    const out = {};
    // which object is the chamber: asked once (Klipper has to be up for the list)
    let chamber = known.chamber;
    if (chamber === undefined) {
      const l = await get(p.host, '/printer/objects/list').catch(() => ({}));
      if (l.result?.objects) chamber = out.chamber = findChamber(l.result.objects);
    }
    const r = await get(p.host, Q + (chamber ? '&' + encodeURIComponent(chamber) + '=temperature,target' : ''));
    if (r.login) return { state: 'login' };
    if (!r.result) return { state: 'offline' };
    out.status = r.result.status || {};
    out.state = out.status.webhooks?.state || 'unknown';
    // the slicer's picture of the file being printed: asked when the file changes
    const fn = out.status.print_stats?.filename || '';
    if (fn !== known.thumbFor) {
      out.thumbFor = fn;
      out.thumb = null;
      if (fn) {
        const m = await get(p.host, '/server/files/metadata?filename=' + encodeURIComponent(fn)).catch(() => ({}));
        const tp = thumbPath(fn, m.result);
        const tok = token(p.host);
        if (tp)
          out.thumb =
            base(p.host) +
            '/server/files/gcodes/' +
            encPath(tp) +
            (tok ? '?access_token=' + encodeURIComponent(tok) : '');
      }
    }
    // the name and the camera change rarely: asked once
    if (known.hostname === undefined) {
      const i = await get(p.host, '/printer/info').catch(() => ({}));
      out.hostname = i.result?.hostname || '';
    }
    if (known.cam === undefined) {
      const w = await get(p.host, '/server/webcams/list').catch(() => ({}));
      const c = (w.result?.webcams || []).find((x) => x.enabled !== false && (x.stream_url || x.snapshot_url));
      out.cam = c ? camAt(p.host, c) : null;
    }
    return out;
  } catch {
    return { state: 'offline' };
  }
}

// Pause, Resume, Cancel and E-STOP on a card: sent to that printer over HTTP, with its own login token
const ACTIONS = {
  pause: '/printer/print/pause',
  resume: '/printer/print/resume',
  cancel: '/printer/print/cancel',
  estop: '/printer/emergency_stop',
};
export async function printerAction(host, act) {
  const tok = token(host);
  try {
    const r = await fetch(base(host) + ACTIONS[act], {
      method: 'POST',
      headers: tok ? { Authorization: 'Bearer ' + tok } : {},
    });
    return r.ok;
  } catch {
    return false;
  }
}

// "Test" in the printer list: can this page reach the address? The browser does not say why a request failed
// (printer off, wrong address or a cors_domains block all look the same), so the message lists all three.
export async function testPrinter(host) {
  const steps = [{ label: 'Printer address', status: 'Accepted' }];
  const result = await probePrinter(host);
  steps.push({ label: 'Moonraker', status: result.reached ? 'Reached' : 'Unreachable' });
  steps.push({ label: 'Browser access / CORS', status: result.reached ? 'Passed' : 'Could not verify' });
  steps.push({
    label: 'Authorization',
    status: result.login ? 'Login required' : result.ok ? 'Passed' : 'Could not verify',
  });
  let camera = 'Could not verify';
  if (result.ok && !result.login) {
    const response = await get(host, '/server/webcams/list').catch(() => null);
    if (Array.isArray(response?.result?.webcams)) {
      camera = response.result.webcams.some((c) => c.enabled !== false) ? 'Configured' : 'No camera configured';
    }
  }
  steps.push({ label: 'Camera', status: camera });
  return { ...result, steps };
}
async function probePrinter(host) {
  try {
    const r = await get(host, '/printer/info');
    if (r.login)
      return {
        ok: true,
        reached: true,
        login: true,
        level: 'wn',
        text: 'Reached, but it needs a login. Open it to log in.',
      };
    if (!r.result)
      return {
        ok: false,
        reached: true,
        level: 'dg',
        text: 'Moonraker answered with an error ({code}).',
        params: { code: r.error },
      };
    const st = r.result.state || '';
    return {
      ok: true,
      reached: true,
      level: st === 'ready' ? 'ok' : 'wn',
      text: st === 'ready' ? 'Connected: {name}, Klipper ready.' : 'Connected: {name}, Klipper {state}.',
      params: { name: r.result.hostname || host, state: st },
    };
  } catch {
    return {
      ok: false,
      level: 'dg',
      text: 'No answer. Check the address, that the printer is on, and cors_domains in its moonraker.conf.',
    };
  }
}
// an IP address with fewer than four parts is almost always a typo
export const looksIncomplete = (host) => /^\d+(\.\d+){0,2}(:\d+)?$/.test(String(host || '').trim());

// time left from the file progress: elapsed print time / progress - elapsed
export function timeLeft(st) {
  const p = st.display_status?.progress || st.virtual_sdcard?.progress || 0;
  const d = st.print_stats?.print_duration || 0;
  return p > 0.01 && d > 0 ? d / p - d : null;
}

// Scan the printer's own network for other printers: every address of its /24 (from Moonraker's network info),
// asking /server/info on port 80 with a short timeout. Only printers whose moonraker.conf lets this page in
// (cors_domains) can answer, the same as adding one by hand. onProgress(done, total); returns the ones found:
// [{ host, name }]. skip: addresses already known.
export async function scanNetwork(ips, { skip = [], onProgress, signal } = {}) {
  const own = new Set(ips);
  const nets = [...new Set(ips.map((ip) => ip.split('.').slice(0, 3).join('.')))];
  const targets = [];
  for (const n of nets) for (let i = 1; i < 255; i++) if (!own.has(n + '.' + i)) targets.push(n + '.' + i);
  const known = new Set(skip.map((h) => h.toLowerCase()));
  const found = [];
  let done = 0,
    k = 0;
  const one = async (ip) => {
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), 1800);
    const stop = () => ctl.abort();
    signal?.addEventListener('abort', stop);
    try {
      const r = await fetch(`${location.protocol}//${ip}/server/info`, { cache: 'no-store', signal: ctl.signal });
      const login = r.status === 401 || r.status === 403;
      const j = login ? null : r.ok ? await r.json().catch(() => null) : null;
      if (login || j?.result?.klippy_state !== undefined) {
        let name = '';
        if (!login) {
          const i = await fetch(`${location.protocol}//${ip}/printer/info`, { cache: 'no-store' })
            .then((x) => x.json())
            .catch(() => null);
          name = i?.result?.hostname || '';
        }
        if (!known.has(ip)) found.push({ host: ip, name: name || ip, login });
      }
    } catch {
      // nothing there, or a printer that does not let this page in
    } finally {
      clearTimeout(tm);
      signal?.removeEventListener('abort', stop);
      onProgress?.(++done, targets.length);
    }
  };
  const worker = async () => {
    while (k < targets.length && !signal?.aborted) await one(targets[k++]);
  };
  await Promise.all(Array.from({ length: 32 }, worker));
  return found.sort((a, b) => a.host.localeCompare(b.host, undefined, { numeric: true }));
}
