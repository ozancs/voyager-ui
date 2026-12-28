// The side menu links of a Mainsail theme (config/.theme/navi.json), shown as pages of Voyager's menu, like
// Mainsail shows them in its own. RatOS adds its Configurator, VAOC (toolhead offset camera) and Realtime Analysis
// this way. Each opens inside Voyager in a frame, the menu staying beside it; one with target "_blank" opens in a
// new tab as in Mainsail. Links to pages Voyager has itself (Wobblescope, PA Sensei...) are left out.
import { ref, computed, watch } from 'vue';
import { state } from './store';
import { api } from './api/moonraker';

// Voyager's own icon for the links it knows, by address; any other gets a link icon
const ICON = [
  [/^\/configure\/?$/, 'wrench'],
  [/\/configure\/calibration/, 'camera'],
  [/\/configure\/analysis/, 'pulse'],
];
// pages Voyager has itself: their theme links would show twice
const OWN = /phase[-_ ]?correction|wobblescope|pa[-_ ]?sensei|lightspeed|filaload|(happy[-_ ]?hare|hh)[-_ ]?console/i;
export const PREFIX = 'link-';

const raw = ref([]);
const slug = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'page';

// [{ key, title, href, newTab, icon, position }] in the theme's order (position), keys unique
export function parseNavi(list) {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    const href = typeof x?.href === 'string' ? x.href.trim() : '';
    const title = typeof x?.title === 'string' ? x.title.trim() : '';
    if (!href || !title || !/^(\/|https?:\/\/)/.test(href)) continue;
    if (OWN.test(href) || OWN.test(title)) continue;
    let key = PREFIX + slug(title);
    for (let i = 2; seen.has(key); i++) key = PREFIX + slug(title) + '-' + i;
    seen.add(key);
    out.push({
      key,
      title,
      href,
      newTab: x.target === '_blank',
      icon: ICON.find(([re]) => re.test(href))?.[1] || 'link',
      position: Number.isFinite(+x.position) ? +x.position : 1000,
    });
  }
  return out.sort((a, b) => a.position - b.position);
}

// the printer's theme, read again when another printer is selected or it reconnects
async function load() {
  try {
    const r = await fetch(api.fileUrl('config', '.theme/navi.json', 't=' + Date.now()), { cache: 'no-store' });
    raw.value = r.ok ? parseNavi(await r.json()) : [];
  } catch {
    raw.value = [];
  }
}
watch(
  () => [state.booted, state.connected],
  ([b, c], old) => {
    if (b && (c || !old?.[0])) load();
  },
  { immediate: true },
);

export const themeLinks = raw;
// as menu entries: [route, icon, label]
export const themeNav = computed(() => raw.value.map((l) => [l.key, l.icon, l.title]));
export const linkFor = (key) => raw.value.find((l) => l.key === key) || null;
// the link's address on the selected printer: a path is on its web server (nginx, next to Voyager)
export const linkUrl = (l) => (/^https?:\/\//.test(l.href) ? l.href : api.webBase + l.href);
