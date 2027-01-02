<script setup>
// Multi material units, found automatically:
//   Happy Hare (ERCF, Tradrack, ...) -> printer object "mmu"
//   AFC / Box Turtle                 -> printer objects "AFC" and "AFC_stepper <lane>" / "AFC_lane <lane>"
// Gates show colour, material and which tool uses them. Anything that moves filament needs a second click.
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import CardTitle from './CardTitle.vue';
import Icon from './Icon.vue';
import CardCollapse from './CardCollapse.vue';
import GateFilament from './GateFilament.vue';
import MmuPath from './MmuPath.vue';
import MmuFeedback from './MmuFeedback.vue';
import MmuToolMap from './MmuToolMap.vue';
import MmuMenu from './MmuMenu.vue';
import MmuDryer from './MmuDryer.vue';
import MmuSpool from './MmuSpool.vue';
import Popover from './Popover.vue';
import { state, S, gcode, toast, isPrinting, mmuLocked } from '../store';
import { api } from '../api/moonraker';
import { t } from '../i18n';
import { mmuUnits } from '../mmuDryer';
import { gateLayout, filamentWay, GAP } from '../mmuLayout';

const kind = computed(() => (state.objects.includes('mmu') ? 'hh' : state.objects.includes('AFC') ? 'afc' : null));
const has = (c) => Object.keys(state.commands || {}).some((k) => k.toUpperCase() === c);
const armed = ref('');
async function run(cmd) {
  if (armed.value !== cmd) {
    armed.value = cmd;
    setTimeout(() => {
      if (armed.value === cmd) armed.value = '';
    }, 4000);
    return;
  }
  armed.value = '';
  open.value = null;
  try {
    await gcode(cmd);
  } catch (e) {
    toast(e.message, 'error');
  }
}
const open = ref(null); // gate index with its menu open
const openEl = ref(null); // that gate's tile: the popup opens next to it
function toggleGate(g, e) {
  if (open.value === g.id) open.value = null;
  else {
    openEl.value = e.currentTarget;
    open.value = g.id;
  }
}
const closeMenu = () => (open.value = null);
const openGate = computed(() => list.value.find((g) => g.id === open.value) || null);
onMounted(() => document.addEventListener('click', closeMenu));
onBeforeUnmount(() => document.removeEventListener('click', closeMenu));
const rgb = (c) => {
  if (!c) return null;
  if (Array.isArray(c))
    return `rgb(${c
      .slice(0, 3)
      .map((x) => Math.round(x * 255))
      .join(',')})`;
  const s = String(c).replace(/^#/, '');
  return /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s) ? '#' + s.slice(0, 6) : c;
};

// ---------------- Happy Hare
const m = computed(() => S('mmu'));
const STATUS = {
  '-1': ['Unknown', 'var(--mu2)'],
  0: ['Empty', 'var(--dg)'],
  1: ['Ready', 'var(--ok)'],
  2: ['Ready (buffer)', 'var(--ok)'],
};
const gates = computed(() => {
  const x = m.value;
  if (kind.value !== 'hh') return [];
  const n = x.num_gates || (x.gate_status || []).length;
  const ttg = x.ttg_map || [];
  return Array.from({ length: n }, (_, g) => ({
    id: g,
    label: String(g),
    status: x.gate_status?.[g] ?? -1,
    color: rgb(x.gate_color_rgb?.[g]) || rgb(x.gate_color?.[g]),
    material: x.gate_material?.[g] || '',
    // Happy Hare reports the name as gate_filament_name (gate_name on older versions)
    name: x.gate_filament_name?.[g] || x.gate_name?.[g] || '',
    vendor: x.gate_vendor?.[g] || '',
    hex: x.gate_color?.[g] || '', // as set: rrggbb, rrggbbaa or a w3c name
    temp: x.gate_temperature?.[g],
    spoolId: x.gate_spool_id?.[g],
    weight: x.gate_remaining_weight?.[g] > 0 ? x.gate_remaining_weight[g] : null,
    full: x.gate_initial_weight?.[g] || 0,
    drying: x.drying_state?.[g] === 'active',
    speed: x.gate_speed_override?.[g] ?? 100,
    tools: ttg.map((gg, tool) => (gg === g ? tool : null)).filter((v) => v != null),
    current: x.gate === g,
  }));
});
const hhTool = computed(() => (m.value.tool === -2 ? t('Bypass') : m.value.tool >= 0 ? 'T' + m.value.tool : '?'));

// ---------------- AFC / Box Turtle
const lanes = computed(() => {
  if (kind.value !== 'afc') return [];
  const cur = S('AFC').current_load;
  return state.objects
    .filter((o) => /^AFC_(stepper|lane) /.test(o))
    .map((o, i) => {
      const l = S(o),
        name = l.name || o.split(' ').slice(1).join(' ');
      const ready = l.prep && l.load;
      return {
        id: name,
        label: name.replace(/^lane/i, ''),
        status: l.tool_loaded ? 1 : ready ? 1 : l.prep ? 2 : 0,
        color: rgb(l.color),
        material: l.material || '',
        weight: l.weight,
        spoolId: l.spool_id,
        tools: l.map ? [String(l.map).replace(/^T/i, '')] : [],
        current: cur === name || l.tool_loaded,
        loaded: !!l.tool_loaded,
        unit: l.unit,
        lstatus: l.status,
      };
    });
});
// ---------------- Spoolman: what is left on each gate's spool (vendor, weight, length), by the gate's spool id
const spools = ref({});
async function loadSpools() {
  if (!state.spoolman.server || !kind.value) return;
  try {
    const r = await api.call('server.spoolman.proxy', {
      request_method: 'GET',
      path: '/v1/spool?allow_archived=false',
      use_v2_response: true,
    });
    const map = {};
    for (const sp of Array.isArray(r.response) ? r.response : []) map[sp.id] = sp;
    spools.value = map;
  } catch {}
}
let spoolTimer = null;
onMounted(() => {
  loadSpools();
  spoolTimer = setInterval(loadSpools, 60000); // Spoolman's weights change while printing
});
onBeforeUnmount(() => clearInterval(spoolTimer));
watch(() => [state.spoolman.server, kind.value, (m.value.gate_spool_id || []).join(',')].join('|'), loadSpools);
function withSpool(g) {
  const sp = g.spoolId > 0 ? spools.value[g.spoolId] : null;
  const share = (left, full) => (full > 0 && left != null ? Math.max(0, Math.min(100, (left / full) * 100)) : null);
  if (!sp) return { ...g, pct: share(g.weight, g.full) };
  const full = sp.initial_weight || sp.filament?.weight;
  const left = sp.remaining_weight ?? g.weight;
  return {
    ...g,
    spool: sp,
    weight: left,
    full,
    length: sp.remaining_length,
    vendor: sp.filament?.vendor?.name || '',
    spoolName: sp.filament?.name || '',
    temp: g.temp || sp.filament?.settings_extruder_temp,
    pct: share(left, full),
  };
}
const list = computed(() => (kind.value === 'hh' ? gates.value : lanes.value).map(withSpool));
// the gate the details show: the one whose menu is open, otherwise the one in use
const detail = computed(() => list.value.find((g) => g.id === open.value) || list.value.find((g) => g.current) || null);
// the gates by MMU unit, each in its own enclosure when it has one (MmuDryer)
const units = computed(() => {
  if (kind.value !== 'hh') return [{ i: 0, gates: list.value, heaters: [], sensors: [] }];
  return mmuUnits(S('mmu_machine'), list.value.length, state.objects)
    .map((u) => ({ ...u, gates: list.value.slice(u.first, u.first + u.n) }))
    .filter((u) => u.gates.length);
});
const isLoaded = computed(() => (kind.value === 'hh' ? m.value.filament === 'Loaded' : !!current.value?.loaded));
const loadedText = computed(() =>
  kind.value === 'hh' ? t(m.value.filament || 'Unknown') : current.value?.loaded ? t('Loaded') : t('Unloaded'),
);
const kg = (g) => (g >= 1000 ? +(g / 1000).toFixed(g % 1000 ? 1 : 0) + ' kg' : Math.round(g) + ' g');
const toolLabel = (g) => (g.tools.length ? 'T' + g.tools[0] + (g.tools.length > 1 ? '+' : '') : '');
const about = (g) =>
  [g.vendor, g.temp && g.temp + '°C', g.spoolId > 0 && '#' + g.spoolId].filter(Boolean).join(' · ') ||
  (g.spoolName || g.name ? g.material : '');
const current = computed(() => list.value.find((g) => g.current));

function gateActions(g) {
  const out = [];
  if (kind.value === 'hh') {
    for (const tool of g.tools)
      out.push({
        label: t('Load T{n}', { n: tool }),
        cmd: `MMU_CHANGE_TOOL TOOL=${tool}`,
        need: 'MMU_CHANGE_TOOL',
        icon: 'load',
      });
    out.push({ label: t('Select gate'), cmd: `MMU_SELECT GATE=${g.id}`, need: 'MMU_SELECT', icon: 'right' });
    out.push({ label: t('Check gate'), cmd: `MMU_CHECK_GATE GATE=${g.id}`, need: 'MMU_CHECK_GATE', icon: 'search' });
  } else {
    out.push({ label: t('Load to toolhead'), cmd: `CHANGE_TOOL LANE=${g.id}`, need: 'CHANGE_TOOL', icon: 'load' });
    if (g.loaded)
      out.push({
        label: t('Unload from toolhead'),
        cmd: `TOOL_UNLOAD LANE=${g.id}`,
        need: 'TOOL_UNLOAD',
        icon: 'unload',
      });
    out.push({ label: t('Eject lane'), cmd: `LANE_UNLOAD LANE=${g.id}`, need: 'LANE_UNLOAD', icon: 'up' });
  }
  return out.filter((a) => has(a.need));
}
// the buttons always in reach, and the ones behind More
const mainActions = computed(() => {
  if (kind.value === 'hh') {
    const x = m.value;
    return [
      ['MMU_LOAD', 'Load', 'load'],
      ['MMU_UNLOAD', 'Unload', 'unload'],
      ['MMU_EJECT', 'Eject', 'up'],
      ...(x.print_state === 'pause_locked' || x.is_locked ? [['MMU_UNLOCK', 'Unlock', 'lock']] : []),
    ].filter(([c]) => has(c));
  }
  return [
    ['TOOL_UNLOAD', 'Unload', 'unload'],
    ['AFC_CALIBRATION', 'Calibrate', 'target'],
  ].filter(([c]) => has(c));
});
const moreActions = computed(() =>
  kind.value !== 'hh'
    ? []
    : [
        ['MMU_HOME', 'Home', 'home'],
        ['MMU_CHECK_GATE ALL=1', 'Check all gates', 'search'],
        ['MMU_RECOVER', 'Recover', 'refresh'],
        ...(m.value.has_bypass ? [['MMU_SELECT_BYPASS', 'Bypass', 'right']] : []),
      ].filter(([c]) => has(c.split(' ')[0])),
);
const more = ref(false);
function runMore(c) {
  if (armed.value === c) more.value = false;
  run(c);
}
const moreEl = ref(null);
// editing what is loaded in a gate / lane
const editGate = ref(null);
const canSetFilament = computed(() =>
  kind.value === 'hh' ? has('MMU_GATE_MAP') : has('SET_COLOR') || has('SET_MATERIAL'),
);
const busy = computed(() => (kind.value === 'hh' ? m.value.action && m.value.action !== 'Idle' : false));
const toolMap = ref(false);
// the path needs Happy Hare's filament position; older versions without it keep the plain card
const hasPath = computed(() => kind.value === 'hh' && m.value.filament_pos != null);

// ---- the gates fill the card's width (mmuLayout.js), and the filament of the gate in use runs from its spool into
// the path: measured from where the tiles really are
const stage = ref(null);
const width = ref(0);
const BOX = 24; // px the enclosure's edge takes off the width
const layoutOf = (u) => gateLayout(u.gates.length, width.value - BOX - (units.value.length > 1 ? SIDE : 0));
const SIDE = 16; // px left of the units, for the filament of an upper one
const columns = (u) => {
  const l = layoutOf(u);
  return l.mode === 'big' && u.gates.some((g) => g.current)
    ? u.gates.map((g) => `minmax(0, ${g.current ? 1.8 : 1}fr)`).join(' ')
    : `repeat(${l.cols}, minmax(0, 1fr))`;
};
const tells = (u, g) => {
  const { mode } = layoutOf(u);
  return g.status !== 0 && (mode === 'all' || (mode === 'big' && g.current));
};
const small = computed(() => units.value.some((u) => layoutOf(u).mode === 'small'));
const way = ref(null); // { d, lead }
function measure() {
  const root = stage.value;
  if (!root || !hasPath.value) return (way.value = null);
  const box = (el) => {
    let x = 0,
      y = 0;
    for (let e = el; e && e !== root; e = e.offsetParent) {
      x += e.offsetLeft;
      y += e.offsetTop;
    }
    return { x, y, w: el.offsetWidth, h: el.offsetHeight };
  };
  // an svg has no offsets of its own: its frame (.ring) has
  const mid = (tile) => {
    const b = box(tile.querySelector('.ring'));
    return b.x + b.w / 2;
  };
  const track = root.querySelector('.trk'),
    groups = [...root.querySelectorAll('.unit')],
    first = root.querySelector('.gate');
  if (!track || !first) return (way.value = null);
  const inX = Math.round(mid(first)),
    lead = inX + 14;
  const tile = root.querySelector('.gate.cur');
  if (!tile) return (way.value = { d: '', lead });
  const k = groups.findIndex((g) => g.contains(tile));
  const tiles = [...groups[k].querySelectorAll('.gate')];
  const l = layoutOf(units.value[k]);
  const i = tiles.indexOf(tile),
    b = box(tile);
  const col = i % l.cols;
  const bottom = (g) => {
    const q = box(g);
    return q.y + q.h + 10;
  };
  const t0 = box(track);
  way.value = {
    lead,
    d: filamentWay({
      x: Math.round(mid(tile)),
      y: b.y + b.h,
      gapX: Math.floor(i / l.cols) < l.rows - 1 ? (col < l.cols - 1 ? b.x + b.w + GAP / 2 : b.x - GAP / 2) : null,
      under: bottom(groups[k]),
      side: k < groups.length - 1 ? 5 : null,
      last: bottom(groups.at(-1)),
      inX,
      toX: lead + 4,
      toY: t0.y + (track.dataset.mid ? +track.dataset.mid : 27),
    }),
  };
}
let sizes;
onMounted(() => {
  sizes = new ResizeObserver(() => {
    if (!stage.value) return;
    width.value = stage.value.clientWidth;
    nextTick(measure);
  });
});
onBeforeUnmount(() => sizes?.disconnect());
watch(
  stage,
  (el, old) => {
    if (old) sizes?.unobserve(old);
    if (el) sizes?.observe(el);
  },
  { flush: 'post' },
);
onMounted(() => stage.value && sizes.observe(stage.value));
watch(() => [current.value?.id, units.value.map((u) => u.n).join(), hasPath.value, width.value], measure, {
  flush: 'post',
});
</script>

<template>
  <section class="card mmu">
    <div class="card-h">
      <CardTitle :text="kind === 'afc' ? 'Box Turtle / AFC' : 'MMU'" />
      <!-- what is in use, in the middle of the header -->
      <div v-if="kind" class="hst">
        <b>{{ kind === 'hh' ? hhTool : current ? 'T' + (current.tools[0] ?? '?') : '-' }}</b>
        <span
          >{{ kind === 'hh' ? t('Gate') : t('Lane') }}
          {{ current?.label ?? (kind === 'hh' && m.gate === -2 ? t('Bypass') : '-') }}</span
        >
        <span :class="{ ld: isLoaded }">{{ loadedText }}</span>
      </div>
      <div class="acts">
        <span v-if="kind === 'hh'" class="chip" :style="{ color: busy ? 'var(--wn)' : 'var(--mu)' }"
          ><i></i>{{ m.enabled === false ? t('Disabled') : t(m.action || 'Idle') }}</span
        >
        <span v-if="kind === 'hh' && m.sync_drive" class="chip" :data-tip="t('Gear motor synced to the extruder')"
          >sync</span
        >
        <MmuMenu v-if="kind === 'hh'" :gates="gates" @tool-map="toolMap = true" @edit-gate="(g) => (editGate = g)" />
      </div>
      <CardCollapse />
    </div>
    <div v-if="!kind" class="empty">{{ t('No MMU found (Happy Hare or AFC).') }}</div>
    <template v-else>
      <div ref="stage" class="stage" :class="{ many: units.length > 1, plain: !hasPath }">
        <div v-for="u in units" :key="u.i" class="unit">
          <MmuDryer :unit="u" :gates="u.gates" :many="units.length > 1">
            <div class="gates" :class="layoutOf(u).mode" :style="{ gridTemplateColumns: columns(u) }">
              <div
                v-for="g in u.gates"
                :key="g.id"
                class="gate"
                :class="{ cur: g.current, gempty: g.status === 0, open: open === g.id }"
              >
                <button
                  class="gb"
                  :aria-label="
                    (kind === 'hh' ? t('Gate') : t('Lane')) +
                    ' ' +
                    g.label +
                    (g.tools.length ? ', T' + g.tools.join(', T') : '')
                  "
                  @click.stop="toggleGate(g, $event)"
                >
                  <span class="ring" :data-tip="g.pct != null ? Math.round(g.pct) + '% · ' + kg(g.weight) : null"
                    ><MmuSpool :color="g.color" :pct="g.pct" :empty="g.status === 0 || !g.color"
                  /></span>
                  <span v-if="tells(u, g)" class="tx">
                    <b class="gn"
                      >{{ toolLabel(g) || '–' }} · {{ g.spoolName || g.name || g.material || t('Unknown') }}</b
                    >
                    <span class="mat">{{ about(g) }}</span>
                    <span v-if="g.weight != null" class="wt"
                      ><b>{{ kg(g.weight) }}</b
                      ><template v-if="g.full"> / {{ kg(g.full) }}</template
                      ><template v-if="g.length"> · {{ Math.round(g.length / 1000) }} m</template></span
                    >
                  </span>
                  <span v-else class="tx">
                    <b class="gn" :class="{ mu: !g.tools.length }">{{ toolLabel(g) || '–' }}</b>
                    <span class="mat">{{ g.status === 0 ? t('Empty') : g.material || '—' }}</span>
                    <span v-if="g.weight != null && g.status !== 0 && layoutOf(u).mode !== 'small'" class="wt">{{
                      kg(g.weight)
                    }}</span>
                  </span>
                  <Icon v-if="u.perGate && g.drying" name="flame" :size="13" class="dr" />
                  <i
                    class="st"
                    :style="{ background: (STATUS[g.status] || STATUS[-1])[1] }"
                    :aria-label="t((STATUS[g.status] || STATUS[-1])[0])"
                  ></i>
                </button>
              </div>
            </div>
          </MmuDryer>
        </div>
        <div class="low" :class="{ path: hasPath }">
          <!-- small tiles have no room for it: the gate in use (or the one whose menu is open) -->
          <div v-if="small && detail" class="det" :style="{ paddingLeft: hasPath && way ? way.lead + 4 + 'px' : 0 }">
            <b>{{ toolLabel(detail) }} {{ detail.spoolName || detail.name || detail.material || t('Unknown') }}</b>
            <span class="mu">{{ about(detail) }}</span>
            <span v-if="detail.weight != null" class="mu"
              >{{ kg(detail.weight) }}<template v-if="detail.full"> / {{ kg(detail.full) }}</template></span
            >
          </div>
          <MmuPath v-if="hasPath" :mmu="m" :color="current?.color" :lead="way?.lead || 0" />
          <div
            v-else-if="kind === 'hh' && m.bowden_progress >= 0 && busy"
            class="bar state"
            :style="{ '--pst': 'var(--wn)' }"
          >
            <div :style="{ width: m.bowden_progress + '%' }"></div>
          </div>
          <MmuFeedback v-if="kind === 'hh'" :mmu="m" />
        </div>
        <svg v-if="way?.d" class="way" aria-hidden="true">
          <path :d="way.d" class="rim" />
          <path :d="way.d" :style="{ stroke: current?.status === 0 ? 'var(--s3)' : current?.color || 'var(--mu2)' }" />
        </svg>
      </div>
      <div v-if="kind === 'hh' && m.reason_for_pause && ['paused', 'pause_locked'].includes(m.print_state)" class="why">
        <Icon name="warn" :size="15" />{{ m.reason_for_pause }}
      </div>
      <!-- a gate's actions: a popup next to its tile -->
      <Popover v-if="openGate" :anchor="openEl" :width="260" @close="open = null">
        <div class="gm" @click.stop>
          <div class="gh">
            <MmuSpool
              class="gsp"
              :color="openGate.color"
              :pct="openGate.pct"
              :empty="openGate.status === 0 || !openGate.color"
            />
            <div class="ghx">
              <b>{{
                openGate.spoolName ||
                openGate.name ||
                openGate.material ||
                (kind === 'hh' ? t('Gate {n}', { n: openGate.label }) : openGate.id)
              }}</b>
              <span class="mu sm"
                >{{ kind === 'hh' ? t('Gate {n}', { n: openGate.label }) : openGate.id }} ·
                {{ t((STATUS[openGate.status] || STATUS[-1])[0])
                }}<template v-if="openGate.temp"> · {{ openGate.temp }}°</template
                ><template v-if="openGate.weight != null"> · {{ kg(openGate.weight) }}</template></span
              >
            </div>
          </div>
          <button
            v-for="a in gateActions(openGate)"
            :key="a.cmd"
            class="btn clear mi"
            :class="{ arm: armed === a.cmd }"
            :disabled="mmuLocked"
            @click="run(a.cmd)"
          >
            <Icon :name="a.icon || 'right'" :size="16" />{{
              armed === a.cmd ? t('Tap again: {action}', { action: a.label }) : a.label
            }}
          </button>
          <button
            v-if="canSetFilament"
            class="btn clear mi"
            @click="
              editGate = openGate;
              open = null;
            "
          >
            <Icon name="pencil" :size="16" />{{ t('Set filament') }}
          </button>
          <span v-if="!gateActions(openGate).length && !canSetFilament" class="mu sm">{{
            t('No commands available for this unit.')
          }}</span>
        </div>
      </Popover>
      <div class="acts2">
        <button
          v-for="[c, l, ic] in mainActions"
          :key="c"
          class="btn"
          :class="{ acc: armed === c }"
          :disabled="c === 'AFC_CALIBRATION' ? isPrinting : mmuLocked && !/RECOVER|UNLOCK/.test(c)"
          @click="run(c)"
        >
          <Icon :name="ic" :size="14" />{{ armed === c ? t('Again') : t(l) }}
        </button>
        <button
          v-if="moreActions.length || (kind === 'hh' && has('MMU_TTG_MAP'))"
          ref="moreEl"
          class="btn"
          :aria-expanded="more"
          @click="more = !more"
        >
          <Icon name="list" :size="14" />{{ t('More') }}…
        </button>
        <Popover v-if="more" :anchor="moreEl" :width="220" @close="more = false">
          <div class="gm">
            <button
              v-for="[c, l, ic] in moreActions"
              :key="c"
              class="btn clear mi"
              :class="{ arm: armed === c }"
              :disabled="mmuLocked && c !== 'MMU_RECOVER'"
              @click="runMore(c)"
            >
              <Icon :name="ic" :size="16" />{{ armed === c ? t('Tap again: {action}', { action: t(l) }) : t(l) }}
            </button>
            <button
              v-if="has('MMU_TTG_MAP')"
              class="btn clear mi"
              @click="
                more = false;
                toolMap = true;
              "
            >
              <Icon name="shuffle" :size="16" />{{ t('Tool map') }}
            </button>
          </div>
        </Popover>
      </div>
    </template>
    <GateFilament
      v-if="editGate"
      :gate="editGate"
      :gates="kind === 'hh' ? gates : null"
      :spoolman="m.spoolman_support || 'off'"
      :kind="kind"
      @close="editGate = null"
    />
    <MmuToolMap v-if="toolMap" @close="toolMap = false" />
  </section>
</template>

<style scoped>
.hst {
  flex: 1;
  display: flex;
  justify-content: center;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
  font-size: 13px;
  color: var(--mu);
  white-space: nowrap;
  overflow: hidden;
}
.hst b {
  font-size: 16px;
  color: var(--tx);
  font-variant-numeric: tabular-nums;
}
.hst .ld {
  color: var(--ok);
}
.stage {
  position: relative;
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  gap: 14px;
}
.stage.plain {
  justify-content: flex-start;
}
.stage.many .unit {
  margin-left: 16px;
}
.way {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.way path {
  fill: none;
  stroke-width: 6;
}
/* a dark filament still shows on a dark card */
.way .rim {
  stroke: color-mix(in srgb, var(--tx) 45%, var(--s1));
  stroke-width: 8;
}
.low {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.low.path {
  padding-top: 8px;
}
.det {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.why {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--wn) 14%, transparent);
  font-size: 13px;
}
.why :deep(svg) {
  color: var(--wn);
}
.gates {
  position: relative;
  z-index: 1; /* over the filament coming out of a spool */
  display: grid;
  gap: 8px;
}
.gate {
  min-width: 0;
  display: flex;
}
.gb {
  position: relative;
  width: 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px 8px 8px;
  text-align: left;
  border: none;
  border-radius: 12px;
  background: var(--s2);
  color: var(--tx);
}
.gb:hover {
  background: var(--s3);
}
.gate.cur .gb {
  box-shadow: inset 0 0 0 2px var(--ac);
}
.gate.gempty .gb > :not(.st) {
  opacity: 0.55;
}
.ring {
  flex: none;
  width: 56px;
  height: 56px;
}
.ring svg {
  width: 100%;
  height: 100%;
}
.small .gb {
  flex-direction: column;
  gap: 4px;
  padding: 7px 4px;
  text-align: center;
}
.small .ring {
  width: 42px;
  height: 42px;
}
.tx {
  display: flex;
  flex-direction: column;
  min-width: 0;
  max-width: 100%;
  gap: 1px;
}
.gn,
.mat,
.wt {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.gn {
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}
.gn.mu {
  color: var(--mu2);
}
.mat,
.wt {
  font-size: 12px;
  color: var(--mu);
  font-variant-numeric: tabular-nums;
}
.wt b {
  color: var(--tx);
}
.dr {
  position: absolute;
  right: 7px;
  bottom: 6px;
  color: var(--wn);
}
.st {
  /* status: in the tile's top right corner */
  position: absolute;
  top: 7px;
  right: 7px;
  width: 8px;
  height: 8px;
  border-radius: 4px;
}
.gsp {
  width: 34px;
  height: 34px;
}
.gm {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.gh {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 2px 2px 8px;
  margin-bottom: 4px;
  border-bottom: 1px solid var(--bd);
}
.ghx {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.ghx b {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mi {
  justify-content: flex-start;
  gap: 10px;
  height: 40px;
  color: var(--tx);
  font-weight: 600;
}
.btn.mi.arm,
.btn.mi.arm:hover {
  background: color-mix(in srgb, var(--ac) 18%, transparent);
  color: var(--ac);
}
.acts2 {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: auto;
}
/* small buttons, so the row fits on one line on a tablet */
.acts2 .btn {
  flex: 1 1 auto;
  height: 32px;
  padding: 0 9px;
  gap: 5px;
  font-size: 12.5px;
}
.sm {
  font-size: 12px;
}
.mu {
  color: var(--mu);
}
/* a narrow card: everything still shows, on two lines where it doesn't fit on one */
.card.mmu {
  container: mmu / inline-size;
}
@container mmu (max-width: 440px) {
  .hst {
    flex-wrap: wrap;
    gap: 0 6px;
    font-size: 12px;
    line-height: 1.25;
    white-space: normal;
  }
  .hst b {
    font-size: 14px;
  }
  .ring {
    width: 48px;
    height: 48px;
  }
  .small .ring {
    width: 34px;
    height: 34px;
  }
  .acts2 .btn {
    padding: 0 6px;
  }
}
</style>
