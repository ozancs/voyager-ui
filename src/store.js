import { warmFor, headStart, warmLeft as warmLeftOf } from './etaWarm';
import { findChamber } from './fleet';
import { savedPrintMethods, fileRemaining, slicerRemaining, createLayerTracker, layers } from './printMetrics';
// The app state and the connection to Moonraker.
//  - state: everything the UI shows (printer objects, settings, console, files cache...), reactive
//  - start(): connects the websocket, subscribes to all printer objects and keeps state.status up to date
//  - settings: kept in Moonraker's database (and in localStorage as a fast first paint), see saveSettings
//  - helpers used everywhere: S(obj) for a printer object, gcode(), toast(), formatting functions
//  - temperature history (hist), print time estimates, update checks and throttling notices
import { reactive, ref, computed, markRaw, watch, onBeforeUnmount } from 'vue';
import { mouseDragScroll } from './dragScroll';
import { api } from './api/moonraker';
import { setLang, t } from './i18n';
import { currentHost, currentPrinter, perPrinterKey } from './printers';
import { loadLong, sampleLong, backfillLong, saveLong } from './temphist';
import { startTempEvents } from './tempEvents';
import { sortSensors } from './sensorStyle';
import { notificationDismissKey } from './firmware';
import { applyBase } from './baseColor';
import { freeStrips, startLightspeedDiscovery } from './lightspeed';
import { findWobblescope } from './wobblescope';
import { watchHhConsole } from './hhConsole';
import {
  pickLayout as pickDeviceLayout,
  withOwnLayout,
  toStored,
  compactLayoutHistory,
  compactStoredHistories,
  sameBrowserId,
  browserSig,
  matchedRecord,
} from './deviceLayout';
import {
  LAYOUT_NAMESPACE,
  readDeviceLayouts,
  readStoredSettings,
  writeDeviceLayout,
  applyDeviceLayouts,
  mergeSettingsRecord,
  isSavedSettings,
  readSharedSettings,
} from './deviceLayoutStorage';

export const VERSION = __APP_VERSION__;
export const APP = 'voyager-ui';
export const APP_NAME = 'Voyager UI';
export const REPO_URL = 'https://github.com/ozancs/voyager-ui';
export const DISCORD_URL = 'https://discord.gg/KZWva6dq38';
export const SITE_URL = 'https://oznlab.com';
export const OLD_APPS = ['oznlab_klipperui', 'carbon-ui']; // earlier names, their data is carried over once
const NS = APP;

export const DEFAULT_SETTINGS = () => ({
  accent: '#ff6b1a',
  bgDark: false, // Appearance > Background: a darker page behind the cards (dark mode)
  baseColor: '', // Appearance > Theme colour: tints every surface (baseColor.js); '' is the built-in graphite
  printerIcon: { kind: 'voyager', logo: '', theme: '', img: '' }, // tab icon and top bar logo, see printerIcon.js
  favorites: [], // filled once from the macros the printer has (see resolveDefaultFavorites)
  presets: [
    { id: 'p1', name: 'PLA', temps: { extruder: 210, heater_bed: 60, 'heater_generic chamber': 0 } },
    { id: 'p2', name: 'PETG', temps: { extruder: 240, heater_bed: 80, 'heater_generic chamber': 0 } },
    { id: 'p3', name: 'ABS', temps: { extruder: 255, heater_bed: 110, 'heater_generic chamber': 50 } },
  ],
  devices: { hidden: [], names: {} },
  hiddenSensors: [],
  hiddenGraph: null, // sensors hidden in the temperature graph; null: the same as the Temperatures card
  quickConfig: [
    { section: 'printer', key: 'max_velocity', unit: 'mm/s' },
    { section: 'printer', key: 'max_accel', unit: 'mm/s²' },
    { section: 'printer', key: 'square_corner_velocity', unit: 'mm/s' },
    { section: 'printer', key: 'max_z_velocity', unit: 'mm/s' },
    { section: 'bed_mesh', key: 'probe_count', unit: '' },
    { section: 'bed_mesh', key: 'mesh_min', unit: 'mm' },
    { section: 'bed_mesh', key: 'mesh_max', unit: 'mm' },
    { section: 'bed_mesh', key: 'algorithm', unit: '' },
    { section: 'z_tilt', key: 'retries', unit: '' },
    { section: 'z_tilt', key: 'retry_tolerance', unit: 'mm' },
    { section: 'quad_gantry_level', key: 'retries', unit: '' },
    { section: 'quad_gantry_level', key: 'retry_tolerance', unit: 'mm' },
    { section: 'input_shaper', key: 'shaper_type_x', unit: '' },
    { section: 'input_shaper', key: 'shaper_freq_x', unit: 'hz' },
    { section: 'input_shaper', key: 'shaper_type_y', unit: '' },
    { section: 'input_shaper', key: 'shaper_freq_y', unit: 'hz' },
    { section: 'extruder', key: 'pressure_advance', unit: '' },
    { section: 'extruder', key: 'pressure_advance_smooth_time', unit: 's' },
    { section: 'heater_generic chamber', key: 'max_temp', unit: '°C' },
    { section: 'firmware_retraction', key: 'retract_length', unit: 'mm' },
    { section: 'firmware_retraction', key: 'retract_speed', unit: 'mm/s' },
  ],
  consoleHideTemps: true,
  consoleHideTimelapse: false, // moonraker-timelapse's frame macro lines (consoleFilters.js)
  consoleFilters: [], // the user's own: { id, name, rx (patterns, one per line), on }
  consoleGroup: true, // a sent command and its replies as one block (ConsoleView)
  consoleTheme: 'default', // text colours of the console log
  consoleHelp: true, // what a command does, on hover over a sent command
  consoleTime: true, // the time in front of each line
  consoleMultiline: true, // several lines pasted into the console all go with one Enter, in their order
  consoleWrap: true, // long lines wrap; off: one line each, the log scrolls sideways
  consoleNewestFirst: false, // the newest line at the top, under the input (like Mainsail's Table direction)
  tempRange: 600,
  strip: { order: [], hidden: [] },
  layout: null,
  hiddenCards: [],
  invertZ: true,
  liveZValue: true, // Live Z arrows: up raises the Z offset, down lowers it (off: they follow the moving part)
  toolheadStyle: 'circle', // Toolhead card jog: circle (round pad, as Mainsail's) | buttons (rows per axis and a D-pad)
  tempsStyle: 'classic', // Temperatures card: classic (a table) | compact (rows with target chips, sensors as chips)
  hiddenCfgs: [],
  pinnedMachine: [], // Machine page files and folders pinned to the top, by full path (config/printer.cfg)
  printerName: '',
  customCards: {},
  layoutBackups: [],
  // layout used while printing (null = same as idle until edited)
  theme: 'dark', // dark | light | auto
  dateFormat: 'browser', // browser | iso (2026-11-17) | dmy (17.11.2026) | mdy (11/17/2026)
  timeFormat: 'browser', // browser | 24 | 12
  progressCalc: 'slicer', // prefer M73 when available; file (position in the file) | relative (G-code only) | filament | slicer (M73)
  estimateCalc: ['slicer'], // slicer duration first, with a fallback when missing or exceeded
  etaCalc: ['slicer'], // the clock time the print ends: the same choices
  restartMethod: 'firmware', // Save & Restart in the config editor: firmware (FIRMWARE_RESTART) | restart (RESTART)
  searchContent: true, // Ctrl+K also searches inside .py .sh .txt files in the config folder
  heightmap: { colorAuto: true, colorLim: 0.1, zAuto: true, zMax: 0.5, palette: 'voyager', wire: false, view: 'fl' }, // colour range and 3D z axis, auto = from the mesh
  printBar: 'band', // where the running print shows: band (its own bar under the top bar) | top (compact pill in the top bar)
  topSpark: true, // speed and flow of the last minute drawn over that pill while printing (TopSpark.vue)
  topPrint: true, // the running print (state, file, progress) as the top bar's status pill and progress bar, on this screen (TopBar.vue)
  favScale: 1, // size of the favorite buttons (0.7 to 1.3); the bar follows the buttons
  favBar: 'always', // favorites bar under the top bar: always | dashboard | off (a Favorites card can go on the dashboard)
  compactCards: true, // dashboard cards with less padding, a thinner title bar and a tighter grid
  uiScale: 100, // percent, or 'auto' = looks the same as on a 1920 px wide screen
  scale100: true, // 0.24.1: the default went from auto to 100 %, older saved settings are moved once
  navMode: 'pinned', // pinned | hidden | auto
  menuHidden: [], // pages left out of the menu (nav.js)
  navOrder: [], // the menu's pages in the order set in Customize (nav.js); empty = Voyager's own order
  autoLayout: false,
  layoutPrint: null,
  layoutWidths: null,
  mobileOrder: null, // card order of the one-column phone dashboard, set in Customize (Phone)
  mobileHidden: [], // dashboard cards left out on a phone only; the desktop grid keeps them
  mobileExtra: [], // cards added on the phone only (Add card in phone Customize); the desktop grid does not get them
  stripPhoneHidden: [], // top tiles left out on a phone only
  stripPhoneShown: [], // top tiles the computer hides but a phone shows
  stripPhoneOrder: [], // order of the top tiles on a phone (Customize > Phone); empty = the computer's order
  bottomNavOrder: [], // pages of the phone's bottom bar (first four) and its More menu, in order; empty = default
  hiddenCardsPrint: [],
  collapsed: {}, // card id -> true while folded to its header
  topSave: 'always', // the Save Config button in the top bar: always | pending (only when there is something to save) | off
  topUpload: true, // the Upload & Print button in the top bar
  topLock: true, // the Lock button in the top bar (always shown while locked, or the screen could not be unlocked)
  topTemps: null, // temperatures in the top bar (topTemps.js), null = the hotend and the bed
  topPower: '', // a power device ([power] section) with its own on/off button in the top bar, or none
  machineFold: {}, // Machine page card id -> true while folded to its header
  pageFold: {}, // 'page:card' -> true while that card is folded to its header (other pages, phone only)
  // alerts for print events: sounds, a system notification while the tab is in the background, spoken text
  sound: {
    enabled: false,
    volume: 0.6,
    complete: true,
    error: true,
    paused: true,
    runout: true, // its own sound; the pause that follows a runout stays quiet
    cancelled: true, // a macro, an error handler or another screen cancelled it (a cancel from this page stays quiet)
    heated: false,
    partReady: false,
    partReadyTemp: 35,
    desktop: false,
    speak: false,
  },
  // jog / extrude presets, shared with Mainsail and Fluidd when sync is on
  control: {
    feedXY: 100,
    feedZ: 25,
    stepsXY: [100, 10, 1],
    stepsZ: [25, 1, 0.1],
    dpad: [100, 50, 10, 1, 0.1],
    circleXY: [100, 50, 10, 1], // the rings of the circle style, as Mainsail's defaults
    circleZ: [25, 10, 1, 0.1],
    zOffset: [0.005, 0.01, 0.025, 0.05],
    extAmounts: [5, 10, 25, 50, 100],
    extFeeds: [1, 2, 5, 10],
    retractHide: [], // firmware retraction values the Extruder card leaves out (Settings > Control > Extruder)
  },
  autoUpdateCheck: true, // ask Moonraker to check GitHub for updates every 6 hours (it only does so by itself every 4 weeks)
  sync: false, // (off unless turned on in Settings) mirror shared settings (name, language, jog presets, temperature presets) into the Mainsail / Fluidd database
  errorToasts: true,
  maintenance: null, // filled with defaults on first visit of the Health page
  lang: '', // '' = not chosen yet (first run asks)
  setupDone: false,
  migratedCarbon: false,
  // More print controls showing Live Z or the extruder by the print state came after the card showed both: a new
  // setup starts with it on (here, so it is saved with the card's options). Card options saved before that have no
  // byState and keep showing both, wherever they are stored (the shared record, any device's layout, a backup).
  cardOpts: { printplus: { byState: true } },
  cardEditButton: false, // a card's options / edit button in its title bar outside Customize too (CardCollapse.vue)
  cardColors: {}, // dashboard card -> tint name ('cool'...), '#rrggbb' or 'none' // per dashboard module options, e.g. macros: { scroll, showHidden, hidden: [] }
  cardTitles: {}, // dashboard card -> { name, icon, color } of the user's own (CardTitle)
  heaterBase: {}, // 'extruder@250' -> { power, fan, t, heat, from } first measurement, compared on the Health page
  heaterAlerts: true, // warn when a heater needs more power or time than its learned baseline (Health page)
  preprintCheck: true, // compare the file with the printer before a print starts (preprint.js)
  seenVersion: '', // the version whose changelog was shown; a new one opens What's new once
  sensorColors: {}, // sensor name -> colour picked in the eye menu (sensorStyle.js)
  sensorOrder: [], // sensor names in the order the user put them (sensorStyle.js)
  sensorIcons: {}, // sensor name -> icon picked in the Edit menu (sensorStyle.js)
  camOrder: [], // camera names in the order picked in Settings > Webcams (sortCams)
  lockScreen: { cam: true, show: {} }, // the lock screen: camera behind it and which cards show (LockScreen.vue)
  idleHeatOff: false, // heaters left on with no print are turned off after the warning (features.js)
  camFps: {}, // cameras whose frame counter is on, by camera name: { name: true } (WebcamView; off by default)
  camLights: {}, // the light button of each camera, by camera name: 'none' or a light (camLight.js)
  endShot: true, // keep the webcam's picture at the end of each print with the job (endShot.js)
  graphFill: true, // temperature graph: each line's area filled with a faint shade of its colour
  graphSmooth: 0, // temperature graph: lines drawn as the average over this many seconds (0 = off); legend stays raw
  accentReach: 'subtle', // how far the accent colour reaches: subtle (buttons only) | normal | strong (card and dialog outlines)
});

// The favorites a fresh install starts with: the usual macros, each under the names it commonly has, and only
// the ones this printer actually has (a button for a macro that does not exist would look broken).
const FAV_CANDIDATES = [
  { name: 'Bed Mesh', icon: 'mesh', cmds: ['BED_MESH_CALIBRATE'] },
  { name: 'Load', icon: 'load', cmds: ['LOAD_FILAMENT', 'FILAMENT_LOAD', 'M701'] },
  { name: 'Unload', icon: 'unload', cmds: ['UNLOAD_FILAMENT', 'FILAMENT_UNLOAD', 'M702'] },
  { name: 'Purge', icon: 'drop', cmds: ['PURGE', 'LINE_PURGE', 'VORON_PURGE', 'PURGE_LINE', 'PRIME_LINE'] },
  { name: 'Clean nozzle', icon: 'brush', cmds: ['CLEAN_NOZZLE', 'NOZZLE_CLEAN', 'BRUSH_NOZZLE', 'WIPE_NOZZLE'] },
  { name: 'Heat soak', icon: 'flame', cmds: ['HEAT_SOAK'] },
  { name: 'Park', icon: 'park', cmds: ['PARK', 'PARK_TOOLHEAD', 'G27'] },
];
// the list older versions started everyone with (the author's own macros)
const OLD_DEFAULT_FAV_GCODE = [
  'CHAMBER TEMP=50',
  'BED_MESH_CALIBRATE',
  'FILAMENT_LOAD',
  'FILAMENT_UNLOAD',
  'FILAMENT_CUT',
  'POOP_PURGE',
  'BRUSH_ONLY',
  'WIPER_WIPE',
  'CHAMBER_VENT MAX=40',
];
export function resolveDefaultFavorites(commands) {
  const has = (c) => Object.prototype.hasOwnProperty.call(commands, c.split(' ')[0].toUpperCase());
  const s = state.settings;
  if (s.favResolved) return;
  const cur = s.favorites || [];
  if (!cur.length)
    s.favorites = FAV_CANDIDATES.map((f, k) => {
      const c = f.cmds.find(has);
      return c && { id: 'f' + (k + 1), name: f.name, icon: f.icon, gcode: c, highlight: false };
    }).filter(Boolean);
  // the old built-in list, never changed: keep only the buttons whose macro exists here
  else if (cur.length === OLD_DEFAULT_FAV_GCODE.length && cur.every((f, k) => f.gcode === OLD_DEFAULT_FAV_GCODE[k]))
    s.favorites = cur.filter((f) => has(f.gcode));
  s.favResolved = true;
}

// The first dashboard has the cards of Mainsail's dashboard in the same places, so someone coming from Mainsail
// finds what they know: on the left print status, webcam, toolhead (with the Z offset), extruder (flow, pressure
// advance and retraction in it), macros, machine
// limits and the fans/pins/LEDs card; on the right temperatures with their graph and the console.
export const DEFAULT_LAYOUT = () => [
  { i: 'print', x: 0, y: 0, w: 6, h: 4 },
  { i: 'webcam', x: 0, y: 4, w: 6, h: 8 },
  { i: 'toolhead', x: 0, y: 12, w: 6, h: 9 },
  { i: 'livez', x: 0, y: 21, w: 6, h: 4 },
  { i: 'extruder', x: 0, y: 25, w: 6, h: 10 },
  { i: 'macros', x: 0, y: 35, w: 6, h: 4 },
  { i: 'limits', x: 0, y: 39, w: 6, h: 6 },
  { i: 'devices', x: 0, y: 45, w: 6, h: 7 },
  { i: 'temps', x: 6, y: 0, w: 6, h: 8 },
  { i: 'tempchart', x: 6, y: 8, w: 6, h: 6 },
  { i: 'console', x: 6, y: 14, w: 6, h: 8 },
];
// the cards of the first dashboard before it followed Mainsail: a saved layout gets one of these back when it is missing (and not
// hidden), the newer default cards are not pushed into layouts people already arranged
export const LEGACY_DEFAULT_IDS = [
  'console',
  'temps',
  'webcam',
  'tempchart',
  'toolhead',
  'livez',
  'extruder',
  'limits',
];
// phone order, as Mainsail's: status, toolhead, extruder, macros, machine settings, misc, temperatures; then the rest
export const DEFAULT_MOBILE_ORDER = [
  'print',
  'toolhead',
  'livez',
  'extruder',
  'macros',
  'limits',
  'devices',
  'temps',
  'tempchart',
  'webcam',
  'console',
];
export const LAYOUT_KEYS = [
  'layout',
  'hiddenCards',
  'strip',
  'customCards',
  'cardOpts',
  'compactCards',
  'layoutBackups',
  'layoutPrint',
  'layoutWidths',
  'toolheadStyle',
  'tempsStyle',
  'hiddenCardsPrint',
  'autoLayout',
  'cardColors',
  'cardTitles',
  'mobileOrder',
  'mobileHidden',
  'mobileExtra',
  'stripPhoneHidden',
  'stripPhoneShown',
  'stripPhoneOrder',
  'bottomNavOrder',
  'collapsed',
  'topSave',
  'topUpload',
  'topLock',
  'topPower',
  'topPrint',
  'topSpark',
  'topTemps',
];
// Moonraker lists cameras from moonraker.conf first, then the saved ones in database (uid) order, and moves a
// camera to the end when it is renamed, so the same two cameras could come back in a different order and
// "the first camera" (the default of every card) changed between reloads. Sorted by name they always line up.
// The user can put them in an order of their own (Settings > Webcams, settings.camOrder): the first one is what
// every card and page shows until another is picked. Cameras not in that order follow, by name.
export function sortCams(list, order = state.settings?.camOrder || []) {
  const pos = (n) => {
    const i = order.indexOf(n);
    return i < 0 ? Infinity : i;
  };
  return [...(list || [])].sort(
    (a, b) =>
      pos(a.name) - pos(b.name) ||
      String(a.name).localeCompare(String(b.name), undefined, { numeric: true, sensitivity: 'base' }),
  );
}
let camList = []; // as Moonraker sent it, sorted again when the order changes
// Moonraker's own order is still what moonraker-timelapse and moonraker-telegram-bot / notifier mean by "the first
// camera", so it is kept next to the sorted list.
export function setCams(list) {
  if (!list) return;
  camList = list;
  state.webcamOrder = list.map((c) => c.name);
  state.webcams = sortCams(list);
}
// one place up (-1) or down (+1) in the user's camera order
export function moveCam(name, dir) {
  const names = state.webcams.map((c) => c.name);
  const i = names.indexOf(name),
    j = i + dir;
  if (i < 0 || j < 0 || j >= names.length) return;
  [names[i], names[j]] = [names[j], names[i]];
  state.settings.camOrder = names;
}
export const firstCam = computed(
  () => state.webcams.find((c) => c.name === state.webcamOrder[0]) || state.webcams[0] || null,
);
// Backup history belongs to this device, but is never part of a snapshot or restored by one.
const SNAPSHOT_KEYS = LAYOUT_KEYS.filter((key) => key !== 'layoutBackups');
export function layoutSnapshot() {
  return pickDeviceLayout(state.settings, SNAPSHOT_KEYS);
}
export function pushLayoutBackup(snap, label) {
  const b = [{ t: Date.now(), label, data: snap }, ...(state.settings.layoutBackups || [])];
  state.settings.layoutBackups = b.slice(0, 5);
}
export function restoreLayout(snap) {
  const defaults = DEFAULT_SETTINGS();
  for (const k of SNAPSHOT_KEYS) state.settings[k] = JSON.parse(JSON.stringify(snap[k] ?? defaults[k] ?? null));
}

// ---------- automatic browser-specific dashboard ----------
// The identity lives in this browser; layouts live on the printer in separate database keys.
// A new browser starts from the shared layout without inheriting another screen's canvas width.
const DEVICE_KEY = APP + '-device-layout';
function readDevice() {
  try {
    return JSON.parse(localStorage.getItem(DEVICE_KEY) || 'null');
  } catch {
    return null;
  }
}
const oldDevice = readDevice();
const deviceInfo = {
  id:
    oldDevice?.id || globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36),
  name: oldDevice?.name || (/android|iphone|ipad|mobile/i.test(navigator.userAgent) ? 'Tablet / phone' : 'Browser'),
};
deviceInfo.sig = browserSig();
try {
  localStorage.setItem(DEVICE_KEY, JSON.stringify(deviceInfo));
} catch {}
export const deviceLayout = ref(deviceInfo);
let sharedLayout = null;
const pickLayout = (s) => pickDeviceLayout(s, LAYOUT_KEYS);
export const sharedLayoutSnapshot = () => pickLayout(sharedLayout);
export function restoreSharedLayout(layout) {
  sharedLayout = pickLayout(compactLayoutHistory(layout));
}
// this browser's layout saved under its id from another address (sameBrowserId): use that id from now on
function adoptSameBrowser(stored) {
  const id = sameBrowserId(stored?.deviceLayouts, deviceInfo.id, deviceInfo.sig);
  if (!id) return;
  deviceInfo.id = id;
  try {
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ id, name: deviceInfo.name }));
  } catch {}
  deviceLayout.value = { ...deviceInfo };
}
function forDevice(stored) {
  adoptSameBrowser(stored);
  const shown = mergeSettings(stored);
  sharedLayout = pickLayout(shown);
  const own = stored?.deviceLayouts?.[deviceInfo.id]?.data;
  withOwnLayout(shown, stored, deviceInfo.id, LAYOUT_KEYS, DEFAULT_SETTINGS());
  if (!own) shown.layoutWidths = null;
  return shown;
}
const forStorage = (shown) => toStored(shown, sharedLayout, deviceInfo, LAYOUT_KEYS);

// Export refreshes other devices from the printer, not a potentially stale in-memory copy.
export async function exportSettingsBackup() {
  const layouts = await readDeviceLayouts(api);
  const shown = JSON.parse(JSON.stringify(state.settings));
  shown.deviceLayouts = {
    ...layouts,
    [deviceInfo.id]: {
      name: deviceInfo.name,
      t: Date.now(),
      data: pickLayout(shown),
    },
  };
  return compactStoredHistories(shown);
}
// Restoring a backup is explicit: retain its other browser layouts, and restore the visible layout
// onto this browser through the normal save path. Older backups without deviceLayouts still work.
export function importedDeviceLayouts(layouts) {
  const changes = Object.create(null);
  if (!layouts || typeof layouts !== 'object' || Array.isArray(layouts)) return changes;
  for (const [id, entry] of Object.entries(layouts)) {
    if (id === deviceInfo.id || !/^[a-zA-Z0-9_-]+$/.test(id) || !entry?.data) continue;
    changes[id] = {
      name: String(entry.name || 'Browser'),
      t: Date.now(),
      data: pickLayout(compactLayoutHistory(entry.data)),
    };
  }
  return changes;
}
export async function restoreDeviceLayouts(layouts) {
  return applyDeviceLayouts(api, importedDeviceLayouts(layouts));
}

// ---------- Settings > Dashboard > Match other windows ----------
const PHONE_KEYS = [
  'mobileOrder',
  'mobileHidden',
  'mobileExtra',
  'stripPhoneHidden',
  'stripPhoneShown',
  'stripPhoneOrder',
  'bottomNavOrder',
];
export const layoutMatch = ref(null); // what the last match replaced, for Undo
// this window's layout for every browser that has one of its own, and for browsers opened later (the shared layout)
export async function matchOtherWindows() {
  const { [deviceInfo.id]: own, ...others } = await readDeviceLayouts(api);
  const snap = layoutSnapshot();
  const defaults = DEFAULT_SETTINGS();
  const now = Date.now();
  const changes = {};
  for (const [id, entry] of Object.entries(others))
    if (entry?.data) changes[id] = matchedRecord(entry, snap, PHONE_KEYS, defaults, now);
  const shared = sharedLayoutSnapshot();
  layoutMatch.value = { layouts: Object.fromEntries(Object.keys(changes).map((id) => [id, others[id]])), shared };
  await applyDeviceLayouts(api, changes);
  restoreSharedLayout({ ...snap, layoutBackups: shared.layoutBackups });
  saveSettings();
  return Object.keys(changes).length;
}
export async function undoMatch() {
  const m = layoutMatch.value;
  if (!m) return;
  const now = Date.now();
  await applyDeviceLayouts(
    api,
    Object.fromEntries(Object.entries(m.layouts).map(([id, e]) => [id, { ...e, t: now, matched: now }])),
  );
  restoreSharedLayout(m.shared);
  saveSettings();
  layoutMatch.value = null;
}
// The other side: Moonraker does not announce database changes, so an open window looks at the time of its own record
// (one number) now and then, and before it saves, or its older copy would go over the layout it was just given.
let ownT = null; // that time as this window last read or wrote it, null: no record yet
let ownMatched = null;
let matchBusy = false;
function seenOwnRecord(rec) {
  ownT = rec?.t ?? null;
  ownMatched = rec?.matched ?? null;
}
async function takeMatchedLayout() {
  if (phonePreview || matchBusy || ownT == null || !state.connected || !state.settingsLoaded || state.editDash)
    return false;
  matchBusy = true;
  try {
    const get = async (key) => (await api.call('server.database.get_item', { namespace: LAYOUT_NAMESPACE, key })).value;
    if ((await get(deviceInfo.id + '.t')) === ownT) return false;
    const rec = await get(deviceInfo.id);
    if (state.editDash || !state.settingsLoaded) return false;
    const known = ownMatched;
    seenOwnRecord(rec);
    if (!rec?.data || !rec.matched || rec.matched === known) return false;
    const defaults = DEFAULT_SETTINGS();
    for (const k of LAYOUT_KEYS) state.settings[k] = JSON.parse(JSON.stringify(rec.data[k] ?? defaults[k] ?? null));
    return true;
  } catch {
    return false;
  } finally {
    matchBusy = false;
  }
}
setInterval(() => !document.hidden && takeMatchedLayout(), 10000);
document.addEventListener('visibilitychange', () => !document.hidden && takeMatchedLayout());

export const state = reactive({
  connected: false,
  klippy: 'disconnected', // ready | startup | shutdown | error | disconnected
  // Moonraker has told this connection what Klipper is doing: until then (the first moments after the page opens
  // or the socket comes back) klippy is only the default, and showing "Klipper disconnected" would be a false alarm
  klippyKnown: false,
  klippyMessage: '',
  running: null, // { cmd, script, at }: a command this page sent that is still running (shown in the top bar when idle)
  objects: [],
  themeTick: 0, // bumped when the system light / dark changes (the theme colour follows it)
  status: {},
  macros: [],
  commands: {},
  console: [],
  files: { path: 'gcodes', dirs: [], files: [], disk: null, loading: false },
  currentMeta: null,
  webcams: [],
  webcamOrder: [], // camera names in Moonraker's order (state.webcams is sorted by name)
  components: [], // Moonraker components loaded (server.info), e.g. 'timelapse'
  spoolman: { server: '', spool: null, checked: false }, // checked: Moonraker's config has been read
  settings: cachedSettings(),
  settingsLoaded: false,
  notifications: [],
  histTick: 0,
  toasts: [],
  versions: { klipper: '', moonraker: '', host: '' },
  update: null, // { app, lines: [], complete }
  uiUpdate: null, // { name, version, remote } when Moonraker's update manager has a newer Voyager UI
  cache: {},
  editDash: false,
  editPrintLayout: false, // Customize is on the printing layout (the print cards show an example print, printPreview.js)
  printerName: '',
  showExclude: false,
  excludePick: null, // object name picked in the viewer, asked at once by ExcludeModal
  conn: { attempts: 0, since: 0, probe: '' },
  tasks: [],
  booted: false,
  prompt: null, // action:prompt dialog from macros
  queue: { state: '', jobs: [], enabled: null },
  spotlight: false,
  favEdit: false,
  consoleDraft: '',
  jump: null, // { file, line } for the config editor
  anchor: '', // element id to scroll to after navigation
  updStatus: null, // last machine.update.status
  uiZoom: 1, // current page zoom, see applyScale
  // Interface size of this browser (percent or 'auto'): kept in the browser, not in the printer's settings, so a
  // laptop at 90 % and a monitor at 100 % each keep their own
  uiScale: (() => {
    try {
      const v = localStorage.getItem('voyager-ui-uiscale');
      return v === 'auto' ? 'auto' : +v || 100;
    } catch {
      return 100;
    }
  })(),
  // size of the status tiles above the dashboard in this browser (percent), on top of the interface size: a tablet
  // can show smaller tiles than the rest. Kept in the browser like uiScale.
  stripScale: (() => {
    try {
      return +localStorage.getItem('voyager-ui-stripscale') || 100;
    } catch {
      return 100;
    }
  })(),
  power: [], // Moonraker [power] devices: { device, status, locked_while_printing, type }
  login: null, // { needed, sources, source } when Moonraker asks for a login
  settingsOpen: null, // name of the settings dialog tab while it is open
  printersOpen: false, // the printer list dialog (printers.js)
  preprint: null, // { filename, issues, resolve } while the pre-print check asks (PreprintDialog.vue)
  locked: false, // Lock (lock.js): read-only mode for this browser
  tablet: false, // Tablet mode (tablet.js)
  spoolPick: false, // the spool picker (SpoolPicker.vue) is open
  calibOpen: '', // guided calibration to open on the Calibrations page (CalibPath.vue)
  pip: null, // webcam name floating over the pages (FloatingCam.vue)
  guard: null, // { script, cmd, resolve } while a risky command waits for a confirm during a print (GuardDialog.vue)
  whatsNew: false, // the changelog dialog (WhatsNew.vue)
  reportOpen: false, // Report a problem (ReportDialog.vue)
  dashEditReq: 0, // bumped by the top bar to start customizing the dashboard
  saveAsk: false, // Save Config asks first, showing what changes (SaveConfigDialog.vue)
  etaLearn: { k: null, n: 0, byFile: {}, warm: [] }, // how much real prints differ from the slicer estimate (median
  // of past prints), the real time of files printed before, and past prints' time before the first extrusion
  // (heating, homing, probing: the start macro) with the temperatures they heated to (etaWarm.js)
});

// local copies so the dashboard can be drawn before moonraker answers
// (per printer when several are set up, see printers.js)
function lsGet(k) {
  try {
    return JSON.parse(localStorage.getItem(perPrinterKey(k)) || 'null');
  } catch {
    return null;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(perPrinterKey(k), JSON.stringify(v));
  } catch {}
}
export function mergeSettings(v) {
  const def = DEFAULT_SETTINGS();
  v = v || {};
  const saved = isSavedSettings(v); // a new setup gets the new defaults below, saved settings keep the old ones
  // The print as the top bar's pill (and the print bar under it left out) came after the print bar. Settings saved
  // before that, with the device layouts in them, keep the print bar their owner knows; only a new setup starts
  // with the pill.
  if (saved) {
    if (v.topPrint === undefined) v = { ...v, topPrint: false };
    for (const d of Object.values(v.deviceLayouts || {}))
      if (d?.data && d.data.topPrint === undefined) d.data = { ...d.data, topPrint: false };
  }
  // auto made the UI larger than expected on big monitors, so 100 % became the default. Settings saved before
  // that still say auto (the whole object is saved, not only what was changed): move them to 100 % once.
  if (!v.scale100) v = { ...v, scale100: true, uiScale: v.uiScale === 'auto' || v.uiScale == null ? 100 : v.uiScale };
  // Live Z arrows changing the value came after the arrows followed the moving part. Settings saved before that
  // keep the arrows as their owner knows them; only a new setup starts with the new way.
  if (saved && v.liveZValue === undefined) v = { ...v, liveZValue: false };
  // The card options button in the title bar became a setting, off for a new setup. Settings saved before that keep
  // the button their owner already uses.
  if (saved && v.cardEditButton === undefined) v = { ...v, cardEditButton: true };
  return {
    ...def,
    ...v,
    ...savedPrintMethods(v),
    devices: { ...def.devices, ...(v.devices || {}) },
    strip: { ...def.strip, ...(v.strip || {}) },
    control: { ...def.control, ...(v.control || {}) },
    sound: { ...def.sound, ...(v.sound || {}) },
    heightmap: { ...def.heightmap, ...(v.heightmap || {}) },
    printerIcon: { ...def.printerIcon, ...(v.printerIcon || {}) },
  };
}
function cachedSettings() {
  return forDevice(compactStoredHistories(lsGet(APP + '-settings')));
}

state.objects = lsGet(APP + '-objects') || [];
{
  const h = lsGet(APP + '-heaters');
  if (h) state.status.heaters = h;
}

// temperature history, non-reactive for speed. histTick triggers redraws.
export const hist = markRaw({});
const HIST_MAX = 1200;

// ---------- helpers ----------
// A filament sensor counting down to its pause: Kalico's runout_distance lets the printer extrude that much after
// a runout before it pauses, runout_elapsed is how far it got (0 when no runout is under way). Null otherwise.
export function sensorRunout(obj) {
  const o = S(obj);
  return o.runout_distance > 0 && o.runout_elapsed > 0
    ? { done: Math.min(o.runout_elapsed, o.runout_distance), of: o.runout_distance }
    : null;
}
export function shortName(obj) {
  const i = obj.indexOf(' ');
  return i > 0 ? obj.slice(i + 1) : obj;
}
export function prettyName(obj) {
  const custom = state.settings.devices?.names?.[obj];
  if (custom) return custom;
  if (obj === 'fan') return t('Part Fan');
  if (obj === 'extruder') return t('Extruder');
  if (obj === 'heater_bed') return t('Heater Bed');
  if (/^tmc\d+ /.test(obj))
    return t('{name} driver', {
      name: shortName(obj)
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase()),
    });
  return shortName(obj)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
export function fmtTime(sec) {
  if (sec == null || !isFinite(sec) || sec < 0) return '--';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  const s = sec % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}
export function fmtBytes(b) {
  if (b == null) return '--';
  const u = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) {
    b /= 1024;
    i++;
  }
  return `${b.toFixed(i ? 1 : 0)} ${u[i]}`;
}
// Dates and clock times as Settings > General asks (Date format, Time format); 'browser' follows the browser's
// language. They take a Date or milliseconds.
const pad2 = (n) => String(n).padStart(2, '0');
export function fmtClock(d, seconds = false, f = state.settings.timeFormat) {
  d = d instanceof Date ? d : new Date(d);
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    ...(seconds ? { second: '2-digit' } : {}),
    ...(f === '24' ? { hourCycle: 'h23' } : f === '12' ? { hour12: true } : {}),
  });
}
export function fmtDay(d, year = false, f = state.settings.dateFormat) {
  d = d instanceof Date ? d : new Date(d);
  const y = d.getFullYear(),
    m = pad2(d.getMonth() + 1),
    dd = pad2(d.getDate());
  if (f === 'iso') return year ? `${y}-${m}-${dd}` : `${m}-${dd}`;
  if (f === 'dmy') return year ? `${dd}.${m}.${y}` : `${dd}.${m}`;
  if (f === 'mdy') return year ? `${m}/${dd}/${y}` : `${m}/${dd}`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
}
// a Moonraker time (seconds): the day and the clock time
export function fmtDate(ts) {
  if (!ts) return '--';
  const d = new Date(ts * 1000);
  return fmtDay(d) + ' ' + fmtClock(d);
}
export function toast(msg, kind = 'info', opts = {}) {
  // same message twice within a few seconds (e.g. rpc error + "!!" echo) shows once
  const now = Date.now();
  const dup = !opts.undo && state.toasts.find((t) => t.msg === msg);
  if (dup) {
    dup.n = (dup.n || 1) + 1;
    return;
  }
  const id = Math.random().toString(36).slice(2);
  state.toasts.push({ id, msg, kind, t: now, ...opts });
  // at most 4 plain toasts; undo toasts are never pushed out (their Undo button would go with them)
  const plain = state.toasts.filter((x) => !x.undo && !x.sticky);
  if (plain.length > 4) {
    const drop = new Set(plain.slice(0, plain.length - 4));
    state.toasts = state.toasts.filter((x) => !drop.has(x));
  }
  const ms = opts.ms ?? (kind === 'error' ? 9000 : 3500);
  if (ms) setTimeout(() => closeToast(id), ms);
  return id;
}
// change a toast that is on screen (a running calibration updates its time and progress)
export function updateToast(id, patch) {
  const x = state.toasts.find((t) => t.id === id);
  if (x) Object.assign(x, patch);
}
export function closeToast(id) {
  state.toasts = state.toasts.filter((t) => t.id !== id);
}

// ---------- computed ----------
export const S = (name) => state.status[name] || {};

// the nickname from this browser's printer list comes first: it is what tells printers apart in one UI
const nickname = currentPrinter()?.name || '';
export const printerName = computed(
  () => nickname || state.settings.printerName || state.printerName || state.versions.host || t('Printer'),
);
export const printState = computed(() => S('print_stats').state || 'standby');
// only while Klipper runs: after a shutdown print_stats can still say "printing", but that print is over
export const isPrinting = computed(() => state.klippy === 'ready' && ['printing', 'paused'].includes(printState.value));
// the MMU can't be operated while the print itself runs. A paused print is fine: that is when Happy Hare / AFC stops
// for an error and the filament is fixed by hand. The short pause of a timelapse photo still counts as running.
export const mmuLocked = computed(
  () => isPrinting.value && (printState.value === 'printing' || !!S('gcode_macro TIMELAPSE_TAKE_FRAME').is_paused),
);
// Klipper's own clock (the eventtime of each status), for times it reports in it, like the end of a drying cycle
let klippyClock = null;
function setKlippyClock(et) {
  if (Number.isFinite(et)) klippyClock = { et, at: performance.now() };
}
export const klippyNow = () => (klippyClock ? klippyClock.et + (performance.now() - klippyClock.at) / 1000 : null);
// Print progress, by Settings > General > Print progress: the position in the file (Klipper's own number, the
// fallback), the position within the G-code only (without the slicer's header and thumbnails), the filament used
// of the file's total, or what the slicer reports with M73. A method without its numbers falls back to the file.
export const progress = computed(() => {
  const file = S('virtual_sdcard').progress ?? S('display_status').progress ?? 0;
  const m = state.currentMeta || {};
  let p = file;
  const how = state.settings.progressCalc;
  if (how === 'relative' && m.gcode_start_byte != null && m.gcode_end_byte > m.gcode_start_byte) {
    const pos = S('virtual_sdcard').file_position || 0;
    p = (pos - m.gcode_start_byte) / (m.gcode_end_byte - m.gcode_start_byte);
  } else if (how === 'filament' && m.filament_total > 0) {
    p = (S('print_stats').filament_used || 0) / m.filament_total;
  } else if (
    how === 'slicer' &&
    Number.isFinite(S('display_status').progress) &&
    S('display_status').progress > 0 &&
    S('display_status').progress <= 1
  )
    p = S('display_status').progress;
  return Math.max(0, Math.min(1, p || 0));
});
// the tab title shows the print: "42% bracket_v3 · Voron" while printing, "Paused ..." or "Done ..." after
const tabTitle = computed(() => {
  const base = printerName.value + ' · ' + APP_NAME;
  const file = (S('print_stats').filename || '')
    .split('/')
    .pop()
    .replace(/\.gcode$/i, '');
  const st = printState.value;
  if (st === 'printing') return Math.floor(progress.value * 100) + '% ' + file + ' · ' + printerName.value;
  if (st === 'paused') return '⏸ ' + t('Paused') + ' ' + file + ' · ' + printerName.value;
  if (st === 'complete' && file) return '✓ ' + file + ' · ' + printerName.value;
  if (st === 'error') return '⚠ ' + printerName.value + ' · ' + APP_NAME;
  return base;
});
watch(tabTitle, (v) => (document.title = v), { immediate: true });
// What a file will take on this printer: its real time when it was printed to the end before (and not sliced
// again), otherwise the slicer's estimate corrected by what past prints showed. 0 when nothing is known.
export function expectedTime(filename, est) {
  const prev = state.etaLearn.byFile?.[filename];
  if (prev && (!est || !prev.est || Math.abs(prev.est - est) < 1)) return prev.dur;
  return (est || 0) * (state.etaLearn.k || 1);
}
export const printTimes = computed(() => {
  const ps = S('print_stats');
  const dur = ps.print_duration || 0;
  const p = Math.max(0, Math.min(1, S('virtual_sdcard').progress || 0));
  // Smart estimate: the slicer time (corrected by what past prints showed and the speed override)
  // counts most at the start, the measured pace from file progress takes over as the print goes on.
  // a file printed to the end before (and not sliced again since): its real time, no correction needed
  const prev = state.etaLearn.byFile?.[ps.filename];
  const meta = state.currentMeta?.estimated_time;
  const same = prev && (!meta || !prev.est || Math.abs(prev.est - meta) < 1);
  const est = same ? prev.dur : meta;
  const k = same ? 1 : state.etaLearn.k || 1;
  const sf = S('gcode_move').speed_factor || 1;
  const fileLeft = fileRemaining(p, dur);
  const slicerLeft = est ? (Math.max(0, est * (1 - p)) * k) / sf : null;
  let left = fileLeft ?? slicerLeft,
    w = fileLeft != null ? 1 : 0;
  if (fileLeft != null && slicerLeft != null) {
    w = Math.min(1, Math.max(0, (p - 0.03) / 0.5));
    left = slicerLeft * (1 - w) + fileLeft * w;
  }
  // before the first extrusion (print time still 0) the start macro runs: what is left of the warm-up past prints
  // that heated the same way took comes on top. Running longer, it adds nothing and the finish moves on as before.
  const warm =
    dur === 0
      ? headStart(
          warmFor(state.etaLearn.warm, ps.filename, state.currentMeta),
          state.etaLearn.warm,
          ps.filename,
          state.currentMeta,
          warmStart.value && warmStart.value.file === ps.filename ? warmStart.value.temp : null,
        )
      : null;
  const warmLeft = warmLeftOf(warm?.warm, ps, printState.value);
  if (left != null && warmLeft) left += warmLeft;
  // Time left and the finish clock each use their own selected method.
  const remaining = {
    smart: left,
    file: fileLeft,
    filament: (() => {
      const used = ps.filament_used || 0,
        total = state.currentMeta?.filament_total;
      return used > 0 && total > 0 && dur > 0 ? Math.max(0, dur / Math.min(1, used / total) - dur) : null;
    })(),
    slicer: slicerRemaining(meta, dur, left),
  };
  const shown = remaining[state.settings.estimateCalc[0]],
    toEnd = remaining[state.settings.etaCalc[0]];
  return {
    elapsed: ps.total_duration || 0,
    print: dur,
    left: shown,
    eta: toEnd != null ? new Date(Date.now() + toEnd * 1000) : null,
    why: {
      slicerLeft,
      fileLeft,
      k: state.etaLearn.k,
      n: state.etaLearn.n,
      w,
      sf,
      prev: same ? prev.dur : null,
      warm: warmLeft != null ? warm : null,
    },
  };
});
// the chamber's temperature as a print started, for the smart ETA's warm-up (etaWarm.js headStart). Only taken in
// the first seconds: Voyager opened halfway through the warm-up would see a chamber partly heated by this print.
const warmStart = ref(null);
watch(
  () => [S('print_stats').state, S('print_stats').filename, S('print_stats').total_duration],
  ([st, file, total]) => {
    if (st !== 'printing' && st !== 'paused') warmStart.value = null;
    else if (warmStart.value?.file !== file && st === 'printing' && (total || 0) < 20) {
      const ch = findChamber(state.objects);
      const temp = ch ? S(ch).temperature : null;
      warmStart.value = { file, temp: temp ?? null };
    }
  },
);
const trackExtrusionLayer = createLayerTracker();
const extrusionZ = ref(null);
watch(
  () => [
    S('print_stats').filename,
    S('print_stats').state,
    S('print_stats').print_duration,
    ...(S('gcode_move').gcode_position || []),
  ],
  () => {
    extrusionZ.value = trackExtrusionLayer(S('print_stats'), S('gcode_move'));
  },
  { immediate: true },
);
export const layerInfo = computed(() => layers(S('print_stats').info, state.currentMeta || {}, extrusionZ.value));

// every temperature the UI can show: Klipper's sensors plus stepper drivers that report their own temperature
// (TMC2240). Those are not temperature sensors in Klipper, so they are not in heaters.available_sensors.
// every extruder Klipper has ([extruder], [extruder1] ...), in order, and the one the toolhead uses now
export const extruders = computed(() =>
  state.objects.filter((o) => /^extruder\d*$/.test(o)).sort((a, b) => (+a.slice(8) || 0) - (+b.slice(8) || 0)),
);
export const activeExtruder = computed(() => S('toolhead').extruder || 'extruder');
export const tempSensors = computed(() => [
  ...(S('heaters').available_sensors || []),
  // TMC2240 drivers report a temperature only while the stepper is enabled; they are listed anyway (shown as --)
  // so the temperatures card does not grow a row the moment the motors switch on
  ...state.objects.filter((o) => /^tmc2240 /.test(o)),
]);
// The Temperatures card and the graph each hide sensors on their own (hiddenSensors / hiddenGraph; the graph follows
// the card until something is hidden in it). `ci` is a sensor's place in the full list, so its default colour is
// the same in both whatever each one hides.
function sensorRows(hidden) {
  const h = S('heaters');
  const heaters = new Set(h.available_heaters || []);
  return sortSensors(tempSensors.value, state.settings.sensorOrder)
    .map((n, ci) => ({ n, ci }))
    .filter(({ n }) => !hidden.includes(n))
    .map(({ n, ci }) => ({
      name: n,
      ci,
      label: prettyName(n),
      isHeater: heaters.has(n),
      isTempFan: n.startsWith('temperature_fan '),
      ...S(n),
    }));
}
export const graphHidden = () => state.settings.hiddenGraph ?? state.settings.hiddenSensors ?? [];
export const sensors = computed(() => sensorRows(state.settings.hiddenSensors || []));
export const graphSensors = computed(() => sensorRows(graphHidden()));

const FAN_TYPES = ['fan', 'fan_generic', 'heater_fan', 'controller_fan', 'temperature_fan'];
export const devices = computed(() => {
  const out = [];
  // Filaload's inlet, rear and outlet switches: its own software uses them and its page and card show them
  const filaload = state.objects.includes('filaload');
  for (const o of state.objects) {
    if (filaload && /^filament_switch_sensor filaload_/i.test(o)) continue;
    const type = o.split(' ')[0];
    if (FAN_TYPES.includes(type)) {
      if (type === 'temperature_fan') out.push({ id: o, kind: 'fan', controllable: false, auto: true });
      else
        out.push({
          id: o,
          kind: 'fan',
          controllable: type === 'fan' || type === 'fan_generic',
          auto: type === 'heater_fan' || type === 'controller_fan',
        });
    } else if (type === 'output_pin' && !o.startsWith('output_pin _')) {
      out.push({ id: o, kind: 'pin' });
    } else if (['neopixel', 'led', 'dotstar', 'pca9533', 'pca9632'].includes(type)) {
      out.push({ id: o, kind: 'led' });
    } else if (type === 'filament_switch_sensor' || type === 'filament_motion_sensor') {
      out.push({ id: o, kind: 'filament' });
    } else if (type === 'smart_filament_sensor') {
      out.push({ id: o, kind: 'filament', custom: true });
    }
  }
  // Lightspeed strips on outputs Klipper has no object for (WLED, ESP32 nodes): a light tile each. Strips on a
  // neopixel or a pin take over that object's own tile (DeviceStrip)
  for (const s of freeStrips.value) out.push({ id: 'lightspeed ' + s.name, kind: 'led', ls: s.name });
  if (state.spoolman.server) out.push({ id: 'spoolman', kind: 'spoolman' });
  // Phoenix print recovery (phoenix.js): its status as a tile; the dashboard card is optional
  if (state.objects.includes('phoenix')) out.push({ id: 'phoenix', kind: 'phoenix' });
  return out;
});

// items for the top card strip: temperatures first, then devices. Order + hidden persisted.
// a phone, or a window as narrow as one: the dashboard is one column with its own cards and tiles (Customize > Phone)
export const isPhone = ref(window.innerWidth <= 700);
window.addEventListener('resize', () => (isPhone.value = window.innerWidth <= 700));
export const stripAll = computed(() => {
  const temps = tempSensors.value.map((n) => ({ id: 'temp:' + n, kind: 'temp', obj: n }));
  const items = [...temps, ...devices.value.map((d) => ({ ...d, obj: d.id, id: 'dev:' + d.id }))];
  const order = state.settings.strip?.order || [];
  const idx = (id) => {
    const i = order.indexOf(id);
    return i < 0 ? 1000 + items.findIndex((x) => x.id === id) : i;
  };
  return items.sort((a, b) => idx(a.id) - idx(b.id));
});
// a heater or a temperature fan: its tile takes a target
export const stripTargetable = (d) =>
  d.kind === 'temp' && ((S('heaters').available_heaters || []).includes(d.obj) || d.obj.startsWith('temperature_fan '));
const stripRank = (d) =>
  d.kind === 'temp'
    ? d.obj.startsWith('temperature_fan ')
      ? 2
      : stripTargetable(d)
        ? 0
        : 1
    : ({ fan: 2, pin: 3, led: 3, filament: 4, spoolman: 5, phoenix: 5 }[d.kind] ?? 6);
// The order the tiles are shown in. Computer: the order dragged in Customize (strip.order), or until then heaters
// first, then sensors, fans, outputs and the rest. Phone: its own order (stripPhoneOrder) when one was set; tiles
// not in it yet follow in the computer's order. The phone editor and the phone use this same function.
export function orderStrip(list, phone = isPhone.value) {
  const desk = (state.settings.strip?.order || []).length
    ? list
    : list
        .map((d, i) => [d, i])
        .sort((a, b) => stripRank(a[0]) - stripRank(b[0]) || a[1] - b[1])
        .map((x) => x[0]);
  const po = state.settings.stripPhoneOrder || [];
  if (!phone || !po.length) return desk;
  const pos = (d, i) => {
    const k = po.indexOf(d.id);
    return k < 0 ? 1e4 + i : k;
  };
  return desk
    .map((d, i) => [d, pos(d, i)])
    .sort((a, b) => a[1] - b[1])
    .map((x) => x[0]);
}
// A top tile the computer hides (strip.hidden / devices.hidden) can still be shown on a phone (stripPhoneShown), and
// one it shows can be left off a phone (stripPhoneHidden): what is changed on a phone stays on the phone.
export function tileHidden(x, phone = isPhone.value) {
  const s = state.settings;
  const desk = (s.strip?.hidden || []).includes(x.id) || s.devices.hidden.includes(x.obj);
  if (!phone) return desk;
  return desk ? !(s.stripPhoneShown || []).includes(x.id) : (s.stripPhoneHidden || []).includes(x.id);
}
// the eye on a phone: flips the tile on phones only, through whichever of the two phone lists applies
export function togglePhoneTile(x) {
  const key = tileHidden(x, false) ? 'stripPhoneShown' : 'stripPhoneHidden';
  const p = state.settings[key] || [];
  state.settings[key] = p.includes(x.id) ? p.filter((i) => i !== x.id) : [...p, x.id];
}
export const stripVisible = computed(() => stripAll.value.filter((x) => !tileHidden(x)));

export const macroList = computed(() =>
  state.objects
    .filter((o) => o.startsWith('gcode_macro ') && !o.startsWith('gcode_macro _'))
    .map((o) => o.slice(12))
    .sort(),
);

// all commands known to klipper (help + macros), for autocomplete
export const allCommands = computed(() => {
  const m = new Map();
  for (const [k, v] of Object.entries(state.commands)) m.set(k.toUpperCase(), v);
  for (const o of state.objects)
    if (o.startsWith('gcode_macro ')) {
      const n = o.slice(12);
      if (!m.has(n.toUpperCase())) m.set(n.toUpperCase(), state.status[o]?.description || 'macro');
    }
  return [...m.entries()]
    .map(([name, desc]) => ({ name, desc, hidden: name.startsWith('_') }))
    .sort((a, b) => a.name.localeCompare(b.name));
});

// subscribe to a moonraker notification for the lifetime of a component
export function useApiEvent(method, fn) {
  api.on(method, fn);
  onBeforeUnmount(() => api.off(method, fn));
}

export const excludeObjects = computed(() => S('exclude_object'));

// ---------- actions ----------
// Commands that home, probe, level or shake the printer. Sent from the UI while a print runs or is paused,
// Klipper would run them between the lines of the print: the toolhead dives to probe or home and hits the part.
// gcode() asks first (GuardDialog.vue); macros count when their gcode calls one of these (checked 3 levels deep).
const DANGER =
  /^(G28|BED_MESH_CALIBRATE|QUAD_GANTRY_LEVEL|Z_TILT_ADJUST|SCREWS_TILT_CALCULATE|BED_TILT_CALIBRATE|DELTA_CALIBRATE|PROBE|PROBE_CALIBRATE|PROBE_ACCURACY|Z_ENDSTOP_CALIBRATE|MANUAL_PROBE|PROBE_EDDY_CURRENT_CALIBRATE|LDC_CALIBRATE_DRIVE_CURRENT|TEMPERATURE_PROBE_CALIBRATE|SHAPER_CALIBRATE|TEST_RESONANCES|AXES_SHAPER_CALIBRATION|COMPARE_BELTS_RESPONSES|CREATE_VIBRATIONS_PROFILE|AXES_MAP_CALIBRATION|EXCITATE_AXIS_AT_FREQ|PID_CALIBRATE|MPC_CALIBRATE|CALIBRATE_Z|BEACON_\w*CALIBRATE|CARTOGRAPHER_\w*CALIBRATE|FORCE_MOVE|STEPPER_BUZZ|MANUAL_STEPPER|BED_SCREWS_ADJUST|(?:OZNLAB|SENSEI)_(TAP|MESH|MESH_SETUP|THERMAL_CAL|HOME_TEST|MAX_FLOW|RETRACT_TEST|TEMP_SCAN|TEST|SETUP))$/;
// Commands that end the print (restart), drop the motors or swap the Z compensation under the running print.
const KILL = /^(SAVE_CONFIG|RESTART|FIRMWARE_RESTART)$/;
const MOTORS = /^(M84|M18|SET_STEPPER_ENABLE|SET_KINEMATIC_POSITION)$/;
const MESH = /^(BED_MESH_CLEAR|BED_MESH_PROFILE|BED_MESH_OFFSET)$/;
export const dangerKind = (cmd) => {
  const w = String(cmd || '').split(' ')[0];
  return KILL.test(w) ? 'kill' : MOTORS.test(w) ? 'motors' : MESH.test(w) ? 'mesh' : 'move';
};
const risky = (w) => DANGER.test(w) || KILL.test(w) || MOTORS.test(w) || MESH.test(w);
function cfgBody(section) {
  const cfg = S('configfile').config || {};
  const key = Object.keys(cfg).find((k) => k.toLowerCase() === section.toLowerCase());
  return key ? String(cfg[key].gcode || '') : '';
}
function macroCalls(name, depth) {
  if (depth > 3) return null;
  const body = cfgBody('gcode_macro ' + name);
  return body ? dangerIn(body, depth + 1) : null;
}
// the command name the way Klipper reads it: an optional line number is skipped, G28X10 is G28, and
// extended commands are letters, digits and underscores
export function cmdWord(line) {
  const w = line
    .replace(/[;#].*$/, '')
    .trim()
    .replace(/^N\d+\s*/i, '')
    .split(/\s+/)[0]
    ?.toUpperCase();
  if (!w) return '';
  const trad = w.match(/^[GMT]\d+(\.\d+)?/);
  if (trad && !/^[GMT]\d+[A-Z0-9]*_/.test(w)) return trad[0];
  return /^[A-Z_][A-Z0-9_]*$/.test(w) ? w : '';
}
// the first risky command in a script (or in a macro it calls), or null. Template tags are taken out first so a
// command inside {% if %} ... {% endif %} on one line is still seen; delayed gcode started from it is followed too.
export function dangerIn(script, depth = 0) {
  const text = String(script || '')
    .replace(/\{%[\s\S]*?%\}/g, '\n')
    .replace(/\{#[\s\S]*?#\}/g, '\n');
  for (const line of text.split('\n')) {
    const word = cmdWord(line);
    if (!word) continue;
    if (risky(word) && !(word === 'BED_MESH_PROFILE' && !/\bLOAD\s*=/i.test(line))) return word;
    let inner = null;
    if (word === 'UPDATE_DELAYED_GCODE' && depth <= 3) {
      const id = line.match(/ID\s*=\s*([\w-]+)/i)?.[1];
      const dur = line.match(/DURATION\s*=\s*([\d.]+)/i)?.[1];
      if (id && dur !== '0') {
        const body = cfgBody('delayed_gcode ' + id);
        inner = body ? dangerIn(body, depth + 1) : null;
      }
    } else inner = macroCalls(word, depth);
    if (inner) return depth ? inner : word + ' (' + inner + ')';
  }
  return null;
}

// one question at a time: a new one answers the one still open with "no" instead of leaving it hanging
export function askGuard(script, cmd) {
  state.guard?.resolve(false);
  return new Promise((resolve) => {
    const g = {
      id: Math.random(),
      script,
      cmd,
      kind: dangerKind(cmd),
      resolve: (v) => {
        if (state.guard?.id === g.id) state.guard = null; // state.guard is a reactive copy, compare by id
        resolve(v);
      },
    };
    state.guard = g;
  });
}

// a double click sends a command twice: the same script again within 400 ms is dropped. Moves and Z steps are
// left alone, clicking +1 twice quickly means 2 mm.
let lastSent = { s: '', at: 0 };
const REPEATABLE = /\b(G0|G1|TESTZ|SET_GCODE_OFFSET)\b/i;
// a plain yes/no question in the same dialog (GuardDialog.vue): { title, text, ok } -> true / false
// alt: an optional third button; the promise then resolves to 'alt'
export function askConfirm({ title, text, ok, alt }) {
  state.guard?.resolve(false);
  return new Promise((resolve) => {
    const g = {
      id: Math.random(),
      custom: { title, text, ok, alt },
      resolve: (v) => {
        if (state.guard?.id === g.id) state.guard = null;
        resolve(v);
      },
    };
    state.guard = g;
  });
}

// print control: the user already chose to cancel, pause or resume, and these macros are expected to park
const PRINT_CONTROL = /^(CANCEL_PRINT|PAUSE|RESUME|M600)$/;
// when this page last sent CANCEL_PRINT (its Cancel button, the console, a macro button): the cancelled alert
// (features.js) is for cancels that came from elsewhere, a macro or an error handler
export const ownCancel = { at: 0 };
export const gcode = async (script, { quiet = false, force = false, repeat = false } = {}) => {
  if (state.locked) {
    if (!quiet) toast(api.lockedMsg?.() || 'Locked', 'warn');
    return;
  }
  const now = Date.now();
  if (!repeat && script === lastSent.s && now - lastSent.at < 400 && !REPEATABLE.test(script)) return;
  const mine = (lastSent = { s: script, at: now });
  const lines = String(script)
    .split('\n')
    .filter((l) => l.trim());
  const control = lines.length === 1 && PRINT_CONTROL.test(cmdWord(lines[0]));
  if (lines.some((l) => cmdWord(l) === 'CANCEL_PRINT')) ownCancel.at = now;
  if (!force && !control && isPrinting.value) {
    const cmd = dangerIn(script);
    if (cmd && !(await askGuard(script, cmd))) return;
  }
  pushConsole(script, 'command');
  // a command still running after a moment (G28, a macro, a heater wait): the top bar says what the printer is doing
  const run = { cmd: cmdWord(lines[0] || ''), script, at: now };
  const tm = setTimeout(() => (state.running = run), 500);
  try {
    await api.gcode(script);
    return true;
  } catch (e) {
    if (lastSent === mine) lastSent = { s: '', at: 0 }; // a failed send can be retried at once
    if (!quiet) toast(e.message, 'error');
    throw e;
  } finally {
    clearTimeout(tm);
    if (state.running === run || state.running?.at === run.at) state.running = null;
  }
};

// RESTART and FIRMWARE_RESTART go through Moonraker's restart endpoints, not the G-code queue: sent as G-code
// they wait behind a long command (a heater wait, a calibration) and seem to do nothing.
export async function restartKlipper(firmware = false, { force = false } = {}) {
  const cmd = firmware ? 'FIRMWARE_RESTART' : 'RESTART';
  if (!force && isPrinting.value && !(await askGuard(cmd, cmd))) return false;
  pushConsole(firmware ? 'FIRMWARE_RESTART' : 'RESTART', 'command');
  try {
    await api.call(firmware ? 'printer.firmware_restart' : 'printer.restart');
  } catch (e) {
    toast(e.message, 'error');
  }
}

// PAUSE / RESUME: one at a time, so a double click cannot pause and then resume on the same spot once the
// button has flipped. They skip the print guard (a PAUSE macro that parks is expected to move).
let prBusy = false;
export function pauseResume(cmd) {
  if (prBusy) return Promise.resolve();
  prBusy = true;
  return gcode(cmd, { force: true })
    .catch(() => {})
    .finally(() => setTimeout(() => (prBusy = false), 1500));
}

// CANCEL_PRINT waits in Klipper's G-code queue like any command: while the printer waits for a heater (M190,
// M109, TEMPERATURE_WAIT in PRINT_START) it only runs after that wait. When it has not gone through after a
// few seconds, say so, and that E-STOP stops at once (followed by a FIRMWARE_RESTART).
export function cancelPrint() {
  const tm = setTimeout(
    () =>
      toast(t('Cancel is waiting in Klipper'), 'warn', {
        hint: t(
          'Klipper is busy, usually waiting for a heater to reach its temperature. The cancel runs as soon as that wait ends. E-STOP stops right away, then a Firmware Restart is needed.',
        ),
        ms: 15000,
      }),
    4000,
  );
  return gcode('CANCEL_PRINT', { force: true })
    .catch(() => {})
    .finally(() => clearTimeout(tm));
}

let consoleSeq = 0; // ids stay unique after the 600 line cap, several lines can share a timestamp
// Clear empties the console and remembers when (per printer, in this browser): Moonraker keeps its own copy of
// the last lines, so without this a reload brought the cleared lines back.
export function clearConsole() {
  state.console = [];
  lsSet(APP + '-console-cleared', Date.now() / 1000);
}
// console lines kept in memory; the Console page shows them all, the dashboard card the newest 300 (each line is
// drawn, a long list slows a tablet down on the dashboard). A single
// command (MMU statistics, a macro dump) can print dozens of lines, so this is a few hours of a busy printer.
export const CONSOLE_KEEP = 2000;
export function pushConsole(message, type = 'response', time = Date.now() / 1000) {
  state.console.push({ message, type, time, id: ++consoleSeq });
  if (state.console.length > CONSOLE_KEEP) state.console.splice(0, state.console.length - CONSOLE_KEEP);
}

// ---------- notifications (only important things, like Mainsail) ----------
let dismissed = new Set();
try {
  dismissed = new Set(
    JSON.parse(localStorage.getItem(perPrinterKey(APP + '-dismissed')) || '[]').map(notificationDismissKey),
  );
} catch {}
// action: { label, run } shown as a button on the notification (it opens something, it never runs G-code)
export function notify(key, msg, kind = 'warn', action = null) {
  if (dismissed.has(notificationDismissKey(key)) || state.notifications.some((n) => n.id === key)) return;
  state.notifications.unshift({ id: key, msg, kind, time: Date.now() / 1000, action });
}
export function unnotify(prefix) {
  state.notifications = state.notifications.filter((n) => !String(n.id).startsWith(prefix));
}
export function dismiss(n) {
  state.notifications = state.notifications.filter((x) => x !== n);
  // an error the Problem Solver keeps: dismissed on the issue itself (in Moonraker's database), so no browser
  // raises it again until it happens again (solver/issues.js)
  if (String(n.id).startsWith('issue:')) {
    const id = n.id.slice(6);
    state.settings.issues = (state.settings.issues || []).map((x) => (x.id === id ? { ...x, quiet: Date.now() } : x));
    return;
  }
  if (!String(n.id).startsWith('klippy:')) {
    dismissed.add(notificationDismissKey(n.id));
    try {
      localStorage.setItem(perPrinterKey(APP + '-dismissed'), JSON.stringify([...dismissed].slice(-200)));
    } catch {}
  }
}
export function dismissAll() {
  for (const n of [...state.notifications]) dismiss(n);
}
export const THROTTLE = {
  0: 'Under-voltage detected',
  1: 'Frequency capped',
  2: 'Currently throttled',
  3: 'Soft temperature limit active',
  16: 'Under-voltage has occurred',
  17: 'Frequency capping has occurred',
  18: 'Throttling has occurred',
  19: 'Soft temperature limit has occurred',
};
// update manager status: notification, the side menu hint, and state.updStatus for the Machine page. Called on
// the periodic check and whenever Moonraker pushes a fresh status (after a check or an update), so a finished
// update clears its labels without pressing Check
export function applyUpd(u) {
  if (!u?.version_info) return;
  state.updStatus = u;
  reloadIfUpdated(u);
  const n = Object.entries(u.version_info)
    .filter(
      ([k, v]) =>
        k !== 'system' &&
        (v.commits_behind?.length ||
          (v.remote_version && v.version && v.remote_version !== '?' && v.version !== v.remote_version)),
    )
    .map(([k]) => k);
  unnotify('upd:');
  // the id names the versions, so dismissing one update does not hide the next ones
  const ver = (k) => u.version_info[k].remote_version || u.version_info[k].commits_behind?.[0]?.sha?.slice(0, 7) || '';
  if (n.length)
    notify(
      'upd:' + n.map((k) => k + '@' + ver(k)).join(','),
      t('Updates available: {list}', { list: n.join(', ') }),
      'info',
    );
  // our own entry gets a hint in the side menu, one click away from the update button
  const me = Object.entries(u.version_info).find(([k]) => k === APP || k.startsWith(APP + '-'));
  state.uiUpdate =
    me && n.includes(me[0]) ? { name: me[0], version: me[1].version, remote: me[1].remote_version } : null;
}
// the files on the printer are a newer Voyager than this page (updated from here, another browser or SSH): load
// them. Once per version, so a cache that still serves the old files cannot make it reload again and again.
const verNum = (v) =>
  String(v || '')
    .replace(/^v/, '')
    .split(/[.-]/)
    .slice(0, 3)
    .map(Number);
function newerThanPage(v) {
  const a = verNum(v),
    b = verNum(VERSION);
  if (a.length < 3 || a.some(isNaN)) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}
let reloading = false;
function reloadIfUpdated(u) {
  const me = Object.entries(u?.version_info || {}).find(([k]) => k === APP || k.startsWith(APP + '-'));
  const v = me?.[1]?.version;
  if (reloading || !newerThanPage(v)) return;
  try {
    if (sessionStorage.getItem(APP + '-reloaded-for') === v) return;
    sessionStorage.setItem(APP + '-reloaded-for', v);
  } catch {
    return; // no session storage: no way to stop a loop, leave it to the user
  }
  reloading = true;
  toast(t('Voyager UI {v} is installed, loading it…', { v }), 'info');
  setTimeout(() => location.reload(), 2500);
}
async function checkHealth() {
  try {
    const info = await api.call('server.info');
    unnotify('mr:');
    unnotify('mrc:'); // a component fixed since: its notification goes
    for (const w of (info.warnings || []).filter((w) => !w.includes('::TMPNAME')))
      notify('mr:' + w.slice(0, 120), 'Moonraker: ' + w, 'warn');
    for (const c of info.failed_components || [])
      notify('mrc:' + c, t('Moonraker component "{name}" failed to load', { name: c }), 'error');
  } catch {}
  try {
    const p = await api.call('machine.proc_stats');
    const bits = p.throttled_state?.bits || 0;
    // bits 0-3 are happening now, 16-19 only mean it happened at some point since boot (a short dip at power on is
    // common). Only the current ones are worth a notification, the Health page lists both
    unnotify('thr:');
    for (const [b, txt] of Object.entries(THROTTLE))
      if (+b < 4 && bits & (1 << b)) notify('thr:' + b, t('Raspberry Pi: {msg}', { msg: t(txt) }), 'error');
  } catch {}
  try {
    // Moonraker refreshes its update info from GitHub on its own only every few weeks (refresh_interval), so a new
    // release would not show until someone presses Check. Do that check here every 6 hours, not while printing
    // (Moonraker refuses then), and only from one open tab: the time of the last check is shared in localStorage.
    let u = null;
    const KEY = APP + '-updcheck',
      last = +lsGet(KEY) || 0;
    if (state.settings.autoUpdateCheck !== false && !isPrinting.value && Date.now() - last > 6 * 3600e3) {
      try {
        u = await api.call('machine.update.refresh', {});
        try {
          localStorage.setItem(perPrinterKey(KEY), String(Date.now()));
        } catch {}
      } catch {}
    }
    applyUpd(u?.version_info ? u : await api.call('machine.update.status', {}));
  } catch {}
}

// ---------- SAVE_CONFIG backups -> config/backups ----------
const BK_RE = /^printer-\d{8}_\d{6}\.cfg$/;
let tidying = false;
export async function tidyBackups() {
  if (tidying) return;
  tidying = true;
  try {
    const r = await api.call('server.files.get_directory', { path: 'config', extended: false });
    const list = r.files.filter((f) => BK_RE.test(f.filename));
    if (list.length && !r.dirs.some((d) => d.dirname === 'backups'))
      await api.call('server.files.post_directory', { path: 'config/backups' });
    for (const f of list)
      await api.call('server.files.move', { source: 'config/' + f.filename, dest: 'config/backups/' + f.filename });
  } catch (e) {
    console.warn('backup tidy', e);
  }
  tidying = false;
}
// copy a config file into config/backups before we overwrite it
export async function backupBeforeWrite(root, path) {
  if (root !== 'config') return;
  const d = new Date(),
    p2 = (n) => String(n).padStart(2, '0');
  const ts = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`; // local time, like Klipper's own backups
  const base = path
    .replace(/\.(cfg|conf)$/, '')
    .split('/')
    .join('__'); // folder kept in the name so hardware/x.cfg and other/x.cfg do not collide
  const ext = (path.match(/\.(cfg|conf)$/) || ['', 'cfg'])[1];
  try {
    try {
      await api.call('server.files.post_directory', { path: 'config/backups' });
    } catch {}
    await api.call('server.files.copy', {
      source: `config/${path}`,
      dest: `config/backups/${base}-klipperui-${ts}.${ext}`,
    });
  } catch (e) {
    // no backup, no write: the copy is what lets a bad save be undone
    throw new Error(t('Backup of {file} failed ({err}), nothing was written', { file: path, err: e.message }));
  }
}

export function setHeater(name, target) {
  target = Math.max(0, Number(target) || 0);
  // Klipper refuses targets above max_temp with an error; say it in plain words instead
  const max = Number(S('configfile').settings?.[name.toLowerCase()]?.max_temp);
  if (max && target > max) {
    toast(t('{name}: {n}° is above its max_temp ({max}°)', { name: prettyName(name), n: target, max }), 'warn');
    return Promise.resolve();
  }
  if (name.startsWith('temperature_fan '))
    return gcode(`SET_TEMPERATURE_FAN_TARGET TEMPERATURE_FAN=${shortName(name)} TARGET=${target}`);
  return gcode(`SET_HEATER_TEMPERATURE HEATER=${shortName(name)} TARGET=${target}`);
}

// the active Spoolman spool's own temperatures, offered first in Presets (never applied on its own: choosing a
// spool must not heat the printer)
export const spoolPreset = computed(() => {
  const f = state.spoolman.spool?.filament;
  const e = Number(f?.settings_extruder_temp) || 0,
    b = Number(f?.settings_bed_temp) || 0;
  if (!e && !b) return null;
  const name = [f.material, f.name].filter(Boolean).join(' ') || t('Spool');
  return { id: 'spool', name, spool: true, temps: { extruder: e || null, heater_bed: b || null } };
});
export const allPresets = computed(() => [
  ...(spoolPreset.value ? [spoolPreset.value] : []),
  ...(state.settings.presets || []),
]);
export async function applyPreset(p) {
  for (const [name, t] of Object.entries(p.temps || {})) {
    if (t == null || t === '') continue;
    if (!state.objects.includes(name)) continue;
    await setHeater(name, t);
  }
  // extra G-code after the temperatures (a macro, a fan, a light), one command per line like Mainsail's presets
  const g = String(p.gcode || '').trim();
  if (g) await gcode(g);
}

export function setFan(id, pct) {
  const v = Math.round(pct) / 100;
  if (id === 'fan') return gcode(`M106 S${Math.round(v * 255)}`);
  return gcode(`SET_FAN_SPEED FAN=${shortName(id)} SPEED=${v}`);
}

// ---------- phone ----------
// The phone preview in Customize is this same page in a frame (?phonepreview). It shows the settings the editor
// sends it and never saves any: the editing page is the one that saves.
export const phonePreview = new URLSearchParams(location.search).has('phonepreview');
let previewSettings = null;
if (phonePreview) {
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'voyager-phone-settings') return;
    previewSettings = e.data.settings;
    state.settings = mergeSettings(previewSettings);
    state.settingsLoaded = true;
  });
  window.parent?.postMessage({ type: 'voyager-phone-ready' }, location.origin);
  mouseDragScroll(); // the mouse scrolls by dragging, as a finger does on the phone
  document.documentElement.classList.add('phone-preview'); // phone scrollbars take no width (style.css)
}

// ---------- settings persistence ----------
let saveTimer = null;
let saveVersion = 0;
let settingsDirty = false; // changed here but not yet confirmed by Moonraker: a reload from the DB must not undo it
// the shared record as this screen last read or wrote it, in the shape a save sends (every setting, defaults
// included): a save sends what differs from it. Taken from what this screen shows, not from the database record,
// which lacks the settings never saved yet; those would otherwise count as changed and put this screen's defaults
// over what another screen saved for them since.
let storedBase = null;
const sharedPart = (v) => {
  const c = JSON.parse(JSON.stringify(v || {}));
  delete c.deviceLayouts;
  c.migratedCarbon = true;
  return c;
};
export function saveSettings() {
  if (phonePreview || !state.settingsLoaded) return;
  clearTimeout(saveTimer);
  const version = ++saveVersion;
  settingsDirty = true;
  const value = forStorage(state.settings);
  value.migratedCarbon = true;
  lsSet(APP + '-settings', value); // the local copy is written at once, the DB write is debounced
  saveTimer = setTimeout(async () => {
    try {
      // a layout this window was given meanwhile is taken over first; that change saves again
      if (await takeMatchedLayout()) return;
      if (!state.settingsLoaded || version !== saveVersion) return;
      const v = forStorage(state.settings);
      await writeDeviceLayout(api, deviceInfo.id, v.deviceLayouts[deviceInfo.id]);
      seenOwnRecord(v.deviceLayouts[deviceInfo.id]);
      if (!state.settingsLoaded || version !== saveVersion) return;
      delete v.deviceLayouts; // never write other browsers' records through the shared settings
      v.migratedCarbon = true;
      // only this screen's changes go over the record as it is now (mergeSettingsRecord): another screen's
      // newer values are kept, not undone by this screen's older copy
      const db = await readSharedSettings(api, NS);
      if (!state.settingsLoaded || version !== saveVersion) return;
      const { value, changed, theirs } = mergeSettingsRecord(db, v, storedBase);
      if (!storedBase || !db || changed.length)
        await api.call('server.database.post_item', { namespace: NS, key: 'settings', value });
      // another screen's changes, in the shape this screen keeps them (settings with parts filled in from the
      // defaults, as mergeSettings does on loading): taken on here, and part of the record this screen now has
      const norm = mergeSettings(value);
      const copy = (x) => JSON.parse(JSON.stringify(x ?? null));
      const base = sharedPart(v);
      for (const k of theirs) {
        if (k === 'migratedCarbon') continue;
        const nv = copy(k in norm ? norm[k] : value[k]);
        if (JSON.stringify(nv) === JSON.stringify(v[k] ?? null)) continue;
        base[k] = nv;
        // the dashboard shown is this browser's own layout: a changed shared layout is only kept aside (it is what
        // the next new browser starts from)
        if (LAYOUT_KEYS.includes(k)) {
          if (sharedLayout) sharedLayout[k] = copy(nv);
        } else state.settings[k] = copy(nv);
      }
      storedBase = base;
      if (version === saveVersion) settingsDirty = false;
    } catch (e) {
      if (!/not connected|disconnected/.test(e.message || ''))
        toast(t('Settings could not be saved: {err}', { err: e.message }), 'error');
    }
  }, 400);
}
let settingsLoadAttempt = 0;
let settingsRetry = null;
async function loadSettings() {
  const attempt = ++settingsLoadAttempt;
  const retrying = settingsRetry != null;
  clearTimeout(settingsRetry);
  clearTimeout(saveTimer);
  saveVersion++;
  state.settingsLoaded = false;
  let cur;
  try {
    cur = compactStoredHistories(await readStoredSettings(api, NS, OLD_APPS, () => lsGet(APP + '-settings')));
  } catch (e) {
    if (attempt !== settingsLoadAttempt || !state.connected) return;
    if (!retrying) toast(e.message, 'error');
    settingsRetry = setTimeout(() => state.connected && loadSettings(), 5000);
    return;
  }
  if (attempt !== settingsLoadAttempt || !state.connected) return;
  settingsRetry = null;
  if (phonePreview && previewSettings) {
    // the editor's settings (possibly not saved yet) win over the database here
    state.settings = mergeSettings(previewSettings);
    state.settingsLoaded = true;
    return;
  }
  if (settingsDirty) {
    // changed while offline or within the save debounce: this browser's copy is newer than the DB, push it instead
    // (with its own layout on, the shared layout to store is the printer's current one)
    if (cur && deviceLayout.value) sharedLayout = pickLayout(mergeSettings(cur));
    state.settingsLoaded = true;
    saveSettings();
    return;
  }
  state.settings = forDevice(cur);
  storedBase = sharedPart(forStorage(state.settings));
  lsSet(APP + '-settings', cur);
  state.settingsLoaded = true;
  // a layout saved before browsers were signed gets this browser's signature, so other addresses can find it
  const own = cur?.deviceLayouts?.[deviceInfo.id];
  seenOwnRecord(own);
  if (own?.data && own.sig !== deviceInfo.sig)
    writeDeviceLayout(api, deviceInfo.id, { ...own, sig: deviceInfo.sig }).catch(() => {});
}
watch(
  () => state.settings,
  () => {
    if (state.settingsLoaded) saveSettings();
  },
  { deep: true },
);
watch(
  () => state.settings.camOrder,
  () => (state.webcams = sortCams(camList)),
);
watch(
  () => state.settings.lang,
  (l) => {
    if (l) setLang(l);
  },
  { immediate: true },
);
// fresh install: default favorites from the macros this printer has
watch(
  () => state.settingsLoaded && Object.keys(state.commands || {}).length > 0,
  (ok) => ok && resolveDefaultFavorites(state.commands),
  { immediate: true },
);
// light / dark: 'auto' follows the operating system
const mqDark = window.matchMedia?.('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = state.settings.theme || 'dark';
  const mode = pref === 'auto' ? (mqDark?.matches === false ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = mode;
  try {
    localStorage.setItem(APP + '-theme', mode);
  } catch {}
}
watch(() => state.settings.theme, applyTheme, { immediate: true });
// the theme colour follows the theme (light / dark) and Background: Darker
watch(
  [
    () => state.settings.baseColor,
    () => state.settings.theme,
    () => !!state.settings.bgDark,
    () => state.themeTick,
    () => state.settings.accentReach,
  ],
  () => {
    applyBase(
      state.settings.baseColor,
      document.documentElement.dataset.theme,
      !!state.settings.bgDark,
      state.settings.accentReach,
    );
    syncThemeColor();
  },
  { immediate: true },
);
// Phone and tablet browsers paint their address bar in <meta name="theme-color">; without it the bar stays
// white or grey above the page. It follows the page background, which the theme and Theme colour decide.
function syncThemeColor() {
  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (bg) meta.content = bg;
}
// how far the accent colour reaches beyond buttons (style.css reads the attribute)
watch(
  () => state.settings.accentReach,
  (a) => (document.documentElement.dataset.accent = a || 'subtle'),
  { immediate: true },
);
// Interface size. The dashboard is laid out on a 1920 px wide screen; on a laptop (1440, 1512 ...) or a
// 1440p monitor the whole UI is zoomed so cards keep the same proportions and the same number fits side by side.
// Phones and small tablets (< 1100 px) keep 100 % and use the stacked layout.
export const REF_WIDTH = 1920;
export function uiZoomFor(pref, w = window.innerWidth) {
  if (w <= 1100) return 1;
  if (pref && pref !== 'auto') return Math.min(2, Math.max(0.5, +pref / 100 || 1));
  return Math.min(1.6, Math.max(0.6, w / REF_WIDTH));
}
function applyScale() {
  const pref = state.uiScale ?? 100;
  const z = +uiZoomFor(pref).toFixed(3);
  const el = document.documentElement;
  if (z === 1) el.style.removeProperty('zoom');
  else el.style.zoom = z;
  el.style.setProperty('--zoom', z);
  window.__uiZoom = z;
  state.uiZoom = z;
  // width breakpoints above the phone layout follow the zoomed width, not the raw window width
  const ew = window.innerWidth / z;
  for (const bp of [1200, 1300, 1500, 1750, 1900]) el.classList.toggle('ew-lt-' + bp, ew <= bp);
  try {
    localStorage.setItem(APP + '-uiscale', String(pref));
  } catch {}
}
watch(() => state.uiScale, applyScale, { immediate: true });
watch(
  () => state.stripScale,
  (v) => {
    try {
      localStorage.setItem(APP + '-stripscale', String(v));
    } catch {}
  },
);
let rsz;
window.addEventListener('resize', () => {
  clearTimeout(rsz);
  rsz = setTimeout(applyScale, 120);
});
document.documentElement.dataset.look = 'panel';
watch(
  () => !!state.settings.bgDark,
  (on) => {
    document.documentElement.classList.toggle('bg-dark', on);
    try {
      localStorage.setItem(APP + '-bgdark', on ? '1' : '');
    } catch {}
  },
  { immediate: true },
);
watch(
  () => state.settings.compactCards !== false,
  (c) => document.documentElement.classList.toggle('compact', c),
  { immediate: true },
);
mqDark?.addEventListener?.('change', () => {
  applyTheme();
  state.themeTick++;
});
watch(
  () => state.settings.accent,
  (a) => {
    const root = document.documentElement.style;
    root.setProperty('--ac-raw', a || '#ff6b1a');
    root.setProperty('--ac-light-mix', lightAccentMix(a || '#ff6b1a') + '%');
  },
  { immediate: true },
);
// The light theme darkens the accent towards black. A bright pick (amber, cyan, green) needs more of that than
// the usual 80% mix, or white button labels and accent text on white cards fall under the 4.5:1 that text needs.
// White on the accent and the accent on white are the same pair, so one mix covers both.
function lightAccentMix(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 80;
  const ch = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  for (let p = 80; p > 30; p -= 2) {
    const [r, g, b] = ch.map((c) => lin((c * p) / 100));
    if (1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 4.6) return p;
  }
  return 30;
}

// ---------- init ----------
function mergeStatus(diff) {
  for (const [k, v] of Object.entries(diff || {})) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (!Object.hasOwn(state.status, k)) state.status[k] = {};
    Object.assign(state.status[k], v);
  }
}

let klippyTimer = null;
async function checkKlippy() {
  clearTimeout(klippyTimer);
  try {
    const info = await api.call('server.info');
    state.versions.moonraker = info.moonraker_version || '';
    state.components = info.components || [];
    if (info.klippy_state === 'ready') {
      state.klippy = 'ready';
      state.klippyKnown = true;
      return initKlippy();
    }
    // the message first, then the state: whatever watches the state (the Problem Solver's issues) must never pair
    // a new error state with the previous message
    let msg = info.klippy_state;
    try {
      msg = (await api.call('printer.info')).state_message;
    } catch {}
    state.klippyMessage = msg;
    state.klippy = info.klippy_state;
    state.klippyKnown = true;
    state.booted = true;
    if (info.klippy_state === 'shutdown' || info.klippy_state === 'error') {
      // still try subscribing so webhooks/state gets through
    }
  } catch {}
  klippyTimer = setTimeout(checkKlippy, 2000);
}

let initP = null;
function initKlippy() {
  return (
    initP ||
    (initP = initKlippyOnce().finally(() => {
      initP = null;
    }))
  );
}
let initOk = false; // the last init got through (booted alone stays true after the first one)
async function initKlippyOnce() {
  initOk = false;
  try {
    const { objects } = await api.call('printer.objects.list');
    state.objects = objects;
    lsSet(APP + '-objects', objects);
    const sub = {};
    for (const o of objects) sub[o] = null;
    // the full printer.cfg (config + settings) is the heaviest part and only changes on restart:
    // subscribe to the small live fields, fetch the big ones once right after
    if (sub.configfile !== undefined) sub.configfile = ['save_config_pending', 'save_config_pending_items', 'warnings'];
    const r = await api.call('printer.objects.subscribe', { objects: sub });
    setKlippyClock(r.eventtime);
    state.status = {};
    mergeStatus(r.status);
    if (r.status.heaters) lsSet(APP + '-heaters', r.status.heaters);
    state.klippy = r.status.webhooks?.state || 'ready';
    state.klippyMessage = r.status.webhooks?.state_message || '';
    api
      .call('printer.info')
      .then((p) => {
        state.versions.klipper = p.software_version;
        state.versions.host = p.hostname;
        if (!state.printerName) state.printerName = p.hostname;
      })
      .catch(() => {});
    state.booted = true;
    if (objects.includes('configfile')) {
      api
        .call('printer.objects.query', { objects: { configfile: ['config', 'settings'] } })
        .then((q) => mergeStatus(q.status))
        .catch(() => {});
    }
    loadTempHistory();
    setTimeout(tidyBackups, 3000);
    loadGcodeStore();
    loadCommands();
    loadCurrentMeta();
    initOk = true;
  } catch (e) {
    toast(t('Klipper init failed: {err}', { err: e.message }), 'error');
    // a timeout on a slow host at boot: try again instead of staying empty until the next Klipper event
    setTimeout(() => {
      if (!initOk && state.connected && state.klippy === 'ready') initKlippy();
    }, 3000);
  }
}

let histLoading = false;
async function loadTempHistory() {
  if (histLoading) return; // a resync already on its way
  histLoading = true;
  try {
    const r = await api.call('server.temperature_store', { include_monitors: false });
    for (const [name, d] of Object.entries(r)) {
      const t = (d.temperatures || []).slice(-HIST_MAX);
      // n counts every sample ever added, so the graph can thin out points at fixed positions; it carries on from
      // the old count so the thinning does not jump when the buffers are read anew
      hist[name] = { t, target: (d.targets || []).slice(-HIST_MAX), n: Math.max(t.length, hist[name]?.n || 0) };
    }
    backfillLong(r);
    state.histTick++;
  } catch {
    /* the graph keeps what it has */
  } finally {
    histLoading = false;
  }
}
async function loadGcodeStore() {
  try {
    const r = await api.call('server.gcode_store', { count: 1000 });
    const cleared = Number(lsGet(APP + '-console-cleared')) || 0;
    state.console = [];
    for (const g of r.gcode_store) if (!(g.time <= cleared)) pushConsole(g.message, g.type, g.time);
  } catch {}
}
async function loadCommands() {
  try {
    const r = await api.call('printer.gcode.help');
    state.commands = r || {};
  } catch {}
}
export async function loadCurrentMeta() {
  const fn = S('print_stats').filename;
  if (!fn) {
    state.currentMeta = null;
    return;
  }
  try {
    state.currentMeta = await api.call('server.files.metadata', { filename: fn });
  } catch {
    state.currentMeta = null;
  }
}

export async function loadSpool() {
  if (!state.spoolman.server) return;
  try {
    const r = await api.call('server.spoolman.get_spool_id');
    const id = r.spool_id;
    if (!id) {
      state.spoolman.spool = null;
      return;
    }
    const p = await api.call('server.spoolman.proxy', {
      request_method: 'GET',
      path: `/v1/spool/${id}`,
      use_v2_response: true,
    });
    state.spoolman.spool = p.response || null;
  } catch {
    state.spoolman.spool = null;
  }
}

// ---------- Moonraker power devices (smart plugs, relays) ----------
export async function loadPower() {
  try {
    state.power = (await api.call('machine.device_power.devices')).devices || [];
  } catch {
    state.power = [];
  }
}
export async function setPower(device, action) {
  const r = await api.call('machine.device_power.post_device', { device, action });
  const d = state.power.find((x) => x.device === device);
  if (d && r?.[device]) d.status = r[device];
  return r;
}

async function onOpen() {
  state.klippyKnown = false;
  state.connected = true;
  state.login = null;
  state.conn = { attempts: 0, since: 0, probe: '' };
  // everything independent goes out at once
  api
    .call('server.connection.identify', { client_name: APP_NAME, version: VERSION, type: 'web', url: REPO_URL })
    .catch(() => {});
  const pSettings = loadSettings();
  api
    .call('server.database.get_item', { namespace: 'mainsail', key: 'general' })
    .then((m) => {
      state.printerName = m.value?.printername || state.printerName;
    })
    .catch(() => {});
  api
    .call('server.webcams.list')
    .then((r) => {
      setCams(r.webcams || []);
    })
    .catch(() => {});
  loadPower();
  api
    .call('server.config')
    .then((c) => {
      state.spoolman.server = c.config?.spoolman?.server || '';
      state.spoolman.checked = true;
      if (state.spoolman.server) loadSpool();
    })
    .catch(() => {});
  checkKlippy();
  await pSettings;
  setTimeout(checkHealth, 4000);
}

// ---------- live activity (what is being loaded right now) ----------
const TASK_LABELS = {
  'server.info': 'Checking Moonraker',
  'printer.info': 'Reading Klipper info',
  'printer.objects.list': 'Reading printer objects',
  'printer.objects.subscribe': 'Subscribing to printer status',
  'printer.objects.query': 'Reading printer config',
  'server.temperature_store': 'Loading temperature history',
  'server.gcode_store': 'Loading console history',
  'printer.gcode.help': 'Loading command list',
  'server.database.get_item': 'Loading settings',
  'server.webcams.list': 'Loading webcams',
  'server.config': 'Reading Moonraker config',
  'server.files.get_directory': 'Reading files',
  'server.files.list': 'Listing files',
  'server.files.metadata': 'Reading file info',
  'server.history.list': 'Loading print history',
  'server.history.totals': 'Loading print statistics',
  'machine.system_info': 'Reading system info',
  'machine.proc_stats': 'Reading system load',
  'machine.update.status': 'Checking updates',
  'machine.update.refresh': 'Refreshing update info',
  'server.files.roots': 'Listing file roots',
  'server.spoolman.proxy': 'Loading Spoolman spool',
  'server.spoolman.get_spool_id': 'Loading active spool',
  'printer.gcode.script': null,
  'server.database.post_item': null,
  'server.connection.identify': 'Connecting',
  'printer.query_endstops.status': 'Querying endstops',
};
let taskId = 0;
api.onTask = (method) => {
  const label =
    method in TASK_LABELS
      ? TASK_LABELS[method] && t(TASK_LABELS[method])
      : method.startsWith('GET ')
        ? t('Downloading {name}', { name: method.slice(4) })
        : method;
  if (!label) return null;
  const task = { id: ++taskId, label, t: Date.now() };
  state.tasks.push(task);
  return () => {
    state.tasks = state.tasks.filter((x) => x.id !== task.id);
  };
};
export const activeTasks = computed(() => {
  const seen = new Set();
  return state.tasks.filter((t) => !seen.has(t.label) && seen.add(t.label));
});

export function start() {
  // `?host=` points the dev server (npm run dev) at a printer. It is a dev-only feature: in a production build
  // every request, the login form and the tokens must stay on the origin the page was served from, otherwise
  // a link like /?host=evil could make the UI hand the Moonraker token or password to another server.
  let host = '';
  if (import.meta.env.DEV) {
    const qp = new URLSearchParams(location.search).get('host');
    if (qp !== null) {
      try {
        qp && /^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(qp)
          ? localStorage.setItem(APP + '-host', qp)
          : localStorage.removeItem(APP + '-host');
      } catch {}
    }
    try {
      host = localStorage.getItem(APP + '-host') || '';
    } catch {}
  } else {
    try {
      localStorage.removeItem(APP + '-host');
    } catch {}
  }
  // a printer picked from the printer list (printers.js). Only set from the UI, never from the URL.
  if (!host) host = currentHost();

  api.on('open', onOpen);
  api.on('auth-required', (info) => {
    state.login = {
      needed: true,
      sources: info.available_sources || ['moonraker'],
      source: info.default_source || 'moonraker',
      forced: !!info.login_required, // force_logins with at least one user
      trusted: info.trusted, // false: this browser's address is not in trusted_clients
    };
  });
  api.on('close', async () => {
    if (state.connected || !state.conn.since) state.conn.since = Date.now();
    state.connected = false;
    state.klippy = 'disconnected';
    state.conn.attempts++;
    // find out why: is moonraker reachable over http?
    try {
      const r = await api.fetch('/server/info', { signal: AbortSignal.timeout?.(6000) });
      if (r.status === 502 || r.status === 504)
        state.conn.probe = t(
          'Moonraker is not responding (nginx {status}). It may be restarting or crashed; check moonraker.log.',
          { status: r.status },
        );
      else if (r.status === 401 || r.status === 403) state.conn.probe = t('Moonraker asks for a login.');
      else if (r.ok)
        state.conn.probe = t(
          'Moonraker answers over HTTP but the websocket closes. Usually a restart in progress; if it stays like this, reload the page.',
        );
      else state.conn.probe = t('Moonraker returned HTTP {status}', { status: r.status });
    } catch {
      state.conn.probe = t('The printer host is not reachable from this browser (network / Pi down).');
    }
  });
  api.on('notify_status_update', ([diff, et]) => {
    setKlippyClock(et);
    const fnBefore = state.status.print_stats?.filename;
    mergeStatus(diff);
    if (diff.print_stats?.filename !== undefined && diff.print_stats.filename !== fnBefore) loadCurrentMeta();
    if (diff.webhooks) {
      state.klippy = diff.webhooks.state || state.klippy;
      if (diff.webhooks.state_message) state.klippyMessage = diff.webhooks.state_message;
    }
  });
  api.on('notify_gcode_response', ([line]) => pushConsole(line, 'response'));
  api.on('notify_klippy_ready', () => {
    unnotify('klippy:');
    checkKlippy();
  });
  api.on('notify_filelist_changed', ([p]) => {
    if (p?.item?.root === 'config' && BK_RE.test(p.item.path || '') && p.action === 'create_file')
      setTimeout(tidyBackups, 1500);
  });
  setInterval(() => {
    if (state.connected) checkHealth();
  }, 120000);
  api.on('notify_klippy_shutdown', () => {
    checkKlippy(); // sets the state together with its message
    setTimeout(
      () =>
        notify(
          'klippy:shutdown',
          t('Klipper shutdown: {msg}', { msg: (state.klippyMessage || '').split('\n')[0] }),
          'error',
        ),
      1500,
    );
  });
  api.on('notify_klippy_disconnected', () => {
    state.klippy = 'disconnected';
    state.klippyKnown = true;
    state.objects = [];
    checkKlippy();
  });
  api.on('notify_active_spool_set', () => loadSpool());
  // Moonraker reports the filament used to Spoolman as the print goes, but the spool shown was only read at
  // connect and on a spool change: read it again every 30 s while printing, and once when the print stops
  setInterval(() => {
    if (state.connected && state.spoolman.spool && S('print_stats').state === 'printing') loadSpool();
  }, 30000);
  watch(
    () => S('print_stats').state,
    (now, was) => {
      if (was === 'printing' && now !== 'printing') setTimeout(loadSpool, 3000);
    },
  );
  api.on('notify_power_changed', ([d]) => {
    const x = state.power.find((p) => p.device === d?.device);
    if (x) Object.assign(x, d);
    else if (d?.device) state.power.push(d);
  });
  api.on('notify_webcams_changed', ([p]) => {
    if (p?.webcams) setCams(p.webcams);
  });
  api.on('notify_update_response', ([r]) => {
    if (!state.update) state.update = { app: r.application, lines: [], complete: false };
    if (r.application) state.update.app = r.application;
    state.update.lines.push(r.message);
    if (r.complete) {
      state.update.complete = true;
      setTimeout(() => api.call('machine.update.status', {}).then(applyUpd, () => {}), 1500);
    }
  });
  api.on('notify_update_refreshed', ([u]) => applyUpd(u));
  api.connect(host);
  startLightspeedDiscovery(host);
  findWobblescope(host);
  watchHhConsole(() => state.updStatus, host);

  // sample temperatures every second (same as moonraker's store); the long history (a day, 15 s steps, kept in
  // this browser) takes one of them every 15 s
  loadLong(perPrinterKey('voyager-ui-temphist'));
  startTempEvents(perPrinterKey('voyager-ui-tempevents'), {
    printState: () => state.status.print_stats?.state,
    klippy: () => state.klippy,
    klippyMessage: () => state.klippyMessage,
  });
  window.addEventListener('pagehide', () => saveLong(true));
  // The 1-second buffers count on one sample a second: the graph places them by their index. A browser slows the
  // timer down in a background tab or while the computer sleeps (to once a minute), which left old readings where
  // the last minutes should be, drawn as jumps and zigzags. After such a gap, and when the tab shows again, the
  // buffers are read anew from Moonraker's own store, which kept a sample every second meanwhile.
  let lastTick = Date.now();
  // back from sleep or a hidden tab: catch up on what was missed (temperature history, the spool's weight)
  const resync = () => {
    if (!state.connected || state.klippy !== 'ready') return;
    loadTempHistory();
    loadSpool();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resync();
  });
  setInterval(() => {
    const now = Date.now(),
      gap = now - lastTick;
    lastTick = now;
    if (!state.connected || state.klippy !== 'ready') return;
    if (gap > 3000) {
      resync();
      return;
    }
    const names = tempSensors.value;
    const readings = {};
    for (const n of names) if (state.status[n]) readings[n] = state.status[n];
    sampleLong(readings);
    for (const n of names) {
      const s = state.status[n];
      if (!s || s.temperature == null) continue;
      const h = (hist[n] ||= { t: [], target: [], n: 0 });
      h.t.push(s.temperature);
      h.n = (h.n || 0) + 1;
      h.target.push(s.target ?? 0);
      if (h.t.length > HIST_MAX) {
        h.t.shift();
        h.target.shift();
      }
    }
    state.histTick++;
  }, 1000);
}
