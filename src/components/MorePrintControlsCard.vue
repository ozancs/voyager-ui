<script setup>
// More print controls: what is changed during a print in one card. Speed factor and flow as on the Print controls
// card, then the Z offset with its baby steps (Live Z) and extrude / retract with a length and speed (Extruder),
// kept short: the extruder's temperature is in the card's title bar, speed and flow have -/+ without sliders and a small
// button beside their names puts the value back (Live Z's asks first). Its options bring the sliders back, stack speed
// and flow, and turn the Live Z and Extruder parts off.
import { computed, ref } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import SpeedFlow from './SpeedFlow.vue';
import LiveZControls, { saveZOffset } from './LiveZControls.vue';
import ExtrudeControls from './ExtrudeControls.vue';
import Icon from './Icon.vue';
import Popover from './Popover.vue';
import { t } from '../i18n';
import { state, S, gcode, askConfirm, activeExtruder, printState } from '../store';
const o = computed(() => state.settings.cardOpts?.printplus || {});
const e = computed(() => S(activeExtruder.value));
// by the print state (on by default): Live Z while printing, the extruder when paused, cancelled or idle, in the
// same place; each is of no use in the other state. Off: both, as before.
// on only when set (store.js, cardOpts default): options saved before it keep both
const auto = computed(() => o.value.byState === true);
// Live Z's turn: while printing
const lz = computed(() => printState.value === 'printing');
const showLiveZ = computed(() => o.value.livez !== false && (!auto.value || lz.value));
const showExtrude = computed(() => o.value.extrude !== false && (!auto.value || !lz.value));

// ---- by print state: one narrow layout of the same rows in both states, its buttons sized by the card ----
const gm = computed(() => S('gcode_move'));
const speed = computed(() => Math.round((gm.value.speed_factor ?? 1) * 100));
const flow = computed(() => Math.round((gm.value.extrude_factor ?? 1) * 100));
const setSpeed = (v) => v !== '' && !isNaN(v) && gcode(`M220 S${Math.max(1, Math.min(500, Math.round(v)))}`);
const setFlow = (v) => v !== '' && !isNaN(v) && gcode(`M221 S${Math.max(1, Math.min(300, Math.round(v)))}`);
const factors = computed(() => [
  { k: 'speed', name: t('Speed'), v: speed.value, set: setSpeed, d: 5, dn: t('Speed -5%'), up: t('Speed +5%') },
  { k: 'flow', name: t('Flow'), v: flow.value, set: setFlow, d: 1, dn: t('Flow -1%'), up: t('Flow +1%') },
]);

// Live Z (as LiveZControls): the arrows change the value, or follow Invert Z when that setting asks for it
const zoff = computed(() => gm.value.homing_origin?.[2] ?? 0);
const zTxt = computed(() => (zoff.value >= 0 ? '+' : '') + zoff.value.toFixed(3));
const zSteps = computed(() =>
  [...(state.settings.control?.zOffset || [0.005, 0.01, 0.025, 0.05])]
    .map(Number)
    .filter((x) => x > 0)
    .sort((a, b) => a - b),
);
const zStep = ref(null);
const zCur = computed(() =>
  zSteps.value.includes(zStep.value) ? zStep.value : zSteps.value[Math.min(1, zSteps.value.length - 1)] || 0.01,
);
const byValue = computed(() => state.settings.liveZValue !== false);
const bedMoves = computed(() => !byValue.value && !!state.settings.invertZ);
const zAdj = (d) => gcode(`SET_GCODE_OFFSET Z_ADJUST=${d > 0 ? '' : '-'}${zCur.value} MOVE=1`);
const downTip = computed(() =>
  byValue.value
    ? t('Lower the Z offset (nozzle closer to the bed)')
    : bedMoves.value
      ? t('Bed down, farther from the nozzle')
      : t('Nozzle down, closer to the bed'),
);
const upTip = computed(() =>
  byValue.value
    ? t('Raise the Z offset (nozzle farther from the bed)')
    : bedMoves.value
      ? t('Bed up, closer to the nozzle')
      : t('Nozzle up, farther from the bed'),
);
async function askReset() {
  const ok = await askConfirm({
    title: t('Reset the Z offset?'),
    text: t('The Z offset goes back to 0 and the nozzle moves there now. A tuned value that was not saved is lost.'),
    ok: t('Reset'),
  });
  if (ok) gcode('SET_GCODE_OFFSET Z=0 MOVE=1');
}
// Save writes the offset to the config (SAVE_CONFIG then keeps it); once written it says so until the value changes
const savedAt = ref(null);
const saved = computed(() => savedAt.value !== null && savedAt.value === zoff.value);
// Saved only once the command went out: gcode() sends nothing while the UI is locked or for the same command
// again within 400 ms, and a failed send is already a toast
async function save() {
  try {
    if (await saveZOffset()) savedAt.value = zoff.value;
  } catch {
    /* toasted by gcode() */
  }
}

// the extruder (as ExtrudeControls)
const amounts = computed(() =>
  [...(state.settings.control?.extAmounts || [5, 10, 25, 50, 100])]
    .map(Number)
    .filter((x) => x > 0)
    .sort((a, b) => a - b),
);
const feeds = computed(() =>
  [...(state.settings.control?.extFeeds || [1, 2, 5, 10])]
    .map(Number)
    .filter((x) => x > 0)
    .sort((a, b) => a - b),
);
const pick = ref(null); // the choice open: 'len' or 'feed'
const lenBtn = ref(null);
const feedBtn = ref(null);
const len = ref(amounts.value[Math.floor(amounts.value.length / 2)] || 25);
const feed = ref(feeds.value[Math.floor(feeds.value.length / 2)] || 5);
const move = (dir) =>
  gcode(
    `SAVE_GCODE_STATE NAME=_ui_ext\nM83\nG1 E${dir * len.value} F${feed.value * 60}\nRESTORE_GCODE_STATE NAME=_ui_ext`,
  );
</script>
<template>
  <section class="card spread mpc" :class="{ bys: auto }">
    <div class="card-h">
      <CardTitle :text="t('More print controls')" />
      <span
        v-if="showExtrude"
        class="chip"
        :style="{ color: e.can_extrude ? 'var(--mu)' : 'var(--wn)' }"
        :data-tip="t('Extruder')"
        ><i></i>{{ e.temperature?.toFixed(auto ? 0 : 1) }}° / {{ e.target?.toFixed(0) }}°</span
      >
      <CardCollapse />
    </div>
    <!-- by print state: speed and flow, the Z offset, then three rows of Live Z (printing) or the extruder (any
         other state), so the card keeps its size when they swap -->
    <div v-if="auto" class="mpd">
      <div class="sfr">
        <div v-for="f in factors" :key="f.k" class="fac">
          <div class="nmr">
            <span class="nm">{{ f.name }}</span
            ><button
              v-if="f.v !== 100"
              class="btn clear rs2"
              :aria-label="t('Back to 100%')"
              :data-tip="t('Back to 100%')"
              @click="f.set(100)"
            >
              <Icon name="refresh" :size="11" /><span class="pc">100%</span>
            </button>
          </div>
          <div class="ln">
            <button class="btn b" :aria-label="f.dn" @click="f.set(f.v - f.d)">
              <Icon name="minus" :size="18" :stroke="2.6" /></button
            ><input
              class="mono nv"
              type="number"
              :value="f.v"
              :aria-label="f.name"
              @keydown.enter="
                f.set($event.target.value === '' ? '' : +$event.target.value);
                $event.target.blur();
              "
              @keydown.esc.stop="$event.target.blur()"
              @blur="$event.target.value = f.v"
            /><button class="btn b" :aria-label="f.up" @click="f.set(f.v + f.d)">
              <Icon name="plus" :size="18" :stroke="2.6" />
            </button>
          </div>
        </div>
      </div>
      <template v-if="lz && o.livez !== false">
        <div class="ln">
          <button class="btn b" :aria-label="downTip" :data-tip="downTip" @click="zAdj(bedMoves ? 1 : -1)">
            <Icon name="down" :size="18" :stroke="2.6" /></button
          ><b class="mono zv" :class="{ on: zoff }" :data-tip="t('Z offset')">{{ zTxt }}</b
          ><button class="btn b" :aria-label="upTip" :data-tip="upTip" @click="zAdj(bedMoves ? -1 : 1)">
            <Icon name="up" :size="18" :stroke="2.6" /></button
          ><button
            class="btn b sv"
            :disabled="!zoff || saved"
            :data-tip="t('Write the offset to the config (needs SAVE_CONFIG)')"
            @click="save"
          >
            {{ saved ? t('Saved') : t('Save') }}
          </button>
        </div>
        <div class="ln">
          <div class="seg sg">
            <button v-for="z in zSteps" :key="z" :class="{ on: z === zCur }" @click="zStep = z">
              {{ String(z).replace(/^0\./, '.') }}
            </button>
          </div>
        </div>
        <div class="ln">
          <button class="btn b w" :disabled="!zoff" :data-tip="t('Reset the Z offset to 0')" @click="askReset">
            <Icon name="refresh" :size="15" />{{ t('Reset') }}
          </button>
        </div>
      </template>
      <template v-else-if="!lz && o.extrude !== false">
        <div class="ln">
          <span class="lb">{{ t('Z offset') }}</span
          ><b class="mono zv" :class="{ on: zoff }">{{ zTxt }}</b
          ><button
            class="btn b sv"
            :disabled="!zoff || saved"
            :data-tip="t('Write the offset to the config (needs SAVE_CONFIG)')"
            @click="save"
          >
            {{ saved ? t('Saved') : t('Save') }}
          </button>
        </div>
        <!-- the length and the speed as two values: a tap opens their choices -->
        <div class="ln">
          <button
            ref="lenBtn"
            class="btn b fld"
            :class="{ open: pick === 'len' }"
            :aria-label="t('Length (mm)')"
            :data-tip="t('Length (mm)')"
            @click="pick = pick === 'len' ? null : 'len'"
          >
            <b class="mono">{{ len }}</b
            ><small>mm</small><Icon name="down" :size="13" class="cv" />
          </button>
          <button
            ref="feedBtn"
            class="btn b fld"
            :class="{ open: pick === 'feed' }"
            :aria-label="t('Feedrate (mm/s)')"
            :data-tip="t('Feedrate (mm/s)')"
            @click="pick = pick === 'feed' ? null : 'feed'"
          >
            <b class="mono">{{ feed }}</b
            ><small>mm/s</small><Icon name="down" :size="13" class="cv" />
          </button>
        </div>
        <div class="ln">
          <button class="btn b w" :disabled="!e.can_extrude" :data-tip="t('Retract')" @click="move(-1)">
            <Icon name="unload" :size="17" :stroke="2.4" style="color: var(--ac)" /><span class="tx">{{
              t('Retract')
            }}</span>
          </button>
          <button class="btn b w acc" :disabled="!e.can_extrude" :data-tip="t('Extrude')" @click="move(1)">
            <Icon name="load" :size="17" :stroke="2.4" /><span class="tx">{{ t('Extrude') }}</span>
          </button>
        </div>
        <Popover v-if="pick" :anchor="pick === 'len' ? lenBtn : feedBtn" :width="150" @close="pick = null">
          <div class="pk">
            <span class="lbl">{{ pick === 'len' ? t('Length (mm)') : t('Feedrate (mm/s)') }}</span>
            <button
              v-for="v in pick === 'len' ? amounts : feeds"
              :key="v"
              class="btn"
              :class="{ on: (pick === 'len' ? len : feed) === v }"
              @click="
                pick === 'len' ? (len = v) : (feed = v);
                pick = null;
              "
            >
              <b class="mono">{{ v }}</b> <small>{{ pick === 'len' ? 'mm' : 'mm/s' }}</small>
            </button>
          </div>
        </Popover>
      </template>
    </div>
    <template v-else>
      <SpeedFlow resets :stack="!!o.stack" :slider="!!o.sliders" />
      <div v-if="showLiveZ" class="part">
        <LiveZControls compact />
      </div>
      <div v-if="showExtrude" class="part">
        <ExtrudeControls compact :details="false" />
      </div>
    </template>
  </section>
</template>
<style scoped>
.card {
  overflow: auto;
}
/* each part under a thin line */
.part {
  padding-top: 10px;
  border-top: 1px solid var(--bd);
}
/* by print state: the rows fill the card. --h is a button's height, from the card's height: small cards keep
   30px buttons, tall ones get up to 50px; the gaps grow with them */
.bys {
  overflow: hidden;
}
.mpd {
  flex: 1 1 auto;
  min-height: 220px;
  container-type: size;
  display: flex;
  flex-direction: column;
  justify-content: space-evenly;
  --h: clamp(30px, min(calc((100cqh - 40px) / 5), 16cqw), 52px);
  --g: clamp(6px, calc(var(--h) / 4), 12px);
  gap: var(--g);
  margin-block: 0 !important;
}
.ln {
  display: flex;
  align-items: center;
  gap: var(--g);
  height: var(--h);
  min-width: 0;
}
.b {
  height: var(--h);
  min-width: var(--h);
  flex: 1 1 0;
  padding: 0 6px;
  gap: 6px;
  font-size: clamp(12px, calc(var(--h) * 0.34), 15px);
}
.sfr {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: calc(var(--g) * 2);
}
.fac {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.nmr {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 20px;
}
.nm {
  font-size: 13px;
  font-weight: 600;
  color: var(--mu);
}
.rs2 {
  height: 20px;
  padding: 0 5px;
  gap: 3px;
  font-size: 11px;
  color: var(--ac);
}
.nv {
  width: 3.4em;
  flex: 0 0 auto;
  height: var(--h);
  text-align: center;
  background: var(--s2);
  border: 1px solid var(--bd);
  border-radius: 8px;
  color: var(--tx);
  font-size: clamp(13px, calc(var(--h) * 0.4), 17px);
  -moz-appearance: textfield;
}
.nv::-webkit-inner-spin-button,
.nv::-webkit-outer-spin-button {
  -webkit-appearance: none;
}
.zv {
  flex: 0 0 auto;
  min-width: 4.2em;
  text-align: center;
  font-size: clamp(14px, calc(var(--h) * 0.42), 19px);
}
.zv.on {
  color: var(--ac);
}
.lb {
  flex: 1 1 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--mu);
  white-space: nowrap;
}
.sv {
  flex: 0 0 auto;
  padding: 0 12px;
}
.sg {
  flex: 1 1 0;
  height: var(--h);
  min-width: 0;
}
.sg button {
  flex: 1;
  min-width: 0;
  padding: 0 2px;
  height: auto;
  font-size: clamp(12px, calc(var(--h) * 0.34), 15px);
}
.un {
  flex: 0 0 2.6em;
  font-size: 12px;
  color: var(--mu);
}
/* a value with its choices behind it */
.fld {
  justify-content: center;
  gap: 5px;
}
.fld b {
  font-size: clamp(14px, calc(var(--h) * 0.42), 19px);
  font-weight: 600;
}
.fld small {
  font-size: 12px;
  color: var(--mu);
}
.fld .cv {
  color: var(--mu);
  margin-left: 2px;
}
.fld.open {
  border-color: var(--ac);
}
.pk {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pk .lbl {
  padding: 0 2px 2px;
}
.pk .btn {
  height: 40px;
  justify-content: center;
  gap: 5px;
}
.pk .btn small {
  color: var(--mu);
}
.pk .btn.on {
  background: color-mix(in srgb, var(--ac) 22%, var(--s3));
  color: var(--tx);
}
/* a narrow card: speed and flow under each other, each name beside its value, and the 100% button as its icon */
@container (max-width: 300px) {
  .sfr {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--g);
  }
  .fac {
    flex-direction: row;
    align-items: center;
    gap: var(--g);
  }
  .fac .ln {
    flex: 1;
  }
  .nmr {
    width: 4.4em;
    flex: 0 0 auto;
    justify-content: flex-start;
  }
  .rs2 .pc {
    display: none;
  }
}
/* the title bar stays one line (the dashboard lets card headers wrap): the title gives way, the temperature and the
   buttons do not */
.mpc.bys > .card-h {
  flex-wrap: nowrap;
}
.mpc.bys > .card-h > :deep(h2) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mpc.bys > .card-h > * {
  flex-shrink: 0;
}
.mpc.bys > .card-h > :deep(h2) {
  flex-shrink: 1;
}
</style>
