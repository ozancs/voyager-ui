<script setup>
// Calibrations page: guided calibrations on top, each on its own (CalibPath.vue), then one tab per kind of calibration the printer has (Shake&Tune, input shaper, heaters, probe,
// bed leveling, motors, other). The command lists are in calibrations.js. A tab runs the chosen command with
// its parameters, follows its console output and shows the numbers that matter. Values Klipper keeps for
// SAVE_CONFIG (PID, shaper) can be saved from here; the Shake&Tune tab is its own page (ShakeTune.vue).
import { ref, computed, watchEffect, watch, onBeforeUnmount, defineAsyncComponent } from 'vue';
import FoldCard from '../components/FoldCard.vue';
import CardCollapse from '../components/CardCollapse.vue';
import Icon from '../components/Icon.vue';
import ShakeTune from './ShakeTune.vue';
import ShaperGraphs from '../components/ShaperGraphs.vue';
import CalibPath from '../components/CalibPath.vue';
import CalibSide from '../components/CalibSide.vue';
import { state, S, gcode, toast, isPrinting, fmtClock } from '../store';
import {
  GROUPS,
  availableGroups,
  buildCommand,
  missingParams,
  invalidParams,
  parseResult,
  lastShaperRun,
} from '../calibrations';
import ShaperResults from '../components/ShaperResults.vue';
import { route, go } from '../router';
import { pcStuckPause, pcClearPause, hasPhaseCorrection } from '../phaseCorrection';
import PhaseCorrectionPage from './PhaseCorrectionPage.vue';
import { t } from '../i18n';

const ProblemSolver = defineAsyncComponent(() => import('../components/ProblemSolver.vue'));
const solverOpen = ref(false);
const solverLoaded = ref(false);
watch(
  () => route.arg,
  (arg) => {
    if (arg === 'solver' || arg.startsWith('solver/')) {
      solverOpen.value = true;
      solverLoaded.value = true;
    }
  },
  { immediate: true },
);
function toggleSolver(e) {
  solverOpen.value = e.target.open;
  if (solverOpen.value) solverLoaded.value = true;
}

// the demo printer's PA Sensei commands stay out of the calibration tabs (they are shown elsewhere)
// PA Sensei and Phase correction first. The Phase correction tab also shows before Klipper's command list has
// arrived (the printer's objects are remembered from the last visit), so its panel starts loading at once.
const FIRST = ['oznlab', 'phase'];
const groups = computed(() => {
  const g = availableGroups(state.commands).filter((x) => !(import.meta.env.VITE_DEMO && x.key === 'oznlab'));
  if (hasPhaseCorrection.value && !g.some((x) => x.key === 'phase')) g.push(GROUPS.find((x) => x.key === 'phase'));
  return [...FIRST.map((k) => g.find((x) => x.key === k)).filter(Boolean), ...g.filter((x) => !FIRST.includes(x.key))];
});
const tab = computed(() => groups.value.find((g) => g.key === route.arg) || groups.value[0] || null);
const setTab = (k) => go('calibrations', k);
// the camera floats over the panel while the tab is open, unless one already floats; it goes when the tab closes
watch(
  () => tab.value?.key === 'phase',
  (on) => {
    if (on && !state.pip && state.webcams.length) state.pip = { cam: state.webcams[0].name, page: 'phase' };
    else if (!on && state.pip?.page === 'phase') state.pip = null;
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  if (state.pip?.page === 'phase') state.pip = null;
});
// the panel stays loaded once opened: back on its tab it is there at once instead of loading again
const pcSeen = ref(false);
watchEffect(() => {
  if (tab.value?.key === 'phase') pcSeen.value = true;
});

// the chosen command per tab, and the typed values per command
const chosen = ref({});
const item = computed(() => {
  const g = tab.value;
  if (!g || !g.items.length) return null;
  return g.items.find((i) => i.cmd === chosen.value[g.key]) || g.items[0];
});
const vals = ref({});
const extra = ref({});
const v = computed(() => (vals.value[item.value?.cmd] ||= {}));
const ctx = computed(() => ({ status: state.status, objects: state.objects || [] }));
// params shown for the chosen command (SENSOR= only when there is more than one OznLab Sensor)
const shown = computed(() => (item.value?.params || []).filter((p) => !p.onlyWithOpts || p.opts(ctx.value).length));
// a needed parameter with a list (HEATER, CHIP...) starts at the first choice
watchEffect(() => {
  for (const p of shown.value)
    if (p.req && p.opts && !v.value[p.k]) {
      const first = p.opts(ctx.value).find(Boolean);
      if (first) v.value[p.k] = first;
    }
});
const cmdLine = computed(() => (item.value ? buildCommand(item.value, v.value, extra.value[item.value.cmd]) : ''));
const missing = computed(() => (item.value ? missingParams(item.value, v.value) : []));
const invalid = computed(() => (item.value ? invalidParams(item.value, v.value) : []));
const homed = computed(() => ['x', 'y', 'z'].every((a) => (S('toolhead').homed_axes || '').includes(a)));
const savePending = computed(() => S('configfile').save_config_pending);

// running: remember where the console was, then read what came after
const runs = ref({}); // per tab: { cmd, line, since, running }
const run = computed(() => runs.value[tab.value?.key] || null);
async function start() {
  const since = state.console.length ? state.console[state.console.length - 1].id : 0;
  const key = tab.value.key,
    line = cmdLine.value;
  runs.value[key] = { cmd: item.value.cmd, line, since, running: true };
  try {
    await gcode(line);
  } catch (e) {
    toast(e.message, 'error');
  }
  if (runs.value[key]) runs.value[key].running = false;
}
const strip = (m) => String(m || '').replace(/^\/\/\s?/gm, '');
const runLines = computed(() =>
  run.value
    ? state.console.filter((l) => l.id > run.value.since && l.type !== 'command').map((l) => strip(l.message))
    : [],
);
const result = computed(() =>
  run.value ? parseResult(run.value.cmd, runLines.value) : { rows: [], shapers: [], fitted: [] },
);
// input shaper: the last SHAPER_CALIBRATE seen in the console when nothing was run from this page
const lastShaper = computed(() =>
  tab.value?.key === 'shaper' && !result.value.fitted.length ? lastShaperRun(state.console) : null,
);
function applyShaper(r) {
  const A = r.axis.toUpperCase();
  gcode(`SET_INPUT_SHAPER SHAPER_TYPE_${A}=${r.type} SHAPER_FREQ_${A}=${r.freq}`);
  toast(t('Input shaper {axis} set until Klipper restarts', { axis: A }));
}
</script>

<template>
  <div class="cal">
    <CalibPath />
    <details class="card solver-panel" :open="solverOpen" @toggle="toggleSolver">
      <summary>
        <Icon name="l:scan-search" :size="18" />
        <h2>{{ t('Problem Solver') }}</h2>
        <Icon class="solver-chevron" name="chev" :size="16" />
      </summary>
      <div class="solver-body"><ProblemSolver v-if="solverLoaded" embedded /></div>
    </details>
    <!-- under the guided calibrations: every calibration command the printer has, by kind -->
    <div v-if="groups.length" class="cmdh">
      <h2>{{ t('Calibration commands') }}</h2>
      <span class="mu">{{ t('Every calibration command on this printer, with its parameters.') }}</span>
    </div>
    <div v-if="groups.length" class="tabbox">
      <div class="tabstrip" role="tablist">
        <button
          v-for="g in groups"
          :key="g.key"
          role="tab"
          :aria-selected="tab?.key === g.key"
          :class="{ on: tab?.key === g.key }"
          @click="setTab(g.key)"
        >
          <Icon :name="g.icon" :size="17" />{{ t(g.name) }}
        </button>
      </div>
      <div class="tabbody">
        <!-- phase correction: the plugin's own panel (speeds, live charts, reports) with the camera floating over it -->
        <div v-if="pcSeen" v-show="tab?.key === 'phase'" class="pcwrap">
          <div v-if="pcStuckPause()" class="pcrow wn">
            <Icon name="pause" :size="16" />
            <span class="sm grow wrap">{{
              t(
                'The printer is paused without a print. Phase correction refuses its commands until the pause is cleared.',
              )
            }}</span>
            <button class="btn sm" @click="pcClearPause">{{ t('Clear pause') }}</button>
          </div>
          <PhaseCorrectionPage embedded />
        </div>

        <ShakeTune v-if="tab?.key === 'shaketune'" />

        <div v-else-if="tab && tab.key !== 'phase'" class="split">
          <section class="card grow">
            <div class="card-h">
              <h2>{{ t(tab.name) }}</h2>
            </div>
            <div class="items">
              <button
                v-for="i in tab.items"
                :key="i.cmd"
                class="it"
                :class="{ on: item?.cmd === i.cmd }"
                @click="chosen[tab.key] = i.cmd"
              >
                <b>{{ i.free ? i.name : t(i.name) }}</b>
                <span v-if="!i.free" class="mono sm mu">{{ i.cmd }}</span>
                <span v-if="i.desc" class="sm mu">{{ i.free ? i.desc : t(i.desc) }}</span>
              </button>
            </div>
          </section>

          <div class="side-col">
            <CalibSide part="status" />
            <FoldCard page="calibrations" id="item" phone>
              <section v-if="item" class="card">
                <div class="card-h">
                  <h2>{{ item.free ? item.name : t(item.name) }}</h2>
                  <CardCollapse />
                </div>
                <div v-if="shown.length || item.free" class="params">
                  <label v-for="p in shown" :key="item.cmd + p.k" class="pr">
                    <span class="mono">{{ p.k }}<i v-if="p.req" class="mu">*</i></span>
                    <select v-if="p.opts && p.opts(ctx).length" v-model="v[p.k]" class="input mono" :aria-label="p.k">
                      <option v-if="!p.req" value="">{{ p.def || t('default') }}</option>
                      <option v-for="o in p.opts(ctx).filter(Boolean)" :key="o" :value="o">{{ o }}</option>
                    </select>
                    <input
                      v-else
                      v-model="v[p.k]"
                      class="input mono"
                      :placeholder="p.def || t('optional')"
                      spellcheck="false"
                      :aria-label="p.k"
                    />
                    <span class="mu sm">{{ p.hint }}</span>
                  </label>
                  <label v-if="item.free" class="pr wide">
                    <span class="mu sm">{{ t('Parameters') }}</span>
                    <input
                      v-model="extra[item.cmd]"
                      class="input mono"
                      placeholder="KEY=value"
                      spellcheck="false"
                      :aria-label="t('Parameters')"
                    />
                  </label>
                </div>
                <code class="cl">{{ cmdLine }}</code>
                <div v-if="item.home && !homed" class="warnrow sm">
                  <span class="mu">{{ t('The printer is not homed.') }}</span>
                  <button class="btn" :disabled="isPrinting" @click="gcode('G28')">
                    <Icon name="home" :size="16" />{{ t('Home all') }}
                  </button>
                </div>
                <button
                  class="btn lg acc"
                  :disabled="isPrinting || run?.running || missing.length > 0 || invalid.length > 0"
                  @click="start"
                >
                  <Icon :name="run?.running ? 'refresh' : 'play'" :class="{ spin: run?.running }" :size="18" />{{
                    run?.running ? t('Running…') : t('Run')
                  }}
                </button>
                <p v-if="invalid.length" class="mu sm" style="margin: 0; color: var(--dg)">
                  {{ t('Only letters, numbers, dot, minus and underscore: {list}', { list: invalid.join(', ') }) }}
                </p>
                <p v-if="missing.length" class="mu sm" style="margin: 0">
                  {{ t('Fill in: {list}', { list: missing.join(', ') }) }}
                </p>
              </section>
            </FoldCard>

            <FoldCard page="calibrations" id="result" phone>
              <section v-if="run" class="card">
                <div class="card-h">
                  <h2>{{ t('Result') }}</h2>
                  <span class="mono mu sm">{{ run.cmd }}</span>
                  <CardCollapse />
                </div>
                <ShaperResults v-if="result.fitted.length" :fitted="result.fitted" />
                <div v-for="(r, i) in result.fitted.length ? [] : result.shapers" :key="'s' + i" class="rec">
                  <div class="grow">
                    <b class="mono">{{ r.axis.toUpperCase() }} · {{ r.type.toUpperCase() }} @ {{ r.freq }} Hz</b>
                    <span v-if="r.maxAccel" class="mu sm">max_accel ≤ {{ r.maxAccel }}</span>
                  </div>
                  <button class="btn" :data-tip="t('SET_INPUT_SHAPER, until Klipper restarts')" @click="applyShaper(r)">
                    {{ t('Apply') }}
                  </button>
                </div>
                <table v-if="result.rows.length" class="rows">
                  <tr v-for="(r, i) in result.rows" :key="i">
                    <td class="mu">{{ r[0] }}</td>
                    <td class="mono">{{ r[1] }}</td>
                  </tr>
                </table>
                <pre class="log">{{
                  runLines.slice(-14).join('\n') || (run.running ? t('Waiting for output…') : '')
                }}</pre>
              </section>
            </FoldCard>

            <FoldCard page="calibrations" id="shaper" phone>
              <section v-if="lastShaper" class="card">
                <div class="card-h">
                  <h2>{{ t('Last input shaper result') }}</h2>
                  <span class="mono mu sm">{{ fmtClock(lastShaper.time * 1000) }}</span>
                  <CardCollapse />
                </div>
                <ShaperResults :fitted="lastShaper.fitted" />
              </section>
            </FoldCard>
            <ShaperGraphs v-if="tab.key === 'shaper'" />
            <section v-if="savePending" class="card">
              <p class="sm" style="margin: 0">{{ t('Klipper has new values waiting for SAVE_CONFIG.') }}</p>
              <button class="btn lg" :disabled="isPrinting" @click="state.saveAsk = true">
                <Icon name="save" :size="16" />{{ t('Save config and restart') }}
              </button>
            </section>
            <CalibSide part="cam" />
          </div>
        </div>
      </div>
    </div>
    <div v-else class="card empty">{{ t('No calibration commands found on this printer.') }}</div>
  </div>
</template>

<style scoped>
.cal {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.cmdh {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin: 10px 2px -4px;
}
.cmdh h2 {
  font-size: 16px;
  margin: 0;
}
.cmdh .mu {
  font-size: 13px;
}
/* the kinds of calibration as tabs of one box: the chosen tab opens into the box that holds its content */
.tabbox {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--bd);
  border-radius: var(--r);
  background: color-mix(in srgb, var(--s1) 40%, var(--bg));
  overflow: clip;
}
.tabstrip {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 6px 6px 0;
  background: var(--s1);
  border-bottom: 1px solid var(--bd);
}
.tabstrip button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 16px;
  margin-bottom: -1px;
  border: 1px solid transparent;
  border-bottom: 0;
  border-radius: 10px 10px 0 0;
  background: none;
  color: var(--mu);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition:
    color 0.15s,
    background 0.15s;
}
.tabstrip button:hover {
  color: var(--tx);
  background: var(--s2);
}
.tabstrip button.on {
  color: var(--tx);
  background: color-mix(in srgb, var(--s1) 40%, var(--bg));
  border-color: var(--bd);
  box-shadow: inset 0 2px 0 var(--ac);
}
.tabstrip button.on :deep(svg) {
  color: var(--ac);
}
/* a phone: one row that scrolls sideways instead of a pile of tabs */
@media (max-width: 700px) {
  .tabstrip {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .tabstrip button {
    height: 38px;
    padding: 0 12px;
    font-size: 13px;
  }
  .tabbody {
    padding: 10px;
  }
}
.tabbody {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px;
  min-width: 0;
}
.empty {
  padding: 24px;
  color: var(--mu);
}
.pcwrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.pcrow {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--s2);
  --tone: var(--mu);
}
.pcrow > :first-child {
  color: var(--tone);
}
.pcrow.ok {
  --tone: var(--ok);
}
.pcrow.wn {
  --tone: var(--wn);
}
.pcrow.dg {
  --tone: var(--dg);
}
.pcrow.ac {
  --tone: var(--ac);
}
.pcrow .grow.wrap {
  white-space: normal;
}
.pcrow .grow {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.it {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  text-align: left;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--s2);
  color: var(--tx);
}
.it.on {
  border-color: var(--ac);
}
.params {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pr {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 40px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.pr.wide {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
}
.pr i {
  font-style: normal;
  margin-left: 2px;
}
.cl {
  font-family: var(--fm);
  font-size: 11.5px;
  background: var(--s2);
  padding: 8px 10px;
  border-radius: 8px;
  word-break: break-all;
}
.warnrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.rec {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--bd);
}
.rec .grow {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.rows {
  border-collapse: collapse;
  font-size: 12.5px;
}
.rows td {
  padding: 3px 12px 3px 0;
}
.log {
  margin: 0;
  font-family: var(--fm);
  font-size: 11px;
  color: var(--mu);
  white-space: pre-wrap;
  max-height: 220px;
  overflow: auto;
}
.mu {
  color: var(--mu);
}
.sm {
  font-size: 12px;
}
</style>

<style scoped>
.solver-panel {
  display: block;
}
.solver-panel summary {
  display: flex;
  align-items: center;
  gap: 10px;
  cursor: pointer;
  list-style: none;
}
.solver-panel summary::-webkit-details-marker {
  display: none;
}
.solver-panel summary h2 {
  margin: 0;
  font-size: 14px;
  flex: 1;
}
.solver-chevron {
  transition: transform 0.15s;
}
.solver-panel[open] .solver-chevron {
  transform: rotate(90deg);
}
.solver-body {
  margin-top: 16px;
}
.solver-panel:not([open]) .solver-body {
  display: none;
}
</style>
