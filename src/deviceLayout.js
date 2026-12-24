// Own dashboard layout on one device. The layout (LAYOUT_KEYS in store.js) is part of the printer's settings,
// shared by every browser. A device that keeps its own stores it in settings.deviceLayouts[id] instead, and the
// shared layout stays as the other browsers left it. These are the two conversions between the settings as
// stored on the printer and the settings this device shows.

const clone = (v) => JSON.parse(JSON.stringify(v ?? null));

// Older snapshots included the backup list itself. Drop that field before any deep copy:
// traversing the nested history is the expensive part, even when only five entries are visible.
export function compactLayoutHistory(layout) {
  if (!Array.isArray(layout?.layoutBackups)) return layout;
  const layoutBackups = layout.layoutBackups.slice(0, 5).flatMap((backup) => {
    if (!backup?.data || typeof backup.data !== 'object') return [];
    const { layoutBackups: nested, ...data } = backup.data;
    return [{ ...backup, data }];
  });
  return { ...layout, layoutBackups };
}

export function compactStoredHistories(settings) {
  const shared = compactLayoutHistory(settings);
  if (!shared?.deviceLayouts) return shared;
  const deviceLayouts = Object.fromEntries(
    Object.entries(shared.deviceLayouts).map(([id, entry]) => [
      id,
      { ...entry, data: compactLayoutHistory(entry?.data) },
    ]),
  );
  return { ...shared, deviceLayouts };
}

export function pickLayout(settings, keys) {
  const o = {};
  for (const k of keys) o[k] = clone(settings?.[k]);
  return o;
}

// stored settings (already merged with the defaults) -> shown on this device: its own layout replaces the shared one
export function withOwnLayout(merged, stored, id, keys, defaults) {
  const own = id && stored?.deviceLayouts?.[id]?.data;
  if (!own) return merged;
  for (const k of keys) merged[k] = clone(own[k] ?? defaults[k]);
  return merged;
}

// The dashboard is drawn at the width its layout was arranged at (layoutWidths) and zoomed down to fit. A layout
// copied from another browser still carries that browser's width, so a smaller screen (a tablet) shows it shrunk.
// While the device's layout is still that copy, forget the width: the dashboard then fits this screen, and the
// first Customize here records this device's own width.
export function fitToDevice(shown, shared) {
  if (JSON.stringify(shown?.layoutWidths ?? null) === JSON.stringify(shared?.layoutWidths ?? null))
    shown.layoutWidths = null;
  return shown;
}

// shown on this device -> to store: the device's layout goes to deviceLayouts[id], the shared layout is put back
export function toStored(shown, shared, device, keys, now = Date.now()) {
  const v = clone(shown);
  if (!device || !shared) return v;
  v.deviceLayouts = {
    ...(v.deviceLayouts || {}),
    [device.id]: {
      name: device.name,
      t: now,
      ...(device.sig ? { sig: device.sig } : {}),
      data: pickLayout(shown, keys),
    },
  };
  for (const k of keys) v[k] = clone(shared[k]);
  return v;
}

// "Match other windows": another device's record with this window's layout put in it. What it showed goes to its own
// saved layouts, the widths are forgotten so it fits its own screen, and `matched` tells a window that is open right
// now to take it over. Phone settings never arranged in this window (still the defaults) leave the other device's alone.
export function matchedRecord(entry, snapshot, phoneKeys, defaults, now = Date.now()) {
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const { layoutBackups, ...old } = compactLayoutHistory(clone(entry?.data)) || {};
  const data = clone(snapshot);
  delete data.layoutBackups;
  data.layoutWidths = null;
  for (const k of phoneKeys) if (same(snapshot[k], defaults[k])) data[k] = old[k] ?? clone(defaults[k]);
  data.layoutBackups = [{ t: now, label: 'Before match', data: old }, ...(layoutBackups || [])].slice(0, 5);
  return { ...entry, t: now, matched: now, data };
}

// The same browser on another address. A browser keeps its device id per address (localStorage belongs to an
// origin), so a printer opened through another printer's page (Voyager's printer switch) and at its own address
// counts as two devices, each with its own layout. Each record therefore carries a signature of the browser (sig:
// user agent, screen, language...). When a record with this browser's signature is newer than this address's own
// record (or this address has none yet), its id is the one to use from now on: the newest layout wins, and after
// one visit from each address both use the same id. Ids the Voyager Panel app sets (panel-...) are never taken
// or given up: the app already uses one id on every address. Returns the id to adopt, or null.
export function sameBrowserId(layouts, ownId, sig) {
  if (!sig || /^panel-/.test(ownId || '')) return null;
  const mine = layouts?.[ownId];
  let best = null;
  for (const [id, v] of Object.entries(layouts || {})) {
    if (id === ownId || /^panel-/.test(id) || v?.sig !== sig || !v?.data) continue;
    if (!best || (v.t || 0) > (best.t || 0)) best = { id, t: v.t || 0 };
  }
  return best && (!mine?.data || best.t > (mine.t || 0)) ? best.id : null;
}

// a short signature of this browser: the same browser on any address gives the same one
export function browserSig(nav = globalThis.navigator, scr = globalThis.screen) {
  const parts = [
    nav?.userAgent,
    nav?.platform,
    nav?.language,
    nav?.hardwareConcurrency,
    nav?.deviceMemory,
    scr ? `${scr.width}x${scr.height}@${globalThis.devicePixelRatio || 1}` : '',
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  ].join('|');
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < parts.length; i++) h = Math.imul(h ^ parts.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
}
