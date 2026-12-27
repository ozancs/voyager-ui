<script setup>
// Top bar: printer name and logo, the printer state with the loaded file (while a print runs the job moves to the
// PrintBar band underneath), search, Save Config, upload & print, notifications, customize, settings, power menu
// and E-STOP.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { UPLOAD_ACCEPT, isGcodeFile } from '../gcode3mf';
import Icon from './Icon.vue';
import Logo from './Logo.vue';
import Modal from './Modal.vue';
import Popover from './Popover.vue';
import { printerList, currentPrinter, selectPrinter, ownEntryId } from '../printers';
import { listIconUrl } from '../printerIcon';
import { heatEta, fmtEta } from '../heatEta';
import PowerList from './PowerList.vue';
import { powerAsk, flipPower, powerBusy } from '../power';
import LockButton from './LockButton.vue';
import JobMenu from './JobMenu.vue';
import TopTabs from './TopTabs.vue';
import HeaterTarget from './HeaterTarget.vue';
import SensorIcon from './SensorIcon.vue';
import { sortSensors } from '../sensorStyle';
import { topTempsShown } from '../topTemps';
const pAsk = computed(() => powerAsk.value);
const closeAsk = () => (powerAsk.value = null);
import {
  state,
  S,
  printState,
  isPrinting,
  progress,
  printTimes,
  fmtTime,
  gcode,
  toast,
  printerName,
  dismiss,
  dismissAll,
  prettyName,
  restartKlipper,
  activeExtruder,
  tempSensors,
  layerInfo,
  fmtClock,
  isPhone,
} from '../store';
import { api } from '../api/moonraker';
import { go } from '../router';
import { t } from '../i18n';
import { printPreview, PREVIEW } from '../printPreview';
import TopSpark from './TopSpark.vue';
import { startPrint, uploadName } from '../preprint';
import { activity } from '../activity';

const emit = defineEmits(['exclude', 'menu']);
// the printer name and switcher; off when the full height side menu has them (App.vue)
// tabs: the Top tabs menu style, the pages as pills in this bar and the buttons as icons
const props = defineProps({ brand: { type: Boolean, default: true }, tabs: Boolean, dock: Boolean });
// a print shown in the bar itself: when moved up, and always with the bottom dock menu (the bar is the print's)
const pillTop = computed(() => isPrinting.value && (props.dock || state.settings.printBar === 'top'));
const etaTxt = computed(() => (printTimes.value.eta ? fmtClock(printTimes.value.eta) : '--'));
const fileInput = ref(null);
const uploading = ref(null);
const showBell = ref(false);
const showPower = ref(false);
const showMore = ref(false); // narrow screens: search, upload, save config, customize, settings, power
const confirm = ref(null);
const thumb = computed(() => {
  const m = state.currentMeta;
  if (!m?.thumbnails?.length) return null;
  const t = [...m.thumbnails].sort((a, b) => b.width - a.width)[0];
  const fn = S('print_stats').filename || '';
  const dir = fn.split('/').slice(0, -1).join('/');
  return api.fileUrl('gcodes', (dir ? dir + '/' : '') + t.relative_path);
});
async function reprint() {
  const f = S('print_stats').filename;
  if (f) startPrint(f, { reprint: true });
}

const stateColor = computed(
  () => ({ printing: 'var(--ok)', paused: 'var(--wn)', cancelled: 'var(--dg)' })[printState.value] || null,
);
const label = computed(() => {
  if (!state.connected) return t('Disconnected');
  if (!state.klippyKnown) return t('Connecting…');
  if (state.klippy !== 'ready') return t('Klipper {state}', { state: state.klippy });
  if (activity.value) return activity.value.title; // no print, but homing, heating, a macro running...
  return t(printState.value.charAt(0).toUpperCase() + printState.value.slice(1));
});
const savePending = computed(() => S('configfile').save_config_pending);
// each screen picks which of these two buttons its top bar shows (Settings > Appearance > Top bar)
const showSave = computed(() => {
  const m = state.settings.topSave || 'always';
  return m === 'always' ? !props.tabs || savePending.value : m === 'pending' && savePending.value;
});
const showUpload = computed(() => state.settings.topUpload !== false);
// a power device picked in Settings, switched from its own button here instead of through the power menu
const quickPower = computed(() => state.power.find((d) => d.device === state.settings.topPower) || null);
// against accidental presses it switches only when held for a second (it fills up meanwhile); a short tap only says so
const HOLD_MS = 1000;
const qpHold = ref(false);
let qpT = null;
function qpDown(e) {
  if (e.button > 0 || !quickPower.value) return;
  qpHold.value = true;
  clearTimeout(qpT);
  qpT = setTimeout(() => {
    qpHold.value = false;
    qpT = null;
    flipPower(quickPower.value, quickPower.value.status !== 'on');
  }, HOLD_MS);
}
function qpUp() {
  if (!qpT) return;
  clearTimeout(qpT);
  qpT = null;
  qpHold.value = false;
  toast(t('Hold the button for a second to switch {name}', { name: prettyName(quickPower.value.device) }), 'info');
}
function qpCancel() {
  clearTimeout(qpT);
  qpT = null;
  qpHold.value = false;
}
const active = isPrinting; // the job itself is in the PrintBar band while it runs
// the example print while the printing layout is edited (printPreview.js), and the progress the pill shows
const pvOn = computed(() => printPreview.value && !active.value && state.settings.topPrint !== false);
// not on a phone: the top bar has no room there, and the print bar under it stays
const showProg = computed(
  () => (active.value || pvOn.value) && state.settings.topPrint !== false && !isPhone.value && !activity.value,
);
// rounded to 0.1 %: the pill (and its width transition) changes only when the shown progress does, not on every
// status update
const shownProg = computed(() => Math.round((pvOn.value ? PREVIEW.progress : progress.value) * 1000) / 1000);
const here = location.host;
const hostName = currentPrinter()?.host || here;
// printer switcher next to the name
const printers = printerList;
const curId = currentPrinter()?.id || '';
const ownId = computed(ownEntryId); // a saved entry for this page's machine replaces "This address"
const isCur = (id) => id === curId || (!curId && id === ownId.value);
// the hotend or bed temperature clicked in the bar: its target pop-up, on every page
const heatOpen = ref(null); // { h, el }
const pmOpen = ref(false);
const pmBtn = ref(null);
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

async function onFile(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  // only files the printer can print: anything else would be uploaded and then sit in the folder unseen
  if (!isGcodeFile(f.name))
    return toast(t('{name} is not a G-code file, so it was not uploaded.', { name: f.name }), 'warn');
  const name = await uploadName(f.name);
  if (!name) return;
  uploading.value = 0;
  try {
    // uploaded first, then started through the pre-print check
    await api.upload(f, { name, onProgress: (p) => (uploading.value = p) });
    toast(t('{name} uploaded', { name }));
    uploading.value = null;
    await startPrint(name, { confirm: false });
  } catch (err) {
    toast(t('Upload failed: {msg}', { msg: err.message }), 'error');
  }
  uploading.value = null;
}
// a G-code file dropped on Upload & Print: the same as picking it
const dropOn = ref(false);
function onDrop(e) {
  dropOn.value = false;
  const f = e.dataTransfer?.files?.[0];
  if (f && uploading.value === null) onFile({ target: { files: [f], value: '' } });
}
async function estop() {
  try {
    await api.call('printer.emergency_stop');
  } catch (e) {
    toast(e.message, 'error');
  }
}
const POWER = [
  { k: 'restart', label: 'Restart Klipper', icon: 'restart', run: () => restartKlipper(false, { force: true }) },
  { k: 'fw', label: 'Firmware Restart', icon: 'bolt', run: () => restartKlipper(true, { force: true }) },
  { k: 'moon', label: 'Restart Moonraker', icon: 'refresh', run: () => api.call('server.restart') },
  { k: 'reboot', label: 'Reboot Host', icon: 'rot', confirm: true, run: () => api.call('machine.reboot') },
  {
    k: 'off',
    label: 'Shutdown Host',
    icon: 'power',
    confirm: true,
    danger: true,
    run: () => api.call('machine.shutdown'),
  },
];
// the temperatures picked in Settings > Appearance > Top bar: the hotend and bed, then the others with their name
const topShown = computed(() =>
  topTempsShown(
    state.settings.topTemps,
    sortSensors(tempSensors.value, state.settings.sensorOrder),
    state.objects,
    activeExtruder.value,
  ),
);
const topHeaters = computed(() => topShown.value.main);
const topExtra = computed(() => topShown.value.extra);
// under the printer name (top tabs) there is room for three
const topShort = computed(() => [...topHeaters.value, ...topExtra.value].slice(0, 3));
const isHeater = (h) => (S('heaters').available_heaters || []).includes(h);
// Other services Moonraker may restart (KlipperScreen, crowsnest, Obico...): read once when a power menu opens.
// Klipper and Moonraker have their own entries above.
const services = ref([]);
let svcRead = false;
async function readServices() {
  if (svcRead) return;
  svcRead = true;
  try {
    const si = (await api.call('machine.system_info')).system_info;
    services.value = (si?.available_services || []).filter((n) => !/^(klipper|moonraker)$/i.test(n));
  } catch {
    svcRead = false;
  }
}
watch([showPower, showMore], ([a, b]) => (a || b) && readServices());
const powerItems = computed(() => [
  ...POWER.slice(0, 3),
  ...services.value.map((n) => ({
    k: 'svc:' + n,
    label: t('Restart {name}', { name: n }),
    icon: 'refresh',
    run: () => api.call('machine.services.restart', { service: n }),
  })),
  ...POWER.slice(3),
]);
// a long printer name slides back and forth instead of being cut off
const nameEl = ref(null);
const over = ref(0);
function measureName() {
  const el = nameEl.value;
  if (!el) return;
  over.value = Math.max(0, el.scrollWidth - el.clientWidth);
}
onMounted(() => {
  nameRo = new ResizeObserver(measureName);
  document.fonts?.ready.then(measureName);
});
// the name is not there while the side menu shows it: watch it whenever it comes
watch(nameEl, (el, old) => {
  if (old) nameRo?.unobserve(old);
  if (el) {
    nameRo?.observe(el);
    measureName();
  }
});
onBeforeUnmount(() => nameRo?.disconnect());
let nameRo;
watch(printerName, () => nextTick(measureName));
function customize() {
  go('dashboard');
  state.dashEditReq = Date.now();
}
function doPower(p) {
  showPower.value = false;
  if (p.confirm || active.value) confirm.value = p;
  else p.run().catch?.((e) => toast(e.message, 'error'));
}
function runConfirmed() {
  const p = confirm.value;
  confirm.value = null;
  Promise.resolve(p.run()).catch((e) => toast(e.message, 'error'));
}

// A dialog (or Ctrl+K, a probe or bed screw dialog) dims the page and catches every click outside itself, the top
// bar included. E-STOP must still work then: while any overlay is open the bar comes above it, dimmed by its own
// shade, with only E-STOP lit and clickable.
const ovOpen = ref(false);
let ovObs;
onMounted(() => {
  const check = () => (ovOpen.value = !!document.querySelector('.ov'));
  ovObs = new MutationObserver(check);
  ovObs.observe(document.body, { childList: true, subtree: true });
  check();
});
onBeforeUnmount(() => ovObs?.disconnect());
// where the bar ends (--tb-bottom): a dialog's backdrop leaves this much room at the top, so the bar over it never
// covers the dialog's own close button (a full screen dialog on a phone starts right under it)
const tbEl = ref(null);
let tbObs;
onMounted(() => {
  const set = () => {
    const e = tbEl.value;
    if (e) document.documentElement.style.setProperty('--tb-bottom', e.offsetTop + e.offsetHeight + 'px');
  };
  tbObs = new ResizeObserver(set);
  tbObs.observe(tbEl.value);
  set();
});
onBeforeUnmount(() => tbObs?.disconnect());
</script>

<template>
  <header ref="tbEl" class="tb" :class="{ pilled: pillTop, ovup: ovOpen, tabs, dock }">
    <button class="menu btn clear ibtn" :aria-label="t('Menu')" @click="emit('menu')">
      <Icon name="menu" :size="22" />
    </button>
    <template v-if="brand">
      <a class="brand" href="#/dashboard">
        <Logo :size="40" own />
        <div class="col" style="gap: 0; min-width: 0">
          <b ref="nameEl" class="pn" :class="{ marq: over > 0 }" :style="{ '--ov': over + 'px' }"
            ><span>{{ printerName }}</span></b
          ><span v-if="!tabs || state.klippy !== 'ready' || !topShort.length" class="mono mu" style="font-size: 11px">{{
            hostName
          }}</span
          ><!-- top tabs: the hotend and bed under the name, where the address is otherwise (it shows on hover) -->
          <span v-else class="mono bt" :title="hostName"
            ><span v-for="h in topShort" :key="h" :class="{ hot: S(h).target > 0 }" :title="prettyName(h)"
              ><SensorIcon :name="h" :size="12" />{{
                S(h).temperature != null ? S(h).temperature.toFixed(0) + '°' : '--'
              }}<small v-if="S(h).target > 0">/{{ S(h).target.toFixed(0) }}</small></span
            ></span
          >
        </div>
      </a>
      <button
        ref="pmBtn"
        class="btn clear ibtn sm pmb"
        :class="{ on: pmOpen }"
        :aria-label="t('Printers')"
        :data-tip="t('Printers')"
        @click.stop="pmOpen = !pmOpen"
      >
        <Icon name="down" :size="16" :stroke="2.4" />
      </button>
      <Popover v-if="pmOpen" :anchor="pmBtn" :width="280" @close="pmOpen = false">
        <button
          v-if="printers.length"
          class="btn clear pmi all"
          @click="
            pmOpen = false;
            go('fleet');
          "
        >
          <Icon name="grid" :size="15" /><span class="grow">{{ t('All printers') }}</span
          ><span class="mono mu">{{ printers.length + (ownId == null ? 1 : 0) }}</span>
        </button>
        <button
          v-if="ownId == null"
          class="btn clear pmi"
          :class="{ cur: !curId }"
          :disabled="!curId"
          @click="selectPrinter('')"
        >
          <img v-if="listIconUrl('')" class="pmic" :src="listIconUrl('')" alt="" /><Logo v-else :size="22" />
          <span class="grow">{{ t('This address') }}</span
          ><span class="mono mu">{{ here }}</span>
        </button>
        <button
          v-for="p in printers"
          :key="p.id"
          class="btn clear pmi"
          :class="{ cur: isCur(p.id) }"
          :disabled="isCur(p.id)"
          @click="selectPrinter(p.id)"
        >
          <img v-if="listIconUrl(p.id)" class="pmic" :src="listIconUrl(p.id)" alt="" /><Logo v-else :size="22" />
          <span class="grow">{{ p.name }}</span
          ><span class="mono mu">{{ p.host }}</span>
        </button>
        <button
          class="btn clear pmi"
          @click="
            pmOpen = false;
            state.printersOpen = true;
          "
        >
          <Icon name="gear" :size="15" /><span class="grow">{{ t('Manage printers') }}</span>
        </button>
      </Popover>
    </template>
    <TopTabs v-if="tabs" />
    <!-- a running print: in its own band under the top bar by default; "moved up" it is this compact pill -->
    <template v-if="pillTop">
      <div v-if="!tabs" class="grow"></div>
      <div class="pill job" :style="{ '--pst': stateColor }">
        <div class="pth">
          <img v-if="thumb && S('print_stats').filename" :src="thumb" alt="" /><Icon
            v-else
            name="cube"
            :size="20"
            :stroke="1.8"
          />
        </div>
        <div class="col jc">
          <div class="row" style="gap: 8px; min-width: 0">
            <b class="st">{{ label }}</b>
            <span class="mono st2">{{ (progress * 100).toFixed(1) }}%</span>
            <span class="mono fn jf">{{ (S('print_stats').filename || '').split('/').pop() }}</span>
          </div>
          <div class="bar state" style="height: 4px">
            <div :style="{ width: progress * 100 + '%' }"></div>
          </div>
        </div>
        <span v-if="dock" class="mono meta jl">{{ t('Layer {cur}/{total}', layerInfo.labels) }}</span>
        <span class="mono meta jl">{{ t('Left {time}', { time: fmtTime(printTimes.left) }) }}</span>
        <span v-if="dock" class="mono meta jl">{{ t('ETA {time}', { time: etaTxt }) }}</span>
        <button
          v-if="!dock"
          class="btn ibtn jb"
          :aria-label="t('Move the print down into its own bar')"
          :data-tip="t('Move the print down into its own bar')"
          @click="state.settings.printBar = 'band'"
        >
          <Icon name="down" :size="16" :stroke="2.4" />
        </button>
        <JobMenu @exclude="emit('exclude')" />
      </div>
      <div v-if="!tabs" class="grow"></div>
    </template>
    <!-- printing with the print shown elsewhere only (Settings > Appearance > Top bar off): the space stays free -->
    <div v-else-if="active && (state.settings.topPrint === false || isPhone)" :class="{ grow: !tabs }"></div>
    <!-- the printer's state and file; while printing (or the example print while the printing layout is edited) it
         is the print's progress bar too, with the percentage at its end -->
    <div
      v-else
      class="pill"
      :class="{
        'state-tint': !!stateColor && !activity && state.connected && state.klippy === 'ready',
        prog: showProg,
      }"
      :style="{ '--pst': pvOn ? 'var(--ok)' : stateColor, '--p': shownProg * 100 + '%' }"
    >
      <!-- behind everything else in the pill: drawn first -->
      <span v-if="showProg" class="pfill" aria-hidden="true"></span>
      <TopSpark v-if="showProg && state.settings.topSpark !== false && !tabs" />
      <!-- the file's thumbnail (or the state's icon); not while printing, where the pill is the progress bar -->
      <div v-if="!showProg" class="pth">
        <Icon v-if="activity" name="refresh" :size="18" :stroke="2" class="spin" />
        <img v-else-if="thumb && S('print_stats').filename" :src="thumb" alt="" /><Icon
          v-else
          name="cube"
          :size="20"
          :stroke="1.8"
        />
      </div>
      <div class="col" style="gap: 1px; min-width: 0; flex-shrink: 1">
        <b class="st" :class="{ bad: !state.connected || state.klippy !== 'ready' || printState === 'error' }">{{
          pvOn ? t('Printing') : label
        }}</b>
        <span class="mono fn">{{
          pvOn
            ? PREVIEW.filename
            : state.klippy !== 'ready' && state.klippyMessage
              ? state.klippyMessage.split('\n')[0]
              : activity
                ? activity.detail
                : S('print_stats').filename || t('No file loaded')
        }}</span>
      </div>
      <div v-if="!tabs" class="grow"></div>
      <button
        v-if="state.queue.jobs?.length"
        class="btn pbtn qb"
        :title="t('{n} jobs queued', { n: state.queue.jobs.length })"
        @click="go('files')"
      >
        <Icon name="queue" :size="16" /><span class="mono">{{ state.queue.jobs.length }}</span>
      </button>
      <span v-if="showProg" class="ppg"
        ><small>{{ t('Progress') }}</small
        ><b class="mono">{{ (shownProg * 100).toFixed(0) }}%</b></span
      >
      <button
        v-else-if="!tabs && S('print_stats').filename && state.klippy === 'ready'"
        class="btn pbtn"
        :aria-label="t('Print this file again')"
        @click="reprint"
      >
        <Icon name="refresh" :size="16" :stroke="2.4" /><span class="hide-m">{{ t('Reprint') }}</span>
      </button>
    </div>
    <!-- the print bar under the top bar is left out while the pill shows the print (App.vue): its actions here -->
    <JobMenu v-if="showProg && active" class="pjm" @exclude="emit('exclude')" />
    <!-- hotend and bed on every page; the dashboard's tiles show more -->
    <div v-if="!tabs && state.klippy === 'ready' && topHeaters.length" class="tmp hide-s">
      <button
        v-for="h in topHeaters"
        :key="h"
        class="th mono"
        :class="{ hot: S(h).target > 0, on: heatOpen?.h === h }"
        :aria-label="t('{name} target', { name: prettyName(h) })"
        :aria-expanded="heatOpen?.h === h"
        :data-tip="prettyName(h) + (S(h).target > 0 ? ' → ' + S(h).target.toFixed(0) + '°' : ' · ' + t('off'))"
        @click="heatOpen = heatOpen?.h === h ? null : { h, el: $event.currentTarget }"
      >
        <Icon :name="h.startsWith('extruder') ? 'nozzle' : 'bed'" :size="15" /><b>{{
          S(h).temperature != null ? S(h).temperature.toFixed(0) + '°' : '--'
        }}</b
        ><small v-if="S(h).target > 0">/{{ S(h).target.toFixed(0) }}</small
        ><small v-if="S(h).target > 0 && heatEta(h)?.secs" class="eta">{{ fmtEta(heatEta(h).secs) }}</small>
      </button>
    </div>
    <!-- the other picked ones: those that do not fit wrap out of sight -->
    <div v-if="!tabs && state.klippy === 'ready' && topExtra.length" class="tx hide-s">
      <component
        :is="isHeater(h) ? 'button' : 'span'"
        v-for="h in topExtra"
        :key="h"
        class="th mono"
        :class="{ hot: S(h).target > 0, on: heatOpen?.h === h, ro: !isHeater(h) }"
        :aria-label="isHeater(h) ? t('{name} target', { name: prettyName(h) }) : null"
        :aria-expanded="isHeater(h) ? heatOpen?.h === h : null"
        :data-tip="prettyName(h)"
        @click="isHeater(h) && (heatOpen = heatOpen?.h === h ? null : { h, el: $event.currentTarget })"
      >
        <SensorIcon :name="h" :size="15" /><span class="tn">{{ prettyName(h) }}</span
        ><b>{{ S(h).temperature != null ? S(h).temperature.toFixed(0) + '°' : '--' }}</b
        ><small v-if="S(h).target > 0">/{{ S(h).target.toFixed(0) }}</small>
      </component>
    </div>
    <Popover v-if="heatOpen" :anchor="heatOpen.el" :width="300" @close="heatOpen = null">
      <HeaterTarget :obj="heatOpen.h" @done="heatOpen = null" />
    </Popover>
    <button
      class="btn lg srch hide-s"
      :aria-label="t('Search (Ctrl+K)')"
      :data-tip="tabs ? t('Search (Ctrl+K)') : null"
      @click="state.spotlight = true"
    >
      <Icon name="search" :size="18" :stroke="2.4" /><kbd v-if="!tabs" class="hide-m">{{ isMac ? '⌘' : 'Ctrl' }} K</kbd>
    </button>
    <!-- top tabs: Save Config only when there is something to save -->
    <button
      v-if="showSave"
      class="btn lg hide-s sv"
      :class="{ pend: tabs && savePending && !active }"
      :disabled="!savePending || active"
      :aria-label="t('Save Config')"
      :data-tip="
        active && savePending
          ? t('Save Config restarts Klipper. Available when the print is done.')
          : tabs
            ? t('Save Config')
            : null
      "
      @click="state.saveAsk = true"
    >
      <Icon name="save" :stroke="2.4" /><span v-if="!tabs" class="hide-m">{{ t('Save Config') }}</span>
    </button>
    <button
      v-if="showUpload"
      class="btn lg hide-s upb"
      :class="{ dropon: dropOn, busy: uploading !== null }"
      :aria-label="t('Upload & Print')"
      :data-tip="tabs ? t('Upload & Print') : t('Click, or drop a G-code file here')"
      :disabled="uploading !== null"
      @click="fileInput.click()"
      @dragenter.prevent="dropOn = true"
      @dragover.prevent="dropOn = true"
      @dragleave="dropOn = false"
      @drop.prevent="onDrop"
    >
      <Icon name="upload" :stroke="2.4" /><span v-if="uploading !== null">{{ Math.round(uploading * 100) + '%' }}</span
      ><span v-else-if="!tabs" class="hide-m">{{ t('Upload & Print') }}</span>
    </button>
    <input ref="fileInput" type="file" :accept="UPLOAD_ACCEPT" hidden @change="onFile" />
    <span class="grp hide-s" aria-hidden="true"></span>
    <div class="rel">
      <button class="btn ibtn" data-away="bell" :aria-label="t('Notifications')" @click="showBell = !showBell">
        <Icon name="bell" :size="22" :stroke="2.4" /><span
          v-if="state.notifications.length"
          class="badge"
          :style="
            state.notifications.some((n) => n.kind === 'error')
              ? { background: 'var(--dg)', color: '#111' }
              : state.notifications.some((n) => n.kind === 'warn')
                ? { background: 'var(--wn)', color: '#111' }
                : { background: 'var(--s3)', color: 'var(--tx)' }
          "
          >{{ state.notifications.length }}</span
        >
      </button>
      <div v-if="showBell" class="dd card" v-away:bell="() => (showBell = false)" @mouseleave="showBell = false">
        <div class="card-h">
          <h2>{{ t('Notifications') }}</h2>
          <button class="btn" :disabled="!state.notifications.length" @click="dismissAll">
            {{ t('Dismiss all') }}
          </button>
        </div>
        <div v-if="!state.notifications.length" class="empty">{{ t('No notifications') }}</div>
        <div v-for="n in state.notifications" :key="n.id" class="nt">
          <Icon
            :name="n.kind === 'info' ? 'info' : 'warn'"
            :size="16"
            :style="{
              color: n.kind === 'error' ? 'var(--dg)' : n.kind === 'info' ? 'var(--bl)' : 'var(--wn)',
              flexShrink: 0,
            }"
          /><span class="grow">{{ n.msg }}</span
          ><button
            v-if="n.action"
            class="btn sm"
            @click="
              n.action.run();
              showBell = false;
            "
          >
            {{ n.action.label }}</button
          ><button
            class="btn clear ibtn sm"
            style="width: 24px; height: 24px"
            :aria-label="t('Dismiss')"
            @click="dismiss(n)"
          >
            <Icon name="x" :size="14" />
          </button>
        </div>
      </div>
    </div>
    <button
      v-if="!state.editDash"
      class="btn ibtn hide-s"
      :aria-label="t('Customize dashboard')"
      :data-tip="tabs ? t('Customize dashboard') : null"
      @click="customize"
    >
      <Icon name="customize" :size="22" :stroke="2.2" />
    </button>
    <button
      class="btn ibtn hide-s"
      :aria-label="t('Interface settings')"
      :data-tip="tabs ? t('Interface settings') : null"
      @click="state.settingsOpen = 'general'"
    >
      <Icon name="gear" :size="22" :stroke="2.4" />
    </button>
    <div class="rel more">
      <button class="btn ibtn" data-away="more" :aria-label="t('More')" @click="showMore = !showMore">
        <span class="dots" aria-hidden="true">···</span>
      </button>
      <div v-if="showMore" class="dd card" style="width: 260px" v-away:more="() => (showMore = false)">
        <button
          class="btn clear mi"
          @click="
            showMore = false;
            state.spotlight = true;
          "
        >
          <Icon name="search" :size="18" />{{ t('Search') }}
        </button>
        <button
          v-if="showUpload"
          class="btn clear mi"
          :disabled="uploading !== null"
          @click="
            showMore = false;
            fileInput.click();
          "
        >
          <Icon name="upload" :size="18" />{{ t('Upload & Print') }}
        </button>
        <button
          v-if="(state.settings.topSave || 'always') !== 'off'"
          class="btn clear mi"
          :disabled="!savePending || active"
          @click="
            showMore = false;
            state.saveAsk = true;
          "
        >
          <Icon name="save" :size="18" />{{ t('Save Config')
          }}<span v-if="savePending" class="mono mu" style="margin-left: auto">{{
            active ? t('after the print') : t('pending')
          }}</span>
        </button>
        <button
          v-if="!state.editDash"
          class="btn clear mi"
          @click="
            showMore = false;
            customize();
          "
        >
          <Icon name="customize" :size="18" />{{ t('Customize dashboard') }}
        </button>
        <button
          class="btn clear mi"
          @click="
            showMore = false;
            state.settingsOpen = 'general';
          "
        >
          <Icon name="gear" :size="18" />{{ t('Interface settings') }}
        </button>
        <template v-if="state.power.length">
          <div style="height: 1px; background: var(--bd); margin: 4px 0"></div>
          <span class="sec-lbl" style="padding: 2px 4px">{{ t('Power devices') }}</span>
          <PowerList compact />
        </template>
        <div class="pwr-s">
          <div style="height: 1px; background: var(--bd); margin: 4px 0"></div>
          <button
            v-for="p in powerItems"
            :key="p.k"
            class="btn clear mi"
            :style="{ color: p.danger ? 'var(--dg)' : 'var(--tx)' }"
            @click="
              showMore = false;
              doPower(p);
            "
          >
            <Icon :name="p.icon" :size="18" />{{ t(p.label) }}
          </button>
        </div>
      </div>
    </div>
    <span class="grp" aria-hidden="true"></span>
    <!-- hidden in Settings, it still shows while locked: there is no other way to unlock -->
    <LockButton v-if="state.settings.topLock !== false || state.locked" />
    <button
      v-if="quickPower"
      class="btn ibtn qpw"
      :class="{ on: quickPower.status === 'on', hold: qpHold }"
      :style="{ '--hold': HOLD_MS + 'ms' }"
      :disabled="powerBusy === quickPower.device"
      :aria-label="prettyName(quickPower.device)"
      :aria-pressed="quickPower.status === 'on'"
      :data-tip="
        prettyName(quickPower.device) +
        ': ' +
        (quickPower.status === 'on' ? t('on, hold to turn off') : t('off, hold to turn on'))
      "
      @pointerdown="qpDown"
      @pointerup="qpUp"
      @pointerleave="qpCancel"
      @pointercancel="qpCancel"
      @contextmenu.prevent
    >
      <Icon name="plug" :size="22" :stroke="2.4" />
    </button>
    <div class="rel pwr">
      <button class="btn ibtn" data-away="power" :aria-label="t('Power')" @click="showPower = !showPower">
        <Icon name="power" :size="22" :stroke="2.4" />
      </button>
      <div
        v-if="showPower"
        class="dd card"
        style="width: 280px"
        v-away:power="() => (showPower = false)"
        @mouseleave="showPower = false"
      >
        <template v-if="state.power.length"
          ><span class="sec-lbl" style="padding: 2px 4px">{{ t('Power devices') }}</span
          ><PowerList compact />
          <div style="height: 1px; background: var(--bd); margin: 4px 0"></div
        ></template>
        <button
          v-for="p in powerItems"
          :key="p.k"
          class="btn clear"
          :style="{ justifyContent: 'flex-start', height: '40px', color: p.danger ? 'var(--dg)' : 'var(--tx)' }"
          @click="doPower(p)"
        >
          <Icon :name="p.icon" :size="18" />{{ t(p.label) }}
        </button>
      </div>
    </div>
    <button class="btn lg dgf estop" :aria-label="t('E-STOP')" @click="estop">
      <Icon name="stop" :size="22" :stroke="2.6" /><span class="hide-s es">{{ t('E-STOP') }}</span>
    </button>
  </header>
  <Modal v-if="pAsk" :title="t('Turn off {name}?', { name: prettyName(pAsk.device) })" @close="closeAsk">
    <p class="mu" style="margin: 0">
      {{
        active
          ? t('A print is running. Cutting the power stops it for good.')
          : t('This device is marked as locked while printing.')
      }}
    </p>
    <template #foot
      ><button class="btn lg" @click="closeAsk">{{ t('Cancel') }}</button
      ><button class="btn lg dgf" @click="flipPower(pAsk, false, true)">{{ t('Turn off') }}</button></template
    >
  </Modal>
  <Modal v-if="confirm" :title="t('{action}?', { action: t(confirm.label) })" @close="confirm = null">
    <p class="mu" style="margin: 0">{{ active ? t('A print is running. Are you sure?') : t('Are you sure?') }}</p>
    <template #foot
      ><button class="btn lg" @click="confirm = null">{{ t('Cancel') }}</button
      ><button class="btn lg dgf" @click="runConfirmed">{{ t(confirm.label) }}</button></template
    >
  </Modal>
</template>

<style scoped>
.tb {
  height: 68px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 20px;
  background: var(--bg);
  border-bottom: 1px solid var(--bd);
}
/* the buttons come in three groups (files and config, the interface, the machine's power and safety); a wide
   gap between the groups says which belong together */
.grp {
  width: 26px;
  flex-shrink: 0;
}
/* icons of the plain top bar buttons carry a faint touch of the accent so they read as actions; E-STOP keeps its
   own colours */
.tb > .btn:not(.dgf):not(.clear):not(.on):not(:disabled) > :deep(svg),
.tb > .rel > .btn:not(.clear) > :deep(svg),
.tb > :deep(.btn.lock:not(.on) > svg) {
  color: color-mix(in srgb, var(--ac) 38%, var(--tx));
}
@media (max-width: 720px) {
  .grp {
    width: 0;
  }
}
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 212px;
  flex-shrink: 0;
  color: var(--tx);
  text-decoration: none;
}
.brand b {
  font-size: 18px;
  line-height: 1.1;
  white-space: nowrap;
  overflow: hidden;
  max-width: 190px;
  display: block;
}
.brand b span {
  display: inline-block;
}
.brand b.marq span {
  animation: marq 6s ease-in-out infinite alternate;
}
.brand b.marq {
  mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
}
@keyframes marq {
  0%,
  20% {
    transform: translateX(0);
  }
  80%,
  100% {
    transform: translateX(calc(-1 * var(--ov)));
  }
}
@media (prefers-reduced-motion: reduce) {
  .brand b.marq span {
    animation: none;
  }
  .brand b {
    text-overflow: ellipsis;
  }
}
.logo {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--ac);
  color: var(--oa);
  display: flex;
  align-items: center;
  justify-content: center;
}
.tmp {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}
/* one line high: a temperature that does not fit goes to the next line, which is cut off */
.tx {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  height: 34px;
  /* gives way before anything else in the bar does */
  flex: 0 1000 auto;
  min-width: 0;
  max-width: 30%;
  overflow: hidden;
}
/* starts the first line, so that even the first temperature can go to the next one instead of being cut in half */
.tx::before {
  content: '';
  width: 1px;
  height: 34px;
  margin-right: -4px;
}
/* the state, file and Reprint keep their room next to them */
.tb:has(> .tx) > .pill {
  flex: 1 50 225px;
}
.tb:has(> .tx) > .pill .hide-m {
  display: none;
}
.th.ro {
  cursor: default;
}
.th.ro:hover {
  background: none;
}
.tn {
  max-width: 96px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
}
/* smaller screens: the icon and the value, the name is in the tooltip */
:root.ew-lt-1750 .tn {
  display: none;
}
/* with the print pill up here the bar is full below wide screens: the temperatures give way to the pill */
:root.ew-lt-1750 .tb.pilled .tmp,
:root.ew-lt-1750 .tb.pilled .tx {
  display: none;
}
/* and below 1300 px they would push E-STOP off the edge even without it */
:root.ew-lt-1300 .tmp,
:root.ew-lt-1300 .tx {
  display: none;
}
.th {
  border: none;
  background: none;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  height: 34px;
  padding: 0 10px;
  border-radius: var(--rb);
  font-size: 13px;
  color: var(--mu);
  align-items: center;
  white-space: nowrap;
}
.th:hover,
.th.on {
  background: var(--s2);
}
.th b {
  color: var(--tx);
  font-weight: 600;
}
.th.hot b {
  color: var(--heat);
}
.th small {
  font-size: 11px;
}
.th .eta {
  margin-left: 2px;
  opacity: 0.8;
}
.srch {
  gap: 10px;
  color: var(--mu);
}
.srch kbd {
  font-family: var(--fm);
  font-size: 11px;
  background: var(--s3);
  padding: 2px 6px;
  border-radius: 5px;
}
.pill {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 6px 0 5px;
  height: 52px;
  background: var(--s1);
  border: none;
  border-radius: 14px;
  min-width: 0;
}
.pth {
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border-radius: 10px;
  background: var(--s2);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--mu);
  overflow: hidden;
}
.pth img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.st {
  font-size: 14px;
  white-space: nowrap;
}
.st.bad {
  color: var(--dg);
}
.pbtn {
  height: 40px;
  flex-shrink: 0;
}
.pill.state-tint {
  background: color-mix(in srgb, var(--pst) 8%, var(--s1));
}
/* while printing the pill is the progress bar: filled from the left in the state's colour, a line along the bottom */
.pill.prog {
  position: relative;
  overflow: hidden;
  padding-left: 14px;
  background: var(--s1);
}
.pill.prog > .pfill {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
}
.pfill::before,
.pfill::after {
  content: '';
  position: absolute;
  left: 0;
  width: var(--p);
  pointer-events: none;
  transition: width 0.6s var(--ease-out);
}
.pfill::before {
  inset-block: 0;
  background: color-mix(in srgb, var(--pst) 16%, transparent);
}
.pfill::after {
  bottom: 0;
  height: 3px;
  background: var(--pst);
}
.pill.prog > * {
  position: relative;
}
.pill.prog .st {
  color: var(--pst);
}
/* "Progress" over the percentage at the pill's end (a fixed width: the speed and flow lines end where it starts) */
.pill.prog {
  --ppw: 92px;
}
.ppg {
  flex: 0 0 auto;
  box-sizing: border-box;
  width: var(--ppw);
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 1px;
  padding: 0 10px 0 14px;
  border-left: 1px solid color-mix(in srgb, var(--tx) 12%, transparent);
  line-height: 1.1;
}
.ppg small {
  font-size: 11px;
  font-weight: 600;
  color: var(--mu);
}
.ppg b {
  font-size: 17px;
  font-weight: 700;
  min-width: 4ch;
  text-align: right;
}
/* compact print pill: no stretch, sits between the name and the buttons with air on both sides */
.pill.job {
  flex: 0 1 auto;
  max-width: 460px;
  gap: 10px;
  background: color-mix(in srgb, var(--pst, var(--ac)) 8%, var(--s1));
}
.pill.job .jc {
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
  padding: 2px 0;
}
.pill.job .jf {
  max-width: 180px;
  font-size: 12px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pill.job .jc > .row {
  overflow: hidden; /* a long state or file name is cut, it never runs over the time left */
}
.pill.job .st,
.pill.job .st2 {
  flex-shrink: 0;
  white-space: nowrap;
}
/* the idle pill on a narrower window: the queue count goes first, then the picture, so Reprint never runs over
   the search button next to it */
.pill {
  min-width: 0;
}
:root.ew-lt-1300 .pill .qb {
  display: none;
}
:root.ew-lt-1200 .pill:not(.job) .pth {
  display: none;
}
/* a narrower window: the time left goes, the state and percentage keep their room */
:root.ew-lt-1300 .pill.job .jl {
  display: none;
}
.pill.job .st {
  font-size: 13px;
}
.st2 {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--mu);
}
.pill.job .meta {
  font-size: 11.5px;
  color: var(--mu);
  white-space: nowrap;
}
.pill.job .bar.state {
  background: color-mix(in srgb, var(--pst) 18%, var(--s2));
}
.pill.job .bar.state > div {
  background: var(--pst);
}
.jb {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
}
.fn {
  font-size: 12px;
  color: var(--mu);
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:root.ew-lt-1750 .hide-m {
  display: none;
}
.msg {
  font-size: 12px;
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding-right: 8px;
}
.rel {
  position: relative;
}
.badge {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  border-radius: 10px;
  background: var(--dg);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}
.dd {
  position: absolute;
  right: 0;
  top: 52px;
  width: 380px;
  max-width: calc(100vw - 20px);
  max-height: 420px;
  overflow: auto;
  z-index: 120; /* above the floating webcam (95) */
  gap: 4px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
}
/* phone: the menus hang from the top bar across the screen, not from their button (the bell sits in the middle
   of the bar, so a 380px menu anchored to it went off the left edge) */
@media (max-width: 720px) {
  .dd {
    position: fixed;
    top: 62px;
    left: 10px;
    right: 10px;
    width: auto !important;
    max-width: none;
    max-height: calc(100vh - 150px);
  }
}
.nt {
  display: flex;
  gap: 10px;
  padding: 8px 4px;
  border-bottom: 1px solid var(--bd);
  font-size: 13px;
  word-break: break-word;
}
.estop {
  letter-spacing: 0.06em;
  font-size: 15px;
}
.tb.ovup {
  position: relative;
  z-index: 300; /* above every overlay (dialogs 100-200) */
}
.tb.ovup::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.6); /* the same shade as the dialog backdrop */
  z-index: 1;
}
.tb.ovup .estop {
  position: relative;
  z-index: 2;
}
.menu {
  display: none;
}
@media (max-width: 1100px) {
  .menu {
    display: inline-flex;
  }
}
/* the ⋯ menu holds what hide-s takes off the bar on narrow screens */
.more {
  display: none;
}
.pwr-s {
  display: none;
}
.dots {
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 1px;
  line-height: 1;
  margin-top: -4px;
}
.mi {
  justify-content: flex-start;
  gap: 10px;
  height: 40px;
  color: var(--tx);
  font-weight: 600;
}
@media (max-width: 1100px) {
  .more {
    display: block;
  }
  .pill.job .jl {
    display: none; /* the state and the percentage keep their room */
  }
}
@media (max-width: 1100px) {
  .brand {
    width: auto;
  }
  .brand .col {
    display: none;
  }
  .hide-s {
    display: none;
  }
  .tb {
    padding: 0 10px;
    gap: 8px;
  }
  .pill > .col {
    overflow: hidden;
  }
  .fn {
    max-width: 180px;
  }
}
/* phones: the pill keeps the state, the file name goes */
@media (max-width: 720px) {
  .menu {
    display: none; /* the bottom bar has More */
  }
  .fn,
  .qb,
  .jl {
    display: none;
  }
  .pill {
    gap: 8px;
  }
  .pill > .col {
    min-width: 84px !important;
  }
  .st {
    font-size: 13px;
  }
  .estop span {
    display: none;
  }
}
@media (max-width: 480px) {
  .pth,
  .tb:has(.pill) .brand,
  .pwr {
    display: none; /* the name makes room for the state; while printing the band has the job and the name stays */
  }
  .pwr-s {
    display: block;
  }
  .pill {
    padding: 0 6px;
    gap: 6px;
  }
  .pill > .col {
    min-width: 64px !important;
  }
  .pbtn {
    width: 36px;
    padding: 0;
  }
  .tb {
    gap: 6px;
  }
  /* the compact print pill on a phone: state and the two buttons only; the printer switcher gives up its spot */
  .pill.job {
    gap: 4px;
    padding: 0 4px;
  }
  .pill.job .jc {
    min-width: 56px !important;
  }
  .pill.job .st2,
  .tb:has(.pill.job) .pmb {
    display: none;
  }
  .jb,
  .pill.job :deep(.jm) {
    width: 32px;
  }
}
/* a phone under 390 px (iPhone SE, mini, 8; Android at 360): no room for Reprint beside the bell and the menu; the
   print card still has it */
@media (max-width: 385px) {
  .pill:not(.job) .pbtn {
    display: none;
  }
}
.pmb {
  margin-left: -6px;
  flex-shrink: 0;
}
.pmi {
  justify-content: flex-start;
  text-align: left;
  gap: 8px;
  height: 38px;
  color: var(--tx);
  font-weight: 600;
}
.pmic {
  width: 22px;
  height: 22px;
  object-fit: contain;
  border-radius: 5px;
  flex-shrink: 0;
}
.pmi.all {
  border-bottom: 1px solid var(--bd);
  border-radius: 0;
  margin-bottom: 4px;
}
.pmi .mono {
  font-size: 11px;
  font-weight: 400;
}
.pmi.cur,
.pmi:disabled {
  opacity: 1;
  background: var(--s2);
}
.upb.dropon {
  outline: 2px dashed var(--ac);
  outline-offset: 2px;
  background: color-mix(in srgb, var(--ac) 18%, var(--s2));
}
/* Top tabs: the bar sits on the dark frame above the page panel; the pages are pills, the buttons round icons */
.tb.tabs {
  height: 76px;
  gap: 8px;
  padding: 0 18px 0 22px;
  background: transparent;
  border-bottom: 0;
}
.tb.tabs .brand {
  width: auto;
  max-width: 230px;
  margin-right: 18px;
}
.tb.tabs > .btn:not(.clear),
.tb.tabs > .rel > .btn,
.tb.tabs > :deep(.btn.lock) {
  height: 44px;
  min-width: 44px;
  border-radius: 16px;
  background: var(--s1);
}
.tb.tabs > .btn:not(.clear):hover:not(:disabled),
.tb.tabs > .rel > .btn:hover:not(:disabled),
.tb.tabs > :deep(.btn.lock:hover:not(:disabled)) {
  background: var(--s2);
}
.tb.tabs > .btn.lg:not(.estop) {
  width: 44px;
  padding: 0;
}
.tb.tabs > .btn.estop {
  background: #c93a3a;
  padding: 0 18px;
}
.tb.tabs > .btn.estop:hover:not(:disabled) {
  background: #d64545;
}
.tb.tabs > .btn:not(.dgf):not(.clear):not(.on):not(:disabled) > :deep(svg),
.tb.tabs > .rel > .btn:not(.clear) > :deep(svg),
.tb.tabs > :deep(.btn.lock:not(.on) > svg) {
  color: var(--tx);
}
.tb.tabs > .btn.sv.pend {
  background: color-mix(in srgb, var(--ac) 16%, var(--s1));
}
.tb.tabs > .btn.sv.pend > :deep(svg) {
  color: var(--ac);
}
.tb.tabs .grp {
  width: 10px;
}
.tb.tabs .pill {
  flex: 0 1 auto;
  max-width: 300px;
  height: 46px;
  gap: 10px;
  padding: 0 18px 0 4px;
  border-radius: 999px;
}
.tb.tabs .pill.job {
  max-width: 440px;
  padding-right: 4px;
}
.tb.tabs .pill .pth {
  width: 38px;
  height: 38px;
  border-radius: 999px;
}
.tb.tabs .pill .pbtn,
.tb.tabs .pill .jb {
  height: 38px;
  border-radius: 999px;
}
.tb.tabs {
  gap: 6px;
}
.bt {
  display: flex;
  gap: 10px;
  font-size: 11.5px;
  color: var(--mu);
  white-space: nowrap;
}
.bt > span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.bt .hot {
  color: var(--tx);
}
.bt small {
  color: var(--mu);
  font-size: 10.5px;
}
/* the pages are in the bar itself: no menu button */
.tb.tabs .menu {
  display: none;
}
/* the quick power button: lit while its device is on; held, it fills up from the bottom until it switches */
.qpw {
  position: relative;
  overflow: hidden;
  touch-action: none;
  user-select: none;
  -webkit-touch-callout: none;
}
.qpw.on {
  color: var(--ok);
  background: color-mix(in srgb, var(--ok) 16%, var(--s2));
}
.qpw::after {
  content: '';
  position: absolute;
  inset: 0;
  background: color-mix(in srgb, var(--ac) 45%, transparent);
  transform: scaleY(0);
  transform-origin: bottom;
  pointer-events: none;
}
.qpw.hold::after {
  transform: scaleY(1);
  transition: transform var(--hold) linear;
}
/* an upload in progress: the percentage takes the place of the icon in the round button */
.tb.tabs > .btn.upb.busy > :deep(svg) {
  display: none;
}
.tb.tabs > .btn.upb.busy {
  font-size: 12.5px;
}
/* locked: the button stays told apart from the others */
.tb.tabs > :deep(.btn.lock.on) {
  background: var(--s3);
}
@media (max-width: 1100px) {
  .tb.tabs {
    padding: 0 10px 0 12px;
  }
}
/* a narrower window: the idle status box goes first (the page shows the printer's state), then E-STOP's label */
:root.ew-lt-1500 .tb.tabs .pill:not(.job) {
  display: none;
}
:root.ew-lt-1300 .tb.tabs .estop {
  padding: 0;
  width: 52px;
}
:root.ew-lt-1300 .tb.tabs .estop .es {
  display: none;
}
.tb.dock .pill.job {
  flex: 1 1 auto;
  max-width: 900px;
  margin: 0 auto;
  padding-right: 10px;
}
.tb.dock .pill.job .jf {
  max-width: 320px;
}
.tb.dock .pill.job .meta {
  font-size: 12.5px;
}
.tb.dock .menu {
  display: none;
}
</style>
