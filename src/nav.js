// The pages of the main menu (History is not one: its statistics head the G-code Files page, which links to it), shared by the side menu (SideNav) and the top tabs (TopTabs):
// [route, icon, label, short label for the tabs]
import { computed } from 'vue';
import { state } from './store';
import { route } from './router';
import { themeNav } from './themeLinks';
import { healthIssues } from './features';
import { orderKeys } from './calc';
import { hasWobblescope } from './wobblescope';
import { hasPhaseCorrection } from './phaseCorrection';
import { hasHhConsole } from './hhConsole';

export const NAV = [
  ['dashboard', 'dash', 'Dashboard'],
  ['webcam', 'cam', 'Camera'],
  ['console', 'term', 'Console'],
  ['heightmap', 'hmap', 'Heightmap'],
  ['calibrations', 'target', 'Calibrations'],
  ['oznlab', 'brand:sensei', 'PA Sensei'],
  ['lightspeed', 'brand:lightspeed', 'Lightspeed'],
  ['filaload', 'brand:filaload', 'Filaload'],
  ['files', 'file', 'G-code Files', 'Files'],
  ['viewer', 'cube', 'G-code Viewer', 'Viewer'],
  ['machine', 'cpu', 'Machine'],
  ['health', 'heart', 'Health'],
  ['phasecorrection', 'l:activity', 'Phase correction'],
  ['wobblescope', 'wave', 'Wobblescope'],
  ['hhconsole', 'l:rabbit', 'HH Console'],
];
// the setup group, apart from the pages
export const NAV2 = [
  ['quick', 'sliders', 'Printer settings'],
  ['config', 'code', 'Config files'],
];
// the PA Sensei page only on printers that have the sensor's Klipper module: [pa_sensei ...], or [oznlab_sensor ...]
// from before the rename
const hasOznlab = computed(() => state.objects.some((o) => /^(pa_sensei|oznlab_sensor)( |$)/.test(o)));
// the same for the Lightspeed page: only with the plugin's [lightspeed] section
const PLUGIN_PAGE = {
  oznlab: () => hasOznlab.value,
  lightspeed: () => state.objects.includes('lightspeed'),
  filaload: () => state.objects.includes('filaload'),
  // the Wobblescope page only when the printer has Wobblescope (wobblescope.js finds it)
  wobblescope: () => hasWobblescope.value,
  // the Phase correction page only when the printer has the plugin ([phase_correction] in its config)
  phasecorrection: () => hasPhaseCorrection.value,
  // Happy Hare Console only when Moonraker's update manager has it (hhConsole.js)
  hhconsole: () => hasHhConsole.value,
};
const pageThere = (k) => !PLUGIN_PAGE[k] || PLUGIN_PAGE[k]();
// the pages left out of every menu (Settings > Appearance > Menu, settings.menuHidden). They still open from the
// search and from links, and are in the menu while they are open. The dashboard always stays.
const inMenu = (k) => k === 'dashboard' || !(state.settings.menuHidden || []).includes(k);
// every page this printer has, for that setting: [route, icon, label]. After Voyager's own come the links of the
// printer's Mainsail theme (RatOS: Configurator, VAOC, Realtime Analysis)
export const menuPages = computed(() => [...NAV.filter(([k]) => pageThere(k)), ...themeNav.value, ...NAV2]);
export const navItems = computed(() => [
  ...NAV.filter(([k]) => route.name === k || (pageThere(k) && inMenu(k))),
  ...themeNav.value.filter(([k]) => route.name === k || inMenu(k)),
]);
export const setupItems = computed(() => NAV2.filter(([k]) => route.name === k || inMenu(k)));
export const isInMenu = inMenu;
export function toggleInMenu(k) {
  const l = state.settings.menuHidden || [];
  state.settings.menuHidden = l.includes(k) ? l.filter((x) => x !== k) : [...l, k];
}
// the number of health issues on the Health page's entry, coloured by the worst of them
export const healthBadge = computed(() => {
  const l = healthIssues.value;
  if (!l.length) return null;
  return {
    n: l.length,
    c: l.some((i) => i.level === 'error') ? 'var(--dg)' : l.some((i) => i.level === 'warn') ? 'var(--wn)' : 'var(--s3)',
  };
});

// Phone: the bottom bar shows the first four pages of this list, More holds the rest in the same order. The order
// is set in Customize > Phone (settings.bottomNavOrder); until then the bar is Dashboard, Camera, Console, Files.
export const PHONE_BAR = ['dashboard', 'webcam', 'console', 'files'];
const phonePageList = computed(() => menuPages.value.filter(([k]) => inMenu(k)));
export const phonePages = computed(() => {
  const all = phonePageList.value;
  return orderKeys(
    all.map((x) => x[0]),
    state.settings.bottomNavOrder,
    PHONE_BAR,
  ).map((k) => all.find((x) => x[0] === k));
});
export const isSetupPage = (k) => NAV2.some((x) => x[0] === k);
