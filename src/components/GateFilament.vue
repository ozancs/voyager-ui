<script setup>
import ColorField from './ColorField.vue';
// Set what is loaded in the MMU gates / an AFC lane: material, colour, name, temperature and the Spoolman spool.
// Happy Hare:  MMU_GATE_MAP GATE=n NAME=.. VENDOR=.. MATERIAL=.. COLOR=rrggbb TEMP=.. SPOOLID=.. SPEED=10..150
//              AVAILABLE=0|1, and MMU_GATE_MAP RESET=1 GATE=n for the defaults in mmu.cfg. Like Happy Hare's own
//              Mainsail panel: every gate can be switched to and edited in one go; Save sends the gates that changed.
//              With "Use Spoolman spool" on, only the spool id is sent and Happy Hare takes the details from
//              Spoolman; in Spoolman "pull" mode the details belong to Spoolman and only availability and speed are
//              set here.
// AFC:         SET_MATERIAL / SET_COLOR / SET_SPOOL_ID LANE=..  (only the ones this AFC version has)
import { ref, computed, onMounted } from 'vue';
import Modal from './Modal.vue';
import Toggle from './Toggle.vue';
import Icon from './Icon.vue';
import { state, gcode, toast } from '../store';
import { api } from '../api/moonraker';
import { t } from '../i18n';
const props = defineProps({
  gate: Object,
  kind: String,
  gates: { type: Array, default: null }, // Happy Hare: all gates, to switch between them
  spoolman: { type: String, default: 'off' }, // Happy Hare's spoolman_support: off | readonly | push | pull
});
const emit = defineEmits(['close']);
const MATERIALS = [
  'PLA',
  'PLA+',
  'PETG',
  'ABS',
  'ABS+',
  'ASA',
  'TPU',
  'PA',
  'PA-CF',
  'PC',
  'PET-CF',
  'PPS',
  'PVA',
  'HIPS',
];
const hh = computed(() => props.kind === 'hh');
// "#rrggbb", "rrggbb[aa]" or "rgb(r, g, b)" -> "#rrggbb"; anything else (an empty or short MMU colour) is grey
function hex(c) {
  const s = String(c || '');
  if (/^#?[0-9a-f]{6}([0-9a-f]{2})?$/i.test(s)) return '#' + s.replace('#', '').slice(0, 6).toLowerCase();
  const n = s.match(/\d+/g) || [];
  if (!/^rgb/.test(s) || n.length < 3) return '#888888';
  return (
    '#' +
    n
      .slice(0, 3)
      .map((x) => Math.min(255, +x).toString(16).padStart(2, '0'))
      .join('')
  );
}
// the editable copy of one gate
const draftOf = (g) => ({
  material: g.material || '',
  color: hex(g.hex || g.color),
  name: g.name || '',
  vendor: g.vendor || '',
  temp: g.temp || '',
  spool: g.spoolId > 0 ? g.spoolId : '',
  useSpool: g.spoolId > 0,
  // Happy Hare gate status: -1 unknown, 0 empty, 1 filament in the gate, 2 filament from the buffer
  available: g.status > 0,
  speed: Math.min(150, Math.max(10, Math.round(+g.speed || 100))),
});
const allGates = computed(() => (hh.value && props.gates?.length ? props.gates : [props.gate]));
const orig = {};
const drafts = ref({});
for (const g of allGates.value) {
  orig[g.id] = draftOf(g);
  drafts.value[g.id] = draftOf(g);
}
const cur = ref(props.gate.id);
const f = computed(() => drafts.value[cur.value]);
const gateOf = (id) => allGates.value.find((g) => g.id === id) || props.gate;
const changed = (id) => JSON.stringify(drafts.value[id]) !== JSON.stringify(orig[id]);
const anyChanged = computed(() => allGates.value.some((g) => changed(g.id)));
const pull = computed(() => hh.value && props.spoolman === 'pull');
const spoolmanOn = computed(() => !hh.value || props.spoolman !== 'off');

const has = (c) => Object.keys(state.commands || {}).some((k) => k.toUpperCase() === c);
const spools = ref(null);
onMounted(async () => {
  if (!state.spoolman.server) return;
  try {
    const r = await api.call('server.spoolman.proxy', {
      request_method: 'GET',
      path: '/v1/spool?allow_archived=false',
      use_v2_response: true,
    });
    spools.value = Array.isArray(r.response) ? r.response : [];
  } catch {
    spools.value = [];
  }
});
function useSpool(id) {
  f.value.spool = id ? +id : '';
  const s = (spools.value || []).find((x) => x.id === +id);
  if (!s) return;
  const fl = s.filament || {};
  if (fl.material) f.value.material = fl.material;
  if (/^#?[0-9a-f]{6}/i.test(fl.color_hex || '')) f.value.color = '#' + fl.color_hex.replace('#', '').slice(0, 6);
  if (fl.name) f.value.name = fl.name;
  if (fl.vendor?.name) f.value.vendor = fl.vendor.name;
  if (fl.settings_extruder_temp) f.value.temp = fl.settings_extruder_temp;
}
const spoolLabel = (s) =>
  `#${s.id} ${[s.filament?.vendor?.name, s.filament?.name].filter(Boolean).join(' ')}${s.filament?.material ? ' · ' + s.filament.material : ''}`;
// values go into a G-code line: keep them to what Klipper can parse
const clean = (v) =>
  String(v ?? '')
    .replace(/[=;\r\n"']/g, '')
    .trim();
const matOf = (d) => clean(d.material).replace(/\s+/g, '_').toUpperCase();
// only a plain hex colour goes into the command (Spoolman's value is not trusted to be one)
const colOf = (d) => (/^#?[0-9a-f]{6}$/i.test(d.color || '') ? d.color.replace('#', '') : '888888').toLowerCase();

// the MMU_GATE_MAP line for one gate
function gateCmd(id) {
  const d = drafts.value[id];
  const o = orig[id];
  let c = `MMU_GATE_MAP GATE=${id}`;
  if (!pull.value) {
    if (d.useSpool && +d.spool > 0) {
      c += ` SPOOLID=${+d.spool}`; // Happy Hare fills the rest from Spoolman
    } else {
      c += ` SPOOLID=-1 MATERIAL=${matOf(d) || 'Unknown'} COLOR=${colOf(d)}`;
      if (clean(d.name)) c += ` NAME="${clean(d.name)}"`; // Klipper splits parameters with shlex, quotes keep spaces
      if (clean(d.vendor)) c += ` VENDOR="${clean(d.vendor)}"`;
      if (+d.temp > 0) c += ` TEMP=${Math.round(+d.temp)}`;
    }
  }
  if (d.speed !== o.speed) c += ` SPEED=${d.speed}`;
  // sent only when changed, so a gate fed from the buffer (status 2) keeps that state
  if (d.available !== o.available) c += ` AVAILABLE=${d.available ? 1 : 0}`;
  return c;
}
const preview = computed(() => (hh.value ? gateCmd(cur.value) : `SET_MATERIAL / SET_COLOR LANE=${props.gate.id}`));

const step = (d) => (f.value.speed = Math.min(150, Math.max(10, f.value.speed + d)));
const busy = ref(false);
async function save() {
  busy.value = true;
  try {
    if (hh.value) {
      for (const g of allGates.value) if (changed(g.id)) await gcode(gateCmd(g.id));
    } else {
      const d = f.value;
      const L = props.gate.id;
      if (has('SET_MATERIAL') && matOf(d)) await gcode(`SET_MATERIAL LANE=${L} MATERIAL=${matOf(d)}`);
      if (has('SET_COLOR')) await gcode(`SET_COLOR LANE=${L} COLOR=${colOf(d).toUpperCase()}`);
      if (has('SET_SPOOL_ID') && +d.spool > 0) await gcode(`SET_SPOOL_ID LANE=${L} SPOOL_ID=${+d.spool}`);
    }
    emit('close');
  } catch (e) {
    toast(e.message, 'error');
  }
  busy.value = false;
}
const confirmReset = ref(false);
async function reset() {
  confirmReset.value = false;
  try {
    await gcode(`MMU_GATE_MAP RESET=1 GATE=${cur.value}`);
    emit('close');
  } catch (e) {
    toast(e.message, 'error');
  }
}
const title = computed(() => (hh.value ? t('Edit filaments') : props.gate.id + ' · ' + t('Filament')));
</script>
<template>
  <Modal :title="title" width="560px" @close="emit('close')">
    <!-- Happy Hare: every gate, its colour, a dot when it has unsaved changes -->
    <div v-if="hh && allGates.length > 1" class="gsel" role="tablist" :aria-label="t('Gate')">
      <button
        v-for="g in allGates"
        :key="g.id"
        class="gt"
        role="tab"
        :aria-selected="cur === g.id"
        :class="{ on: cur === g.id, empty: !drafts[g.id].available }"
        @click="cur = g.id"
      >
        <i class="sw" :style="{ background: drafts[g.id].color }"></i>
        <b>{{ g.label }}</b>
        <small v-if="g.tools?.length" class="mu">T{{ g.tools.join('/') }}</small>
        <i v-if="changed(g.id)" class="dirty" :aria-label="t('Unsaved changes')"></i>
      </button>
    </div>

    <template v-if="hh">
      <div v-if="spoolmanOn" class="row" style="gap: 10px; align-items: flex-end">
        <div v-if="!pull" class="col">
          <span class="lbl">{{ t('Spoolman') }}</span>
          <div class="tg"><Toggle v-model="f.useSpool" :label="t('Use Spoolman spool')" /></div>
        </div>
        <label v-if="spools && spools.length" class="col grow"
          ><span class="lbl">{{ t('Spoolman spool') }}</span>
          <select
            class="input"
            :value="f.useSpool || pull ? f.spool : ''"
            :disabled="pull || !f.useSpool"
            @change="useSpool($event.target.value)"
          >
            <option value="">{{ t('None') }}</option>
            <option v-for="s in spools" :key="s.id" :value="s.id">{{ spoolLabel(s) }}</option>
          </select>
        </label>
        <label class="col" :class="{ grow: !(spools && spools.length) }" style="width: 96px"
          ><span class="lbl">{{ t('Spoolman ID') }}</span
          ><input
            class="input"
            type="number"
            min="1"
            :value="f.useSpool || pull ? f.spool : ''"
            :disabled="pull || !f.useSpool"
            @change="useSpool($event.target.value)"
        /></label>
      </div>
      <p v-if="pull" class="mu sm" style="margin: 0">
        {{ t('Spoolman is in charge of the filament details here (pull mode): only availability and speed are set.') }}
      </p>
      <fieldset class="fl" :disabled="pull || (f.useSpool && +f.spool > 0)">
        <div class="row" style="gap: 10px">
          <label class="col grow"
            ><span class="lbl">{{ t('Name') }}</span
            ><input v-model="f.name" class="input" :placeholder="t('e.g. Galaxy Black')"
          /></label>
          <label class="col grow"
            ><span class="lbl">{{ t('Vendor') }}</span
            ><input v-model="f.vendor" class="input"
          /></label>
        </div>
        <div class="row" style="gap: 10px; align-items: flex-end">
          <label class="col grow"
            ><span class="lbl">{{ t('Material') }}</span
            ><input v-model="f.material" class="input" list="mmu-mats" placeholder="PLA"
          /></label>
          <label class="col" style="width: 110px"
            ><span class="lbl">{{ t('Temp') }} °C</span
            ><input v-model.number="f.temp" class="input" type="number" min="0" max="400"
          /></label>
          <label class="col"
            ><span class="lbl">{{ t('Colour') }}</span
            ><ColorField v-model="f.color" :label="t('Colour')"
          /></label>
        </div>
      </fieldset>
      <div class="row" style="justify-content: space-between">
        <span>{{ t('Filament available in gate') }}</span>
        <Toggle v-model="f.available" :label="t('Filament available in gate')" />
      </div>
      <div class="spd">
        <div class="row" style="justify-content: space-between">
          <span>{{ t('Load speed override') }}</span>
          <b class="mono">{{ f.speed }} %</b>
        </div>
        <div class="row" style="gap: 8px">
          <button class="btn ibtn sm" :aria-label="'−5 %'" @click="step(-5)"><Icon name="minus" :size="14" /></button>
          <input
            v-model.number="f.speed"
            class="rng"
            :style="{ '--f': (f.speed - 10) / 140 }"
            type="range"
            min="10"
            max="150"
            step="5"
            :aria-label="t('Load speed override')"
          />
          <button class="btn ibtn sm" :aria-label="'+5 %'" @click="step(5)"><Icon name="plus" :size="14" /></button>
        </div>
      </div>
    </template>

    <!-- AFC lane: as before -->
    <template v-else>
      <label v-if="spools && spools.length" class="col"
        ><span class="lbl">{{ t('Spoolman spool') }}</span>
        <select class="input" :value="f.spool" @change="useSpool($event.target.value)">
          <option value="">{{ t('None') }}</option>
          <option v-for="s in spools" :key="s.id" :value="s.id">{{ spoolLabel(s) }}</option>
        </select>
      </label>
      <div class="row" style="gap: 10px; align-items: flex-end">
        <label class="col grow"
          ><span class="lbl">{{ t('Material') }}</span
          ><input v-model="f.material" class="input" list="mmu-mats" placeholder="PLA"
        /></label>
        <label class="col"
          ><span class="lbl">{{ t('Colour') }}</span
          ><ColorField v-model="f.color" :label="t('Colour')"
        /></label>
      </div>
    </template>
    <datalist id="mmu-mats"><option v-for="x in MATERIALS" :key="x" :value="x" /></datalist>
    <code class="mu sm">{{ preview }}</code>
    <template #foot>
      <button
        v-if="hh && has('MMU_GATE_MAP')"
        class="btn lg rst"
        :class="{ arm: confirmReset }"
        @click="confirmReset ? reset() : (confirmReset = true)"
      >
        {{ confirmReset ? t('Tap again: {action}', { action: t('Reset') }) : t('Reset') }}
      </button>
      <button class="btn lg" @click="emit('close')">{{ t('Cancel') }}</button
      ><button class="btn lg acc" :disabled="busy || (hh && !anyChanged)" @click="save">
        {{ t('Save') }}
      </button>
    </template>
  </Modal>
</template>
<style scoped>
.gsel {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.gt {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--bd, var(--s3));
  background: var(--s2);
  color: var(--tx);
  cursor: pointer;
  font: inherit;
}
.gt.on {
  border-color: var(--ac);
  background: color-mix(in srgb, var(--ac) 14%, var(--s2));
}
.gt.empty {
  opacity: 0.6;
}
.gt .sw {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.25);
}
.gt small {
  font-size: 11px;
}
.gt .dirty {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ac);
}
.fl {
  border: 0;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.fl:disabled {
  opacity: 0.55;
}
.spd {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.spd .rng {
  flex: 1;
}
.rst {
  margin-right: auto;
}
.rst.arm {
  color: var(--dg);
}
.tg {
  height: 40px;
  display: flex;
  align-items: center;
}
.input:disabled {
  opacity: 0.45;
}
.sm {
  font-size: 11.5px;
}
.mu {
  color: var(--mu);
}
</style>
