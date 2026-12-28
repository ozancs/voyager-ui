<script setup>
// Root component: top bar, side menu, favorites bar and the page the router points at. Pages are loaded
// on demand (LOADERS) and kept alive, so switching back is instant. Also hosts the app-wide overlays: toasts,
// Ctrl+K search, settings, update log, macro prompts, first-run setup and the login screen.
import { mergePrinters } from './printers';
import { ref, computed, defineAsyncComponent, h, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import LoadingPanel from './components/LoadingPanel.vue';
import TopBar from './components/TopBar.vue';
import FavoritesBar from './components/FavoritesBar.vue';
import PrintBar from './components/PrintBar.vue';
import SideNav from './components/SideNav.vue';
import DockNav from './components/DockNav.vue';
import BottomNav from './components/BottomNav.vue';
import ThumbZoom from './components/ThumbZoom.vue';
import ExcludeModal from './components/ExcludeModal.vue';
import Icon from './components/Icon.vue';
import UpdateModal from './components/UpdateModal.vue';
import PreprintDialog from './components/PreprintDialog.vue';
import GuardDialog from './components/GuardDialog.vue';
import WhatsNew from './components/WhatsNew.vue';
import ReportDialog from './components/ReportDialog.vue';
import ExplainBox from './components/ExplainBox.vue';
import { explain } from './explain';
import Tooltip from './components/Tooltip.vue';
import Dashboard from './views/Dashboard.vue';
import Spotlight from './components/Spotlight.vue';
import MachineDialogs from './components/MachineDialogs.vue';
import FirstRun from './components/FirstRun.vue';
import Handoff from './components/Handoff.vue';
import LoginScreen from './components/LoginScreen.vue';
import SettingsDialog from './components/SettingsDialog.vue';
import SaveConfigDialog from './components/SaveConfigDialog.vue';
import PrintersDialog from './components/PrintersDialog.vue';
import { initSync } from './sync';
import { initFeatures } from './features';
import { initTimelapse } from './timelapse';
import { initZOffset } from './zoffset';
import { initPauseQueue } from './pauseQueue';
import './lock';
import FloatingCam from './components/FloatingCam.vue';
import LockScreen from './components/LockScreen.vue';
import PhoenixWizard from './components/PhoenixWizard.vue';
import PhoenixSetup from './components/PhoenixSetup.vue';
import SpoolPicker from './components/SpoolPicker.vue';
import { hasPhoenix, startPhoenix } from './phoenix';
import { startIssues } from './solver/issues';
import './tablet';
initFeatures();
initTimelapse();
initZOffset();
initPauseQueue();
import {
  state,
  gcode,
  VERSION,
  activeTasks,
  APP_NAME,
  closeToast,
  restartKlipper,
  isPrinting,
  isPhone,
  REPO_URL,
  DISCORD_URL,
  SITE_URL,
} from './store';
import { route, go } from './router';
import { PREFIX as LINK_PREFIX } from './themeLinks';
import { api } from './api/moonraker';
import { t } from './i18n';

const LOADERS = {
  webcam: ['Camera', () => import('./views/WebcamPage.vue')],
  console: ['Console', () => import('./views/ConsolePage.vue')],
  heightmap: ['Heightmap', () => import('./views/Heightmap.vue')],
  calibrations: ['Calibrations', () => import('./views/Calibrations.vue')],
  oznlab: ['PA Sensei', () => import('./views/OznLabPage.vue')],
  lightspeed: ['Lightspeed', () => import('./views/LightspeedPage.vue')],
  filaload: ['Filaload', () => import('./views/FilaloadPage.vue')],
  phasecorrection: ['Phase correction', () => import('./views/PhaseCorrectionPage.vue')],
  wobblescope: ['Wobblescope', () => import('./views/WobblescopePage.vue')],
  hhconsole: ['HH Console', () => import('./views/HhConsolePage.vue')],
  fleet: ['All printers', () => import('./views/Fleet.vue')],
  files: ['G-code Files', () => import('./views/Files.vue')],
  viewer: ['G-code Viewer', () => import('./views/Viewer.vue')],
  history: ['History', () => import('./views/History.vue')],
  machine: ['Machine', () => import('./views/Machine.vue')],
  health: ['Health', () => import('./views/Health.vue')],
  quick: ['Printer settings', () => import('./views/QuickConfig.vue')],
  config: ['Editor', () => import('./views/ConfigEditor.vue')],
};
const VIEWS = { dashboard: Dashboard };
for (const [k, [name, loader]] of Object.entries(LOADERS)) {
  VIEWS[k] = defineAsyncComponent({
    loader,
    delay: 0,
    loadingComponent: {
      render: () => h(LoadingPanel, { title: t('Opening {name}…', { name: t(name) }), compact: true }),
    },
  });
}
// once the printer is loaded, fetch the other pages in the background so the first click is instant
watch(
  () => state.booted,
  (b) => {
    if (!b) return;
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    idle(() => {
      Object.values(LOADERS).forEach(([, l], i) => setTimeout(() => l().catch(() => {}), i * 150));
      setTimeout(() => import('./components/Surface3D.vue').catch(() => {}), 4000);
      setTimeout(() => import('@sindarius/gcodeviewer').catch(() => {}), 6000);
    });
  },
  { immediate: true },
);
// scroll to a section after navigating (settings found through Ctrl+K)
// a new page starts at the top
watch(
  () => route.name,
  () => {
    const m = document.querySelector('main.main');
    if (m) m.scrollTop = 0;
  },
);
watch([() => state.anchor, () => route.name], async () => {
  const a = state.anchor;
  if (!a || a.startsWith('file:') || a.startsWith('cam:')) return;
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r, 100));
    const el = document.getElementById(a);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1800);
      state.anchor = '';
      return;
    }
  }
  state.anchor = ''; // not on this page: forget it instead of scrolling some later page
});
// a link of the printer's Mainsail theme (themeLinks.js): its page in a frame
const LinkPage = defineAsyncComponent(() => import('./views/LinkPage.vue'));
const view = computed(() => VIEWS[route.name] || (route.name.startsWith(LINK_PREFIX) ? LinkPage : Dashboard));
// the old settings page is a dialog now: old links and the first-run flow land on the dashboard with it open
watch(
  () => route.name,
  (n) => {
    if (n === 'theme') {
      state.settingsOpen = state.settingsOpen || 'general';
      go('dashboard');
    }
  },
  { immediate: true },
);
watch(
  () => state.settingsLoaded && state.connected,
  (ok) => {
    if (!ok) return;
    initSync();
    // printers this printer knows (saved from any browser) join this browser's list
    mergePrinters(state.settings.printers);
  },
  { immediate: true },
);
const showExclude = ref(false);
const navOpen = ref(false);
const scrolled = ref(false); // the page is scrolled: the shade under the bars shows
// side menu: pinned (in the layout), hidden (button opens it over the page), auto (opens when the mouse reaches the left edge)
const narrow = ref(window.innerWidth <= 1100);
const phone = ref(window.innerWidth <= 720);
window.addEventListener('resize', () => {
  narrow.value = window.innerWidth <= 1100;
  phone.value = window.innerWidth <= 720;
});
const navMode = computed(() => (narrow.value ? 'hidden' : state.settings.navMode || 'pinned'));
// pinned on a wide screen: the menu runs the full height as a panel of its own, the printer at its top; it
// collapses to a rail of icons
const navStyle = computed(() => state.settings.navStyle || 'classic'); // Settings > Menu style
const side = computed(() => navMode.value === 'pinned' && !['classic', 'tabs', 'dock'].includes(navStyle.value));
// top tabs: the pages as pills in the top bar, the page in a panel with rounded top corners under it. Its softer
// corners go to the whole interface (dialogs too), so the class sits on the root
// It stays on narrower windows too (the tabs shrink down to one), only phones keep their bottom bar.
const tabs = computed(() => navStyle.value === 'tabs' && !phone.value);
watch(tabs, (on) => document.documentElement.classList.toggle('ui-tabs', on), { immediate: true });
// bottom dock: the pages on a shelf at the bottom, the top bar is the printer's (phones keep their bottom bar)
const dock = computed(() => navStyle.value === 'dock' && !phone.value);
const rail = computed(() => side.value && !!state.settings.navRail);
// the button inside the menu: pinned -> hidden, hidden/auto -> pinned
function pinNav() {
  state.settings.navMode = navMode.value === 'pinned' ? 'hidden' : 'pinned';
  navOpen.value = false;
}
function toggleNav() {
  if (narrow.value || navMode.value === 'auto') navOpen.value = !navOpen.value;
  else {
    state.settings.navMode = navMode.value === 'pinned' ? 'hidden' : 'pinned';
    navOpen.value = false;
  }
}
let navT;
function peek(on) {
  clearTimeout(navT);
  if (on) navOpen.value = true;
  else navT = setTimeout(() => (navOpen.value = false), 350);
}
const location = window.location;
const bootTask = computed(() => activeTasks.value[0]?.label || t('Loading printer'));
const showFavBar = computed(() => {
  const m = state.settings.favBar || 'always';
  return m === 'always' || (m === 'dashboard' && route.name === 'dashboard');
});
const printActive = isPrinting;
const notReady = computed(() => state.connected && state.klippyKnown && state.klippy !== 'ready');
// --main-h: the height of the page area under the bars (top bar, print bar, favorites bar, phone bottom bar).
// Pages that fill the window (console, config editor, webcam, viewer) size themselves with it instead of a
// fixed guess that was wrong as soon as a bar came or went.
const shell = ref(null);
let ro;
function measureChrome() {
  const el = shell.value;
  if (!el) return;
  const main = el.querySelector('.main');
  // with the bottom dock the page ends above the shelf
  if (main) el.style.setProperty('--main-h', main.clientHeight - (dock.value ? 84 : 0) + 'px');
}
onMounted(() => {
  measureChrome();
  ro = new ResizeObserver(measureChrome);
  ro.observe(shell.value);
  const main = shell.value.querySelector('.main');
  if (main) ro.observe(main);
});
onBeforeUnmount(() => ro?.disconnect());
watch(
  [
    printActive,
    showFavBar,
    () => state.settings.printBar,
    () => state.settings.topPrint,
    isPhone,
    () => state.dashPrintCard,
    dock,
  ],
  () => nextTick(measureChrome),
);
const klippyExplain = computed(() => (notReady.value ? explain(state.klippyMessage) : null));
// Phoenix print recovery: an interrupted print found on a printer that has the module raises one alert
startPhoenix();
// errors the printer runs into, for the Problem Solver
startIssues();
</script>

<template>
  <div
    class="shell"
    ref="shell"
    :class="[{ booting: state.connected && !state.booted, side }, (side || tabs || dock) && 'nav-' + navStyle]"
  >
    <SideNav
      v-if="side"
      side
      :rail="rail"
      mode="pinned"
      @pin="pinNav"
      @rail="state.settings.navRail = !state.settings.navRail"
    />
    <div class="scol">
      <TopBar :brand="!side" :tabs="tabs" :dock="dock" @exclude="state.showExclude = true" @menu="toggleNav" />
      <SettingsDialog v-if="state.settingsOpen" />
      <PrintersDialog v-if="state.printersOpen" @close="state.printersOpen = false" />
      <!-- the page panel: only a box of its own in the top tabs style, otherwise its parts sit in the column -->
      <div class="pnl">
        <PrintBar
          v-if="
            printActive &&
            !dock &&
            state.settings.printBar !== 'top' &&
            (state.settings.topPrint === false || isPhone) &&
            !(route.name === 'dashboard' && state.dashPrintCard)
          "
          @exclude="state.showExclude = true"
        />
        <FavoritesBar v-if="showFavBar" />
        <div class="body">
          <!-- the shadow the bars above cast once the page is scrolled, so the page reads as going under them -->
          <div class="shade" :class="{ on: scrolled }" aria-hidden="true"></div>
          <SideNav
            v-if="!side && !tabs && !dock"
            :open="navOpen"
            :mode="navMode"
            @close="navOpen = false"
            @pin="pinNav"
            @mouseenter="navMode === 'auto' && peek(true)"
            @mouseleave="navMode === 'auto' && peek(false)"
          />
          <div v-if="!tabs && !dock && navMode === 'auto' && !navOpen" class="edge" @mouseenter="peek(true)"></div>
          <button
            v-if="!tabs && !dock && navMode !== 'pinned' && !navOpen && !narrow"
            class="navtab"
            :aria-label="t('Show / hide the side menu')"
            :data-tip="t('Menu')"
            @click="navMode === 'hidden' ? pinNav() : (navOpen = true)"
            @mouseenter="navMode === 'auto' && peek(true)"
          >
            <Icon name="chevr2" :size="16" :stroke="2.4" />
          </button>
          <main
            class="main"
            :class="{ stale: !state.connected && state.booted }"
            @scroll.passive="scrolled = $event.target.scrollTop > 2"
          >
            <div v-if="!state.connected" class="banner">
              <Icon name="refresh" :size="20" class="spin" />
              <div class="grow">
                <b>{{ t('Connecting to Moonraker…') }}</b
                ><span
                  v-if="state.conn.attempts"
                  class="mono"
                  style="font-weight: 400; font-size: 12px; margin-left: 10px; color: var(--mu)"
                  >{{ t('attempt {n}', { n: state.conn.attempts }) }}</span
                >
                <pre v-if="state.conn.probe">{{ state.conn.probe }}</pre>
              </div>
              <button v-if="state.conn.attempts > 1" class="btn" @click="state.printersOpen = true">
                <Icon name="printer3d" :size="16" />{{ t('Printers') }}
              </button>
            </div>
            <div v-else-if="notReady" class="banner err">
              <Icon name="warn" :size="20" />
              <div class="grow">
                <b>{{ t('Klipper {state}', { state: state.klippy }) }}</b>
                <pre>{{ state.klippyMessage }}</pre>
                <ExplainBox v-if="klippyExplain" :e="klippyExplain" class="kx" />
              </div>
              <button class="btn lg" @click="restartKlipper()">
                {{ t('Restart') }}
              </button>
              <button class="btn lg acc" @click="restartKlipper(true)">{{ t('Firmware Restart') }}</button>
            </div>
            <component :is="view" :key="route.name === 'config' ? 'config' : route.name" />
            <footer class="ft mono">
              <button class="ver" :data-tip="t('What’s new')" @click="state.whatsNew = true">
                <b>{{ APP_NAME }}</b> v{{ VERSION }}
              </button>
              <span v-if="state.versions.klipper">Klipper {{ state.versions.klipper }}</span>
              <span v-if="state.versions.moonraker">Moonraker {{ state.versions.moonraker }}</span>
              <span v-if="state.versions.host">{{ state.versions.host }}</span>
              <span class="grow"></span>
              <button class="ver" @click="state.reportOpen = true">{{ t('Report a problem') }}</button>
              <a class="ver" :href="REPO_URL" target="_blank" rel="noopener">GitHub</a>
              <a class="ver" :href="SITE_URL" target="_blank" rel="noopener">oznlab.com</a>
              <a class="ver" :href="DISCORD_URL" target="_blank" rel="noopener">Discord</a>
              <Handoff />
              <a :href="'http://' + location.hostname + '/'" target="_blank" rel="noopener">{{
                t('Open {name}', { name: 'Mainsail' })
              }}</a>
            </footer>
          </main>
        </div>
      </div>
    </div>
    <DockNav v-if="dock" />
    <BottomNav @menu="toggleNav" />
    <ThumbZoom />
    <MachineDialogs />
    <Spotlight />
    <FirstRun />
    <LoginScreen />
    <ExcludeModal v-if="state.showExclude" @close="state.showExclude = false" />
    <UpdateModal />
    <SaveConfigDialog />
    <PreprintDialog />
    <SpoolPicker v-if="state.spoolPick" />
    <GuardDialog />
    <WhatsNew />
    <ReportDialog v-if="state.reportOpen" @close="state.reportOpen = false" />
    <Transition name="fade"
      ><div v-if="state.connected && !state.booted" class="bootpill">
        <Icon name="refresh" :size="15" class="spin" /><span>{{ bootTask }}</span>
      </div></Transition
    >
    <Tooltip />
    <FloatingCam v-if="state.pip" :key="state.pip.page || 'card'" />
    <PhoenixWizard v-if="state.phoenixOpen && hasPhoenix" />
    <PhoenixSetup v-if="state.phoenixSetupOpen && hasPhoenix" />
    <LockScreen v-if="state.locked" />
    <div class="toasts" role="status" aria-live="polite">
      <TransitionGroup name="tst">
        <div v-for="ts in state.toasts" :key="ts.id" class="toast" :class="ts.kind">
          <Icon v-if="ts.kind === 'error' || ts.kind === 'warn'" name="warn" :size="18" class="ti" :class="ts.kind" />
          <div class="col grow" style="gap: 3px; min-width: 0">
            <span class="tm"
              >{{ ts.msg }}<b v-if="ts.n > 1" class="mono tn">×{{ ts.n }}</b></span
            >
            <span v-if="ts.hint" class="th">{{ ts.hint }}</span>
            <button
              v-if="ts.console"
              class="tl"
              @click="
                closeToast(ts.id);
                go('console');
              "
            >
              {{ t('Open console') }}
            </button>
            <button
              v-if="ts.action"
              class="tl"
              @click="
                if (!ts.sticky) closeToast(ts.id); // a running calibration's message stays until it ends
                ts.action.run();
              "
            >
              {{ ts.action.label }}
            </button>
          </div>
          <button v-if="ts.undo" class="btn sm undo" @click="ts.undo()">
            <Icon name="rot" :size="14" />{{ t('Undo') }}
          </button>
          <button v-if="!ts.sticky" class="tx" :aria-label="t('Dismiss')" @click="closeToast(ts.id)">
            <Icon name="x" :size="14" />
          </button>
          <i v-if="ts.bar != null" class="tbar live" :class="{ ind: ts.bar === true }">
            <b :style="ts.bar === true ? null : { width: Math.min(100, ts.bar * 100) + '%' }"></b>
          </i>
          <i v-if="ts.until" class="tbar" :style="{ animationDuration: Math.max(0, ts.until - ts.t) + 'ms' }"></i>
        </div>
      </TransitionGroup>
    </div>
  </div>
</template>

<style scoped>
.shell {
  height: 100%;
  display: flex;
  flex-direction: column;
}
/* the bars and the page; beside the full height menu when it is pinned */
.scol {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.shell.side {
  flex-direction: row;
}
.pnl {
  display: contents;
}
/* top tabs: the bar on a dark frame, the page in a panel from edge to edge with rounded top corners; the open
   page's tab is a folder that opens into it (TopTabs) */
.shell.nav-tabs {
  background: color-mix(in srgb, var(--bg) 52%, #000);
}
.shell.nav-tabs .pnl {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  border-radius: 22px 22px 0 0;
  overflow: hidden;
}
/* the favorites start where the page does; the bars at the top of the panel take its colour, so the open tab's
   folder runs into them without a seam (the print bar keeps its progress colour) */
.shell.nav-tabs :deep(.fb) {
  padding: 0 28px;
  background: var(--bg);
}
.shell.nav-tabs :deep(.pbar) {
  padding: 0 28px;
  background: var(--bg);
}
:root[data-theme='light'] .shell.nav-tabs {
  background: color-mix(in srgb, var(--bg) 88%, #000);
}
.shell.side .scol {
  padding-left: 12px;
}
/* beside the side menu the bars start where the status box starts: the favorites a box of their own under it,
   not a band reaching to the menu */
.shell.side :deep(.tb) {
  padding-left: 0;
}
/* the page keeps a strip of its own on the left (pulled back by the same margin, so nothing moves): the dashboard
   grid reaches into it, which lines its cards up with the tiles above them (Dashboard.vue, grid-host) */
.shell.side .main {
  padding-left: 14px;
  margin-left: -14px;
}
/* attached: the menu on the left edge, rounded only on its right */
.shell.nav-attached > :deep(.sn.side) {
  margin: 0;
  border-left: 0;
  border-radius: 0 20px 20px 0;
  background: var(--s1);
  box-shadow: none;
}
.shell.nav-attached > :deep(.sn.side .it.on) {
  background: var(--s2);
  box-shadow: none;
}
.shell.nav-attached > :deep(.sn.side .it.on::before) {
  display: none;
}
.shell.nav-attached .scol {
  padding-left: 20px;
}
/* frame: the menu is the dark frame around the page, which sits in it as a rounded panel */
.shell.nav-frame {
  background: color-mix(in srgb, var(--bg) 55%, #000);
}
.shell.nav-frame > :deep(.sn.side) {
  margin: 10px 0 10px 6px;
  background: transparent;
  border: 0;
  box-shadow: none;
}
.shell.nav-frame > :deep(.sn.side .pbr) {
  border-bottom-color: color-mix(in srgb, var(--bd) 70%, transparent);
}
.shell.nav-frame > :deep(.sn.side .it.on) {
  background: var(--s1);
  box-shadow: none;
}
.shell.nav-frame .scol {
  margin: 8px 8px 8px 4px;
  padding-left: 0;
  border: 1px solid var(--bd);
  border-radius: 18px;
  background: var(--bg);
  overflow: hidden;
}
.shell.nav-frame :deep(.tb) {
  padding-left: 14px;
}
.shell.side.nav-frame .main {
  padding-left: 14px;
  margin-left: 0;
}
.shell.side.nav-frame :deep(.fb) {
  margin: 10px 20px 0 14px; /* in line with the status box (the general rule below is otherwise later) */
}
.shell.side :deep(.fb) {
  margin: 10px 20px 0 0;
  padding: 0 10px;
  height: calc(40px * var(--fs, 1) + 18px); /* follows the favorite button size */
  border: 1px solid var(--bd);
  border-radius: 14px;
}
.navtab {
  position: fixed;
  left: 0;
  top: 152px;
  z-index: 86;
  width: 22px;
  height: 44px;
  border: 1px solid var(--bd);
  border-left: none;
  border-radius: 0 10px 10px 0;
  background: var(--s1);
  color: var(--mu);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.navtab:hover {
  color: var(--tx);
  width: 28px;
}
.edge {
  position: fixed;
  left: 0;
  top: 140px;
  bottom: 0;
  width: 12px;
  z-index: 85;
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  position: relative;
}
.shade {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 20px;
  z-index: 30;
  pointer-events: none;
  background: linear-gradient(rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0.25) 40%, transparent);
  opacity: 0;
  transition: opacity 0.15s;
}
.shade.on {
  opacity: 1;
}
:root[data-theme='light'] .shade {
  background: linear-gradient(rgba(0, 0, 0, 0.14), transparent);
}
.main > * {
  flex-shrink: 0;
}
/* the printer is gone: what is left on the page is old, so it is greyed out and cannot be clicked */
.main.stale > :not(.banner) {
  opacity: 0.35;
  filter: grayscale(1);
  pointer-events: none;
  user-select: none;
}
.main {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: 24px 28px 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: var(--s1);
  border: 1px solid var(--wn);
  border-radius: var(--r);
  color: var(--wn);
  font-weight: 600;
  flex-shrink: 0;
}
/* the buttons keep their full label; when the page is narrow (the config editor beside it) they go below the text */
.banner {
  flex-wrap: wrap;
}
.banner > .grow {
  flex: 1 1 280px;
  min-width: 0;
}
.banner > .btn {
  flex-shrink: 0;
  white-space: nowrap;
}
.banner.err {
  border-color: var(--dg);
  color: var(--tx);
}
.banner.err > svg {
  color: var(--dg);
}
.banner pre {
  margin: 4px 0 0;
  font-family: var(--fm);
  font-size: 12px;
  color: var(--mu);
  white-space: pre-wrap;
  font-weight: 400;
}
.kx {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--bd);
  font-weight: 400;
  max-width: 760px;
}
.ver {
  background: none;
  border: 0;
  padding: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-decoration: none;
}
.ver:hover {
  color: var(--tx);
}
.ft {
  margin-top: auto;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 18px;
  flex-wrap: wrap;
  padding: 18px 4px 4px;
  border-top: 1px solid var(--bd);
  font-size: 11px;
  color: var(--mu2);
}
.ft b {
  color: var(--mu);
}
.ft a {
  color: var(--mu);
  text-decoration: none;
}
.ft a:hover {
  color: var(--ac);
}
.main {
  padding-bottom: 24px !important;
}
/* bottom dock: the page scrolls out from under the shelf */
.shell.nav-dock .main {
  padding-bottom: 104px !important;
}
.bootpill {
  position: fixed;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: var(--s2);
  border-radius: 18px;
  font-size: 13px;
  font-weight: 600;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  z-index: 150;
}
.bootpill :deep(svg) {
  color: var(--heat);
}
.fade-leave-active {
  transition: opacity 0.3s;
}
.fade-leave-to {
  opacity: 0;
}
.toasts {
  position: fixed;
  right: 20px;
  bottom: 20px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 200;
}
.toast {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 12px 12px 16px;
  background: var(--s2);
  border: 1px solid var(--bd);
  border-radius: 12px;
  font-weight: 600;
  width: 400px;
  max-width: calc(100vw - 40px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}
.toast {
  position: relative;
  overflow: hidden;
}
.undo {
  align-self: center;
  flex-shrink: 0;
}
/* time left before an undoable delete runs */
.tbar {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 3px;
  width: 100%;
  background: var(--ac);
  transform-origin: left;
  animation: tbar linear forwards;
}
.tbar.live {
  animation: none;
  transform: none;
  background: var(--s3);
}
.tbar.live b {
  position: absolute;
  inset: 0 auto 0 0;
  background: var(--ac);
  transition: width 0.4s;
}
/* no count to show: a moving bar */
.tbar.live.ind b {
  width: 30%;
  animation: tind 1.4s ease-in-out infinite;
}
@keyframes tind {
  from {
    left: -30%;
  }
  to {
    left: 100%;
  }
}
@media (prefers-reduced-motion: reduce) {
  .tbar.live.ind b {
    animation: none;
    width: 100%;
    opacity: 0.4;
  }
}
@keyframes tbar {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}
.toast.error {
  border-color: rgba(240, 106, 106, 0.55);
  background: var(--toast-err);
}
.toast.warn {
  border-color: var(--wn);
}
.ti.warn {
  color: var(--wn);
}
.ti {
  color: var(--dg);
  flex-shrink: 0;
  margin-top: 1px;
}
.tm {
  word-break: break-word;
}
.tn {
  margin-left: 8px;
  font-size: 11px;
  color: var(--mu);
}
.th {
  font-weight: 400;
  font-size: 12.5px;
  color: var(--mu);
  line-height: 1.45;
}
.tl {
  align-self: flex-start;
  background: none;
  border: none;
  padding: 0;
  color: var(--heat);
  font-size: 12px;
  font-weight: 600;
}
.tx {
  background: none;
  border: none;
  color: var(--mu);
  padding: 2px;
  flex-shrink: 0;
}
.tx:hover {
  color: var(--tx);
}
.tst-enter-active,
.tst-leave-active {
  transition: all 0.2s;
}
.tst-enter-from,
.tst-leave-to {
  opacity: 0;
  transform: translateX(20px);
}
@media (max-width: 1100px) {
  .main {
    padding: 10px;
  }
  /* the bars of the top tabs panel keep the page's side padding */
  .shell.nav-tabs :deep(.fb),
  .shell.nav-tabs :deep(.pbar) {
    padding: 0 10px;
  }
}
</style>
