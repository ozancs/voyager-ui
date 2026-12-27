// Happy Hare Console (github.com/moggieuk/Happy-Hare-Console): the MMU animated live or from a recording, with its
// controls and tool map, a separate web app by Happy Hare's author. Its installer gives it an nginx site of its own,
// on the first free port from 8090, and an entry in Moonraker's update manager. That entry tells whether the printer
// has it; the port is found by asking which one answers (another port's pages cannot be read from here).
import { ref, computed, watch } from 'vue';

export const HH_ENTRY = 'happy-hare-console';
const PORTS = [8090, 8091, 8092, 8093, 8094, 8095];
const KEY = 'voyager-hh-console-port'; // the port picked on this browser when several answer, per printer

export const hhUrls = ref([]); // the addresses that answer
export const hhChecked = ref(false);
export const hhPicked = ref('');
export const hhUrl = computed(() => (hhUrls.value.includes(hhPicked.value) ? hhPicked.value : hhUrls.value[0] || ''));

export const hhInstalled = (upd) => !!upd?.version_info?.[HH_ENTRY];

// host: the selected printer ('' for this address), with or without a port
export function hhCandidates(host, loc = globalThis.location) {
  const base = new URL(host ? loc.protocol + '//' + host : loc.origin);
  return PORTS.map((p) => {
    const u = new URL(base);
    u.port = String(p);
    return u.origin + '/';
  });
}

// an opaque answer is enough: only a closed port fails
const answers = (url) => {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 3000);
  return fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctl.signal })
    .then(() => true)
    .catch(() => false)
    .finally(() => clearTimeout(timer));
};

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
};
export function pickHh(url) {
  hhPicked.value = url;
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...saved(), [new URL(url).hostname]: url }));
  } catch {}
}

export async function findHhConsole(host) {
  hhChecked.value = false;
  const urls = hhCandidates(host);
  hhPicked.value = saved()[new URL(urls[0]).hostname] || '';
  const ok = await Promise.all(urls.map(answers));
  hhUrls.value = urls.filter((_, i) => ok[i]);
  hhChecked.value = true;
}

// looks once Moonraker's update list has it, which comes some seconds after the page
export const hasHhConsole = ref(false);
export function watchHhConsole(updStatus, host) {
  watch(
    () => hhInstalled(updStatus()),
    (on) => {
      hasHhConsole.value = on;
      if (on) findHhConsole(host);
    },
    { immediate: true },
  );
}
