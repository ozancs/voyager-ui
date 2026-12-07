<script setup>
// All printers: one card per saved printer with its state, print progress, temperatures and its camera live,
// the rest refreshed every few seconds (fleet.js). "Open" switches to that printer. Reached from the printer menu next to
// the printer name, and from Ctrl+K. Saved printers can be renamed, get a new address or be removed here too.
import { listIconUrl } from '../printerIcon';
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue';
import Icon from '../components/Icon.vue';
import WebcamView from '../components/WebcamView.vue';
import { state, S, fmtTime, printerName, toast } from '../store';
import { selectPrinter, printerList, savePrinters, HOST_RE } from '../printers';
import Modal from '../components/Modal.vue';
import {
  fleetList,
  pollPrinter,
  timeLeft,
  testPrinter,
  looksIncomplete,
  findChamber,
  thumbPath,
  printerAction,
} from '../fleet';
import { go } from '../router';
import { api } from '../api/moonraker';
import { t } from '../i18n';
import { undoable } from '../undo';

const list = computed(fleetList);
const here = location.host;
const data = reactive({}); // id -> { state, status, hostname, cam }
let timer = null,
  busy = false;
async function refresh() {
  if (busy) return;
  busy = true;
  await Promise.all(
    list.value
      .filter((p) => !p.cur)
      .map(async (p) => {
        const prev = data[p.id] || {};
        const r = await pollPrinter(p, prev);
        data[p.id] = { ...prev, ...r };
      }),
  );
  busy = false;
}
onMounted(() => {
  refresh();
  timer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    refresh();
    tick.value++;
  }, 4000);
});
// Cameras live, or a still picture every few seconds: chosen per screen (kept in this browser). Each live camera is
// a full stream from its printer; a screen left on this page all day (a tablet by the printers) need not take them,
// and they slow down the stream to the screens that do watch (over Wi-Fi above all).
const LIVE_KEY = 'voyager-ui-fleet-live';
const live = ref(true);
try {
  live.value = localStorage.getItem(LIVE_KEY) !== '0';
} catch {}
function setLive(on) {
  live.value = on;
  try {
    localStorage.setItem(LIVE_KEY, on ? '1' : '0');
  } catch {}
}
const tick = ref(0);
const stillUrl = (c) => {
  const u = c.p.cur ? api.url(c.cam.snapshot_url || '') : c.cam.snapshot_url;
  return u ? u + (u.includes('?') ? '&' : '?') + '_t=' + tick.value : '';
};
onBeforeUnmount(() => clearInterval(timer));

// the connected printer from the live state, the others from polling
const curChamber = computed(() => findChamber(state.objects));
const curThumb = computed(() => {
  const fn = S('print_stats').filename;
  const tp = fn && thumbPath(fn, state.currentMeta);
  return tp ? api.fileUrl('gcodes', tp) : null;
});
const cards = computed(() =>
  list.value.map((p) => {
    if (p.cur) {
      const status = {
        print_stats: S('print_stats'),
        virtual_sdcard: S('virtual_sdcard'),
        display_status: S('display_status'),
        extruder: S('extruder'),
        heater_bed: S('heater_bed'),
      };
      if (curChamber.value) status[curChamber.value] = S(curChamber.value);
      return {
        p,
        name: p.name || printerName.value,
        state: state.connected ? state.klippy : 'offline',
        status,
        cam: curCam.value,
        chamber: curChamber.value,
        thumb: curThumb.value,
      };
    }
    const d = data[p.id] || {};
    return {
      p,
      name: p.name || d.hostname || p.host || here,
      state: d.state || 'loading',
      status: d.status || {},
      cam: d.cam,
      chamber: d.chamber,
      thumb: d.thumb,
    };
  }),
);
// the camera is shown live, as on the Camera page (a still picture every few seconds looked frozen)
const curCam = computed(() => (state.webcams || []).find((x) => x.enabled !== false) || null);

// one word for the card: the print state when Klipper is ready, otherwise Klipper's or the connection's
function label(c) {
  if (c.state === 'offline') return [t('Offline'), 'mu'];
  if (c.state === 'login') return [t('Login needed'), 'wn'];
  if (c.state === 'loading') return [t('Loading…'), 'mu'];
  if (c.state !== 'ready') return [t('Klipper {state}', { state: c.state }), 'dg'];
  const s = c.status.print_stats?.state || 'standby';
  const map = {
    printing: [t('Printing'), 'ac'],
    paused: [t('Paused'), 'wn'],
    complete: [t('Complete'), 'ok'],
    error: [t('Error'), 'dg'],
    cancelled: [t('Cancelled'), 'mu'],
  };
  return map[s] || [t('Ready'), 'mu'];
}
const progress = (c) => c.status.display_status?.progress || c.status.virtual_sdcard?.progress || 0;
const active = (c) => ['printing', 'paused'].includes(c.status.print_stats?.state);
const temp = (h) =>
  h && h.temperature != null
    ? `${Math.round(h.temperature)}°${h.target ? ' / ' + Math.round(h.target) + '°' : ''}`
    : '--';
const layer = (c) => {
  const i = c.status.print_stats?.info || {};
  return i.total_layer ? t('Layer {cur}/{total}', { cur: i.current_layer || 0, total: i.total_layer }) : '';
};
// E-STOP can reach Klipper whenever Moonraker answers (also when Klipper is in error or shut down)
const reachable = (c) => !['offline', 'login', 'loading'].includes(c.state);

// Pause / Resume / Cancel / E-STOP on a card. The connected printer goes through the live connection, the
// others over HTTP. E-STOP takes a second tap within 3 seconds (several printers on one screen, a stray touch
// must not stop one), Cancel asks first.
const armed = ref(null); // id of the card whose E-STOP was tapped once
let armTimer = null;
async function act(c, a) {
  let ok;
  if (c.p.cur) {
    const m = { pause: 'printer.print.pause', resume: 'printer.print.resume', cancel: 'printer.print.cancel' };
    ok = await (a === 'estop' ? api.call('printer.emergency_stop') : api.call(m[a])).then(
      () => true,
      () => false,
    );
  } else ok = await printerAction(c.p.host, a);
  if (!ok)
    toast(
      c.name +
        ': ' +
        t('No answer. Check the address, that the printer is on, and cors_domains in its moonraker.conf.'),
      'error',
    );
  if (!c.p.cur) setTimeout(refresh, 600);
}
function estop(c) {
  if (armed.value !== c.p.id) {
    armed.value = c.p.id;
    clearTimeout(armTimer);
    armTimer = setTimeout(() => (armed.value = null), 3000);
    return;
  }
  armed.value = null;
  clearTimeout(armTimer);
  act(c, 'estop');
}
const cancelAsk = ref(null); // card asking "Cancel print?"
function doCancel() {
  const c = cancelAsk.value;
  cancelAsk.value = null;
  act(c, 'cancel');
}

// editing a saved printer (name and address) and removing it
const edit = ref(null); // { id, name, host, test }
const cleanHost = (h) =>
  String(h || '')
    .trim()
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/\/.*$/, '');
const editOk = computed(() => edit.value && HOST_RE.test(cleanHost(edit.value.host)));
function startEdit(c) {
  edit.value = { id: c.p.id, name: c.p.name, host: c.p.host, test: null };
}
async function testEdit() {
  const e = edit.value;
  e.test = { busy: true };
  const host = cleanHost(e.host);
  const result = await testPrinter(host);
  if (cleanHost(e.host) === host) e.test = result;
  else e.test = null;
}
function saveEdit() {
  const e = edit.value,
    host = cleanHost(e.host);
  const old = printerList.value.find((p) => p.id === e.id);
  const wasCur = list.value.find((p) => p.id === e.id)?.cur;
  savePrinters(printerList.value.map((p) => (p.id === e.id ? { ...p, name: e.name.trim() || host, host } : p)));
  edit.value = null;
  if (old && old.host !== host) {
    delete data[e.id]; // asked again at the new address
    if (wasCur) selectPrinter(e.id); // the printer on screen moved: reconnect there
  }
}
const del = ref(null); // card asking to be removed
function doDelete() {
  const c = del.value;
  del.value = null;
  const before = printerList.value.slice();
  savePrinters(before.filter((p) => p.id !== c.p.id));
  delete data[c.p.id];
  // removed at once (only this browser's list changes), Undo puts it back where it was. Removing the printer on
  // screen reloads the page, so there is nothing to undo there: it says so instead
  if (c.p.cur) {
    toast(t('{name} removed', { name: c.p.name || c.p.host }));
    setTimeout(() => selectPrinter(''), 300); // back to this page's own address
    return;
  }
  undoable(t('{name} removed', { name: c.p.name || c.p.host }), {
    undo: () => savePrinters(before.map((p) => printerList.value.find((x) => x.id === p.id) || p)),
  });
}
function open(c) {
  if (c.p.cur) go('dashboard');
  else selectPrinter(c.p.id);
}
</script>

<template>
  <div class="fl">
    <div class="hd">
      <h1>{{ t('All printers') }}</h1>
      <span class="mu">{{ list.length }}</span>
      <span class="grow"></span>
      <div class="seg" role="radiogroup" :aria-label="t('Cameras')">
        <button role="radio" :aria-checked="live" :class="{ on: live }" @click="setLive(true)">
          {{ t('Live') }}
        </button>
        <button
          role="radio"
          :aria-checked="!live"
          :class="{ on: !live }"
          :data-tip="t('A picture every few seconds instead of the live stream, on this screen')"
          @click="setLive(false)"
        >
          {{ t('Pictures') }}
        </button>
      </div>
      <button class="btn" @click="state.printersOpen = true">
        <Icon name="gear" :size="16" />{{ t('Manage printers') }}
      </button>
    </div>
    <p v-if="list.length < 2" class="mu hint">
      {{ t('Add your other printers with Manage printers, then they all show up here.') }}
    </p>
    <div class="grid">
      <section v-for="c in cards" :key="c.p.id" class="card pc" :class="{ cur: c.p.cur }">
        <!-- the camera; while printing the slicer's picture of the file beside it -->
        <div class="media" :class="{ two: c.state === 'ready' && active(c) && c.thumb }">
          <div class="cam" :class="{ none: !c.cam }">
            <template v-if="c.cam && c.state !== 'offline'">
              <WebcamView v-if="live || !c.cam.snapshot_url" :cam="c.cam" :overlay="false" />
              <img v-else :src="stillUrl(c)" alt="" />
            </template>
            <Icon v-else name="printer3d" :size="34" :stroke="1.4" />
          </div>
          <div v-if="c.state === 'ready' && active(c) && c.thumb" class="thumb">
            <img :src="c.thumb" alt="" loading="lazy" />
          </div>
          <button
            v-if="reachable(c)"
            class="es"
            :class="{ armed: armed === c.p.id }"
            :aria-label="t('E-STOP')"
            @click="estop(c)"
          >
            <Icon name="stop" :size="15" :stroke="2.6" />{{
              armed === c.p.id ? t('Tap again: {action}', { action: t('E-STOP') }) : t('E-STOP')
            }}
          </button>
        </div>
        <div class="body">
          <div class="row1">
            <img v-if="listIconUrl(c.p.id || '')" class="pic" :src="listIconUrl(c.p.id || '')" alt="" />
            <b class="nm">{{ c.name }}</b>
            <span v-if="c.p.cur" class="here">{{ t('Connected') }}</span>
            <span class="grow"></span>
            <span class="st" :class="label(c)[1]">{{ label(c)[0] }}</span>
          </div>
          <span class="mono mu sm">{{ c.p.host || here }}</span>
          <template v-if="c.state === 'ready' && active(c)">
            <span class="fn mono sm">{{ c.status.print_stats?.filename }}</span>
            <div class="bar"><div :style="{ width: progress(c) * 100 + '%' }"></div></div>
            <div class="row2 sm">
              <span>{{ Math.round(progress(c) * 100) }}%</span>
              <span class="mu">{{ t('{t} left', { t: fmtTime(timeLeft(c.status)) }) }}</span>
              <span v-if="layer(c)" class="mu">{{ layer(c) }}</span>
            </div>
          </template>
          <span v-else-if="c.state === 'ready' && c.status.print_stats?.filename" class="fn mono sm mu">{{
            c.status.print_stats.filename
          }}</span>
          <div v-if="c.state === 'ready'" class="row2 sm">
            <span><Icon name="nozzle" :size="14" />{{ temp(c.status.extruder) }}</span>
            <span><Icon name="bed" :size="14" />{{ temp(c.status.heater_bed) }}</span>
            <span v-if="c.chamber && c.status[c.chamber]" :data-tip="t('Chamber')"
              ><Icon name="box" :size="14" />{{ temp(c.status[c.chamber]) }}</span
            >
          </div>
          <div v-if="edit?.id === c.p.id && c.p.id" class="ed">
            <input v-model="edit.name" class="input" :placeholder="t('Nickname')" :aria-label="t('Nickname')" />
            <input
              v-model="edit.host"
              class="input mono"
              :class="{ bad: !editOk }"
              placeholder="192.168.1.20:7125"
              spellcheck="false"
              :aria-label="t('Address')"
            />
            <p v-if="edit.test && !edit.test.busy" class="res" :class="edit.test.level">
              {{ t(edit.test.text, edit.test.params) }}
              <span v-for="step in edit.test.steps || []" :key="step.label" style="display: block">
                {{ t(step.label) }} · {{ t(step.status) }}
              </span>
            </p>
            <p v-if="editOk && looksIncomplete(cleanHost(edit.host))" class="res wn">
              {{ t('This address looks incomplete (an IP address has four numbers, like 192.168.1.20).') }}
            </p>
            <div class="acts">
              <button class="btn" :disabled="!editOk || edit.test?.busy" @click="testEdit">
                <Icon name="plug" :size="15" />{{ t('Test') }}
              </button>
              <span class="grow"></span>
              <button class="btn" @click="edit = null">{{ t('Cancel') }}</button>
              <button class="btn acc" :disabled="!editOk" @click="saveEdit">{{ t('Save') }}</button>
            </div>
          </div>
          <div v-else class="acts">
            <template v-if="c.state === 'ready' && active(c)">
              <button v-if="c.status.print_stats?.state === 'paused'" class="btn" @click="act(c, 'resume')">
                <Icon name="play" :size="15" />{{ t('Resume') }}
              </button>
              <button v-else class="btn" @click="act(c, 'pause')">
                <Icon name="pause" :size="15" />{{ t('Pause') }}
              </button>
              <button class="btn dgt" @click="cancelAsk = c"><Icon name="x" :size="15" />{{ t('Cancel') }}</button>
            </template>
            <span class="grow"></span>
            <template v-if="c.p.id">
              <button class="btn clear ibtn sm" :aria-label="t('Edit')" :data-tip="t('Edit')" @click="startEdit(c)">
                <Icon name="pencil" :size="15" />
              </button>
              <button class="btn clear ibtn sm" :aria-label="t('Remove')" :data-tip="t('Remove')" @click="del = c">
                <Icon name="trash" :size="15" />
              </button>
            </template>
            <button class="btn op" @click="open(c)">
              {{ c.p.cur ? t('Dashboard') : t('Open') }}<Icon name="right" :size="15" />
            </button>
          </div>
        </div>
      </section>
    </div>
    <Modal v-if="cancelAsk" :title="t('Cancel print?')" @close="cancelAsk = null">
      <p style="margin: 0">
        <b>{{ cancelAsk.name }}</b> · <span class="mono">{{ cancelAsk.status.print_stats?.filename }}</span>
      </p>
      <template #foot>
        <button class="btn lg" @click="cancelAsk = null">{{ t('Back') }}</button>
        <button class="btn lg dg" @click="doCancel">{{ t('Cancel print') }}</button>
      </template>
    </Modal>
    <Modal v-if="del" :title="t('Remove printer')" @close="del = null">
      <p style="margin: 0">
        {{
          t('Remove {name} ({host}) from the printer list of this browser? Nothing changes on the printer.', {
            name: del.name,
            host: del.p.host,
          })
        }}
      </p>
      <template #foot>
        <button class="btn lg" @click="del = null">{{ t('Cancel') }}</button>
        <button class="btn lg dg" @click="doDelete">{{ t('Remove') }}</button>
      </template>
    </Modal>
  </div>
</template>

<style scoped>
.pic {
  width: 22px;
  height: 22px;
  object-fit: contain;
  border-radius: 5px;
  flex-shrink: 0;
}
.fl {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.hd {
  display: flex;
  align-items: center;
  gap: 10px;
  /* on a phone the camera switch and Manage printers drop to a second line instead of pushing the page sideways */
  flex-wrap: wrap;
}
.hd h1 {
  margin: 0;
  font-size: 20px;
}
.hint {
  margin: 0;
}
/* the cards share the row's width (two printers: half the screen each); a single printer keeps a card size */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
  gap: 14px;
}
.grid:has(> .pc:only-child) {
  grid-template-columns: minmax(0, 760px);
}
.pc {
  padding: 0;
  overflow: hidden;
  gap: 0;
  container-type: inline-size;
}
.pc.cur {
  border-color: var(--ac);
}
.media {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  padding: 10px 10px 0;
}
/* camera and the square picture side by side, the same height. When a taller card next to it (an idle one with
   the camera across its whole width) makes the row taller, the pictures take that height instead of leaving
   space under the buttons (the split stays 16 to 9, the camera is cropped a little, the picture fits) */
.media.two {
  flex: 1 0 auto;
  grid-template-columns: minmax(0, 16fr) minmax(0, 9fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: calc((100cqw - 26px) * 9 / 25 + 10px);
}
.media.two .cam {
  aspect-ratio: auto;
  height: 100%;
}
.media.two .thumb {
  aspect-ratio: auto;
  height: 100%;
}
.cam,
.thumb {
  border-radius: 9px;
  overflow: hidden;
}
.cam {
  aspect-ratio: 16 / 9;
  background: var(--s2);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--mu2, var(--mu));
}
.cam > img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cam :deep(.wc) {
  width: 100%;
  height: 100%;
  min-height: 0;
  border-radius: 0;
}
.cam :deep(.wc img),
.cam :deep(.wc video) {
  object-fit: cover;
}
/* the slicer's picture, square, as tall as the camera */
.thumb {
  aspect-ratio: 1;
  background: var(--s2);
  display: flex;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
/* E-STOP over the top right corner of the pictures */
.es {
  position: absolute;
  top: 18px;
  right: 18px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: var(--dg);
  color: #fff;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
}
.es.armed {
  animation: es 0.6s ease-in-out infinite alternate;
}
@keyframes es {
  to {
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--dg) 45%, transparent);
  }
}
.btn.dgt {
  color: var(--dg);
}
.body {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px 14px;
}
.row1,
.row2 {
  display: flex;
  align-items: center;
  gap: 10px;
}
.row2 span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.nm {
  font-size: 15px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.here {
  font-size: 11px;
  color: var(--mu);
}
.st {
  font-size: 12px;
  font-weight: 600;
}
.st.ac {
  color: var(--ac);
}
.st.wn {
  color: var(--wn);
}
.st.dg {
  color: var(--dg);
}
.st.ok {
  color: var(--ok, var(--ac));
}
.st.mu {
  color: var(--mu);
}
.fn {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bar {
  height: 6px;
  border-radius: 3px;
  background: var(--s2);
  overflow: hidden;
}
.bar div {
  height: 100%;
  background: var(--ac);
}
.acts {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}
.ed {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 4px;
}
.bad {
  border-color: var(--dg);
}
.res {
  margin: 0;
  font-size: 12px;
}
.res.ok {
  color: var(--ok, var(--ac));
}
.res.wn {
  color: var(--wn);
}
.res.dg {
  color: var(--dg);
}
.mu {
  color: var(--mu);
}
.sm {
  font-size: 12px;
}
</style>
