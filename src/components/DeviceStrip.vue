<script setup>
// The row of small tiles above the dashboard: heaters and sensors, fans, pins and LEDs, filament
// sensors, Spoolman, Phoenix. Clicking a tile opens a popover to set a target, speed or colour. In Customize the tiles
// can be dragged to a new place and hidden with the eye. Which tiles exist comes from stripAll in the store.
import { heatEta, fmtEta } from '../heatEta';
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import Icon from './Icon.vue';
import Toggle from './Toggle.vue';
import Modal from './Modal.vue';
import RangeSlider from './RangeSlider.vue';
import LedPicker from './LedPicker.vue';
import HeaterTarget from './HeaterTarget.vue';
import LightspeedSwatch from './LightspeedSwatch.vue';
import LightspeedPop from './LightspeedPop.vue';
import { stripsOf, lsStrips, parseEffect, known, EFFECT_LABEL, switchStrip, pageUrl } from '../lightspeed';
import {
  state,
  S,
  sensorRunout,
  stripAll,
  stripVisible,
  prettyName,
  shortName,
  setFan,
  gcode,
  saveSettings,
  isPhone,
  orderStrip,
  stripTargetable,
  tileHidden,
  togglePhoneTile,
} from '../store';
import { t } from '../i18n';
import { go } from '../router';
import { usePhoenixView, openSetup } from '../phoenix';
const phx = usePhoenixView();
// the Phoenix tile does what the card's button does, the Setup window when there is nothing to act on
const phxRun = () => !state.editDash && (phx.value.act ? phx.value.act[1]() : openSetup());
const open = ref(null);
const close = () => (open.value = null);
// tiles come in the user's order (drag them in Customize). Until an order is set they are grouped by kind:
// heaters, sensors, fans, lights, filament, spool. Rows are balanced so the last row is not left half empty
const items = computed(() => orderStrip(state.editDash ? stripAll.value : stripVisible.value));
const box = ref(null),
  boxW = ref(0);
let ro;
onMounted(() => {
  ro = new ResizeObserver(([e]) => (boxW.value = e.contentRect.width));
  if (box.value) ro.observe(box.value.$el || box.value);
});
onBeforeUnmount(() => ro?.disconnect());
// phone: smaller, lower tiles (three in a row), so the tiles do not fill the first screen by themselves
const phone = computed(() => boxW.value > 0 && boxW.value < 560);
const cols = computed(() => {
  const n = items.value.length;
  if (!n || !boxW.value) return null;
  // fill the width first: as many tiles per row as fit, the rest wrap. (Evening out the rows left a wide
  // empty space on the right, e.g. 16 tiles on a screen with room for 13 became two rows of 8.)
  const max = Math.max(1, Math.floor((boxW.value + 4) / (phone.value ? 104 : 128)));
  // (on a phone the columns then stretch to the full width, see the template)
  return Math.min(n, max);
});
// own size of the tiles (Settings > Status tiles size): a CSS zoom on the strip only. The strip's width is measured
// in its own (zoomed) pixels, so smaller tiles fit more per row.
const sz = computed(() => (state.stripScale && state.stripScale !== 100 ? state.stripScale / 100 : 1));
const stripStyle = computed(() => ({
  ...(cols.value
    ? { gridTemplateColumns: `repeat(${cols.value}, minmax(0, ${boxW.value < 560 ? '1fr' : '144px'}))` }
    : {}),
  ...(sz.value !== 1 ? { zoom: sz.value } : {}),
}));
// on a phone the eye hides or shows a tile on phones only (tileHidden); the computer keeps its own choice
const isHidden = (d) => tileHidden(d);
// humidity and pressure of sensors that report them, each switched in Settings > Dashboard. Klipper keeps them on
// the chip's own object, not on [temperature_sensor <name>]: "bme280 <name>" (BME280/BMP280/BME680), "sht3x <name>",
// "aht10 <name>", "htu21d <name>". The sensor object itself is checked first (other firmwares).
const ENV_CHIPS = ['bme280', 'sht3x', 'aht10', 'htu21d'];
function envObj(obj) {
  const own = S(obj);
  if (typeof own.humidity === 'number' || typeof own.pressure === 'number') return own;
  const name = String(obj).split(' ').slice(1).join(' ');
  if (!name) return own;
  for (const c of ENV_CHIPS) if (state.objects.includes(c + ' ' + name)) return S(c + ' ' + name);
  return own;
}
function envLine(obj) {
  const o = envObj(obj),
    parts = [];
  const show = state.settings.strip || {};
  if (show.humidity !== false && typeof o.humidity === 'number') parts.push(o.humidity.toFixed(0) + ' %');
  if (show.pressure !== false && typeof o.pressure === 'number') parts.push(o.pressure.toFixed(0) + ' hPa');
  return parts.join(' · ');
}
function toggleHide(d) {
  if (isPhone.value) return togglePhoneTile(d);
  const h = state.settings.strip.hidden;
  if (isHidden(d)) {
    // hidden through either list: show again
    const i = h.indexOf(d.id);
    if (i >= 0) h.splice(i, 1);
    const j = state.settings.devices.hidden.indexOf(d.obj);
    if (j >= 0) state.settings.devices.hidden.splice(j, 1);
  } else h.push(d.id);
}
const dragId = ref(null);
const renaming = ref(null);
function startRename(d) {
  renaming.value = { obj: d.obj, value: state.settings.devices.names?.[d.obj] || '' };
}
function saveRename() {
  const r = renaming.value;
  if (!state.settings.devices.names) state.settings.devices.names = {};
  if (r.value.trim()) state.settings.devices.names[r.obj] = r.value.trim();
  else delete state.settings.devices.names[r.obj];
  renaming.value = null;
}
// Reordering in Customize: the tile follows the pointer, the tile under it lights up, and on release the dragged
// tile takes its place while the tiles in between slide one step to make room (an insert, not a swap, so a row's
// order is kept). Nothing moves in the DOM while dragging, so the browser cannot lose the pointer half way.
const dragPos = ref({ x: 0, y: 0 });
const overId = ref(null);
let dragStart = null,
  dragEl = null,
  slots = [];
// where every tile sits when the drag starts (offset coords, untouched by the preview translations), so the
// target is found by slot and not by whatever element happens to be under the pointer while tiles slide
const slotOf = (id) => slots.find((x) => x.id === id);
// preview offset of every tile that slides one slot to make room, by id
const shiftOff = ref({});
// the ids after moving one: taken out of its place and put in the target's, everything in between moves one step
function moved(ids, id, targetId) {
  const out = [...ids],
    from = out.indexOf(id),
    to = out.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return null;
  out.splice(from, 1);
  out.splice(to, 0, id);
  return out;
}
const settle = ref(false); // on drop: no slide back, the reorder itself puts every tile where it was shown
function moveTo(id, targetId) {
  const ids = items.value
    .map((x) => x.id)
    .concat(stripAll.value.map((x) => x.id).filter((i) => !items.value.some((y) => y.id === i)));
  const next = moved(ids, id, targetId);
  if (!next) return;
  // on a phone the drag sets the phone's own order; the computer keeps its own
  if (isPhone.value) state.settings.stripPhoneOrder = next;
  else state.settings.strip.order = next;
}
// pointer position in the strip's own CSS pixels. With the interface scale (CSS zoom) the pointer comes in screen
// pixels while offsetLeft/Top are CSS pixels; the ratio of the two sizes converts between them in every browser.
function local(el, e) {
  const par = el.offsetParent || el.parentElement,
    r = par.getBoundingClientRect(),
    k = r.width / (par.offsetWidth || r.width) || 1;
  return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
}
function pDown(d, e) {
  if (!state.editDash || e.button !== 0 || e.target.closest('button, input, a')) return;
  const el = e.currentTarget,
    p = local(el, e);
  dragEl = el;
  dragStart = { x: e.clientX, y: e.clientY, id: d.id, ox: p.x - el.offsetLeft, oy: p.y - el.offsetTop };
  window.addEventListener('pointermove', pMove);
  window.addEventListener('pointerup', pUp);
  window.addEventListener('pointercancel', pUp);
  e.preventDefault();
}
function pMove(e) {
  if (!dragStart || !dragEl) return;
  if (!dragId.value) {
    if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) < 6) return;
    dragId.value = dragStart.id;
  }
  const q = local(dragEl, e);
  dragPos.value = { x: q.x - dragStart.ox - dragEl.offsetLeft, y: q.y - dragStart.oy - dragEl.offsetTop };
  if (!slots.length)
    slots = [...dragEl.parentElement.children]
      .filter((x) => x.classList?.contains('dc'))
      .map((x) => ({ id: x.dataset.id, x: x.offsetLeft, y: x.offsetTop, w: x.offsetWidth, h: x.offsetHeight }));
  const px = q.x,
    py = q.y;
  const hit = slots.find((x) => x.id !== dragId.value && px >= x.x && px < x.x + x.w && py >= x.y && py < x.y + x.h);
  overId.value = hit?.id || null;
  // preview the insert: each tile between the two slides into its neighbour's slot
  const next = hit
    ? moved(
        slots.map((x) => x.id),
        dragId.value,
        hit.id,
      )
    : null;
  const off = {};
  next?.forEach((id, k) => {
    const was = slotOf(id),
      now = slots[k];
    if (id !== dragId.value && was && (was.x !== now.x || was.y !== now.y))
      off[id] = { x: now.x - was.x, y: now.y - was.y };
  });
  shiftOff.value = off;
}
function pUp() {
  window.removeEventListener('pointermove', pMove);
  window.removeEventListener('pointerup', pUp);
  window.removeEventListener('pointercancel', pUp);
  if (dragId.value && overId.value) {
    settle.value = true;
    moveTo(dragId.value, overId.value);
    requestAnimationFrame(() => requestAnimationFrame(() => (settle.value = false)));
  }
  dragStart = null;
  dragEl = null;
  slots = [];
  dragId.value = null;
  overId.value = null;
  dragPos.value = { x: 0, y: 0 };
  shiftOff.value = {};
}
watch(
  () => state.editDash,
  (on) => {
    if (!on) pUp();
  },
);
const isHeater = (o) => (S('heaters').available_heaters || []).includes(o); // time to target: heaters only
function tint(d) {
  // colour only when it tells something: a heater that is on. LEDs show their own colour through --lc.
  return d.kind === 'temp' && (S('heaters').available_heaters || []).includes(d.obj) && S(d.obj).target > 0
    ? 't-heat'
    : '';
}
// category of a tile, coloured by Settings > Appearance > Accent strength (normal and strong, style.css)
function kind(d) {
  if (d.kind === 'temp') return canTarget(d) ? 'k-heat' : '';
  return (
    { fan: 'k-cool', pin: 'k-light', led: 'k-light', filament: 'k-sense', spoolman: 'k-spool', phoenix: 'k-phx' }[
      d.kind
    ] || ''
  );
}
const canTarget = stripTargetable;
onMounted(() => document.addEventListener('click', close));
onBeforeUnmount(() => document.removeEventListener('click', close));
const popRight = ref(false); // pop-up opens to the left on tiles in the right half so it stays inside the page
function toggleOpen(id, e) {
  if (e?.currentTarget) {
    const r = e.currentTarget.getBoundingClientRect();
    popRight.value = r.left + r.width / 2 > window.innerWidth / 2;
  }
  open.value = open.value === id ? null : id;
}

const pct = (v) => Math.round((v || 0) * 100);
function ledColor(id) {
  const c = S(id).color_data?.[0] || [0, 0, 0, 0];
  return c;
}
function ledHex(id) {
  const [r, g, b, w = 0] = ledColor(id);
  const f = (x) =>
    Math.round(Math.min(1, x + w) * 255)
      .toString(16)
      .padStart(2, '0');
  return '#' + f(r) + f(g) + f(b);
}
const ledOn = (id) => ledColor(id).some((x) => x > 0.001);
const lastColor = {};
function setLed(id, hex, white) {
  const n = (i) => parseInt(hex.slice(i, i + 2), 16) / 255;
  setLedRgb(id, [n(1), n(3), n(5)], white);
}
// [r, g, b] 0..1, white 0..1 or null for an LED without a white channel
function setLedRgb(id, [r, g, b], white) {
  const w = white != null ? ` WHITE=${white.toFixed(3)}` : '';
  if (r + g + b + (white || 0) > 0)
    lastColor[id] =
      '#' +
      [r, g, b]
        .map((x) =>
          Math.round(x * 255)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
  gcode(
    `SET_LED LED=${shortName(id)} RED=${r.toFixed(3)} GREEN=${g.toFixed(3)} BLUE=${b.toFixed(3)}${w} SYNC=0 TRANSMIT=1`,
  ).catch(() => {});
}
function ledToggle(id, on) {
  if (on) setLed(id, lastColor[id] || '#ffffff');
  else {
    lastColor[id] = ledHex(id);
    gcode(`SET_LED LED=${shortName(id)} RED=0 GREEN=0 BLUE=0 WHITE=0 SYNC=0 TRANSMIT=1`);
  }
}
// Lightspeed: the strips that drive this tile's light (none when the plugin is not there). Such a light shows the
// effect it runs and its switch and pop-up talk to Lightspeed; a SET_LED would be painted over on the next frame
const lsOf = (d) => (d.ls ? [d.ls] : ['led', 'pin'].includes(d.kind) ? stripsOf(d.obj) : []);
const lsList = (d) =>
  lsOf(d)
    .map((n) => lsStrips.value[n])
    .filter(Boolean);
const lsOn = (d) => lsList(d).some((s) => !s.disabled && parseEffect(s.effect)[0] !== 'off');
function lsText(d) {
  const l = lsList(d);
  if (!l.length) return '';
  const s = l[0];
  const n = parseEffect(s.effect)[0];
  const txt = s.disabled ? t('stopped') : known(n) ? t(EFFECT_LABEL[n]) : n;
  return l.length > 1 ? `${txt} +${l.length - 1}` : txt;
}
const lsSwitch = (d, on) => lsOf(d).forEach((n) => switchStrip(n, on));
const isPwm = (id) => {
  const s = S('configfile').settings?.[id.toLowerCase()];
  return !!s?.pwm;
};
// v is 0..1; Klipper wants 0..scale for a pin with a scale option (S(id).value reports it back as 0..1)
function setPin(id, v) {
  const sc = Number(S('configfile').settings?.[id.toLowerCase()]?.scale) || 1;
  gcode(`SET_PIN PIN=${shortName(id)} VALUE=${+(Number(v) * sc).toFixed(3)}`).catch(() => {});
}
const spool = computed(() => state.spoolman.spool);
const spoolUrl = computed(() => {
  let u = state.spoolman.server || '';
  if (!/^https?:\/\//i.test(u)) return ''; // a link from the printer's config: never javascript: or similar
  u = u.replace(/\/\/(127\.0\.0\.1|localhost)/, '//' + (location.hostname || 'localhost'));
  return spool.value ? `${u}/spool/show/${spool.value.id}` : u;
});
const SWATCH = ['#ffffff', '#ff3d7f', '#ff6b1a', '#f5c451', '#3dd68c', '#3da5ff', '#8b5cf6'];
// how "full" a tile is, drawn as a level rising from the bottom in the panel style
function level(d) {
  const o = S(d.obj);
  let v = 0;
  if (d.kind === 'temp') {
    const cur = o.temperature || 0;
    const top = o.target > 0 ? o.target : S('configfile').settings?.[d.obj.toLowerCase()]?.max_temp || 100;
    v = cur / top;
  } else if (d.kind === 'fan') v = o.speed || 0;
  else if (lsOf(d).length) v = lsOn(d) ? 1 : 0;
  else if (d.kind === 'pin') v = o.value > 0 ? (isPwm(d.obj) ? o.value : 1) : 0;
  else if (d.kind === 'led') v = ledOn(d.obj) ? 1 : 0;
  else if (d.kind === 'filament')
    v = o.filament_detected || (o.filament_detected === undefined && o.enabled !== false) ? 1 : 0;
  else if (d.kind === 'spoolman' && spool.value)
    v = (spool.value.remaining_weight || 0) / (spool.value.initial_weight || spool.value.filament?.weight || 1000);
  return Math.max(0, Math.min(1, v || 0));
}
function sensorLine(id) {
  if (S(id).enabled === false) return t('disabled');
  return (
    sensorExtra(id)
      .map(([k, v]) => `${k}: ${typeof v === 'number' ? +v.toFixed(2) : v}`)
      .join(' · ') || t('enabled')
  );
}
function sensorExtra(id) {
  // Klipper's runout and motion sensors report nothing beyond detected and enabled; what Kalico adds there are its
  // settings (smart, always_fire_events, runout_distance, detection_length) and the runout countdown, shown on its own
  if (/^filament_(switch|motion)_sensor /.test(id)) return [];
  const s = S(id);
  return (
    Object.entries(s)
      // readings only: true/false values are settings
      .filter(
        ([k, v]) => typeof v !== 'object' && typeof v !== 'boolean' && !['enabled', 'filament_detected'].includes(k),
      )
      .slice(0, 2)
  );
}
</script>
<template>
  <TransitionGroup
    tag="div"
    ref="box"
    class="ds"
    :class="{ editing: state.editDash, settle, ph: phone }"
    :style="stripStyle"
    move-class="mv"
  >
    <div
      v-for="(d, gi) in items"
      :key="d.id"
      class="dc"
      :class="[
        tint(d),
        kind(d),
        {
          click: !state.editDash && (d.kind !== 'fan' || d.controllable),
          open: open === d.id,
          edit: state.editDash,
          hid: state.editDash && isHidden(d),
          drag: dragId === d.id,
          over: overId === d.id,
          wide: d.kind === 'temp' && canTarget(d),
          lst: lsOf(d).length > 0,
          hot: d.kind === 'temp' && S(d.obj).target > 0,
        },
      ]"
      :style="{
        '--dx': dragId === d.id && state.editDash ? dragPos.x + 'px' : (shiftOff[d.id]?.x || 0) + 'px',
        '--dy': dragId === d.id && state.editDash ? dragPos.y + 'px' : (shiftOff[d.id]?.y || 0) + 'px',
        '--lvl': level(d),
        '--lc': d.kind === 'led' && !lsOf(d).length && ledOn(d.obj) ? ledHex(d.obj) : null,
      }"
      :data-id="d.id"
      @pointerdown="pDown(d, $event)"
      @click.stop="
        state.editDash
          ? null
          : (d.kind === 'temp' && canTarget(d)) ||
              (d.kind === 'fan' && d.controllable) ||
              d.kind === 'led' ||
              lsOf(d).length ||
              (d.kind === 'pin' && isPwm(d.obj))
            ? toggleOpen(d.id, $event)
            : null
      "
    >
      <div v-if="state.editDash" class="etools">
        <button
          v-if="d.kind !== 'spoolman' && d.kind !== 'phoenix'"
          class="btn clear ibtn sm"
          :aria-label="t('Rename card')"
          @click.stop="startRename(d)"
        >
          <Icon name="pencil" :size="14" />
        </button>
        <button
          class="btn clear ibtn sm"
          :aria-label="isHidden(d) ? t('Show card') : t('Hide card')"
          @click.stop="toggleHide(d)"
        >
          <Icon :name="isHidden(d) ? 'eyeoff' : 'eye'" :size="16" />
        </button>
      </div>
      <!-- TEMP -->
      <template v-if="d.kind === 'temp'">
        <div class="hd">
          <span class="lbl nm">{{ prettyName(d.obj) }}</span
          ><template v-if="S(d.obj).target > 0 && isHeater(d.obj) && heatEta(d.obj)"
            ><span
              v-if="heatEta(d.obj).levels != null"
              class="eta lv mono"
              :data-tip="t('Levels off around {n}°, short of the target', { n: heatEta(d.obj).levels.toFixed(0) })"
              >~{{ heatEta(d.obj).levels.toFixed(0) }}°</span
            ><span v-else class="eta mono" :data-tip="t('Time to reach the target')">{{
              fmtEta(heatEta(d.obj).secs)
            }}</span></template
          ><span v-if="canTarget(d) && !state.editDash" class="mono tt" :class="{ on: S(d.obj).target > 0 }">{{
            S(d.obj).target > 0 ? '→ ' + S(d.obj).target.toFixed(0) + '°' : t('off')
          }}</span>
        </div>
        <div v-if="envLine(d.obj)" class="env mono mu">{{ envLine(d.obj) }}</div>
        <div class="row" style="gap: 4px; align-items: baseline">
          <span class="tbig">{{ S(d.obj).temperature != null ? S(d.obj).temperature.toFixed(1) : '--' }}</span
          ><small class="mu" style="font-size: 15px">°C</small>
        </div>
        <div class="bar">
          <div
            :style="{
              width:
                (S(d.obj).power != null ? S(d.obj).power * 100 : S(d.obj).speed != null ? S(d.obj).speed * 100 : 0) +
                '%',
              background: S(d.obj).target > 0 ? 'var(--heat)' : 'var(--mu2)',
            }"
          ></div>
        </div>
        <div v-if="open === d.id" class="pop card" :class="{ rt: popRight }" @click.stop>
          <HeaterTarget :obj="d.obj" @done="open = null" />
        </div>
      </template>
      <!-- FAN -->
      <template v-else-if="d.kind === 'fan'">
        <div class="hd">
          <span class="lbl nm">{{ prettyName(d.obj) }}</span
          ><span v-if="d.auto" class="auto"><Icon name="lock" :size="11" :stroke="2.6" />{{ t('auto') }}</span>
        </div>
        <div class="row" style="gap: 10px">
          <Icon
            name="fan"
            :size="24"
            class="ki"
            style="flex: none"
            :class="{ spin: S(d.obj).speed > 0 }"
            :style="{ animationDuration: 1.9 - 1.4 * (S(d.obj).speed || 0) + 's' }"
          /><span v-if="S(d.obj).temperature != null || S(d.obj).rpm" class="rpmw"
            ><span v-if="S(d.obj).temperature != null" class="mono mu rpm"
              >{{ S(d.obj).temperature.toFixed(0) }}° → {{ S(d.obj).target?.toFixed(0) }}°</span
            ><span v-else class="mono mu rpm">{{ Math.round(S(d.obj).rpm) }} rpm</span
            ><span class="big">{{ pct(S(d.obj).speed) }}<small>%</small></span></span
          ><span v-else class="big">{{ pct(S(d.obj).speed) }}<small>%</small></span>
        </div>
        <div class="bar"><div :style="{ width: pct(S(d.obj).speed) + '%' }"></div></div>
        <div v-if="open === d.id" class="pop card" :class="{ rt: popRight }" @click.stop>
          <RangeSlider
            :label="prettyName(d.obj)"
            :model-value="pct(S(d.obj).speed)"
            :display="pct(S(d.obj).speed) + '%'"
            unit="%"
            @commit="setFan(d.obj, $event)"
          />
          <div class="seg">
            <button
              v-for="v in [0, 25, 50, 75, 100]"
              :key="v"
              :class="{ on: pct(S(d.obj).speed) === v }"
              @click="setFan(d.obj, v)"
            >
              {{ v ? v + '%' : t('Off') }}
            </button>
          </div>
        </div>
      </template>
      <!-- A LIGHT LIGHTSPEED DRIVES (its LED, its pin, or a WLED / ESP32 strip of its own) -->
      <template v-else-if="lsOf(d).length">
        <div class="hd">
          <span class="lbl nm">{{ prettyName(d.obj) }}</span
          ><a
            class="ext lsx"
            :href="pageUrl"
            target="_blank"
            rel="noopener"
            :aria-label="t('Open Lightspeed')"
            :data-tip="t('Open Lightspeed')"
            @click.stop.prevent="go('lightspeed')"
            ><Icon name="ext" :size="14" :stroke="2.4"
          /></a>
        </div>
        <div class="row" style="justify-content: space-between">
          <LightspeedSwatch :strips="lsOf(d)" /><Toggle
            :model-value="lsOn(d)"
            :label="prettyName(d.obj)"
            @update:model-value="lsSwitch(d, $event)"
          />
        </div>
        <span class="mono sm ell">{{ lsText(d) }}</span>
        <div v-if="open === d.id" class="pop card lspop" :class="{ rt: popRight }" @click.stop>
          <LightspeedPop :strips="lsOf(d)" @close="open = null" />
        </div>
      </template>
      <!-- OUTPUT PIN -->
      <template v-else-if="d.kind === 'pin'">
        <span class="lbl nm">{{ prettyName(d.obj) }}</span>
        <div class="row" style="justify-content: space-between">
          <Icon name="bulb" :size="24" :class="S(d.obj).value > 0 ? 'acc' : 'mu'" /><Toggle
            v-if="!isPwm(d.obj)"
            :model-value="S(d.obj).value > 0"
            :label="prettyName(d.obj)"
            @update:model-value="setPin(d.obj, $event ? 1 : 0)"
          />
        </div>
        <span class="mono sm"
          >{{ S(d.obj).value > 0 ? t('ON') : t('OFF')
          }}<template v-if="isPwm(d.obj)"> · {{ pct(S(d.obj).value) }}%</template></span
        >
        <div v-if="open === d.id" class="pop card" :class="{ rt: popRight }" @click.stop>
          <RangeSlider
            :label="prettyName(d.obj)"
            :model-value="pct(S(d.obj).value)"
            :display="pct(S(d.obj).value) + '%'"
            unit="%"
            @commit="setPin(d.obj, ($event / 100).toFixed(2))"
          />
        </div>
      </template>
      <!-- LED -->
      <template v-else-if="d.kind === 'led'">
        <span class="lbl nm">{{ prettyName(d.obj) }}</span>
        <div class="row" style="justify-content: space-between">
          <span class="sw" :style="{ background: ledOn(d.obj) ? ledHex(d.obj) : 'var(--s2)' }"></span
          ><Toggle
            :model-value="ledOn(d.obj)"
            :label="prettyName(d.obj)"
            @update:model-value="ledToggle(d.obj, $event)"
          />
        </div>
        <span class="mono sm">{{ ledOn(d.obj) ? ledHex(d.obj).toUpperCase() : t('OFF') }}</span>
        <div v-if="open === d.id" class="pop card" :class="{ rt: popRight }" @click.stop>
          <span class="lbl">{{ t('Color') }}</span>
          <LedPicker :id="d.obj" @set="(c, w) => setLedRgb(d.obj, c, w)" @close="open = null" />
          <button class="btn" @click="ledToggle(d.obj, false)">{{ t('Turn off') }}</button>
        </div>
      </template>
      <!-- FILAMENT SENSOR -->
      <template v-else-if="d.kind === 'filament'">
        <div class="hd">
          <span class="lbl nm">{{ prettyName(d.obj) }}</span
          ><Toggle
            v-if="!d.custom && S(d.obj).enabled !== undefined"
            :model-value="!!S(d.obj).enabled"
            :label="t('Enable sensor')"
            @update:model-value="gcode(`SET_FILAMENT_SENSOR SENSOR=${shortName(d.obj)} ENABLE=${$event ? 1 : 0}`)"
          />
        </div>
        <div class="row" style="gap: 10px" v-if="S(d.obj).filament_detected !== undefined">
          <Icon
            name="sensor"
            :size="24"
            :stroke="2.4"
            :style="{ color: S(d.obj).filament_detected ? null : 'var(--dg)' }"
          />
          <b style="font-size: 17px" :style="{ color: S(d.obj).filament_detected ? null : 'var(--dg)' }">{{
            S(d.obj).filament_detected ? t('Detected') : t('Empty')
          }}</b>
        </div>
        <div v-else class="row" style="gap: 10px">
          <Icon name="sensor" :size="24" :stroke="2.4" class="ki" /><b style="font-size: 15px">{{
            S(d.obj).enabled === false ? t('Disabled') : t('Active')
          }}</b>
        </div>
        <span v-if="sensorRunout(d.obj)" class="mono sm" style="color: var(--dg)">{{
          t('runout: {done} / {of} mm', {
            done: Math.round(sensorRunout(d.obj).done),
            of: Math.round(sensorRunout(d.obj).of),
          })
        }}</span>
        <!-- one line: a long reading is cut with … and shown whole on hover, instead of spilling out of the tile -->
        <span v-else class="mono sm mu ell" :title="sensorLine(d.obj)">{{ sensorLine(d.obj) }}</span>
      </template>
      <!-- PHOENIX -->
      <template v-else-if="d.kind === 'phoenix'">
        <div
          class="spl"
          role="button"
          :tabindex="state.editDash ? -1 : 0"
          :aria-label="'Phoenix: ' + phx.title + '. ' + (phx.act ? phx.act[0] : t('Setup'))"
          @click.stop="phxRun"
          @keydown.enter="phxRun"
        >
          <div class="hd">
            <span class="lbl">Phoenix</span><span class="chg">{{ phx.act ? phx.act[0] : t('Setup') }}</span>
          </div>
          <div class="row pst" :class="phx.tone" style="gap: 8px; min-width: 0" role="status">
            <Icon :name="phx.icon" :size="20" :stroke="2.4" :class="{ spin: phx.icon === 'refresh' }" />
            <b class="ell" style="font-size: 16px">{{ phx.title }}</b>
          </div>
          <span class="mu ell" style="font-size: 11.5px" :title="phx.sub">{{ phx.sub || '\u00a0' }}</span>
        </div>
      </template>
      <!-- SPOOLMAN -->
      <template v-else-if="d.kind === 'spoolman'">
        <!-- the tile chooses the spool; the arrow opens Spoolman itself -->
        <div
          class="spl"
          role="button"
          :tabindex="state.editDash ? -1 : 0"
          :aria-label="t('Choose spool')"
          @click.stop="!state.editDash && state.spoolman.server && (state.spoolPick = true)"
          @keydown.enter="!state.editDash && (state.spoolPick = true)"
        >
          <div class="hd">
            <span class="lbl">Spoolman</span><span class="chg"><Icon name="spool" :size="13" />{{ t('Change') }}</span
            ><a
              class="ext"
              :href="spoolUrl || undefined"
              target="_blank"
              rel="noopener"
              :aria-label="t('Open Spoolman')"
              :data-tip="t('Open Spoolman')"
              @click.stop
              ><Icon name="ext" :size="14" :stroke="2.4"
            /></a>
          </div>
          <div v-if="spool" class="row" style="gap: 10px; min-width: 0">
            <span class="spool" :style="{ background: '#' + (spool.filament?.color_hex || '333') }"></span>
            <div class="col" style="gap: 0; min-width: 0">
              <b class="ell" style="font-size: 14px">{{ spool.filament?.name || spool.filament?.material }}</b
              ><span class="mono mu ell" style="font-size: 11px">{{ spool.filament?.material }} · #{{ spool.id }}</span>
            </div>
          </div>
          <div v-else class="mu" style="font-size: 13px">{{ t('No active spool') }}</div>
          <div v-if="spool" class="row">
            <div class="bar grow">
              <div
                :style="{
                  width:
                    Math.min(
                      100,
                      (spool.remaining_weight / (spool.initial_weight || spool.filament?.weight || 1000)) * 100,
                    ) + '%',
                }"
              ></div>
            </div>
            <b class="mono" style="font-size: 12px">{{ Math.round(spool.remaining_weight || 0) }} g</b>
          </div>
        </div>
      </template>
    </div>
  </TransitionGroup>
  <Modal v-if="renaming" :title="t('Card name')" @close="renaming = null">
    <input
      v-model="renaming.value"
      class="input"
      :placeholder="prettyName(renaming.obj)"
      :aria-label="t('Card name')"
      @keydown.enter="saveRename"
    />
    <span class="mu" style="font-size: 12px">{{
      t('Empty uses the name from printer.cfg ({name}).', { name: renaming.obj })
    }}</span>
    <template #foot
      ><button class="btn lg" @click="renaming = null">{{ t('Cancel') }}</button
      ><button class="btn lg acc" @click="saveRename">{{ t('Save') }}</button></template
    >
  </Modal>
</template>
<style scoped>
.env {
  font-size: 11px;
  margin: 1px 0 -3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ds {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(124px, 144px));
  gap: 8px;
  flex: 1;
  min-width: 0;
}

.dc {
  position: relative;
  background: var(--s1);
  border: 1px solid transparent;
  border-radius: var(--r);
  height: 78px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
}
.dc.click {
  transition:
    border-color 0.2s var(--ease-out),
    translate 0.2s var(--ease-out),
    box-shadow 0.2s var(--ease-out),
    scale 0.3s var(--spring);
  cursor: pointer;
  user-select: none;
}
.dc.wide {
}
.dc.edit .hd {
  padding-right: 56px;
}
.dc.edit {
  cursor: grab;
  border-style: dashed;
  border-color: var(--mu2);
}
.dc.hid {
  opacity: 0.35;
}
.dc.drag {
  translate: var(--dx) var(--dy);
  opacity: 0.85;
  border-color: var(--ac);
  z-index: 30;
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
  cursor: grabbing;
}
.mv {
  transition: transform 0.25s ease;
}
.ds.editing .dc:not(.drag) {
  translate: var(--dx) var(--dy);
  transition: translate 0.18s ease;
}
.ds.settle .dc {
  transition: none;
}
.dc.over {
  outline: 2px solid var(--ac);
  outline-offset: -2px;
  z-index: 20;
}
.ds.editing .dc {
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.dc.hot {
  box-shadow: inset 0 0 0 1px var(--heat-ln);
}
.dc.edit .spl {
  pointer-events: none;
}
.etools {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 2;
  display: flex;
  gap: 2px;
}
.etools .btn {
  width: 26px;
  height: 26px;
  background: var(--s1);
}
/* Customize: the edit buttons sit at the top right, so the name gets the rest of the header to itself (the auto
   badge, the heat-up time and the switches step aside) */
.dc.edit .hd > :not(.nm) {
  display: none;
}
.dc.edit .hd {
  padding-right: 54px;
}
/* phone: three tiles in a row leave no room beside the value, so the edit buttons get a row of their own under
   the tile instead of covering the value, the switch or the colour */
@media (max-width: 700px) {
  .ds.editing .dc.edit {
    height: auto;
    min-height: 78px;
    justify-content: flex-start;
    gap: 4px;
  }
  .ds.editing .etools {
    position: static;
    order: 99;
    margin-top: auto;
    gap: 4px;
  }
  .ds.editing .etools .btn {
    flex: 1;
    width: auto;
    height: 24px;
  }
  .ds.editing .dc.edit .hd {
    padding-right: 0;
  }
}
.eta {
  margin-left: auto;
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--mu);
  white-space: nowrap;
}
.eta.lv {
  color: var(--wn);
}
.tbig {
  font-size: 22px;
  font-weight: 600;
  line-height: 1;
}
.tt {
  font-size: 12px;
  color: var(--mu);
  flex-shrink: 0;
}
.tt.on {
  color: var(--heat);
  font-weight: 600;
}
.dc.click:hover,
.dc.open {
  border-color: var(--k, var(--mu2));
}
/* outside Customize (where dragging moves the tiles) a tile rises a little under the pointer and dips when pressed */
.ds:not(.editing) .dc.click:hover {
  translate: 0 -2px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.18);
}
.ds:not(.editing) .dc.click:not(.open):active {
  scale: 0.97;
  transition-duration: 0.06s;
}
@media (prefers-reduced-motion: reduce) {
  .ds:not(.editing) .dc.click:hover {
    translate: none;
  }
  .ds:not(.editing) .dc.click:not(.open):active {
    scale: none;
  }
}
.dc.open {
  z-index: 60;
}
.hd {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.auto {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 500;
  color: var(--mu);
  flex-shrink: 0;
}
/* fan RPM sits above the percentage: next to it, it squeezed the fan icon on narrow tiles */
.rpmw {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.rpm {
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
}
.ki {
  color: var(--k, var(--mu));
}
.dc .bar > div {
  background: var(--k, var(--mu));
}
.dc .bar {
  background: rgba(255, 255, 255, 0.06);
}
.mu {
  color: var(--mu);
}
.big {
  font-size: 20px;
  font-weight: 600;
}
.big small {
  font-size: 13px;
  color: var(--mu);
}
.sm {
  font-size: 12px;
  font-weight: 600;
}
.sw {
  width: 28px;
  height: 28px;
  border-radius: 14px;
  border: 3px solid var(--s2);
  outline: 2px solid var(--bd);
}
.swb {
  width: 30px;
  height: 30px;
  border-radius: 15px;
  border: 2px solid var(--bd);
}
.pop.rt {
  left: auto;
  right: 0;
}
.pop {
  position: absolute;
  top: calc(100% + 6px);
  left: 0;
  width: 300px;
  z-index: 40;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
  cursor: default;
}
.spl {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  height: 100%;
  color: var(--tx);
  text-decoration: none;
  gap: 4px;
  cursor: pointer;
}
/* on hover the label turns into "Change"; the Spoolman link keeps its corner */
.spl .chg {
  display: none;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--tx);
  white-space: nowrap;
}
.dc:hover .spl .chg,
.spl:focus-visible .chg {
  display: inline-flex;
}
.dc:hover .spl .hd > .lbl,
.spl:focus-visible .hd > .lbl {
  display: none;
}
/* a light Lightspeed drives: its glow follows the effect (LightspeedSwatch sets --lsc) */
.dc.lst {
  --lc: var(--lsc);
}
.spl .ext,
.lsx {
  display: grid;
  place-items: center;
  color: var(--mu);
  padding: 2px;
  margin: -2px;
  border-radius: 4px;
}
.spl .ext:hover,
.lsx:hover {
  color: var(--tx);
  background: var(--s3);
}
.pst {
  --tone: var(--mu);
}
.pst.ok {
  --tone: var(--ok);
}
.pst.wn {
  --tone: var(--wn);
}
.pst.dg {
  --tone: var(--dg);
}
.pst.ac {
  --tone: var(--ac);
}
.pst :deep(svg) {
  color: var(--tone);
  flex-shrink: 0;
}
.spool {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  border-radius: 14px;
  border: 5px solid #3a3a3a;
}
.ds.ph {
  gap: 6px;
}
.ds.ph .dc {
  height: 58px;
  padding: 6px 8px;
}
.ds.ph .lbl {
  font-size: 11px;
}
.ds.ph .tbig {
  font-size: 18px;
}
.ds.ph .tbig + small {
  font-size: 11px !important;
}
.ds.ph .big,
.ds.ph .row > b {
  font-size: 15px !important;
}
.ds.ph .big small {
  font-size: 11px;
}
.ds.ph .row {
  gap: 6px !important;
}
.ds.ph .dc > .row :deep(svg) {
  width: 18px;
  height: 18px;
}
.ds.ph .bar {
  height: 4px;
}
/* the second line under a value (pin state, sensor note, fan rpm, Phoenix detail) has no room on a phone tile */
.ds.ph .spl > .row:last-child,
.ds.ph .dc > span.mono.sm,
.ds.ph .rpm,
.ds.ph .spl > .mu.ell,
.ds.ph .tt:not(.on) {
  display: none;
}
.ell {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
