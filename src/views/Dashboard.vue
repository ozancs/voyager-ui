<script setup>
import ColorField from '../components/ColorField.vue';
import { hasLedEffects } from '../ledEffects';
// Dashboard: the status tiles (DeviceStrip) and a grid of cards the user arranges (grid-layout-plus).
// MODULES lists every card type with its size limits. `scale`: made smaller than its content, the card shrinks all of
// it to fit (fit.js) instead of scrolling, so it can go down to a small minimum size. Customize mode: drag, resize (also from the bottom-left
// corner), hide, colour and add cards, a separate layout while printing, undo and saved backups. On narrow
// screens the cards stack in one column with their own order and their own hidden cards (mobileOrder,
// mobileHidden); on a computer that phone layout is edited beside a phone preview (Customize > Phone).
import { ref, computed, onMounted, onBeforeUnmount, watch, watchEffect, provide } from 'vue';
import { GridLayout, GridItem } from 'grid-layout-plus';
import Icon from '../components/Icon.vue';
import Modal from '../components/Modal.vue';
import Toggle from '../components/Toggle.vue';
import CmdInput from '../components/CmdInput.vue';
import DeviceStrip from '../components/DeviceStrip.vue';
import TempsCard from '../components/TempsCard.vue';
import TempChartCard from '../components/TempChartCard.vue';
import SpeedFlowChart from '../components/SpeedFlowChart.vue';
import WebcamCard from '../components/WebcamCard.vue';
import ConsoleCard from '../components/ConsoleCard.vue';
import ToolheadCard from '../components/ToolheadCard.vue';
import ToolheadStyle from '../components/ToolheadStyle.vue';
import ExtruderCard from '../components/ExtruderCard.vue';
import ExtruderCardCustom from '../components/ExtruderCardCustom.vue';
import LimitsCard from '../components/LimitsCard.vue';
import PrintCard from '../components/PrintCard.vue';
import { PRINT_STATS, PRINT_DEFAULT, printOrder } from '../printCardParts';
import MmuCard from '../components/MmuCard.vue';
import IdexCard from '../components/IdexCard.vue';
import { IDEX_PARTS, idexParts, idexShows, placeIdexCard } from '../idex';
import PowerCard from '../components/PowerCard.vue';
import HardwareCard from '../components/HardwareCard.vue';
import ObjectsCard from '../components/ObjectsCard.vue';
import MiniMeshCard from '../components/MiniMeshCard.vue';
import SystemLoads from '../components/SystemLoads.vue';
import CustomCard from '../components/CustomCard.vue';
import CellScope from '../components/CellScope.vue';
import QueueCard from '../components/QueueCard.vue';
import MacrosCard from '../components/MacrosCard.vue';
import ThumbCard from '../components/ThumbCard.vue';
import LedEffectsCard from '../components/LedEffectsCard.vue';
import LightspeedCard from '../components/LightspeedCard.vue';
import FilaloadCard from '../components/FilaloadCard.vue';
import { hasFilaload } from '../filaload';
import { hasLightspeed } from '../lightspeed';
import DevicesCard from '../components/DevicesCard.vue';
import DevicesCardCustom from '../components/DevicesCardCustom.vue';
import { devOrder } from '../devOrder';
import RecentFilesCard from '../components/RecentFilesCard.vue';
import TimelapseCard from '../components/TimelapseCard.vue';
import MorePrintControlsCard from '../components/MorePrintControlsCard.vue';
import PrintControlsCard from '../components/PrintControlsCard.vue';
import { tl } from '../timelapse';
import RecentJobsCard from '../components/RecentJobsCard.vue';
import SpoolCard from '../components/SpoolCard.vue';
import RetractionCard from '../components/RetractionCard.vue';
import HealthCard from '../components/HealthCard.vue';
import PhoenixCard from '../components/PhoenixCard.vue';
import PhaseCorrectionCard from '../components/PhaseCorrectionCard.vue';
import { hasPhaseCorrection } from '../phaseCorrection';
import UpdatesCard from '../components/UpdatesCard.vue';
import { hasPhoenix } from '../phoenix';
import { t } from '../i18n';
import { useEdgeAutoScroll } from '../autoscroll';
import interact from 'interactjs';
import { nextTick } from 'vue';
import {
  state,
  S,
  isPrinting,
  DEFAULT_LAYOUT,
  LEGACY_DEFAULT_IDS,
  DEFAULT_MOBILE_ORDER,
  DEFAULT_SETTINGS,
  layoutSnapshot,
  pushLayoutBackup,
  restoreLayout,
  fmtDay,
  fmtClock,
  deviceLayout,
  isPhone,
  devices,
  prettyName,
} from '../store';
import IconPicker from '../components/IconPicker.vue';
import LiveZCard from '../components/LiveZCard.vue';
import FavoritesCard from '../components/FavoritesCard.vue';
import { pushDown, mergeOrder } from '../calc';
import { dashboardSize } from '../dashboardSize';
import { orderMacros, macroDesc } from '../macros';
import SortList from '../components/SortList.vue';
import { tabsActive } from '../tabsActive';
import ButtonParams from '../components/ButtonParams.vue';
import ControlEditor from '../components/ControlEditor.vue';
import PhoneDesigner from '../components/PhoneDesigner.vue';

// More print controls shows Live Z or the extruder by the print state (its option: on for a new setup, store.js)
const printplusByState = () => state.settings.cardOpts?.printplus?.byState === true;
const MODULES = {
  console: { c: ConsoleCard, n: 'Console', min: [4, 4], def: [12, 7], fixed: true }, // fixed: keeps its height in one column
  temps: { c: TempsCard, n: 'Temperatures', min: [2, 3], def: [6, 8], scale: true },
  tempchart: { c: TempChartCard, n: 'Temperature Graph', min: [2, 3], def: [12, 6] },
  speedchart: { c: SpeedFlowChart, n: 'Speed & flow graph', min: [3, 3], def: [6, 5] },
  webcam: { c: WebcamCard, n: 'Camera', min: [2, 3], def: [6, 8] },
  toolhead: {
    c: ToolheadCard,
    n: 'Toolhead',
    min: [2, 2],
    def: [12, 5],
    scale: true,
    // the compact style is a small set of buttons: larger than this it would only add empty space, and smaller its
    // buttons overlap (its narrowest in pixels and its fewest rows; short and wide, its steps move to the right)
    maxPx: () => (state.settings.toolheadStyle === 'compact' ? [430, 6] : null),
    minPx: () => (state.settings.toolheadStyle === 'compact' ? [360, 4] : null),
  },
  favorites: { c: FavoritesCard, n: 'Favorites', min: [2, 2], def: [6, 3] },
  livez: { c: LiveZCard, n: 'Live Z (position and Z offset)', min: [2, 2], def: [3, 4], scale: true },
  extruder: { c: ExtruderCard, n: 'Extruder', min: [2, 3], def: [6, 10], scale: true },
  extruderx: {
    c: ExtruderCardCustom,
    n: 'Extruder Customizable',
    min: [2, 3],
    def: [6, 10],
    scale: true,
    opts: true,
  },
  limits: { c: LimitsCard, n: 'Machine Limits', min: [2, 3], def: [6, 7], scale: true },
  printctl: {
    c: PrintControlsCard,
    n: 'Print controls (speed, flow)',
    min: [2, 2],
    def: [4, 4],
    scale: true,
    opts: true,
  },
  printplus: {
    c: MorePrintControlsCard,
    n: 'More print controls (speed, flow, Live Z, extrude)',
    // by the print state its narrow layout fits from about 230 px (how many columns that is depends on the screen)
    // in five rows; without it the card keeps the size it always had
    min: () => (printplusByState() ? [1, 5] : [3, 4]),
    minPx: () => (printplusByState() ? [230, 5] : null),
    def: [4, 6],
    scale: true,
    opts: true,
  },
  // its parts (thumbnail, state and progress, which numbers in which order, filling the card) in its options
  print: { c: PrintCard, n: 'Print Status', min: [5, 3], def: [12, 3], opts: true },
  thumb: { c: ThumbCard, n: 'Thumbnail', min: [2, 3], def: [4, 6] },
  ledfx: {
    c: LedEffectsCard,
    n: 'LED effects',
    min: [2, 3],
    def: [6, 5],
    plugin: true,
    need: () => hasLedEffects(state.objects, S('configfile').config || S('configfile').settings, state.commands),
    away: () => objectsKnown() && !state.objects.some((o) => o.startsWith('led_effect ')),
  },
  lightspeed: {
    c: LightspeedCard,
    n: 'Lightspeed (LED effects plugin)',
    min: [2, 3],
    def: [4, 6],
    plugin: true,
    need: () => hasLightspeed.value,
    away: () => objectsKnown() && !hasLightspeed.value,
  },
  filaload: {
    c: FilaloadCard,
    n: 'Filaload (filament path)',
    min: [4, 6],
    def: [9, 9],
    plugin: true,
    need: () => hasFilaload.value,
    away: () => objectsKnown() && !hasFilaload.value,
  },
  objects: { c: ObjectsCard, n: 'Objects Map', min: [2, 4], def: [4, 7] },
  mesh: { c: MiniMeshCard, n: 'Bed Mesh', min: [2, 4], def: [3, 6] },
  system: { c: SystemLoads, n: 'System Loads', min: [2, 2], def: [6, 3], scale: true },
  queue: { c: QueueCard, n: 'Job Queue', min: [2, 3], def: [4, 6] },
  macros: { c: MacrosCard, n: 'Macros', min: [2, 3], def: [6, 4], opts: true },
  devices: { c: DevicesCard, n: 'Devices (fans, pins, LEDs)', min: [2, 3], def: [6, 7], scale: true },
  devicesx: {
    c: DevicesCardCustom,
    n: 'Devices Customizable',
    min: [2, 3],
    def: [6, 7],
    scale: true,
    opts: true,
  },
  files: { c: RecentFilesCard, n: 'Recent files', min: [2, 3], def: [6, 7] },
  jobs: { c: RecentJobsCard, n: 'Recent prints', min: [2, 3], def: [6, 7] },
  spool: {
    c: SpoolCard,
    n: 'Spoolman',
    min: [2, 2],
    def: [4, 4],
    scale: true,
    plugin: true,
    need: () => !!state.spoolman.server,
    away: () => state.spoolman.checked && !state.spoolman.server,
  },
  retraction: {
    c: RetractionCard,
    n: 'Firmware retraction',
    min: [2, 2],
    scale: true,
    def: [6, 4],
    need: () => state.objects.includes('firmware_retraction'),
    away: () => objectsKnown() && !state.objects.includes('firmware_retraction'),
  },
  hardware: { c: HardwareCard, n: 'Connected hardware (serial, USB, CAN, cameras)', min: [2, 3], def: [6, 6] },
  health: { c: HealthCard, n: 'Health', min: [2, 2], def: [4, 4], scale: true },
  power: {
    c: PowerCard,
    n: 'Power devices',
    min: [2, 2],
    def: [4, 4],
    scale: true,
    need: () => state.power.length > 0,
  },
  mmu: {
    c: MmuCard,
    n: 'MMU (Happy Hare, Box Turtle)',
    min: [2, 5],
    minPx: 340, // narrower than that the card has no room left; how many columns that is depends on the screen
    def: [12, 7],
    plugin: true,
    need: () => hasMmu.value,
    away: () => objectsKnown() && !hasMmu.value,
  },
  idex: {
    c: IdexCard,
    n: 'IDEX filament',
    min: [3, 6],
    minPx: 340,
    def: [6, 9],
    scale: true,
    opts: true,
    need: () => hasIdex.value,
    away: () => objectsKnown() && !hasIdex.value,
  },
  timelapse: {
    c: TimelapseCard,
    n: 'Timelapse',
    min: [2, 3],
    def: [4, 4],
    scale: true,
    plugin: true,
    need: () => tl.has,
    away: () => state.components.length > 0 && !state.components.includes('timelapse'),
  },
  phoenix: {
    c: PhoenixCard,
    n: 'Phoenix (print recovery)',
    min: [1, 3],
    def: [2, 4],
    scale: true,
    plugin: true,
    need: () => hasPhoenix.value,
    away: () => objectsKnown() && !hasPhoenix.value,
  },
  phasecorr: {
    c: PhaseCorrectionCard,
    n: 'Phase correction',
    min: [1, 3],
    def: [3, 4],
    scale: true,
    plugin: true,
    need: () => hasPhaseCorrection.value,
    away: () => objectsKnown() && !hasPhaseCorrection.value,
  },
  updates: {
    c: UpdatesCard,
    n: 'Updates',
    min: [1, 3],
    def: [2, 4],
    scale: true,
    away: () => state.components.length > 0 && !state.components.includes('update_manager'),
  },
};
const isCustom = (i) => i.startsWith('c_');
// Add card shows each module with an icon, so the list can be scanned without reading every name
const MODULE_ICON = {
  console: 'term',
  temps: 'thermo',
  tempchart: 'wave',
  speedchart: 'pulse',
  webcam: 'cam',
  toolhead: 'nozzle',
  favorites: 'star',
  livez: 'axis',
  extruder: 'drop',
  limits: 'shield',
  printctl: 'sliders',
  printplus: 'sliders',
  print: 'printer3d',
  thumb: 'image',
  ledfx: 'bulb',
  lightspeed: 'brand:lightspeed',
  filaload: 'brand:filaload',
  objects: 'cube',
  mesh: 'mesh',
  system: 'cpu',
  queue: 'queue',
  macros: 'code',
  devices: 'fan',
  files: 'file',
  jobs: 'clock',
  spool: 'spool',
  retraction: 'rewind',
  hardware: 'chip',
  health: 'heart',
  power: 'power',
  mmu: 'layers',
  idex: 'spool',
  timelapse: 'video',
  phoenix: 'restart',
  phasecorr: 'l:activity',
  updates: 'download',
};
// A card for a plugin (or a Klipper section) the printer does not have now stays in the saved layout but is not
// shown, so removing a plugin takes its card away and putting it back brings the card back where it was. "Not
// there" is only decided once the printer has said what it has: Klipper's object list is empty while it is
// disconnected or restarting, Spoolman's address comes with Moonraker's config, Timelapse with its component list.
const objectsKnown = () => state.klippy === 'ready' && state.objects.length > 0;
const away = (i) => !!MODULES[i]?.away?.();
// a multi material unit shows up on the dashboard by itself the first time it is found
const hasMmu = computed(() => state.objects.includes('mmu') || state.objects.includes('AFC'));
// two X carriages; with the filament plugin of the user's IDEX image (T0 and T1 as AFC lanes) its card takes the place
// of the MMU card, which would show the same two spools
const hasIdex = computed(() => state.objects.includes('dual_carriage'));
const idexLanes = computed(() => hasIdex.value && state.objects.includes('idex_filaments'));
// Default hue per module follows meaning, the same as the top tiles: orange = heat, purple = filament,
// blue = air and devices, slate = motion, green = health. Everything else stays neutral.
const TINTS = ['heat', 'cool', 'light', 'sense', 'spool', 'rose', 'teal', 'sand', 'slate', 'lime'];
// cards start without a colour; a colour is something the user adds in Customize
const DEFAULT_TINT = {};
const tintKey = (i) => state.settings.cardColors?.[i] ?? (isCustom(i) ? 'none' : DEFAULT_TINT[i] || 'none');
const tintVar = (i) => {
  const k = tintKey(i);
  return k === 'none' ? null : k.startsWith('#') ? k : `var(--tn-${k})`;
};
function setTint(i, v) {
  state.settings.cardColors = { ...(state.settings.cardColors || {}), [i]: v };
}
function resetTint(i) {
  const c = { ...(state.settings.cardColors || {}) };
  delete c[i];
  state.settings.cardColors = c;
}
// customize: scroll the page when a card is dragged to the top or bottom edge
// interact.js (used by the grid) has its own auto-scroll: it scrolls and keeps the card under the pointer
// our own edge scrolling: scroll the page, then ask interact.js to re-run the move with the
// same pointer position so grid-layout recomputes the card position against the scrolled grid
let dragI = null,
  jit = 0;
function nudge() {
  const c = dragI?.coords?.cur;
  if (!c?.client) return;
  // same position with a sub-pixel wiggle so interact.js does not drop it as a duplicate move
  jit = jit ? 0 : 0.01;
  const id = dragI.pointers?.[0]?.id ?? 1;
  const fake = {
    type: 'pointermove',
    pointerId: id,
    pointerType: 'mouse',
    isPrimary: true,
    buttons: 1,
    clientX: c.client.x + jit,
    clientY: c.client.y,
    pageX: c.page.x + jit,
    pageY: c.page.y,
    screenX: c.client.x,
    screenY: c.client.y,
    target: dragI.element,
    currentTarget: document,
    timeStamp: performance.now(),
    preventDefault() {},
    stopPropagation() {},
  };
  try {
    dragI.pointerMove(fake, fake, dragI.element);
  } catch {}
}
const hooked = new WeakSet();
function hookAutoScroll() {
  nextTick(() =>
    document.querySelectorAll('.grid .vgl-item').forEach((el) => {
      if (hooked.has(el)) return;
      hooked.add(el);
      try {
        interact(el)
          .on('dragstart resizestart', (e) => (dragI = e._interaction || e.interaction))
          .on('dragend resizeend', () => (dragI = null));
      } catch {}
    }),
  );
}
const edge = useEdgeAutoScroll(
  () => document.querySelector('main.main'),
  () => state.editDash,
  {
    onScroll: nudge,
    getBox: () =>
      document.querySelector('.grid .vgl-item--dragging, .grid .vgl-item--resizing')?.getBoundingClientRect(),
  },
);
onMounted(edge.start);
onBeforeUnmount(edge.stop);
const colorFor = ref(null);
const closeColor = () => (colorFor.value = null);
onMounted(() => document.addEventListener('click', closeColor));
onBeforeUnmount(() => document.removeEventListener('click', closeColor));
const minOf = (i) =>
  folded(i)
    ? [2, collapsedH()]
    : isCustom(i)
      ? { btn: [1, 2], cam: [3, 4], tabs: [3, 4], ctl: [3, 3] }[state.settings.customCards?.[i]?.type] || [2, 3]
      : minPxOf(i) && gridPx.value
        ? [Math.max(minBase(i)[0], colsFor(minPxOf(i)[0])), Math.max(minBase(i)[1], minPxOf(i)[1])]
        : minBase(i);
// a module's min, [columns, rows] (a function when it depends on an option)
function minBase(i) {
  const m = MODULES[i]?.min;
  return (typeof m === 'function' ? m() : m) || [2, 2];
}
// a module's minPx: its narrowest in pixels, or [pixels, rows] (a function when it depends on a setting), or none
function minPxOf(i) {
  const m = MODULES[i]?.minPx;
  const v = typeof m === 'function' ? m() : m;
  return v ? (Array.isArray(v) ? v : [v, 0]) : null;
}
// the largest a card may be, [columns, rows] (a module's maxPx: its widest in pixels and its most rows), or none
const maxOf = (i) => {
  const m = !isCustom(i) && MODULES[i]?.maxPx?.();
  return m && gridPx.value ? [Math.max(minOf(i)[0], colsFor(m[0])), Math.max(minOf(i)[1], m[1])] : [12, Infinity];
};
// the grid's width in CSS pixels, and how many of its 12 columns a card needs to be at least px wide
const gridPx = ref(0);
const colsFor = (px) => {
  const g = gap.value[0];
  const col = (gridPx.value - g * 13) / 12;
  return Math.min(12, Math.ceil((px + g) / (col + g)));
};
// ---- collapsed cards: only the header shows, the card takes one or two rows and the cards below move up.
// The full height is kept so expanding puts it back; the saved layout always holds the full height.
// one grid row with compact cards (their title bar fits in 40 px), two with the taller title bar
const collapsedH = () => (state.settings.compactCards !== false ? 1 : 2);
const fullH = {};
const isCollapsed = (i) => !!state.settings.collapsed?.[i];
// in Customize every card shows at its full size, so it can be resized; the fold comes back on Done / Cancel
const folded = (i) => isCollapsed(i) && canCollapse(i) && !state.editDash;
// cards without a header (nothing would be left to see) and single buttons do not collapse
const canCollapse = (i) =>
  !['print', 'favorites', 'system'].includes(i) && state.settings.customCards?.[i]?.type !== 'btn';
function applyCollapsed(l) {
  return l.map((x) => {
    if (!folded(x.i)) return x;
    if (x.h !== collapsedH()) fullH[x.i] = x.h;
    return { ...x, h: collapsedH() };
  });
}
function toggleCollapse(i) {
  const c = { ...(state.settings.collapsed || {}) };
  const it = layout.value.find((x) => x.i === i);
  if (c[i]) {
    delete c[i];
    state.settings.collapsed = c;
    if (it) it.h = Math.max(fullH[i] || it.h, minOf(i)[1]);
  } else {
    c[i] = true;
    state.settings.collapsed = c;
    if (it) {
      fullH[i] = it.h;
      it.h = collapsedH();
    }
  }
  layout.value = [...layout.value];
  // nothing to save: the fold is kept in settings.collapsed and the saved layout keeps the full heights. Saving here
  // wrote the places the grid had packed the other cards into around the folded one, so unfolding left cards
  // overlapping and the grid moved them about (on that layout only).
}
const nameOf = (i) =>
  isCustom(i)
    ? state.settings.customCards?.[i]?.name || 'Custom'
    : state.settings.cardTitles?.[i]?.name || MODULES[i]?.n;
// a card's name as shown (a custom card's is the user's own, a module's is translated)
const tabName = (i) => (isCustom(i) ? nameOf(i) : t(nameOf(i)));

// two layouts: normal and while printing (optional). In Customize both can be edited, and the phone layout too.
const editMode = ref('idle');
const phoneEdit = ref(false);
const mode = computed(() =>
  state.editDash
    ? state.settings.autoLayout
      ? editMode.value
      : 'idle'
    : state.settings.autoLayout && isPrinting.value
      ? 'print'
      : 'idle',
);
// Customize opens on the layout on screen: the printing one while a print runs (with its own layout), so the cards
// do not change under the pointer and what is edited is what was seen
watch(
  () => state.editDash,
  (on) => on && (editMode.value = state.settings.autoLayout && isPrinting.value ? 'print' : 'idle'),
);
// which of the two layouts is being edited, said plainly under the bar (the printing one in the heat colour), so the
// one not meant is not changed by mistake
const editingPrint = computed(
  () => state.settings.autoLayout && mode.value === 'print' && !(phoneEdit.value && wide.value),
);

const width = ref(window.innerWidth);
const onResize = () => (width.value = window.innerWidth);
onMounted(() => window.addEventListener('resize', onResize));
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
// Observe the available content width, including sidebar and interface zoom changes.
// Resize changes only the presentation, never the saved grid coordinates.
const gridHost = ref(null);
const gridView = ref(null);
const availableWidth = ref(0);
const pad = ref([0, 0]); // the page's left and right padding: how far past its edges the grid may reach (grid-host)
let hostObserver;
onMounted(() => {
  hostObserver = new ResizeObserver(([entry]) => {
    availableWidth.value = entry.contentRect.width;
    const main = gridHost.value?.closest('main');
    if (main) {
      const cs = getComputedStyle(main);
      pad.value = [parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0];
    }
  });
  hostObserver.observe(gridHost.value);
});
onBeforeUnmount(() => hostObserver?.disconnect());
const referenceWidth = computed(() => {
  const key = mode.value === 'print' && state.settings.layoutPrint ? 'print' : 'idle';
  // a device with its own layout and no width saved yet is drawn at its own width (see fitToDevice)
  return state.settings.layoutWidths?.[key] ?? (deviceLayout.value ? availableWidth.value : undefined);
});
const sizing = computed(() => dashboardSize(availableWidth.value, referenceWidth.value));
const wide = computed(() => width.value > 700 && sizing.value.grid);
const canvasStyle = computed(() => ({
  width: sizing.value.width + 'px',
  zoom: sizing.value.scale,
  '--dashboard-scale': sizing.value.scale,
}));
// how many screen pixels one CSS pixel of the grid is (interface scale). Measured instead of taken from the setting,
// because browsers disagree on how CSS zoom shows up in pointer and element coordinates.
const gridScale = ref(1);
const gap = computed(() => (state.settings.compactCards !== false ? [14, 14] : [20, 20]));
function measureScale() {
  const g = document.querySelector('.grid');
  if (g && g.offsetWidth) {
    gridScale.value = g.getBoundingClientRect().width / g.offsetWidth || 1;
    gridPx.value = g.offsetWidth;
    // The grid library's polyfilled observer can lag behind CSS zoom changes.
    // Its public width state must use the same logical pixels as our canvas.
    if (gridView.value) gridView.value.state.width = g.offsetWidth;
  }
}
watch(
  () => [state.editDash, state.uiZoom, width.value, availableWidth.value, sizing.value.scale],
  () => nextTick(measureScale),
);
onMounted(() => nextTick(measureScale));

const LK = () => (mode.value === 'print' ? 'layoutPrint' : 'layout');
const HK = () => (mode.value === 'print' ? 'hiddenCardsPrint' : 'hiddenCards');
const srcLayout = () =>
  (mode.value === 'print' ? state.settings.layoutPrint || state.settings.layout : state.settings.layout) ||
  DEFAULT_LAYOUT();
// while printing without its own layout, the print dashboard is the idle one, hidden cards included
const hiddenNow = () =>
  (mode.value === 'print' && !state.settings.layoutPrint ? state.settings.hiddenCards : state.settings[HK()]) || [];
function clean(l) {
  const hidden = hiddenNow();
  const seen = new Set();
  const ok = (i) => MODULES[i] || (isCustom(i) && state.settings.customCards?.[i]);
  const out = (l || [])
    .filter((x) => ok(x.i) && !seen.has(x.i) && seen.add(x.i) && !away(x.i))
    .map(({ i, x, y, w, h }) => ({
      i,
      x,
      y,
      w: Math.min(Math.max(w, minOf(i)[0]), maxOf(i)[0]),
      h: Math.min(Math.max(h, minOf(i)[1]), maxOf(i)[1]),
    })); // a raised minimum (and a maximum) applies to saved layouts too
  // a default card missing from the layout comes back (unless hidden); for a layout someone saved, only the cards
  // that were defaults when it was saved, so a newer default card does not appear on its own
  const saved = !!(mode.value === 'print'
    ? state.settings.layoutPrint || state.settings.layout
    : state.settings.layout);
  for (const d of DEFAULT_LAYOUT())
    if (!seen.has(d.i) && !hidden.includes(d.i) && (!saved || LEGACY_DEFAULT_IDS.includes(d.i)))
      out.push({ ...d, y: 999 });
  return out;
}
// The printing layout follows the idle one until it is changed itself: Customize on its tab (opened while a print
// runs, or by picking Printing) shows the idle cards, and the grid reports them back on mount. That report is not
// a change, and without a change the printing layout must not be made, or later idle changes would stop showing
// while printing. A change is another set of cards, column, size, or order among the cards above one another; the
// rows the grid packs tighter are not (packing keeps that order).
const shape = (l) =>
  [...l]
    .sort((a, b) => (a.i < b.i ? -1 : 1))
    .map(({ i, x, y, w, h }) => {
      const above = l.filter((o) => o.i !== i && o.y < y && o.x < x + w && x < o.x + o.w).map((o) => o.i);
      return [i, x, w, h, above.sort().join('|')].join();
    })
    .join(';');
let printSeed = null; // the idle cards as the printing tab first showed them
const layout = ref(applyCollapsed(clean(srcLayout())));
// the print card on the grid already shows the running print, so the print bar under the top bar steps aside here
// (App.vue); in the one-column phone layout the card is far down, so the bar stays
// the print bar under the top bar is left out while the Print Status card shows the print's state and progress
watchEffect(
  () =>
    (state.dashPrintCard =
      wide.value && layout.value.some((x) => x.i === 'print') && state.settings.cardOpts?.print?.head !== false),
);
onBeforeUnmount(() => (state.dashPrintCard = false));
// which cards are on the dashboard now (Machine Limits leaves speed and flow to the Print controls card)
provide('dashModules', MODULES); // the tabs card shows other cards by id
provide(
  'dashCards',
  computed(() =>
    layout.value.flatMap((x) => [x.i, ...((state.settings.customCards?.[x.i]?.tabs || []).map((tb) => tb.card) || [])]),
  ),
);
watch(
  () => hasMmu.value && state.settingsLoaded,
  (on) => {
    if (!on || state.settings.mmuSeen || idexLanes.value) return;
    state.settings.mmuSeen = true;
    // at the top of both layouts (when there are two), the cards under it moved down; the saved layouts are
    // changed, not the one on screen, whose rows the grid may have packed around a folded card
    if (!Array.isArray(state.settings.layout)) state.settings.layout = DEFAULT_LAYOUT();
    for (const k of ['layout', 'layoutPrint']) {
      const l = state.settings[k];
      if (Array.isArray(l) && !l.some((x) => x.i === 'mmu'))
        state.settings[k] = [{ i: 'mmu', x: 0, y: 0, w: 12, h: 7 }, ...l.map((x) => ({ ...x, y: x.y + 7 }))];
    }
    reload();
  },
  { immediate: true },
);
watch(
  () => idexLanes.value && state.settingsLoaded,
  (on) => {
    if (!on || state.settings.idexSeen) return;
    state.settings.idexSeen = true;
    state.settings.mmuSeen = true;
    if (!Array.isArray(state.settings.layout)) state.settings.layout = DEFAULT_LAYOUT();
    for (const k of ['layout', 'layoutPrint'])
      if (Array.isArray(state.settings[k])) state.settings[k] = placeIdexCard(state.settings[k]);
    const m = state.settings.mobileOrder;
    if (Array.isArray(m) && !m.includes('idex')) state.settings.mobileOrder = m.map((i) => (i === 'mmu' ? 'idex' : i));
    reload();
  },
  { immediate: true },
);
// hook the auto scroll into interact once the grid items exist
watch(
  () => [state.editDash, layout.value.length],
  ([on]) => on && hookAutoScroll(),
);
function reload() {
  layout.value = applyCollapsed(clean(srcLayout()));
  printSeed = mode.value === 'print' && !state.settings.layoutPrint ? shape(layout.value) : null;
}
watch(mode, reload);
// editing the printing layout: the print cards and the top bar show an example print (printPreview.js)
watchEffect(() => (state.editPrintLayout = !!state.editDash && mode.value === 'print'));
onBeforeUnmount(() => (state.editPrintLayout = false));
watch(() => Object.keys(MODULES).filter(away).join(), reload);
// a restored settings file (or a reset, or Go back) replaces the settings as a whole: show its cards at once, so the
// old layout still on screen is never written back over the restored one
watch(() => state.settings, reload);
watch(() => state.settings.compactCards, reload); // a folded card is one or two rows high depending on it
// a card larger or smaller than it may be (the compact toolhead; known once the grid's width is) is shown at its
// largest or smallest
watch(
  () =>
    layout.value.some((x) => x.w > maxOf(x.i)[0] || x.h > maxOf(x.i)[1] || x.w < minOf(x.i)[0] || x.h < minOf(x.i)[1]),
  (over) => over && reload(),
);
watch(() => state.settings.toolheadStyle, reload); // back to a style without the limit: the saved size again
watch(
  () => state.settingsLoaded,
  (v) => v && reload(),
);
const sorted = computed(() => [...layout.value].sort((a, b) => a.y - b.y || a.x - b.x));
// phone / narrow window: one column. Its order is kept on its own (mobileOrder), so moving a card here does not
// shuffle the desktop grid. Cards not in the list yet follow in desktop order.
// Cards added on the phone only (mobileExtra) come after the computer's.
const isExtra = (i) => (state.settings.mobileExtra || []).includes(i) && !layout.value.some((x) => x.i === i);
const columnAll = computed(() => {
  const ord = state.settings.mobileOrder || DEFAULT_MOBILE_ORDER;
  const extra = (state.settings.mobileExtra || [])
    .filter((i) => isExtra(i) && !away(i) && (MODULES[i] || (isCustom(i) && state.settings.customCards?.[i])))
    .map((i) => ({ i, x: 0, y: 9999, w: 12, h: (MODULES[i]?.def || [6, 6])[1] }));
  const items = [...sorted.value, ...extra];
  const has = (i) => items.some((x) => x.i === i);
  const ids = [...ord.filter(has), ...items.map((x) => x.i).filter((i) => !ord.includes(i))];
  return ids.map((i) => items.find((x) => x.i === i));
});
// Customize on a phone, or with the phone layout open: Add card and × change the phone only, never the computer's
// grid (which the phone layout does not even show)
const phoneCtx = computed(() => !wide.value || phoneEdit.value);
// a phone (and Customize > Phone) edits the phone layout only: the same width test as the top tiles' (isPhone), so
// a narrow window on a computer is not told its changes stay on the phone while a tile eye edits the computer's
const phoneOnly = computed(() => isPhone.value || (phoneEdit.value && wide.value));
// A card taken off the phone (Customize on a phone, or Customize > Phone layout) leaves the phone's list; the
// computer keeps it. Add card lists those first, to put one back.
const phoneHid = (i) => (state.settings.mobileHidden || []).includes(i);
const column = computed(() => columnAll.value.filter((x) => !phoneHid(x.i)));
function setPhoneOrder(list) {
  state.settings.mobileOrder = mergeOrder(
    columnAll.value.map((x) => x.i),
    list.map((x) => x.i),
    phoneHid,
  );
}
// Customize > Phone lists the cards of both layouts: the phone shows the idle one, or the print one while printing,
// so a card that is only on one of them is listed too (tagged) and can be ordered and left out like the rest. The
// phone's order and hidden cards are one list for both.
const validCard = (i) => MODULES[i] || (isCustom(i) && state.settings.customCards?.[i]);
const layoutIds = (k) =>
  (state.settings[k] || (k === 'layout' ? DEFAULT_LAYOUT() : [])).map((x) => x.i).filter(validCard);
const phoneCards = computed(() => {
  const name = (i) => (isCustom(i) ? nameOf(i) : t(nameOf(i)));
  const cur = columnAll.value.map((x) => x.i);
  if (!state.settings.autoLayout || !state.settings.layoutPrint)
    return cur.map((i) => ({ i, name: name(i), only: isExtra(i) ? 'phone' : null }));
  const own = cur.filter(isExtra);
  const idle = new Set([...layoutIds('layout'), ...(mode.value === 'print' ? [] : cur), ...own]);
  const print = new Set([...layoutIds('layoutPrint'), ...(mode.value === 'print' ? cur : []), ...own]);
  const all = [...new Set([...cur, ...idle, ...print])];
  const ord = state.settings.mobileOrder || DEFAULT_MOBILE_ORDER;
  return [...ord.filter((i) => all.includes(i)), ...all.filter((i) => !ord.includes(i))].map((i) => ({
    i,
    name: name(i),
    only: isExtra(i) ? 'phone' : !idle.has(i) ? 'print' : !print.has(i) ? 'idle' : null,
  }));
});
function togglePhoneCard(i) {
  // a card the phone got on its own goes away entirely; one of the computer's is only left out on the phone
  if (isExtra(i)) {
    state.settings.mobileExtra = state.settings.mobileExtra.filter((x) => x !== i);
    return;
  }
  const h = state.settings.mobileHidden || [];
  state.settings.mobileHidden = h.includes(i) ? h.filter((x) => x !== i) : [...h, i];
}
// Add card on a phone, or with the phone layout open: the cards taken off the phone, to put one back
const phoneRemoved = computed(() =>
  !wide.value || phoneEdit.value ? phoneCards.value.filter((c) => phoneHid(c.i)) : [],
);
// grid-layout-plus also emits layout-updated on mount and on resize; only a Customize session writes settings
function persist(force = false) {
  if (!state.editDash && !force) return;
  if (mode.value === 'print' && !state.settings.layoutPrint) {
    if (printSeed == null || shape(layout.value) === printSeed) return;
    // made now: the cards taken off the idle layout stay off this one too (they would come back as defaults)
    state.settings.hiddenCardsPrint = [
      ...new Set([...(state.settings.hiddenCardsPrint || []), ...(state.settings.hiddenCards || [])]),
    ];
  }
  if (state.editDash && wide.value && !state.settings.layoutWidths?.[mode.value]) {
    const key = mode.value;
    state.settings.layoutWidths = {
      ...state.settings.layoutWidths,
      [key]: sizing.value.width,
    };
  }
  const shown = new Set(layout.value.map((x) => x.i));
  const saved = srcLayout() || [];
  const kept = saved.filter((x) => away(x.i) && !shown.has(x.i)).map((x) => ({ ...x }));
  // a card shown at its largest (maxOf) keeps the larger size it was saved with, for the styles without the limit
  const big = (i, k, v, max) => {
    const o = saved.find((x) => x.i === i);
    return v === max && o?.[k] > max ? o[k] : v;
  };
  state.settings[LK()] = [
    ...layout.value.map(({ i, x, y, w, h }) => ({
      i,
      x,
      y,
      w: big(i, 'w', w, maxOf(i)[0]),
      h: big(i, 'h', folded(i) ? fullH[i] || h : h, maxOf(i)[1]),
    })),
    ...kept,
  ];
}
const bottom = () => Math.max(0, ...layout.value.map((x) => x.y + x.h));
// klipper-led_effect: the LED effects card goes on the dashboard by itself the first time effects are found
watch(
  () =>
    state.settingsLoaded &&
    hasLedEffects(state.objects, S('configfile').config || S('configfile').settings, state.commands),
  (on) => {
    if (!on || state.settings.ledfxSeen) return;
    state.settings.ledfxSeen = true;
    if (!layout.value.some((x) => x.i === 'ledfx')) {
      // into the saved layouts too (both, when there are two), so a reload keeps it
      if (!Array.isArray(state.settings.layout)) state.settings.layout = DEFAULT_LAYOUT();
      attachCard('ledfx');
    }
  },
  { immediate: true },
);
function removeCard(i) {
  if (MODULES[i] && DEFAULT_LAYOUT().some((d) => d.i === i))
    state.settings[HK()] = [...new Set([...(state.settings[HK()] || []), i])];
  layout.value = layout.value.filter((x) => x.i !== i);
  if (isCustom(i)) {
    const cc = { ...state.settings.customCards };
    const tabs = (cc[i]?.tabs || []).map((tb) => tb.card);
    delete cc[i];
    state.settings.customCards = cc;
    for (const c of tabs) attachCard(c); // the cards shown in its tabs are not lost with it
  }
  persist();
}
// a copy of a custom card next to the bottom of the grid, with its own id: its colour, camera and size come along
function duplicateCard(i) {
  const src = state.settings.customCards?.[i];
  if (!src) return;
  const id = 'c_' + Date.now().toString(36);
  const data = JSON.parse(JSON.stringify(src));
  if (data.name) data.name = t('{name} copy', { name: data.name });
  // the cards shown in a tabs card can be in one tabs card only: the copy starts without tabs
  if (data.type === 'tabs') data.tabs = [];
  state.settings.customCards = { ...state.settings.customCards, [id]: data };
  const o = state.settings.cardOpts;
  if (o?.cams?.[i]) o.cams = { ...o.cams, [id]: o.cams[i] };
  if (state.settings.cardColors?.[i])
    state.settings.cardColors = { ...state.settings.cardColors, [id]: state.settings.cardColors[i] };
  const l = layout.value.find((x) => x.i === i);
  layout.value = [...layout.value, { i: id, x: 0, y: bottom(), w: l?.w || 4, h: l?.h || 4 }];
  persist();
}
// a name and an icon of one's own for a built-in card (custom cards have them in their editor)
const titleFor = ref(null); // { id, name, icon, color }
function openTitle(i) {
  const o = state.settings.cardTitles?.[i] || {};
  titleFor.value = { id: i, name: o.name || '', icon: o.icon || '', color: o.color || '' };
}
function saveTitle(clear) {
  const { id, name, icon, color } = titleFor.value;
  const all = { ...(state.settings.cardTitles || {}) };
  if (clear || (!name.trim() && !icon)) delete all[id];
  else all[id] = { name: name.trim(), icon, color: icon ? color : '' };
  state.settings.cardTitles = all;
  titleFor.value = null;
}
const available = computed(() =>
  Object.keys(MODULES).filter(
    (k) =>
      !(phoneCtx.value ? columnAll.value : layout.value).some((x) => x.i === k) &&
      !(phoneCtx.value && phoneHid(k)) &&
      (!MODULES[k].need || MODULES[k].need()),
  ),
);
// on the phone a module is added to the phone only
function addPhoneCard(k) {
  state.settings.mobileHidden = (state.settings.mobileHidden || []).filter((x) => x !== k);
  if (!columnAll.value.some((x) => x.i === k))
    state.settings.mobileExtra = [...new Set([...(state.settings.mobileExtra || []), k])];
  addOpen.value = false;
}
function addModule(k) {
  if (phoneCtx.value) return addPhoneCard(k);
  state.settings.mobileExtra = (state.settings.mobileExtra || []).filter((x) => x !== k); // now on both
  state.settings[HK()] = (state.settings[HK()] || []).filter((x) => x !== k);
  const [w, h] = MODULES[k].def;
  layout.value = [...layout.value, { i: k, x: 0, y: bottom(), w, h }];
  persist();
  addOpen.value = false;
}
function addCustom(type, cam) {
  const id = 'c_' + Date.now().toString(36);
  const data =
    type === 'btn'
      ? { type, name: '', icon: 'star', gcode: '', highlight: false }
      : type === 'cam'
        ? { type, name: cam || 'Camera' }
        : type === 'tabs'
          ? { type, name: 'Tabs', tabs: [], active: 0 }
          : type === 'ctl'
            ? { type, name: 'Controls', controls: [] }
            : { type, name: 'Macros', buttons: [] };
  state.settings.customCards = { ...(state.settings.customCards || {}), [id]: data };
  if (cam) {
    // the camera this card shows, the same setting the card's own camera picker changes
    const o = (state.settings.cardOpts ||= {});
    o.cams = { ...(o.cams || {}), [id]: cam };
  }
  const [w, h] = { btn: [2, 3], cam: [6, 8], tabs: [6, 7], ctl: [4, 6] }[type] || [4, 4];
  if (phoneCtx.value) addPhoneCard(id);
  else {
    layout.value = [...layout.value, { i: id, x: 0, y: bottom(), w, h }];
    persist();
  }
  addOpen.value = false;
  if (type !== 'cam') editCard(id); // a webcam card picks its camera in its own header
}

// ---- resize from the bottom corners ----
// Both corners use this code (the grid library's own resizer is off: it scaled smoothly, behaved differently from
// the left corner and could shrink a card below its minimum after a scroll). Pointer moves are turned into whole
// grid cells; the left edge moves the card's x so its right side stays put.
// Top corners are left out on purpose: the grid packs cards upwards, so growing a card upwards cannot hold.
let rz = null;
function rzStart(it, corner, e) {
  const g = document.querySelector('.grid');
  if (!g) return;
  const colW = (g.offsetWidth - gap.value[0] * 13) / 12;
  rz = {
    it,
    corner,
    x0: e.clientX,
    y0: e.clientY,
    start: { x: it.x, y: it.y, w: it.w, h: it.h },
    base: layout.value.map((l) => ({ ...l })),
    last: '',
    stepX: colW + gap.value[0],
    stepY: 40 + gap.value[1],
  };
  window.addEventListener('pointermove', rzMove);
  window.addEventListener('pointerup', rzEnd);
  window.addEventListener('pointercancel', rzEnd);
}
function rzMove(e) {
  if (!rz) return;
  const k = gridScale.value || 1;
  const dc = Math.round((e.clientX - rz.x0) / k / rz.stepX),
    dr = Math.round((e.clientY - rz.y0) / k / rz.stepY);
  const s = rz.start,
    [mw, mh] = minOf(rz.it.i);
  let { x, y, w, h } = s;
  if (rz.corner[1] === 'l') {
    const nx = Math.max(0, Math.min(s.x + s.w - mw, s.x + dc));
    w = s.w + (s.x - nx);
    x = nx;
  } else w = Math.max(mw, Math.min(12 - s.x, s.w + dc));
  const [xw, xh] = maxOf(rz.it.i);
  if (w > xw) {
    if (rz.corner[1] === 'l') x += w - xw;
    w = xw;
  }
  if (rz.corner[0] === 't') {
    const ny = Math.max(0, Math.min(s.y + s.h - mh, s.y + dr));
    h = s.h + (s.y - ny);
    y = ny;
  } else h = Math.max(mh, s.h + dr);
  h = Math.min(h, xh);
  const sig = [x, y, w, h].join();
  if (sig === rz.last) return;
  rz.last = sig;
  // always start from the layout as it was when the resize began, so shrinking back undoes the pushes
  const L = rz.base.map((l) => ({ ...l }));
  Object.assign(
    L.find((l) => l.i === rz.it.i),
    { x, y, w, h },
  );
  layout.value = pushDown(L, rz.it.i);
}
function rzEnd() {
  window.removeEventListener('pointermove', rzMove);
  window.removeEventListener('pointerup', rzEnd);
  window.removeEventListener('pointercancel', rzEnd);
  if (rz) {
    rz = null;
    persist();
  }
}
onBeforeUnmount(rzEnd);

// ---- customize session with undo / backups ----
let entry = null;
// the menu is edited in Customize too, but belongs to every screen of the printer, not to this browser's layout
let entryNav = null;
const navSnapshot = () =>
  JSON.parse(JSON.stringify({ navOrder: state.settings.navOrder || [], menuHidden: state.settings.menuHidden || [] }));
const addOpen = ref(false);
// a drop-down menu is as tall as the room left under it in the window (it scrolls inside when longer), and a wide
// one (Add card) moves sideways to stay inside the window
const vFitBelow = {
  mounted(el) {
    const r = el.getBoundingClientRect();
    el.style.maxHeight = Math.max(180, innerHeight - r.top - 12) + 'px';
    const shift = r.left < 12 ? 12 - r.left : r.right > innerWidth - 12 ? innerWidth - 12 - r.right : 0;
    if (shift) el.style.right = parseFloat(getComputedStyle(el).right) - shift + 'px';
  },
};
const restoreOpen = ref(false);
const askReset = ref(false);
function startEdit() {
  entry = layoutSnapshot();
  entryNav = navSnapshot();
  editMode.value = mode.value;
  phoneEdit.value = false;
  state.editDash = true;
  reload(); // folded cards open up for editing
}
watch(
  () => state.dashEditReq,
  (v) => {
    if (!v) return;
    state.dashEditReq = 0;
    if (!state.editDash) startEdit();
  },
  { immediate: true },
);
function done() {
  colorFor.value = null;
  persist();
  if (entry && JSON.stringify(entry) !== JSON.stringify(layoutSnapshot())) pushLayoutBackup(entry, 'Before last edit');
  entry = null;
  state.editDash = false;
  reload(); // folds the collapsed cards again
}
function cancel() {
  if (entry) restoreLayout(entry);
  if (entryNav) Object.assign(state.settings, entryNav);
  entry = null;
  state.editDash = false;
  reload();
}
function undoSession() {
  if (entry) {
    restoreLayout(entry);
    Object.assign(state.settings, JSON.parse(JSON.stringify(entryNav)));
    reload();
  }
}
function factoryReset() {
  pushLayoutBackup(layoutSnapshot(), 'Before reset');
  // on a phone (or in Customize > Phone) only the phone's own lists go back: the computer's layout stays
  if (phoneOnly.value) {
    for (const k of [
      'mobileOrder',
      'mobileHidden',
      'mobileExtra',
      'stripPhoneHidden',
      'stripPhoneShown',
      'stripPhoneOrder',
    ])
      state.settings[k] = DEFAULT_SETTINGS()[k];
    reload();
    persist();
    askReset.value = false;
    return;
  }
  const d = DEFAULT_SETTINGS();
  restoreLayout({
    layout: null,
    hiddenCards: [],
    strip: d.strip,
    customCards: {},
    layoutPrint: null,
    hiddenCardsPrint: [],
    autoLayout: state.settings.autoLayout,
  });
  reload();
  persist();
  askReset.value = false;
}
function restore(b) {
  pushLayoutBackup(layoutSnapshot(), 'Before restore');
  restoreLayout(b.data);
  reload();
  restoreOpen.value = false;
}
const fmtT = (t) => fmtDay(t) + ' ' + fmtClock(t);
watch(
  () => state.editDash,
  (v) => document.body.classList.toggle('dash-edit', v),
  { immediate: true },
);
onBeforeUnmount(() => {
  if (state.editDash) done();
  document.body.classList.remove('dash-edit');
});

// ---- module options ----
const optsFor = ref(null);
const mo = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  return o.macros || (o.macros = { scroll: true, showHidden: false, hidden: [] });
});
// Devices Customizable: every device (not Spoolman) in the card's order, each shown unless switched off
const dxo = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  // created here the first time, then read back from the store, so it is the tracked object (not the plain one)
  if (!o.devicesx) o.devicesx = { order: [], off: [] };
  return o.devicesx;
});
const dxList = computed(() =>
  devOrder(
    devices.value.filter((d) => d.kind !== 'spoolman'),
    dxo.value,
  ),
);
function dxToggle(id, on) {
  const off = dxo.value.off || [];
  dxo.value.off = on ? off.filter((x) => x !== id) : [...off, id];
}
// Extruder Customizable: the flow slider and the firmware retraction values can be left out
const exo = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  if (!o.extruderx) o.extruderx = { flow: true, retraction: true };
  return o.extruderx;
});
const pco = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  return o.printctl || (o.printctl = { stack: false });
});
// IDEX filament: each part of it on or off, only the parts this printer can show
const ixo = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  if (!o.idex) o.idex = {};
  return o.idex;
});
const ixParts = computed(() => {
  const there = idexParts(state.objects, new Set(Object.keys(state.commands || {}).map((c) => c.toUpperCase())));
  return IDEX_PARTS.filter(([, , , need]) => !need || there[need]);
});
// the Print Status card's parts (printCardParts.js): stored whole, the defaults filled in
const prto = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  // created here the first time, then read back from the store, so it is the tracked object (not the plain one)
  if (!o.print) o.print = { ...PRINT_DEFAULT, stats: [...PRINT_DEFAULT.stats] };
  return o.print;
});
const PRINT_PARTS = [
  ['thumb', 'Thumbnail', ''],
  ['head', 'State, file and progress', 'Off: the top bar or the print bar under it shows them.'],
  [
    'fill',
    'Fill the card',
    "The macro message on a line of its own on top, the numbers as large as the card's height allows, in even rows, and the thumbnail as tall as the card. On a phone the card stays as it is.",
  ],
];
const PRINT_LABEL = Object.fromEntries(PRINT_STATS);
const prtOrd = computed(() => printOrder(prto.value));
function prtStat(k) {
  const on = prto.value.stats || [];
  prto.value.stats = on.includes(k) ? on.filter((x) => x !== k) : [...on, k];
}
const ppo = computed(() => {
  const o = state.settings.cardOpts || (state.settings.cardOpts = {});
  return o.printplus || (o.printplus = { sliders: false, stack: false, livez: true, extrude: true });
});
const allMacros = computed(() =>
  orderMacros(
    state.objects
      .filter((o) => o.startsWith('gcode_macro '))
      .map((o) => o.slice(12))
      .filter((m) => mo.value.showHidden || !m.startsWith('_')),
    mo.value.order,
  ),
);
// dragging a row sets the order of every macro listed; macros hidden by "show hidden" keep their old place
// the editor lists the macros on the card; the hidden ones only on request, so dragging the rest is quick
const listHidden = ref(false);
const hiddenCount = computed(() => allMacros.value.filter((m) => (mo.value.hidden || []).includes(m)).length);
const listMacros = computed(() =>
  listHidden.value ? allMacros.value : allMacros.value.filter((m) => !(mo.value.hidden || []).includes(m)),
);
// a card's edit / options button in its header, outside Customize too (CardCollapse shows it)
const canEdit = (i) => (isCustom(i) ? state.settings.customCards?.[i]?.type !== 'cam' : !!MODULES[i]?.opts);
function editFromCard(i) {
  if (isCustom(i)) editCard(i);
  else optsFor.value = i;
}
function setOrder(list) {
  const rest = (mo.value.order || []).filter((m) => !list.includes(m));
  mo.value.order = [...list, ...rest];
}
function setLabel(m, v) {
  const l = { ...(mo.value.labels || {}) };
  if (v.trim()) l[m] = v.trim();
  else delete l[m];
  mo.value.labels = l;
}
// a description of one's own for the tooltip, when the config has none or says too little
function setDesc(m, v) {
  const d = { ...(mo.value.descs || {}) };
  if (v.trim()) d[m] = v.trim();
  else delete d[m];
  mo.value.descs = d;
}
function toggleMacro(m) {
  const h = mo.value.hidden || (mo.value.hidden = []);
  const i = h.indexOf(m);
  i >= 0 ? h.splice(i, 1) : h.push(m);
}

// ---- custom card editor ----
const editing = ref(null); // { id, data }
const iconFor = ref(null);
// rows in the editor need a stable key to be dragged; it is not saved
let bk = 0;
const keyed = (b) => ({ ...b, _k: ++bk });
function editCard(id) {
  const d = JSON.parse(JSON.stringify(state.settings.customCards[id]));
  if (d.buttons) d.buttons = d.buttons.map(keyed);
  editing.value = { id, data: d };
}
function saveCard() {
  const d = editing.value.data;
  if (d.buttons) d.buttons = d.buttons.map(({ _k, ...b }) => b);
  if (d.tabs) {
    d.tabs = d.tabs.filter((tb) => tb.card);
    if (d.active >= d.tabs.length) d.active = 0;
    // a card shown in a tab leaves the grid (it would be there twice otherwise); its settings stay. A card taken
    // out of the tabs comes back onto the grid, so nothing can get lost in between.
    const now = new Set(d.tabs.map((tb) => tb.card));
    const before = (state.settings.customCards?.[editing.value.id]?.tabs || []).map((tb) => tb.card);
    for (const c of now) detachCard(c);
    state.settings.customCards = { ...state.settings.customCards, [editing.value.id]: d };
    for (const c of before) if (!now.has(c)) attachCard(c);
  } else state.settings.customCards = { ...state.settings.customCards, [editing.value.id]: d };
  editing.value = null;
}
// is the card shown inside some tabs card (other than `except`)?
// (a function declaration: the LED effects watcher above runs at once and reaches it through attachCard)
function inTabs(i, except) {
  return Object.entries(state.settings.customCards || {}).some(
    ([id, c]) => id !== except && c.type === 'tabs' && (c.tabs || []).some((tb) => tb.card === i),
  );
}
// put a card back on the grid (both layouts when there are two) below everything else
function attachCard(i) {
  if (inTabs(i) || !(MODULES[i] || state.settings.customCards?.[i])) return;
  const d = DEFAULT_LAYOUT().find((x) => x.i === i);
  const [w, h] = d ? [d.w, d.h] : MODULES[i]?.def || [Math.max(minOf(i)[0], 3), Math.max(minOf(i)[1], 4)];
  for (const k of ['hiddenCards', 'hiddenCardsPrint'])
    if (state.settings[k]?.includes(i)) state.settings[k] = state.settings[k].filter((x) => x !== i);
  for (const k of ['layout', 'layoutPrint']) {
    const l = state.settings[k];
    if (Array.isArray(l) && !l.some((x) => x.i === i))
      state.settings[k] = [...l, { i, x: 0, y: Math.max(0, ...l.map((x) => x.y + x.h)), w, h }];
  }
  if (!layout.value.some((x) => x.i === i)) layout.value = [...layout.value, { i, x: 0, y: bottom(), w, h }];
}
// cards a tab can show: every module and custom card, except tabs cards themselves
const tabChoices = computed(() => [
  ...Object.keys(MODULES)
    .filter((k) => !MODULES[k].need || MODULES[k].need() || layout.value.some((x) => x.i === k))
    .map((k) => ({ id: k, name: t(MODULES[k].n) })),
  ...Object.entries(state.settings.customCards || {})
    .filter(([id, c]) => c.type !== 'tabs' && id !== editing.value?.id)
    .map(([id, c]) => ({ id, name: c.name || t('Custom') })),
]);
function addControl() {
  editing.value.data.controls.push({
    id: 'k' + Date.now().toString(36),
    kind: 'toggle',
    label: '',
    icon: '',
    obj: '',
    field: '',
    when: '> 0',
    on: '',
    off: '',
    cmd: '',
    min: 0,
    max: 100,
    step: 1,
    scale: 1,
    options: [],
    word: '',
    fields: [],
  });
}
function addTab() {
  const used = new Set(editing.value.data.tabs.map((tb) => tb.card));
  const first = tabChoices.value.find((o) => !used.has(o.id));
  editing.value.data.tabs.push({ id: 't' + Date.now().toString(36), card: first?.id || '', label: '', icon: '' });
}
// take a card off the grid without deleting it (a default card is marked hidden so clean() does not bring it back).
// Both layouts, when there are two: a card in a tab should not stay on the print dashboard's grid as well.
function detachCard(i) {
  if (MODULES[i] && DEFAULT_LAYOUT().some((d) => d.i === i))
    for (const k of ['hiddenCards', 'hiddenCardsPrint'])
      state.settings[k] = [...new Set([...(state.settings[k] || []), i])];
  for (const k of ['layout', 'layoutPrint'])
    if (Array.isArray(state.settings[k])) state.settings[k] = state.settings[k].filter((x) => x.i !== i);
  layout.value = layout.value.filter((x) => x.i !== i);
}
</script>

<template>
  <div class="page dash">
    <div v-if="state.editDash" class="dbar on" :class="{ prn: editingPrint }">
      <template v-if="state.editDash">
        <Icon name="move" :size="18" style="color: var(--ac)" />
        <b>{{ t('Customize') }}</b>
        <!-- with two layouts the line under the bar says which one; the chip would only repeat it -->
        <span v-if="!isPhone && !(state.settings.autoLayout && !(phoneEdit && wide))" class="chip lchip">{{
          t('Editing layout: {layout}', {
            layout: phoneEdit && wide ? t('Phone') : mode === 'print' ? t('Printing') : t('Idle'),
          })
        }}</span>
        <!-- on a phone Customize edits the phone layout only; the computer's idle / printing layouts are not shown -->
        <div v-if="isPhone" class="lnote" role="status">
          <Icon name="phone" :size="15" />{{
            t('Phone layout: changes here apply to the phone only. The computer layout stays as it is.')
          }}
        </div>
        <label v-if="!isPhone" class="row al" :title="t('Use a separate layout while a print is running')"
          ><Toggle v-model="state.settings.autoLayout" :label="t('Separate layout while printing')" /><span>{{
            t('While printing')
          }}</span></label
        >
        <div
          v-if="state.settings.autoLayout && !isPhone"
          class="seg"
          :class="{ dim: phoneEdit && wide }"
          role="tablist"
          :aria-label="t('Layout to edit')"
        >
          <button
            :class="{ on: editMode === 'idle' && !phoneEdit }"
            @click="
              persist();
              editMode = 'idle';
              phoneEdit = false;
            "
          >
            {{ t('Idle') }}
          </button>
          <button
            :class="{ on: editMode === 'print' && !phoneEdit }"
            @click="
              persist();
              editMode = 'print';
              phoneEdit = false;
            "
          >
            {{ t('Printing') }}
          </button>
        </div>
        <!-- the phone layout is a thing of its own, apart from the computer's idle / printing layouts: pressed again
             (or Idle / Printing) it goes back to the computer's grid -->
        <template v-if="wide"
          ><span class="vsep" aria-hidden="true"></span
          ><button
            class="btn phb"
            :class="{ on: phoneEdit }"
            :aria-pressed="phoneEdit"
            :data-tip="t('The phone dashboard: its card order, and the cards and tiles a phone leaves out')"
            @click="
              persist();
              editMode = 'idle';
              phoneEdit = !phoneEdit;
            "
          >
            <Icon name="phone" :size="15" />{{ t('Phone layout') }}
          </button></template
        >
        <span v-if="wide && !phoneEdit" class="mu hint">{{
          t('Drag by title, resize from the corner. Top cards: drag to reorder, eye to hide.')
        }}</span>
        <div v-if="state.settings.autoLayout && !isPhone && !(phoneEdit && wide)" class="lnote" role="status">
          <Icon :name="editingPrint ? 'printer3d' : 'moon'" :size="15" />{{
            editingPrint
              ? t('You are editing the printing layout, shown only while a print runs. The idle layout stays as it is.')
              : t(
                  'You are editing the idle layout, shown when no print is running. The printing layout stays as it is.',
                )
          }}
        </div>
        <div class="grow"></div>
        <div class="rel">
          <button
            class="btn acc"
            @click="
              addOpen = !addOpen;
              restoreOpen = false;
            "
          >
            <Icon name="plus" :size="16" :stroke="2.6" />{{ t('Add card') }}
          </button>
          <div v-if="addOpen" v-fit-below class="dd card add" v-away="() => (addOpen = false)">
            <template v-if="phoneRemoved.length">
              <span class="sec-lbl">{{ t('Taken off the phone') }}</span>
              <button
                v-for="c in phoneRemoved"
                :key="'ph:' + c.i"
                class="btn clear di"
                @click="
                  togglePhoneCard(c.i);
                  addOpen = false;
                "
              >
                <Icon name="phone" :size="16" />{{ c.name }}
              </button>
            </template>
            <!-- built-in cards, plugins and custom cards side by side; one column under each other when narrow -->
            <div class="cols">
              <div class="grp mods">
                <span class="sec-lbl">{{ t('Modules') }}</span>
                <div class="items">
                  <button
                    v-for="k in available.filter((k) => !MODULES[k].plugin)"
                    :key="k"
                    class="btn clear di"
                    @click="addModule(k)"
                  >
                    <Icon :name="MODULE_ICON[k] || 'grid'" :size="16" />{{ t(MODULES[k].n) }}
                  </button>
                </div>
                <span v-if="!available.length" class="mu" style="font-size: 12px">{{
                  t('All modules are on the dashboard')
                }}</span>
              </div>
              <div v-if="available.some((k) => MODULES[k].plugin)" class="grp">
                <span class="sec-lbl">{{ t('Plugins') }}</span>
                <button
                  v-for="k in available.filter((k) => MODULES[k].plugin)"
                  :key="k"
                  class="btn clear di"
                  @click="addModule(k)"
                >
                  <Icon :name="MODULE_ICON[k] || 'plug'" :size="16" />{{ t(MODULES[k].n) }}
                </button>
              </div>
              <div class="grp">
                <span class="sec-lbl">{{ t('Custom') }}</span>
                <button class="btn clear di" @click="addCustom('btn')">
                  <Icon name="star" :size="16" />{{ t('Command button (square)') }}
                </button>
                <button class="btn clear di" @click="addCustom('macros')">
                  <Icon name="dash" :size="16" />{{ t('Macro group') }}
                </button>
                <button class="btn clear di" @click="addCustom('ctl')">
                  <Icon name="sliders" :size="16" />{{ t('Controls (sliders, switches, macro inputs)') }}
                </button>
                <button class="btn clear di" @click="addCustom('tabs')">
                  <Icon name="layers" :size="16" />{{ t('Tabs (several cards in one)') }}
                </button>
                <button
                  v-for="w in state.webcams.filter((w) => w.enabled !== false)"
                  :key="'cam:' + w.name"
                  class="btn clear di"
                  @click="addCustom('cam', w.name)"
                >
                  <Icon name="snap" :size="16" />{{ t('Webcam: {name}', { name: w.name }) }}
                </button>
              </div>
            </div>
          </div>
        </div>
        <!-- the saved layouts hold the computer's layout too, so a phone does not restore them -->
        <div v-if="!phoneOnly" class="rel">
          <button
            class="btn"
            :disabled="!(state.settings.layoutBackups || []).length"
            @click="
              restoreOpen = !restoreOpen;
              addOpen = false;
            "
          >
            <Icon name="clock" :size="16" />{{ t('Restore') }}
          </button>
          <div v-if="restoreOpen" v-fit-below class="dd card" style="width: 280px" v-away="() => (restoreOpen = false)">
            <span class="sec-lbl">{{ t('Saved layouts') }}</span>
            <button
              v-for="(b, k) in state.settings.layoutBackups"
              :key="k"
              class="btn clear di"
              style="justify-content: space-between"
              @click="restore(b)"
            >
              <span>{{ t(b.label) }}</span
              ><span class="mono mu" style="font-size: 11px">{{ fmtT(b.t) }}</span>
            </button>
          </div>
        </div>
        <button class="btn" :aria-label="t('Undo changes since Customize was opened')" @click="undoSession">
          <Icon name="rot" :size="16" />{{ t('Undo') }}
        </button>
        <button class="btn dg" @click="askReset = true"><Icon name="refresh" :size="16" />{{ t('Reset') }}</button>
        <button class="btn" @click="cancel">{{ t('Cancel') }}</button>
        <button class="btn acc" @click="done"><Icon name="check" :size="16" :stroke="2.6" />{{ t('Done') }}</button>
      </template>
    </div>
    <!-- Customize > Phone has its own list of the tiles (the eyes here would hide them on the computer) -->
    <div v-show="!(state.editDash && phoneEdit && wide)" class="top">
      <DeviceStrip v-if="state.klippy === 'ready'" />
      <div v-else class="grow"></div>
    </div>
    <!-- the grid keeps a gap around every card, also on its outer side: the host reaches that far past the page
         edges, so the cards line up with the tiles above and the bars -->
    <div
      ref="gridHost"
      class="grid-host"
      :style="wide ? { margin: `0 ${-Math.min(gap[0], pad[1])}px 0 ${-Math.min(gap[0], pad[0])}px` } : null"
    >
      <PhoneDesigner v-if="wide && state.editDash && phoneEdit" :cards="phoneCards" />
      <GridLayout
        v-else-if="wide"
        v-model:layout="layout"
        ref="gridView"
        class="grid"
        :class="{ editing: state.editDash }"
        :col-num="12"
        :row-height="40"
        :margin="gap"
        :style="canvasStyle"
        :transform-scale="gridScale"
        :is-draggable="state.editDash"
        :is-resizable="false"
        vertical-compact
        :use-css-transforms="false"
        @layout-updated="() => persist()"
        @layout-ready="measureScale"
      >
        <GridItem
          v-for="it in layout"
          :key="it.i"
          :i="it.i"
          :x="it.x"
          :y="it.y"
          :w="it.w"
          :h="it.h"
          :min-w="minOf(it.i)[0]"
          :min-h="minOf(it.i)[1]"
          :max-w="maxOf(it.i)[0]"
          :max-h="maxOf(it.i)[1]"
          drag-ignore-from=".tools, .rz"
        >
          <div
            v-fit
            :data-scale="MODULES[it.i]?.scale ? '' : null"
            class="cell"
            :class="{ 'tint-cell': tintVar(it.i), cpop: colorFor === it.i, collapsed: folded(it.i) }"
            :style="tintVar(it.i) ? { '--tint': tintVar(it.i) } : null"
          >
            <CellScope
              :id="it.i"
              :can="canCollapse(it.i)"
              :collapsed="isCollapsed(it.i)"
              :edit="canEdit(it.i) ? (isCustom(it.i) ? 'pencil' : 'gear') : ''"
              @toggle="toggleCollapse(it.i)"
              @edit="editFromCard(it.i)"
            >
              <CustomCard v-if="isCustom(it.i)" :id="it.i" class="fill" @edit="editCard" />
              <component v-else :is="MODULES[it.i].c" class="fill" />
            </CellScope>
            <template v-if="state.editDash"
              ><span class="rz bl" @pointerdown.stop.prevent="rzStart(it, 'bl', $event)"></span
              ><span class="rz br" @pointerdown.stop.prevent="rzStart(it, 'br', $event)"></span
            ></template>
            <div v-if="state.editDash" class="tools">
              <ToolheadStyle v-if="it.i === 'toolhead'" />
              <button
                v-if="isCustom(it.i) && state.settings.customCards?.[it.i]?.type !== 'cam'"
                class="btn ibtn sm"
                :aria-label="t('Edit {name}', { name: t(nameOf(it.i)) })"
                @click="editCard(it.i)"
              >
                <Icon name="pencil" :size="14" />
              </button>
              <button
                v-if="isCustom(it.i)"
                class="btn ibtn sm"
                :aria-label="t('Duplicate {name}', { name: nameOf(it.i) })"
                @click="duplicateCard(it.i)"
              >
                <Icon name="copy" :size="14" />
              </button>
              <button
                v-else-if="it.i !== 'webcam'"
                class="btn ibtn sm"
                :aria-label="t('Title and icon of {name}', { name: t(nameOf(it.i)) })"
                @click="openTitle(it.i)"
              >
                <Icon name="tag" :size="14" />
              </button>
              <button
                v-if="MODULES[it.i]?.opts"
                class="btn ibtn sm"
                :aria-label="t('Options {name}', { name: t(nameOf(it.i)) })"
                @click="optsFor = it.i"
              >
                <Icon name="gear" :size="15" />
              </button>
              <!-- a tabs card: the options (or the editor) of the card its open tab shows; a gear either way, next to
                   the tabs card's own pencil -->
              <button
                v-else-if="tabsActive[it.i] && canEdit(tabsActive[it.i])"
                class="btn ibtn sm"
                :aria-label="t('Options {name}', { name: tabName(tabsActive[it.i]) })"
                :data-tip="t('Options {name}', { name: tabName(tabsActive[it.i]) })"
                @click="editFromCard(tabsActive[it.i])"
              >
                <Icon name="gear" :size="15" />
              </button>
              <button
                class="btn ibtn sm sw"
                :aria-label="t('Card color')"
                @click.stop="colorFor = colorFor === it.i ? null : it.i"
              >
                <i :style="{ background: tintVar(it.i) || 'var(--s3)' }"></i>
              </button>
              <button
                class="btn ibtn sm"
                :aria-label="t('Remove {name}', { name: t(nameOf(it.i)) })"
                @click="removeCard(it.i)"
              >
                <Icon name="x" :size="16" />
              </button>
              <div v-if="colorFor === it.i" class="cp card" @mousedown.stop @click.stop>
                <span class="lbl">{{ t('Card color') }}</span>
                <div class="cps">
                  <button
                    v-for="k in TINTS"
                    :key="k"
                    class="dot"
                    :class="{ on: tintKey(it.i) === k }"
                    :style="{ background: `var(--tn-${k})` }"
                    :aria-label="k"
                    @click="setTint(it.i, k)"
                  ></button>
                  <button
                    class="dot none"
                    :class="{ on: tintKey(it.i) === 'none' }"
                    :aria-label="t('No color')"
                    @click="setTint(it.i, 'none')"
                  ></button>
                </div>
                <label class="row cpc"
                  ><ColorField
                    :model-value="tintKey(it.i).startsWith('#') ? tintKey(it.i) : '#5aa9ee'"
                    :label="t('Custom color')"
                    @update:model-value="setTint(it.i, $event)"
                  /><span>{{ t('Custom color') }}</span></label
                >
                <button
                  class="btn clear"
                  style="align-self: flex-start; height: 30px; padding: 0 6px"
                  @click="resetTint(it.i)"
                >
                  {{ t('Default') }}
                </button>
              </div>
            </div>
          </div>
        </GridItem>
      </GridLayout>
      <div v-else class="col" style="gap: 20px">
        <SortList
          v-if="state.editDash"
          class="mlist"
          :model-value="column"
          :item-key="(it) => it.i"
          @update:model-value="setPhoneOrder"
        >
          <template #default="{ item: it }">
            <span class="grow">{{ isCustom(it.i) ? nameOf(it.i) : t(nameOf(it.i)) }}</span>
            <!-- a tabs card: the options of the card its open tab shows, as on the computer -->
            <button
              v-if="tabsActive[it.i] && canEdit(tabsActive[it.i])"
              class="btn ibtn sm"
              :aria-label="t('Options {name}', { name: tabName(tabsActive[it.i]) })"
              @click="editFromCard(tabsActive[it.i])"
            >
              <Icon name="gear" :size="16" />
            </button>
            <button v-if="isCustom(it.i)" class="btn ibtn sm" :aria-label="t('Edit')" @click="editCard(it.i)">
              <Icon name="pencil" :size="16" />
            </button>
            <!-- a card's options, as the gear in the computer's Customize (the title bar button can be off) -->
            <button
              v-else-if="MODULES[it.i]?.opts"
              class="btn ibtn sm"
              :aria-label="t('Options {name}', { name: t(nameOf(it.i)) })"
              @click="optsFor = it.i"
            >
              <Icon name="gear" :size="16" />
            </button>
            <!-- takes the card off the phone only; the computer's grid keeps it, Add card brings it back -->
            <button class="btn clear ibtn sm" :aria-label="t('Take off the phone')" @click="togglePhoneCard(it.i)">
              <Icon name="x" :size="18" />
            </button>
          </template>
        </SortList>
        <template v-else v-for="it in column" :key="it.i">
          <div class="cell mcell" :class="{ collapsed: folded(it.i) }">
            <CellScope
              :id="it.i"
              :can="canCollapse(it.i)"
              :collapsed="isCollapsed(it.i)"
              :edit="canEdit(it.i) ? (isCustom(it.i) ? 'pencil' : 'gear') : ''"
              @toggle="toggleCollapse(it.i)"
              @edit="editFromCard(it.i)"
            >
              <CustomCard
                v-if="isCustom(it.i)"
                :id="it.i"
                :style="folded(it.i) ? null : { minHeight: (fullH[it.i] || it.h) * 40 + 'px' }"
                @edit="editCard"
              />
              <component
                v-else
                :is="MODULES[it.i].c"
                :style="
                  folded(it.i)
                    ? null
                    : { [MODULES[it.i].fixed ? 'height' : 'minHeight']: (fullH[it.i] || it.h) * 40 + 'px' }
                "
              />
            </CellScope>
          </div>
        </template>
      </div>
    </div>
  </div>

  <Modal v-if="optsFor === 'macros'" :title="t('Macros card')" width="1180px" @close="optsFor = null">
    <div class="mod2">
      <div class="col mset">
        <div class="row" style="justify-content: space-between">
          <b>{{ t('View') }}</b>
          <div class="seg" style="width: 220px">
            <button :class="{ on: mo.view !== 'list' }" @click="mo.view = 'buttons'">{{ t('Buttons') }}</button>
            <button :class="{ on: mo.view === 'list' }" @click="mo.view = 'list'">{{ t('List') }}</button>
          </div>
        </div>
        <div v-if="mo.view !== 'list'" class="row" style="justify-content: space-between">
          <div class="col" style="gap: 2px">
            <b>{{ t('Scroll instead of shrinking') }}</b
            ><span class="mu" style="font-size: 12.5px">{{
              t('Off: buttons shrink so all macros fit the card. On: buttons keep their size and the card scrolls.')
            }}</span>
          </div>
          <Toggle
            :model-value="mo.scroll !== false"
            :label="t('Scroll')"
            @update:model-value="(v) => (mo.scroll = v)"
          />
        </div>
        <div class="row" style="justify-content: space-between">
          <b>{{ t('Show hidden macros (starting with _)') }}</b
          ><Toggle v-model="mo.showHidden" :label="t('Show hidden macros')" />
        </div>
        <span class="lbl">{{
          t(
            'Drag to change the order. A name typed here is shown instead of the macro name, a description is shown when pointing at the button; leave them empty to keep the macro name and the description from the config.',
          )
        }}</span>
        <div class="row" style="justify-content: space-between">
          <span class="mu" style="font-size: 12.5px">{{
            t('{n} of {all} macros on the card', { n: allMacros.length - hiddenCount, all: allMacros.length })
          }}</span>
          <button v-if="hiddenCount" class="btn sm" :class="{ on: listHidden }" @click="listHidden = !listHidden">
            <Icon :name="listHidden ? 'eye' : 'eyeoff'" :size="15" />{{
              listHidden ? t('Hide the hidden ones') : t('Show hidden ({n})', { n: hiddenCount })
            }}
          </button>
        </div>
        <div style="max-height: 52vh; overflow: auto">
          <SortList :model-value="listMacros" @update:model-value="setOrder">
            <template #default="{ item: m }">
              <span class="code mname" :class="{ off: (mo.hidden || []).includes(m) }">{{ m }}</span>
              <input
                class="input mlabel"
                :value="mo.labels?.[m] || ''"
                :placeholder="m.replace(/_/g, ' ')"
                :aria-label="t('Name shown for {name}', { name: m })"
                @change="setLabel(m, $event.target.value)"
                @keydown.enter="$event.target.blur()"
              /><input
                class="input mdesc"
                :value="mo.descs?.[m] || ''"
                :placeholder="macroDesc(m, null, state.commands[m]) || t('Description')"
                :aria-label="t('Description of {name}', { name: m })"
                @change="setDesc(m, $event.target.value)"
                @keydown.enter="$event.target.blur()"
              />
              <button
                class="btn clear ibtn sm"
                :aria-label="(mo.hidden || []).includes(m) ? t('Show on the card') : t('Hide from the card')"
                :data-tip="(mo.hidden || []).includes(m) ? t('Show on the card') : t('Hide from the card')"
                @click="toggleMacro(m)"
              >
                <Icon :name="(mo.hidden || []).includes(m) ? 'eyeoff' : 'eye'" :size="16" />
              </button>
            </template>
          </SortList>
        </div>
      </div>
      <!-- the card itself, so every change shows as it is made -->
      <div class="mprev">
        <span class="lbl">{{ t('Preview') }}</span>
        <MacrosCard class="fill" />
      </div>
    </div>
    <template #foot
      ><button class="btn lg acc" @click="optsFor = null">{{ t('Done') }}</button></template
    >
  </Modal>

  <Modal v-if="optsFor === 'printctl'" :title="t('Print controls')" width="460px" @close="optsFor = null">
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Speed and flow one under the other') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('Off: side by side when the card is wide enough. On: always stacked.')
        }}</span>
      </div>
      <Toggle v-model="pco.stack" :label="t('Stacked')" />
    </div>
  </Modal>

  <Modal v-if="optsFor === 'devicesx'" :title="t('Devices Customizable')" width="440px" @close="optsFor = null">
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Title row') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t("The card's title at its top. Off: no title row, for instance in a tabs card where the tab names it.")
        }}</span>
      </div>
      <Toggle :model-value="dxo.title !== false" :label="t('Title row')" @update:model-value="dxo.title = $event" />
    </div>
    <span class="mu" style="font-size: 12.5px">{{
      t('The devices this card lists, in the order it lists them: drag to reorder, switch off to leave one out.')
    }}</span>
    <SortList class="dxl" :model-value="dxList.map((d) => d.id)" @update:model-value="dxo.order = $event">
      <template #default="{ item: id }">
        <span class="grow">{{ prettyName(id) }}</span>
        <Toggle
          :model-value="!(dxo.off || []).includes(id)"
          :label="prettyName(id)"
          @update:model-value="dxToggle(id, $event)"
        />
      </template>
    </SortList>
  </Modal>
  <Modal v-if="optsFor === 'extruderx'" :title="t('Extruder Customizable')" width="440px" @close="optsFor = null">
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Title row') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t(
            "The card's title and temperature at its top. Off: no title row, for instance in a tabs card where the tab names it.",
          )
        }}</span>
      </div>
      <Toggle :model-value="exo.title !== false" :label="t('Title row')" @update:model-value="exo.title = $event" />
    </div>
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Flow') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('The flow slider (not shown anyway when a Print controls card is on the dashboard).')
        }}</span>
      </div>
      <Toggle :model-value="exo.flow !== false" :label="t('Flow')" @update:model-value="exo.flow = $event" />
    </div>
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Firmware retraction') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('Retract length and speed, unretract extra and speed (when Klipper has firmware retraction).')
        }}</span>
      </div>
      <Toggle
        :model-value="exo.retraction !== false"
        :label="t('Firmware retraction')"
        @update:model-value="exo.retraction = $event"
      />
    </div>
  </Modal>
  <Modal v-if="optsFor === 'printplus'" :title="t('More print controls')" width="460px" @close="optsFor = null">
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Sliders') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('Speed and flow with sliders, as on the Print controls card. Off: -/+ only, shorter.')
        }}</span>
      </div>
      <Toggle v-model="ppo.sliders" :label="t('Sliders')" />
    </div>
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Speed and flow one under the other') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('Off: side by side when the card is wide enough. On: always stacked.')
        }}</span>
      </div>
      <Toggle v-model="ppo.stack" :label="t('Stacked')" />
    </div>
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Live Z') }}</b
        ><span class="mu" style="font-size: 12.5px">{{ t('The Z offset with its baby steps.') }}</span>
      </div>
      <Toggle :model-value="ppo.livez !== false" :label="t('Live Z')" @update:model-value="ppo.livez = $event" />
    </div>
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Extruder') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('Extrude and retract with a length and speed (while paused or idle).')
        }}</span>
      </div>
      <Toggle :model-value="ppo.extrude !== false" :label="t('Extruder')" @update:model-value="ppo.extrude = $event" />
    </div>
    <div class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t('Live Z or extruder by print state') }}</b
        ><span class="mu" style="font-size: 12.5px">{{
          t('Live Z while printing, the extruder when paused, cancelled or idle, in the same place. Off: both.')
        }}</span>
      </div>
      <Toggle
        :model-value="ppo.byState === true"
        :label="t('Live Z or extruder by print state')"
        @update:model-value="ppo.byState = $event"
      />
    </div>
  </Modal>

  <Modal v-if="optsFor === 'idex'" :title="t('IDEX filament')" width="440px" @close="optsFor = null">
    <div v-for="[k, l] in ixParts" :key="k" class="row" style="justify-content: space-between">
      <b>{{ t(l) }}</b>
      <Toggle :model-value="idexShows(ixo, k)" :label="t(l)" @update:model-value="ixo[k] = $event" />
    </div>
  </Modal>

  <Modal v-if="optsFor === 'print'" :title="t('Print Status')" width="520px" @close="optsFor = null">
    <div v-for="[k, l, d] in PRINT_PARTS" :key="k" class="row" style="justify-content: space-between">
      <div class="col" style="gap: 2px">
        <b>{{ t(l) }}</b
        ><span v-if="d" class="mu" style="font-size: 12.5px">{{ t(d) }}</span>
      </div>
      <Toggle
        :model-value="k === 'fill' ? !!prto.fill : prto[k] !== false"
        :label="t(l)"
        @update:model-value="prto[k] = $event"
      />
    </div>
    <div class="col" style="gap: 6px">
      <b>{{ t('Numbers') }}</b>
      <span class="mu" style="font-size: 12.5px">{{ t('Drag them into the order the card shows them in.') }}</span>
      <SortList class="pxl" :model-value="prtOrd" @update:model-value="prto.order = $event">
        <template #default="{ item: k }">
          <span class="grow">{{ t(PRINT_LABEL[k]) }}</span>
          <Toggle
            :model-value="(prto.stats || []).includes(k)"
            :label="t(PRINT_LABEL[k])"
            @update:model-value="prtStat(k)"
          />
        </template>
      </SortList>
    </div>
  </Modal>

  <Modal v-if="titleFor" :title="t('Card title')" width="420px" @close="titleFor = null">
    <span class="lbl">{{ t('Shown instead of the name the card comes with. Leave it empty to keep that name.') }}</span>
    <div class="row">
      <button class="btn ibtn" :aria-label="t('Change icon')" @click="iconFor = titleFor">
        <Icon :name="titleFor.icon || 'plus'" :size="20" :style="{ color: titleFor.color || 'var(--mu)' }" />
      </button>
      <input
        v-model="titleFor.name"
        class="input grow"
        :placeholder="t(MODULES[titleFor.id]?.n || '')"
        :aria-label="t('Title')"
        @keydown.enter="saveTitle(false)"
      />
    </div>
    <div class="row" style="justify-content: space-between">
      <button class="btn clear" @click="saveTitle(true)">{{ t('Default') }}</button>
      <div class="row">
        <button v-if="titleFor.icon" class="btn clear" @click="titleFor.icon = ''">{{ t('No icon') }}</button>
        <button class="btn acc" @click="saveTitle(false)">{{ t('Save') }}</button>
      </div>
    </div>
  </Modal>

  <Modal v-if="askReset" :title="t('Reset dashboard?')" @close="askReset = false">
    <p class="mu" style="margin: 0">
      {{
        phoneOnly
          ? t(
              'The phone layout goes back to default: card order, and the cards and tiles left out. The computer layout stays as it is.',
            )
          : t(
              'Layout, top cards and custom cards go back to defaults. The current layout is saved under Restore, so you can go back.',
            )
      }}
    </p>
    <template #foot
      ><button class="btn lg" @click="askReset = false">{{ t('Cancel') }}</button
      ><button class="btn lg dgf" @click="factoryReset">{{ t('Reset') }}</button></template
    >
  </Modal>

  <Modal
    v-if="editing"
    :title="
      editing.data.type === 'btn'
        ? t('Command button')
        : editing.data.type === 'tabs'
          ? t('Tabs')
          : editing.data.type === 'ctl'
            ? t('Controls')
            : t('Macro group')
    "
    :width="editing.data.type === 'ctl' ? '760px' : '620px'"
    @close="editing = null"
  >
    <div class="col">
      <span class="lbl">{{ editing.data.type === 'btn' ? t('Label') : t('Title') }}</span>
      <div class="row">
        <button
          v-if="editing.data.type !== 'btn'"
          class="btn ibtn"
          :aria-label="t('Change icon')"
          @click="iconFor = editing.data"
        >
          <Icon
            :name="editing.data.icon || 'plus'"
            :size="20"
            :style="{ color: editing.data.color || (editing.data.icon ? 'var(--ac)' : 'var(--mu)') }"
          />
        </button>
        <input v-model="editing.data.name" class="input grow" :aria-label="t('Title')" />
      </div>
    </div>
    <template v-if="editing.data.type === 'btn'">
      <div class="row">
        <button class="btn ibtn" :aria-label="t('Change icon')" @click="iconFor = editing.data">
          <Icon :name="editing.data.icon" :size="22" :style="{ color: editing.data.color || 'var(--ac)' }" />
        </button>
        <span class="grow"></span>
        <span class="mu" style="font-size: 13px">{{ t('Highlight') }}</span>
        <Toggle v-model="editing.data.highlight" :label="t('Highlight')" />
      </div>
      <span class="lbl">{{ t('Command') }}</span>
      <!-- several lines run one after another, like a favorite button -->
      <CmdInput
        v-model="editing.data.gcode"
        multiline
        input-class="input"
        :placeholder="t('G-code or macro, e.g. CHAMBER TEMP=50')"
        :aria-label="t('Command')"
      />
      <ButtonParams :b="editing.data" />
    </template>
    <template v-else-if="editing.data.type === 'ctl'">
      <span class="lbl">{{
        t(
          'A slider, a switch or a row of positions reads its state from a printer object and sends a command when moved. A macro with inputs runs one macro with the values typed in.',
        )
      }}</span>
      <SortList v-model="editing.data.controls" :item-key="(ct) => ct.id">
        <template #default="{ item: ct, index: k }">
          <ControlEditor :ct="ct" @icon="iconFor = $event" @remove="editing.data.controls.splice(k, 1)" />
        </template>
      </SortList>
      <button class="btn" style="align-self: flex-start" @click="addControl">
        <Icon name="plus" :size="16" />{{ t('Add control') }}
      </button>
    </template>
    <template v-else-if="editing.data.type === 'tabs'">
      <span class="lbl">{{
        t('Each tab shows one card. A card put in here leaves the dashboard grid; Add card brings it back.')
      }}</span>
      <SortList v-model="editing.data.tabs" :item-key="(tb) => tb.id">
        <template #default="{ item: tb, index: k }">
          <button
            class="btn ibtn"
            style="width: 40px; height: 40px; flex: none"
            :aria-label="t('Change icon')"
            @click="iconFor = tb"
          >
            <Icon :name="tb.icon || 'layers'" :size="20" />
          </button>
          <select v-model="tb.card" class="input" style="flex: 1; min-width: 0" :aria-label="t('Card')">
            <option v-for="o in tabChoices" :key="o.id" :value="o.id">{{ o.name }}</option>
          </select>
          <input
            v-model="tb.label"
            class="input"
            style="width: 130px"
            :placeholder="tabChoices.find((o) => o.id === tb.card)?.name || t('Tab name')"
            :aria-label="t('Tab name')"
          />
          <button
            class="btn clear ibtn sm"
            :class="{ on: editing.data.active === k }"
            :aria-label="t('Open this tab first')"
            :data-tip="t('Open this tab first')"
            @click="editing.data.active = k"
          >
            <Icon name="star" :size="16" />
          </button>
          <button class="btn clear ibtn sm" :aria-label="t('Remove tab')" @click="editing.data.tabs.splice(k, 1)">
            <Icon name="trash" :size="16" />
          </button>
        </template>
      </SortList>
      <button class="btn" style="align-self: flex-start" @click="addTab">
        <Icon name="plus" :size="16" />{{ t('Add tab') }}
      </button>
    </template>
    <template v-else>
      <div class="row" style="justify-content: space-between">
        <b>{{ t('View') }}</b>
        <div class="seg" style="width: 300px">
          <button :class="{ on: !['wide', 'list'].includes(editing.data.view) }" @click="editing.data.view = 'buttons'">
            {{ t('Square') }}
          </button>
          <button :class="{ on: editing.data.view === 'wide' }" @click="editing.data.view = 'wide'">
            {{ t('Wide') }}
          </button>
          <button :class="{ on: editing.data.view === 'list' }" @click="editing.data.view = 'list'">
            {{ t('List') }}
          </button>
        </div>
      </div>
      <SortList v-model="editing.data.buttons" :item-key="(b) => b._k">
        <template #default="{ item: b, index: k }">
          <div class="be">
            <div class="row" style="gap: 8px">
              <button
                class="btn ibtn"
                style="width: 40px; height: 40px; flex: none"
                :aria-label="t('Change icon')"
                @click="iconFor = b"
              >
                <Icon :name="b.icon || 'star'" :size="20" :style="{ color: b.color || 'var(--ac)' }" />
              </button>
              <input
                v-model="b.name"
                class="input"
                style="width: 130px"
                :placeholder="t('Macro name')"
                :aria-label="t('Button name')"
              />
              <CmdInput v-model="b.gcode" input-class="input" :placeholder="t('command')" :aria-label="t('Command')" />
              <Toggle v-model="b.highlight" :label="t('Highlight')" />
              <button
                class="btn clear ibtn sm"
                :aria-label="t('Remove button')"
                @click="editing.data.buttons.splice(k, 1)"
              >
                <Icon name="trash" :size="16" />
              </button>
            </div>
            <ButtonParams :b="b" />
          </div>
        </template>
      </SortList>
      <button
        class="btn"
        style="align-self: flex-start"
        @click="editing.data.buttons.push(keyed({ name: '', icon: 'star', gcode: '', highlight: false }))"
      >
        <Icon name="plus" :size="16" />{{ t('Add button') }}
      </button>
    </template>
    <template #foot
      ><button
        class="btn lg dg"
        style="margin-right: auto"
        @click="
          removeCard(editing.id);
          editing = null;
        "
      >
        {{ t('Delete card') }}</button
      ><button class="btn lg" @click="editing = null">{{ t('Cancel') }}</button
      ><button class="btn lg acc" @click="saveCard">{{ t('Save') }}</button></template
    >
  </Modal>
  <IconPicker
    v-if="iconFor"
    :icon="iconFor.icon"
    :color="iconFor.color"
    @pick="iconFor.icon = $event"
    @color="iconFor.color = $event"
    @close="iconFor = null"
  />
</template>

<style scoped>
.dbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
/* the Devices Customizable options: a row per device, dragged by its handle */
.dxl {
  gap: 4px;
}
.dxl :deep(.sr) {
  gap: 6px;
  padding: 4px 8px 4px 2px;
  background: var(--s1);
  border-radius: 10px;
  font-weight: 600;
  font-size: 13.5px;
}
/* phone Customize: the cards as a list, dragged by the grip into their order */
.mlist {
  gap: 10px;
}
.mlist :deep(.sr) {
  gap: 6px;
  padding: 8px 8px 8px 4px;
  background: var(--s1);
  border-radius: 12px;
  font-weight: 600;
  font-size: 14px;
}
.pxl {
  gap: 4px;
}
.pxl :deep(.sr) {
  gap: 6px;
  padding: 4px 8px 4px 2px;
  background: var(--s1);
  border-radius: 10px;
  font-weight: 600;
  font-size: 13.5px;
}
.dbar .vsep {
  width: 1px;
  height: 24px;
  background: var(--bd);
}
.dbar .seg.dim {
  opacity: 0.55;
}
.mlist :deep(.sr.drag) {
  background: var(--s2);
}
.mlist :deep(.hd) {
  width: 40px;
  height: 40px;
}
/* device tiles: a strip of their own, separated from the cards below by an accent hairline */
.top {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  position: relative;
  z-index: 20;
  padding: 0 0 8px;
}
/* the layout being edited, in words: a short line of its own at the very end of the bar (after the buttons, so
   they keep their row); the printing layout in the heat colour, bar and all */
.lnote {
  order: 99;
  flex-basis: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: -2px;
  color: var(--mu);
  font-size: 12px;
  font-weight: 500;
}
.dbar.prn {
  border-color: var(--heat) !important;
}
.dbar.prn .lnote {
  color: var(--heat);
}
.dbar.prn .lchip {
  color: var(--heat);
  background: color-mix(in srgb, var(--heat) 14%, transparent);
}
.dbar.on {
  padding: 10px 14px;
  background: var(--s1);
  border: 1px solid var(--ac);
  border-radius: 12px;
  position: sticky;
  top: -20px;
  z-index: 30;
}
@media (max-width: 700px) {
  .dbar.on {
    position: static;
    gap: 8px 4px;
    padding: 10px;
  }
  /* phone: the title on its own line, then all the buttons side by side in one row, smaller so they fit */
  .dbar.on > .grow {
    flex-basis: 100%;
    height: 0;
  }
  .dbar.on > .btn,
  .dbar.on > .rel {
    flex: 1 1 auto; /* each as wide as its label, the spare room shared; a long translation shrinks to "…" */
    min-width: 0;
  }
  .dbar.on > .rel > .btn {
    width: 100%;
  }
  .dbar.on > .btn,
  .dbar.on > .rel > .btn {
    height: 34px;
    padding: 0 4px;
    gap: 4px;
    justify-content: center;
    font-size: 12px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dbar.on > .btn :deep(svg),
  .dbar.on > .rel > .btn :deep(svg) {
    width: 14px;
    height: 14px;
    flex-shrink: 0;
  }
}
.mu {
  color: var(--mu);
  font-size: 13px;
}
.be {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.mname {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mname.off {
  color: var(--mu2);
  text-decoration: line-through;
}
.mlabel {
  width: 150px;
  height: 32px;
  font-size: 13px;
}
.mdesc {
  flex: 1;
  min-width: 120px;
  height: 32px;
  font-size: 12.5px;
}
.al {
  gap: 8px;
  font-size: 13px;
  color: var(--mu);
  margin-left: 10px;
  cursor: pointer;
}
:root.ew-lt-1900 .hint {
  display: none;
}
.rel {
  position: relative;
}
.dd {
  position: absolute;
  right: 0;
  top: 40px;
  width: 260px;
  z-index: 40;
  gap: 2px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
  /* a long list (many modules, webcams) scrolls inside the menu instead of running off the bottom of the window */
  max-height: calc(100dvh - 160px); /* vFitBelow sets the exact room below the button */
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
}
.dd > * {
  flex-shrink: 0;
}
/* Add card: wide enough for the groups side by side, never wider than the window */
.dd.add {
  width: min(820px, calc(100vw - 24px));
  container-type: inline-size;
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 4px 14px;
  align-items: start;
}
.grp,
.grp .items {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.grp .items {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.grp + .grp {
  border-left: 1px solid var(--bd);
  padding-left: 14px;
}
@container (max-width: 620px) {
  .cols {
    grid-template-columns: minmax(0, 1fr);
  }
  .grp + .grp {
    border-left: none;
    padding-left: 0;
    border-top: 1px solid var(--bd);
    padding-top: 8px;
  }
}
@container (max-width: 380px) {
  .grp .items {
    grid-template-columns: minmax(0, 1fr);
  }
}
.di {
  justify-content: flex-start;
  height: auto;
  min-height: 36px;
  padding-block: 7px;
  color: var(--tx);
  /* a long name wraps onto a second line instead of making the menu scroll sideways */
  white-space: normal;
  text-align: left;
  line-height: 1.25;
}
.di > svg {
  flex-shrink: 0;
}
.grid-host {
  min-width: 0;
}
.grid {
  margin: 0;
}
:root.compact .top {
  padding-bottom: 0;
}
/* the dashboard sits closer to the top bar and its rows closer together than other pages */
.page.dash {
  gap: 12px;
}
.page.dash > :first-child {
  margin-top: -12px;
}
/* under 1100 px the page has only 10 px above it (App.vue), so pulling the first row up would push the tiles'
   top edge under the favorites bar */
@media (max-width: 1100px) {
  .page.dash > :first-child {
    margin-top: 0;
  }
}
.cell {
  position: relative;
  height: 100%;
  container: cell / inline-size; /* narrow cards adapt their header below */
}
/* Header actions are controls, not optional decoration: wrap instead of clipping.
   Keep their labels and the fold button reachable even in a very narrow card. */
.cell :deep(.card-h) {
  flex-wrap: wrap;
  height: auto;
  position: static !important; /* a tall wrapped header must scroll away so body controls remain reachable */
}
.cell :deep(.card-h h2) {
  min-width: 0;
  overflow-wrap: anywhere;
}
.cell :deep(.card-h > .acts) {
  min-width: 0;
  max-width: 100%;
  flex-wrap: wrap;
  flex-shrink: 1;
  overflow: visible;
}
.cell :deep(.card-h > .acts > *) {
  flex-shrink: 0;
}
/* folded: only the title and the chevron, the header buttons go too */
.cell.collapsed > :deep(.card > .card-h > .acts),
.cell.collapsed > :deep(.fill > .card-h > .acts) {
  display: none;
}

/* customizing: the card's own header buttons step aside for the edit tools (they would sit under them) */
.editing .cell > :deep(.card > .card-h > :not(:first-child)),
.editing .cell > :deep(.fill > .card-h > :not(:first-child)) {
  visibility: hidden;
}
.tools {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 5;
  display: flex;
  gap: 4px;
}
.cell.collapsed > :deep(.card > *:not(.card-h)),
.cell.collapsed > :deep(.fill > *:not(.card-h)) {
  display: none !important;
}
.cell.collapsed > :deep(.card),
.cell.collapsed > :deep(.fill) {
  justify-content: center;
  overflow: hidden;
  padding: 0 !important; /* the title bar is the whole card: no strip of card body under it */
  gap: 0;
}
.cell.collapsed > :deep(.card > .card-h),
.cell.collapsed > :deep(.fill > .card-h) {
  margin: 0 !important;
  flex: 1;
  min-height: 0 !important;
  position: static !important;
  border-radius: inherit !important;
  padding-left: 12px;
  flex-wrap: nowrap;
  overflow: hidden;
}
.cell.collapsed :deep(.card-h > h2) {
  flex: 1 1 0;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cell.collapsed :deep(.card-h > .chip),
.cell.collapsed :deep(.card-h [data-opt]) {
  display: none;
}
.cell :deep(.card-h > .cce) {
  flex-shrink: 0;
}
/* The cards are placed with top / left, not transforms, and get no layer of their own: on a layer (translate3d,
   will-change) Chrome rasterises the text once, and with the interface scale or the dashboard's own fit (CSS zoom)
   at a fraction the text came out blurry, sharp again only at some zoom levels. */
.mcell {
  height: auto;
}
.tools .btn {
  background: var(--s1);
}
/* compact cards have a 34 px title bar: smaller edit buttons that stay inside it */
:root.compact .tools {
  top: 4px;
  right: 6px;
}
:root.compact .tools .btn.ibtn.sm {
  width: 26px;
  height: 26px;
}
:root.compact .tools .cp {
  top: 32px;
}
/* a small card: smaller edit buttons, so they do not cover what is inside */
@container cell (max-width: 260px) {
  .tools {
    top: 4px;
    right: 4px;
    gap: 2px;
  }
  .tools .btn.ibtn.sm {
    width: 22px !important;
    height: 22px !important;
  }
  .tools .btn.ibtn.sm :deep(svg) {
    width: 12px;
    height: 12px;
  }
}
.sw i {
  width: 16px;
  height: 16px;
  border-radius: 8px;
  display: block;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.18);
}
.cp {
  position: absolute;
  top: 40px;
  right: 0;
  width: 232px;
  padding: 14px;
  gap: 10px;
  z-index: 60;
  background: var(--s1) !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
  cursor: default;
}
.cps {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
}
.dot {
  width: 28px;
  height: 28px;
  border-radius: 14px;
  border: 2px solid transparent;
  padding: 0;
}
.dot.on {
  border-color: var(--tx);
}
.dot.none {
  background: var(--s2);
  background-image: linear-gradient(135deg, transparent 45%, var(--mu2) 45%, var(--mu2) 55%, transparent 55%);
}
.cpc {
  gap: 10px;
  font-size: 13px;
  cursor: pointer;
}
.cpc input {
  width: 34px;
  height: 28px;
  border: none;
  padding: 0;
  background: none;
  cursor: pointer;
}
.grid :deep(.vgl-item:has(.cpop, .pp, .dd)) {
  z-index: 40;
}
/* a pop-up inside a card must not be clipped by the card's own scroll box */
.grid :deep(.cell > .card:has(.pp, .dd)) {
  overflow: visible;
}
.editing :deep(.card) {
  border-style: dashed;
  border-color: var(--mu2);
}
.editing :deep(.vgl-item) {
  cursor: move;
}
/* while customizing the whole card is a drag handle: its own buttons, sliders and fields stay inert. `.card` too:
   the print card and the cards the user made have more than one root, so `fill` never reaches them, and Pause on
   the print card was live while arranging */
.editing .cell > :deep(.card),
.editing .cell > :deep(.fill) {
  pointer-events: none;
  user-select: none;
}
/* the tabs of a tabs card still switch, so each of its cards can be looked at while arranging */
.editing .cell > :deep(.card.tc > .card-h .tabs) {
  pointer-events: auto;
}
.editing .tools {
  pointer-events: auto;
}
.editing :deep(.card-h .acts) {
  visibility: hidden;
}
/* a card without a header (System loads) makes room at the top for the edit buttons instead of sitting under them */
.editing :deep(.cell > .card:not(:has(> .card-h))) {
  padding-top: 44px !important; /* over the compact-mode card padding */
}
.editing :deep(.vgl-item__resizer) {
  width: 22px;
  height: 22px;
}
.editing :deep(.vgl-item__resizer::before) {
  border-color: var(--ac);
  border-right-width: 3px;
  border-bottom-width: 3px;
}
.grid :deep(.vgl-item--placeholder) {
  background: var(--ac);
  opacity: 0.15;
  border-radius: 12px;
}
.grid :deep(.vgl-item__resizer) {
  display: none;
}
.grid.editing :deep(.vgl-item__resizer) {
  display: block;
}
/* resize corners */
.rz {
  position: absolute;
  width: 22px;
  height: 22px;
  z-index: 6;
  touch-action: none;
}
.rz::before {
  content: '';
  position: absolute;
  width: 9px;
  height: 9px;
  border: 0 solid var(--ac);
}
.rz.tl {
  left: 0;
  top: 0;
  cursor: nwse-resize;
}
.rz.tl::before {
  left: 4px;
  top: 4px;
  border-left-width: 3px;
  border-top-width: 3px;
}
.rz.tr {
  right: 0;
  top: 0;
  cursor: nesw-resize;
}
.rz.tr::before {
  right: 4px;
  top: 4px;
  border-right-width: 3px;
  border-top-width: 3px;
}
.rz.br {
  right: 0;
  bottom: 0;
  cursor: nwse-resize;
}
.rz.br::before {
  right: 4px;
  bottom: 4px;
  border-right-width: 3px;
  border-bottom-width: 3px;
}
.rz.bl {
  left: 0;
  bottom: 0;
  cursor: nesw-resize;
}
.rz.bl::before {
  left: 4px;
  bottom: 4px;
  border-left-width: 3px;
  border-bottom-width: 3px;
}
.ig {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 6px;
}
.mod2 {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 20px;
  align-items: start;
}
.mset {
  gap: 12px;
  min-width: 0;
}
.mprev {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: min(520px, 62vh);
}
.mprev > .fill {
  flex: 1;
  min-height: 0;
}
@media (max-width: 1000px) {
  .mod2 {
    grid-template-columns: minmax(0, 1fr);
  }
  .mprev {
    display: none;
  }
}
</style>
