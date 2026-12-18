// Each browser owns a separate Moonraker database key. Saving shared settings cannot overwrite it.
export const LAYOUT_NAMESPACE = 'voyager-ui-layouts';
async function readRecord(api, query) {
  try {
    return (await api.call('server.database.get_item', query)).value;
  } catch (e) {
    if (isMissingRecord(e)) return null;
    throw e;
  }
}
function isMissingRecord(e) {
  if (e.code === 404) return true;
  return (
    !(e.code >= 400) &&
    /\b(namespace|key|item|record)\b/i.test(e.message || '') &&
    /not found|does not exist|no such/i.test(e.message || '')
  );
}
export async function readDeviceLayouts(api) {
  return (await readRecord(api, { namespace: LAYOUT_NAMESPACE })) || {};
}
// Read all required records before the store can mark its settings writable. A fresh database can
// be seeded from the cache; a failed read (including of a legacy record) must never seed defaults.
export async function readStoredSettings(api, namespace, legacyNamespaces, cached) {
  let shared = await readRecord(api, { namespace, key: 'settings' });
  if (!shared?.migratedCarbon) {
    for (const legacy of legacyNamespaces) {
      const old = await readRecord(api, { namespace: legacy, key: 'settings' });
      if (old && typeof old === 'object') {
        shared = { ...old, ...shared };
        break;
      }
    }
  }
  shared ??= cached() || {};
  const layouts = await readDeviceLayouts(api);
  return { ...shared, migratedCarbon: true, deviceLayouts: { ...shared.deviceLayouts, ...layouts } };
}
export function writeDeviceLayout(api, id, value) {
  return api.call('server.database.post_item', { namespace: LAYOUT_NAMESPACE, key: id, value });
}
// A missing record before import is recorded explicitly so Undo removes just that new record.
export async function previousDeviceLayouts(api, changes) {
  const ids = Object.keys(changes);
  if (!ids.length) return {};
  const current = await readDeviceLayouts(api);
  return Object.fromEntries(ids.map((id) => [id, current[id] ?? null]));
}
export async function applyDeviceLayouts(api, changes) {
  for (const [id, entry] of Object.entries(changes)) {
    if (entry !== null) await writeDeviceLayout(api, id, entry);
    else {
      try {
        await api.call('server.database.delete_item', { namespace: LAYOUT_NAMESPACE, key: id });
      } catch (e) {
        if (!isMissingRecord(e)) throw e;
      }
    }
  }
}

// The shared settings are one database record, and every open Voyager holds its own copy of it, read when it
// connected. Writing that whole copy back put every other screen's older values over newer ones: a setting
// changed on the PC came back as it was once the tablet (connected since before) saved anything, and a
// screen whose save failed while the printer restarted pushed its old copy when it came back.
// A save therefore sends only what this screen changed: the keys that differ from the record as this screen
// last read or wrote it (base), put over the record as it is in the database now. Returns the record to write
// and the keys another screen changed meanwhile (to show here too). Without a base (never read), mine wins.
// Settings someone saved before, as opposed to a new setup. readStoredSettings always adds migratedCarbon and
// deviceLayouts, even when nothing was ever saved, so those two alone do not count.
export function isSavedSettings(v) {
  if (!v || typeof v !== 'object') return false;
  return (
    Object.keys(v).some((k) => k !== 'migratedCarbon' && k !== 'deviceLayouts') ||
    Object.keys(v.deviceLayouts || {}).length > 0
  );
}
export function mergeSettingsRecord(db, mine, base) {
  if (!base || !db || typeof db !== 'object') return { value: mine, changed: [], theirs: [] };
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const value = { ...db };
  const changed = [];
  for (const k of new Set([...Object.keys(mine), ...Object.keys(base)])) {
    if (same(mine[k], base[k])) continue;
    changed.push(k);
    if (k in mine) value[k] = mine[k];
    else delete value[k];
  }
  const theirs = Object.keys(value).filter((k) => !changed.includes(k) && !same(value[k], mine[k]));
  return { value, changed, theirs };
}
export function readSharedSettings(api, namespace) {
  return readRecord(api, { namespace, key: 'settings' });
}
