<script setup>
// Phoenix print recovery wizard (Phoenix 0.5 and newer; an older module gets PhoenixWizardLegacy.vue). One question,
// then one column of steps with one button at a time. The printer's `recovery` status says which step is running and
// what may be pressed, so a reload, a second device or a cancelled Auto pilot all land on the right step. A click
// sends one Phoenix command; opening, closing or looking at this window never moves or heats anything.
import { ref, computed, watch } from 'vue';
import Modal from './Modal.vue';
import Icon from './Icon.vue';
import PhoenixNotes from './PhoenixNotes.vue';
import PhoenixGuide from './PhoenixGuide.vue';
import PhoenixWizardLegacy from './PhoenixWizardLegacy.vue';
import { state, gcode, isPrinting, fmtDate, fmtClock, prettyName } from '../store';
import {
  ph,
  hasRecovery,
  RECOVERY_CHECKS,
  canRecovery,
  checkCommand,
  selectCommand,
  recoverCommand,
  stageCommand,
  primeCommand,
  recoverySteps,
  recoveryScreen,
  recoveryWarnings,
  homesXY,
  heatingPart,
  blockerText,
  autopilotReason,
  errorText,
  canDiscard,
  otherPrintRuns,
  DISCARD,
} from '../phoenix';
import { t } from '../i18n';

const p = ph;
const r = computed(() => p.value.recovery || {});
const stage = computed(() => r.value.stage || 'offer');
const auto = computed(() => r.value.mode === 'auto');
const close = () => (state.phoenixOpen = false);

// ---- sending ----
const online = computed(() => state.connected && state.klippy === 'ready');
const sending = ref(false);
const free = computed(() => online.value && !sending.value && !p.value.busy);
const may = (action) => online.value && !sending.value && canRecovery(p.value, action);
async function send(command) {
  sending.value = true;
  try {
    await gcode(command, { force: true }); // an error shows as a toast; the status, not this call, moves the wizard
  } catch {
    // shown by gcode()
  } finally {
    sending.value = false;
  }
}
const run = (action) => send(stageCommand(p.value, action));
// Cancel and Discard have to work while another command is still being answered, so they do not wait for `sending`
const sendNow = (command) => gcode(command, { force: true }).catch(() => {}); // an error is shown by gcode()
const canCancel = computed(() => online.value && canRecovery(p.value, 'cancel'));

// ---- what is on screen ----
const autoAsked = ref(false); // Auto pilot was picked and waits for its one confirmation
watch([stage, () => r.value.autopilot_available], () => (autoAsked.value = false));
const screen = computed(() => {
  const now = recoveryScreen(p.value);
  return autoAsked.value && !auto.value && ['offer', 'steps'].includes(now) ? 'confirm' : now;
});
const blocker = computed(() => r.value.blocker && blockerText(r.value.blocker));
const warnings = computed(() => recoveryWarnings(p.value));

// ---- offer ----
const points = computed(() => (p.value.checkpoints || []).filter((c) => c.selectable !== false));
const point = computed(() => (p.value.checkpoints || [])[p.value.selected_index || 0]);
const morePoints = ref(false);
// a print whose slicer reports no layers has only the height of the nozzle
const height = computed(() => point.value?.layer_z ?? point.value?.machine_position?.[2]);
const mm = (v) => (Number.isFinite(v) ? v.toFixed(2) + ' mm' : '--');
const start = (mode) => send(recoverCommand(p.value, mode, autoAsked.value));

// ---- the steps ----
const homes = computed(() => homesXY(p.value));
const parks = computed(() => p.value.profile_ready !== false); // without a park point the head stays where the lift ends
const steps = computed(() => recoverySteps(r.value));
// a step shows its button while the printer accepts it or rests right before it, otherwise what is happening
const asks = (action, before) => !auto.value && (canRecovery(p.value, action) || stage.value === before);
const TITLE = {
  check: () => t('Check the printer'),
  lift: () => (homes.value ? t('Lift and home') : parks.value ? t('Lift and park') : t('Lift the nozzle')),
  heat: () => t('Heat the bed and nozzle'),
  prime: () => t('Prime the nozzle'),
  clean: () => t('Clean the nozzle'),
  print: () => t('Start printing'),
};
const CHECK_TEXT = {
  part_attached: () => t('The part is still stuck to the bed'),
  path_clear: () => t('Nothing is in the way of the toolhead'),
};
const ticked = (id) => !!r.value.checklist?.find((c) => c.id === id)?.checked;

// the parts of the lift, listed as the printer reports them: one it skips (a nozzle that is already warm, a printer
// that does not home) never appears
const LIFT_TEXT = {
  warming: () => t('Warming the nozzle to {n} °C so it comes off the part', { n: Math.round(r.value.release_temp) }),
  lifting: () => t('Lifting the nozzle off the part'),
  homing: () => t('Homing X and Y'),
  parking: () => (parks.value ? t('Moving to the park point') : t('Staying here, no park point is saved')),
};
const liftPlan = () => {
  if (homes.value)
    return parks.value
      ? t('The nozzle goes up, X and Y are homed, then the head parks. Z is not homed.')
      : t('The nozzle goes up, then X and Y are homed. Z is not homed.');
  return parks.value
    ? t('The nozzle goes up, then the head parks. Nothing is homed.')
    : t('The nozzle goes up and stays there. Nothing is homed.');
};
const lifted = ref([]);
watch(
  stage,
  (now) => {
    if (now === 'ready') lifted.value = [];
    else if (LIFT_TEXT[now] && !lifted.value.includes(now)) lifted.value.push(now);
  },
  { immediate: true },
);

// how far a heater has come, counted from room temperature: a cold bed is an empty bar
const ROOM = 20;
const heated = (h) => Math.min(1, Math.max(0, (h.current - ROOM) / Math.max(1, h.saved - ROOM)));
const heaters = computed(() => {
  const { nozzle, bed, extras = [] } = r.value.temps || {};
  return [
    { name: prettyName('heater_bed'), ...bed },
    ...extras.map((x) => ({ ...x, name: prettyName(x.name) })),
    { name: t('Hotend'), ...nozzle }, // it heats last
  ]
    .filter((h) => h.saved > 0)
    .map((h) => ({ ...h, warm: h.current >= h.saved - 2, share: heated(h) }));
});
const HEATING_TEXT = {
  bed: () => t('The nozzle waits for the others, so that it does not drip meanwhile.'),
  soak: () => t('The bed is warm. It soaks for a moment before the nozzle heats.'),
  nozzle: () => t('The nozzle is heating.'),
};
const degrees = (v) => Math.round(v ?? 0) + '°';
const heatSummary = computed(() => heaters.value.map((h) => degrees(h.saved)).join(' · '));

// ---- discard ----
const askDiscard = ref(false);
const discardable = computed(() => canDiscard(p.value, isPrinting.value));
function discard() {
  askDiscard.value = false;
  sendNow(DISCARD);
}
</script>

<template>
  <PhoenixWizardLegacy v-if="!hasRecovery" />
  <Modal v-else :title="t('Print recovery')" width="880px" @close="close">
    <div v-if="!online" class="note wn">
      <b>{{ t('Not connected to the printer') }}</b>
      <span>{{ t('The buttons come back when the printer is connected again. Nothing is repeated.') }}</span>
    </div>

    <!-- records on the printer's disk; Phoenix goes on with what it has -->
    <div v-if="p.storage_error && p.storage_error !== p.error" class="note wn">
      <b>{{ t('Recovery records could not be saved') }}</b>
      <span class="esc">{{ p.storage_error }}</span>
    </div>
    <div v-if="p.journal_fallback && r.stage && screen !== 'running'" class="note wn">
      <span>{{
        t('The newest record was damaged, an older one is shown. The resume point may be further back.')
      }}</span>
    </div>

    <div v-if="screen === 'blocked'" class="note" :class="otherPrintRuns(p) ? 'wn' : 'dg'">
      <b>{{ otherPrintRuns(p) ? t('The interrupted print waits') : t('This print cannot be continued') }}</b>
      <span>{{ blocker.text }}</span>
      <span v-if="blocker.detail" class="mu esc">{{ blocker.detail }}</span>
      <span v-if="blocker.hint" class="mu">{{ blocker.hint }}</span>
    </div>
    <div v-else-if="screen === 'attention'" class="note dg">
      <b>{{ t('Print recovery needs attention') }}</b>
      <span class="esc">{{ p.error || t('Recovery stopped. Review the printer before doing anything else.') }}</span>
    </div>
    <template v-else-if="screen === 'running'">
      <div class="note ok">
        <b>{{ t('The print is running again') }}</b>
        <span>{{ t('Watch the first layers closely.') }}</span>
      </div>
      <PhoenixNotes :warnings="warnings" />
    </template>
    <div v-else-if="['recording', 'starting', 'none'].includes(screen)" class="note ok">
      <b>{{
        screen === 'recording'
          ? t('Phoenix is recording this print')
          : screen === 'starting'
            ? t('Phoenix is starting…')
            : t('No interrupted print')
      }}</b>
    </div>

    <div v-else class="body">
      <div class="main">
        <div v-if="screen === 'offer'" class="head">
          <h3>{{ t('An interrupted print was found. Recover it?') }}</h3>
          <b class="esc">{{ p.filename }}</b>
          <span class="mu">
            {{ t('Height reached: {n}', { n: mm(height) }) }} · {{ t('Last record') }}:
            {{ fmtDate(point?.saved_at) }}
          </span>
        </div>
        <div v-if="p.error" class="note dg">
          <span class="esc">{{ errorText(p.error) }}</span>
        </div>
        <PhoenixNotes :warnings="warnings" />

        <!-- how to recover it -->
        <template v-if="screen === 'offer'">
          <div class="choices">
            <button class="choice" :disabled="!may('recover')" @click="start('guided')">
              <Icon name="list" :size="24" />
              <b>{{ t('Guided') }}</b>
              <span class="mu">{{ t('You press one button per step: lift and home, heat, prime, print.') }}</span>
            </button>
            <button class="choice" :disabled="!may('recover') || !r.autopilot_available" @click="autoAsked = true">
              <Icon name="play" :size="24" />
              <b>{{ t('Auto pilot') }}</b>
              <span v-if="r.autopilot_available" class="mu">{{
                t('Does every step by itself and starts the print. No priming.')
              }}</span>
              <span v-else class="mu">{{ autopilotReason(r) }}</span>
            </button>
          </div>
          <button
            v-if="points.length > 1"
            class="btn clear more"
            :aria-expanded="morePoints"
            @click="morePoints = !morePoints"
          >
            <Icon :name="morePoints ? 'up' : 'down'" :size="15" />{{ t('Other resume points') }}
          </button>
          <div v-if="morePoints" class="points" role="radiogroup" :aria-label="t('Resume point')">
            <button
              v-for="c in points"
              :key="c.index"
              class="point"
              role="radio"
              :aria-checked="c.index === p.selected_index"
              :disabled="!free"
              @click="c.index !== p.selected_index && send(selectCommand(c.index))"
            >
              <i class="dot"></i>
              <span class="grow">{{ fmtClock(c.saved_at * 1000, true) }}</span>
              <span class="mono">{{ mm(c.layer_z) }}</span>
            </button>
          </div>
        </template>

        <!-- Auto pilot moves and heats on its own, so it asks once -->
        <template v-else-if="screen === 'confirm'">
          <div class="head">
            <h3>{{ t('Look at the printer first') }}</h3>
            <span class="mu">{{ t('Auto pilot starts moving and heating right away. Both must be true:') }}</span>
          </div>
          <ul class="facts">
            <li v-for="id in RECOVERY_CHECKS" :key="id">{{ CHECK_TEXT[id]() }}</li>
          </ul>
          <div class="row">
            <button class="btn lg" @click="autoAsked = false">{{ t('Back') }}</button>
            <button class="btn lg acc go" :disabled="!may('recover') || !r.autopilot_available" @click="start('auto')">
              {{ t('Both are true, start Auto pilot') }}
            </button>
          </div>
        </template>

        <template v-else>
          <ol class="steps">
            <li v-for="(s, i) in steps" :key="s.id" :class="s.state" :aria-current="s.state === 'now' ? 'step' : null">
              <i class="badge"
                ><Icon v-if="s.state === 'done'" name="check" :size="16" :stroke="3" /><template v-else>{{
                  i + 1
                }}</template></i
              >
              <div class="step">
                <div class="line">
                  <b>{{ TITLE[s.id]() }}</b>
                  <span v-if="s.id === 'heat' && s.state === 'done'" class="mono mu">{{ heatSummary }}</span>
                  <span v-if="s.id === 'prime' && s.state === 'done' && stage === 'primed'" class="again">
                    <button class="btn sm" :disabled="!may('prime')" @click="send(primeCommand(p, 10))">
                      {{ t('Prime {n} mm', { n: 10 }) }}
                    </button>
                    <button class="btn sm" :disabled="!may('prime')" @click="send(primeCommand(p, -2))">
                      {{ t('Retract {n} mm', { n: 2 }) }}
                    </button>
                  </span>
                </div>

                <div v-if="s.state === 'now'" class="now-body">
                  <template v-if="s.id === 'check'">
                    <label v-for="id in RECOVERY_CHECKS" :key="id" class="tick">
                      <input
                        type="checkbox"
                        :checked="ticked(id)"
                        :disabled="!free"
                        @click.prevent="send(checkCommand(id, !ticked(id)))"
                      />
                      <span>{{ CHECK_TEXT[id]() }}</span>
                    </label>
                  </template>

                  <template v-else-if="s.id === 'lift'">
                    <template v-if="asks('lift', 'ready')">
                      <span class="mu">{{ liftPlan() }}</span>
                      <div class="row">
                        <button class="btn lg acc go" :disabled="!may('lift')" @click="run('lift')">
                          <Icon name="up" :size="18" :stroke="2.4" />{{ TITLE.lift() }}
                        </button>
                      </div>
                    </template>
                    <ul v-else class="parts" role="status">
                      <li v-for="part in lifted" :key="part" :class="{ on: part === stage }">
                        <Icon v-if="part === stage" name="refresh" :size="16" class="spin" />
                        <Icon v-else name="check" :size="16" :stroke="3" />
                        {{ LIFT_TEXT[part]() }}
                      </li>
                    </ul>
                  </template>

                  <template v-else-if="s.id === 'heat'">
                    <ul class="heaters">
                      <li v-for="h in heaters" :key="h.name" :class="{ warm: h.warm }">
                        <span class="nm">{{ h.name }}</span>
                        <span class="meter"><span :style="{ width: h.share * 100 + '%' }"></span></span>
                        <span class="mono">{{ degrees(h.current) }} / {{ degrees(h.saved) }}</span>
                      </li>
                    </ul>
                    <span class="mu" role="status">{{
                      stage === 'heating'
                        ? HEATING_TEXT[heatingPart(r.temps)]()
                        : t('The bed and chamber heat first, the nozzle last.')
                    }}</span>
                    <div v-if="asks('heat', 'parked')" class="row">
                      <button class="btn lg acc go" :disabled="!may('heat')" @click="run('heat')">
                        <Icon name="flame" :size="18" />{{ t('Heat') }}
                      </button>
                    </div>
                  </template>

                  <template v-else-if="s.id === 'prime'">
                    <span class="mu">{{ t('Pushes out a little filament so the nozzle is full.') }}</span>
                    <div class="row">
                      <button class="btn lg acc go" :disabled="!may('prime')" @click="send(primeCommand(p, 10))">
                        <Icon name="drop" :size="18" />{{ t('Prime {n} mm', { n: 10 }) }}
                      </button>
                    </div>
                  </template>

                  <template v-else-if="s.id === 'clean'">
                    <div v-if="r.countdown != null" class="count">
                      <b class="mono" aria-hidden="true">{{ Math.ceil(r.countdown) }}</b>
                      <div>
                        <strong>{{ t('Pick off any ooze with tweezers.') }}</strong>
                        <span class="mu">{{ t('Printing starts in {n} s.', { n: Math.ceil(r.countdown) }) }}</span>
                      </div>
                    </div>
                    <span v-else class="mu" role="status">{{ t('Waiting for the temperature to settle…') }}</span>
                  </template>

                  <template v-else-if="s.id === 'print'">
                    <span v-if="stage === 'returning'" class="busy" role="status">
                      <Icon name="refresh" :size="16" class="spin" />{{ t('Going back to the part…') }}
                    </span>
                    <template v-else>
                      <span class="mu">{{ t('Wipe the nozzle, but do not move the head.') }}</span>
                      <div class="row">
                        <button class="btn lg acc go" :disabled="!may('resume')" @click="run('resume')">
                          <Icon name="play" :size="18" />{{ t('Nozzle is clean, start printing') }}
                        </button>
                      </div>
                    </template>
                  </template>
                </div>
              </div>
            </li>
          </ol>
          <div v-if="canCancel" class="row">
            <button class="btn lg" @click="sendNow(stageCommand(p, 'cancel'))">
              {{ auto ? t('Stop Auto pilot') : t('Cancel') }}
            </button>
            <span class="mu sm">{{
              auto ? t('You then continue step by step. The heaters stay on.') : t('The heaters stay on.')
            }}</span>
          </div>
          <button
            v-if="!auto && may('recover') && r.autopilot_available"
            class="btn clear more"
            @click="autoAsked = true"
          >
            {{ t('Use Auto pilot instead') }}
          </button>
        </template>
      </div>
      <PhoenixGuide class="guide" :stage="stage" :homes="homes" :parks="parks" />
    </div>

    <template #foot>
      <template v-if="discardable">
        <template v-if="askDiscard">
          <span class="sm">{{
            t('Forget this recovery? The printer does not move and the heaters stay as they are.')
          }}</span>
          <button class="btn" @click="askDiscard = false">{{ t('Keep it') }}</button>
          <button class="btn dgf" :disabled="!online" @click="discard">{{ t('Discard') }}</button>
        </template>
        <button v-else class="btn clear dg" :disabled="!online" @click="askDiscard = true">
          <Icon name="trash" :size="15" />{{ t('Discard recovery') }}
        </button>
      </template>
      <span class="grow"></span>
      <button class="btn lg" @click="close">{{ t('Close') }}</button>
    </template>
  </Modal>
</template>

<style scoped>
.body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 24px;
  align-items: start;
  flex-shrink: 0;
  min-height: 380px; /* the dialog keeps its size and place while the steps open and close */
}
.main {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.head {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
h3 {
  margin: 0 0 4px;
  font-size: 18px;
}
.sm {
  font-size: 12.5px;
}
.esc {
  overflow-wrap: anywhere;
}
.note {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border-radius: var(--rb);
  background: color-mix(in srgb, var(--tone) 12%, var(--s2));
}
.note.wn {
  --tone: var(--wn);
}
.note.dg {
  --tone: var(--dg);
}
.note.ok {
  --tone: var(--ok);
}
.choices {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.choice {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 16px;
  text-align: left;
  border: 1px solid var(--bd);
  border-radius: var(--rb);
  background: var(--s2);
}
.choice b {
  font-size: 16px;
}
.choice svg {
  color: var(--ac);
}
.choice:hover:not(:disabled) {
  border-color: var(--ac);
  background: var(--s3);
}
/* the reason why Auto pilot is off has to stay readable, so only the rest of the button fades */
.choice:disabled {
  opacity: 1;
}
.choice:disabled > :is(b, svg) {
  opacity: 0.45;
}
.more {
  align-self: flex-start;
  margin-left: -12px;
}
.points {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.point {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 44px;
  padding: 0 12px;
  text-align: left;
  border: 0;
  border-radius: var(--rb);
  background: var(--s2);
}
.dot {
  width: 16px;
  height: 16px;
  border-radius: 8px;
  border: 2px solid var(--mu2);
}
.point[aria-checked='true'] .dot {
  border: 5px solid var(--ac);
}
.facts {
  margin: 0;
  padding: 14px 14px 14px 32px;
  border-radius: var(--rb);
  background: var(--s2);
  font-size: 15px;
  line-height: 1.8;
}
/* the one thing to press */
.go {
  flex: 1;
  height: 52px;
  font-size: 15px;
}
.steps {
  list-style: none;
  margin: 0;
  padding: 0;
}
.steps > li {
  position: relative;
  display: flex;
  gap: 14px;
  padding-bottom: 16px;
}
/* the line that joins a step to the next one */
.steps > li:not(:last-child)::before {
  content: '';
  position: absolute;
  left: 14px;
  top: 32px;
  bottom: 2px;
  width: 2px;
  background: var(--bd);
}
.steps > li.done:not(:last-child)::before {
  background: color-mix(in srgb, var(--ok) 45%, var(--bd));
}
.badge {
  flex: none;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 15px;
  background: var(--s3);
  color: var(--mu);
  font-style: normal;
  font-weight: 600;
  font-size: 13px;
}
.now > .badge {
  background: var(--ac);
  color: var(--oa);
}
.done > .badge {
  background: color-mix(in srgb, var(--ok) 18%, var(--s2));
  color: var(--ok);
}
.step {
  flex: 1;
  min-width: 0;
}
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 12px;
  min-height: 30px;
}
.now .line {
  font-size: 16px;
}
.done .line > b {
  color: var(--ok);
}
.next .line > b {
  color: var(--mu);
  font-weight: 500;
}
.again {
  display: flex;
  gap: 6px;
  margin-left: auto;
}
.btn.sm {
  height: 30px;
  font-size: 12.5px;
}
.now-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 6px;
}
.tick {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
  padding: 0 14px;
  border-radius: var(--rb);
  background: var(--s2);
  cursor: pointer;
}
.parts,
.heaters {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.parts li,
.busy {
  display: flex;
  align-items: center;
  gap: 10px;
}
.parts li:not(.on) {
  color: var(--ok);
}
.heaters li {
  display: grid;
  grid-template-columns: minmax(0, 110px) minmax(0, 1fr) 96px;
  align-items: center;
  gap: 12px;
}
.heaters .nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.heaters .mono {
  text-align: right;
}
.heaters .meter {
  height: 6px;
  border-radius: 3px;
  background: var(--s3);
  overflow: hidden;
}
.heaters .meter > span {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--heat);
  transition: width 0.5s linear;
}
.heaters .warm .meter > span {
  background: var(--ok);
}
.heaters .warm .mono {
  color: var(--ok);
}
.count {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 14px 18px;
  border-radius: var(--rb);
  background: var(--s2);
}
.count > b {
  min-width: 2ch;
  font-size: 60px;
  line-height: 1;
  text-align: center;
  color: var(--ac);
}
.count > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 15px;
}
@media (max-width: 760px) {
  .body,
  .choices {
    grid-template-columns: minmax(0, 1fr);
  }
  .body {
    min-height: 0;
  }
  .guide {
    order: -1;
  }
}
</style>
