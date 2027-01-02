<script setup>
// Firmware of the printer's boards, from aldis (https://github.com/mjonuschat/aldis): a service on the printer's host
// that finds the boards, compares their firmware with Klipper's and builds and flashes the outdated ones. It is a
// Moonraker agent, API version 1 (docs/api/agent.md there). Shown only while that service is connected. What can be
// updated, and when, is aldis's decision: the buttons follow the actions it reports.
import { ref, computed, watch, onMounted } from 'vue';
import Icon from './Icon.vue';
import CardCollapse from './CardCollapse.vue';
import { state, toast, askConfirm, useApiEvent, isPrinting } from '../store';
import { api } from '../api/moonraker';
import { askAldis, aldisError, boardSteps, firmwareLine, shortVersion } from '../aldis';
import { t } from '../i18n';

const C = (state.cache.machine ||= {});
const here = ref(!!C.fw);
const st = ref(C.fw || null);
const boards = ref(C.fw?.mcus || []); // kept while Klipper is stopped: aldis lists none then
const run = ref(C.fw?.run || null);
const asked = ref([]); // the boards of the run started here
const sending = ref(false);
const log = ref(false);

let asking = 0;
async function load() {
  const n = ++asking;
  try {
    const r = await askAldis(api, 'status');
    if (n !== asking) return;
    here.value = true;
    st.value = C.fw = r;
    if (r.mcus?.length) boards.value = r.mcus;
    run.value = r.run || null;
  } catch {
    /* not there, or gone for a moment: the connected event brings it back */
  }
}
async function find() {
  try {
    const { agents } = await api.call('server.extensions.list', {});
    if (agents?.some((a) => a.name === 'aldis')) return load();
  } catch {}
  here.value = false;
  C.fw = null;
}
onMounted(find);
useApiEvent('notify_agent_event', ([e]) => {
  if (e?.agent !== 'aldis') return;
  if (e.event === 'connected') load();
  else if (e.event === 'disconnected') {
    here.value = false;
    C.fw = null;
  } else if (e.event === 'update_response' && e.data) {
    const d = e.data;
    if (run.value?.run_id !== d.run_id) run.value = { run_id: d.run_id, state: 'running', messages: [], result: null };
    run.value.messages.push(d);
    if (d.complete) {
      run.value.state = 'finished';
      run.value.result = d.result || null;
      if (d.result?.outcome === 'success') toast(t('Firmware updated'));
      else toast(t('The firmware update failed'), 'error');
      load();
    }
  }
});
// what may be updated depends on both
watch([() => state.klippy, isPrinting], () => here.value && !running.value && load());

const usable = computed(() => st.value?.api_version === 1);
const running = computed(() => run.value?.state === 'running');
const open = computed(() =>
  boards.value.filter((b) => usable.value && b.actions?.includes('update')).map((b) => b.name),
);
const steps = computed(() => boardSteps(run.value, asked.value));
const rows = computed(() => {
  // opened while a run has Klipper stopped: the boards it has spoken of
  const names = Object.keys(steps.value).filter((n) => !boards.value.some((b) => b.name === n));
  return [...boards.value, ...names.map((name) => ({ name, state: '', actions: [] }))];
});
const host = computed(() => shortVersion(st.value?.host?.checkout_version || st.value?.host?.software_version));
const WHY = {
  printing: 'The printer is printing. Boards can be updated when it is done.',
  restart_pending: 'Klipper was updated but still runs the old version. Restart it first.',
  config_error: 'Klipper cannot load its configuration. Fix that first.',
  klippy_unavailable: 'Klipper is not running.',
};
const why = computed(() => {
  const b = st.value?.blocker;
  return b && !running.value ? (WHY[b.reason] ? t(WHY[b.reason]) : b.message) : '';
});
const STATE = {
  current: ['Up to date', 'var(--ok)'],
  update_available: ['Update available', 'var(--wn)'],
  unsupported_legacy: ['Flash it by hand once', 'var(--mu)'],
  unsupported_mcu: ['Not supported', 'var(--mu)'],
  externally_managed: ['Not managed here', 'var(--mu)'],
  not_responding: ['Not responding', 'var(--dg)'],
};
const PHASE = {
  wait: 'Waiting',
  build: 'Building firmware',
  'enter-bootloader': 'Entering the bootloader',
  flash: 'Flashing',
  verify: 'Checking',
  reconnect: 'Checking',
  done: 'Flashed',
};
const label = (b) => {
  const s = running.value && steps.value[b.name];
  if (s)
    return [
      PHASE[s.phase] ? t(PHASE[s.phase]) : s.message,
      s.phase === 'done' ? 'var(--ok)' : s.now ? 'var(--wn)' : 'var(--mu)',
    ];
  const [l, c] = STATE[b.state] || ['Unknown', 'var(--mu)'];
  return [t(l), c];
};
const result = computed(() => (running.value ? null : run.value?.result));
const failed = computed(
  () => result.value && (result.value.outcome !== 'success' || result.value.klipper_left_stopped),
);
const lastLine = computed(() => run.value?.messages?.at(-1)?.message || '');

async function update(names) {
  const yes = await askConfirm({
    title:
      names.length > 1
        ? t('Update the firmware of {n} boards?', { n: names.length })
        : t('Update the firmware of {name}?', { name: names[0] }),
    text:
      (names.length > 1 ? names.join(', ') + '. ' : '') +
      t('Klipper stops while the boards are flashed. Keep the printer on until it is done.'),
    ok: t('Update'),
  });
  if (!yes) return;
  sending.value = true;
  try {
    asked.value = names;
    const { run_id } = await askAldis(api, 'update', { mcus: names });
    // its first events may already be here
    if (run.value?.run_id !== run_id) run.value = { run_id, state: 'running', messages: [], result: null };
  } catch (e) {
    toast(aldisError(e), 'error');
    load();
  }
  sending.value = false;
}
</script>

<template>
  <section v-if="here && st" class="card">
    <div class="card-h">
      <h2>{{ t('Firmware') }}</h2>
      <span v-if="host" class="mu hv">{{ host }}</span>
      <button v-if="open.length > 1 && !running" class="btn" :disabled="sending" @click="update(open)">
        {{ t('Update all') }} ({{ open.length }})
      </button>
      <CardCollapse />
    </div>
    <p v-if="!usable" class="nt">{{ t('This version of aldis is newer than Voyager UI knows. Update Voyager UI.') }}</p>
    <p v-else-if="running" class="nt">
      <Icon name="refresh" :size="15" class="spin" />{{
        t('Updating the boards. Klipper is back when this is done. Keep the printer on.')
      }}
    </p>
    <p v-else-if="why" class="nt hi"><Icon name="warn" :size="15" />{{ why }}</p>
    <p v-if="failed" class="nt bad"><Icon name="warn" :size="15" />{{ lastLine }}</p>
    <div class="bl">
      <div v-for="b in rows" :key="b.name" class="bd">
        <div class="nm">
          <b>{{ b.name }}</b>
          <span class="mu">{{ firmwareLine(b, st.host) }}</span>
        </div>
        <span
          class="sl"
          :style="{ color: label(b)[1] }"
          :data-tip="b.state !== 'current' && b.state !== 'update_available' ? b.message : null"
          >{{ label(b)[0] }}</span
        >
        <button
          v-if="usable && !running && b.actions?.includes('update')"
          class="btn sm"
          :disabled="sending"
          :aria-label="t('Update the firmware of {name}?', { name: b.name })"
          @click="update([b.name])"
        >
          {{ t('Update') }}
        </button>
        <i v-if="running && steps[b.name]?.now" class="go"></i>
      </div>
      <div v-if="!rows.length" class="mu">{{ t('No boards found') }}</div>
    </div>
    <template v-if="run?.messages?.length">
      <button class="btn clear sm lg" :aria-expanded="log" @click="log = !log">
        <Icon name="list" :size="14" />{{ log ? t('Hide the log') : t('Show the log') }}
      </button>
      <pre v-if="log" class="log mono">{{
        run.messages.map((m) => (m.mcu ? m.mcu + ': ' : '') + m.message).join('\n')
      }}</pre>
    </template>
  </section>
</template>

<style scoped>
.mu {
  color: var(--mu);
}
.hv {
  margin-right: auto;
  font-size: 13px;
}
.nt {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 9px 12px;
  border-radius: 10px;
  background: var(--s2);
  font-size: 13px;
}
.nt svg {
  flex: none;
}
.nt.hi {
  color: var(--wn);
}
.nt.bad {
  color: var(--dg);
}
.bl {
  display: flex;
  flex-direction: column;
}
.bd {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 6px 0;
}
.bd + .bd {
  border-top: 1px solid var(--bd);
}
.nm {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.nm b {
  font-size: 14px;
}
.sl {
  font-size: 13px;
  text-align: right;
}
/* the board being worked on: how long is not known, so a line that runs */
.go {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  border-radius: 2px;
  background: linear-gradient(90deg, transparent, var(--wn), transparent) 0 0 / 40% 100% no-repeat var(--s3);
  animation: go 1.6s linear infinite;
}
@keyframes go {
  from {
    background-position: -70% 0;
  }
  to {
    background-position: 170% 0;
  }
}
.spin {
  animation: sp 1.4s linear infinite;
}
@keyframes sp {
  to {
    transform: rotate(360deg);
  }
}
.lg {
  align-self: flex-start;
}
.log {
  margin: 0;
  max-height: 260px;
  overflow: auto;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--bg);
  font-size: 12px;
  white-space: pre-wrap;
}
@media (prefers-reduced-motion: reduce) {
  .go,
  .spin {
    animation: none;
  }
}
</style>
