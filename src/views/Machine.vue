<script setup>
// Machine page: system loads, the file browser for config and logs, the update manager (with the
// confirm dialog that lists incoming commits) and endstop state.
import { ref, computed, onBeforeUnmount } from 'vue';
import Icon from '../components/Icon.vue';
import LogViewer from '../components/LogViewer.vue';
import BackupCard from '../components/BackupCard.vue';
import UsersCard from '../components/UsersCard.vue';
import MacroVars from '../components/MacroVars.vue';
import SystemLoads from '../components/SystemLoads.vue';
import FileBrowser from '../components/FileBrowser.vue';
import UpdateManager from '../components/UpdateManager.vue';
import FirmwareCard from '../components/FirmwareCard.vue';
import FoldCard from '../components/FoldCard.vue';
import CardCollapse from '../components/CardCollapse.vue';
import HardwareCard from '../components/HardwareCard.vue';
import ConfigEditor from './ConfigEditor.vue';
import { route } from '../router';
import { state, toast, useApiEvent, restartKlipper } from '../store';
import { api } from '../api/moonraker';
import { macroVars } from '../features';
import { t } from '../i18n';
const C = (state.cache.machine ||= {});
const sys = ref(C.sys || null),
  proc = ref(C.proc || null),
  ends = ref(null);
async function loadSys() {
  try {
    sys.value = C.sys = (await api.call('machine.system_info')).system_info;
  } catch {}
}
async function loadProc() {
  try {
    proc.value = C.proc = await api.call('machine.proc_stats');
  } catch {}
}
async function query() {
  try {
    ends.value = await api.call('printer.query_endstops.status');
  } catch (e) {
    toast(e.message, 'error');
  }
}
let tmr;
onBeforeUnmount(() => clearInterval(tmr));
useApiEvent('notify_proc_stat_update', ([p]) => {
  if (proc.value)
    Object.assign(proc.value, {
      cpu_temp: p.cpu_temp,
      system_cpu_usage: p.system_cpu_usage,
      system_memory: p.system_memory ?? proc.value.system_memory,
    });
});
const cpu = computed(() => proc.value?.system_cpu_usage?.cpu ?? null);
const mem = computed(() => proc.value?.system_memory);
const mcus = computed(() => state.objects.filter((o) => o === 'mcu' || o.startsWith('mcu ')));
const logs = ['klippy.log', 'moonraker.log', 'crowsnest.log'];
const hasVars = computed(() =>
  state.objects.some((o) => o.startsWith('gcode_macro ') && Object.keys(macroVars(o.slice(12))).length),
);
const viewLog = ref(null);
</script>
<template>
  <div class="mg" :class="{ editing: route.arg }">
    <div class="left">
      <FoldCard id="files"><FileBrowser /></FoldCard>
      <!-- a file opened from the list: the editor under it, until its last tab is closed -->
      <ConfigEditor v-if="route.arg" embedded />
    </div>
    <div class="col" style="gap: 16px">
      <FoldCard id="loads"><SystemLoads detailed /></FoldCard>
      <FoldCard id="updates"><UpdateManager /></FoldCard>
      <FoldCard id="firmware"><FirmwareCard /></FoldCard>
      <FoldCard id="endstops"
        ><section class="card">
          <div class="card-h">
            <h2>{{ t('Endstops') }}</h2>
            <button class="btn" @click="query"><Icon name="refresh" :size="16" />{{ t('Query') }}</button>
            <CardCollapse />
          </div>
          <div v-if="!ends" class="mu" style="font-size: 13px">{{ t('Press query to read endstop states.') }}</div>
          <div v-for="(v, k) in ends" :key="k" class="row sb" style="height: 30px">
            <span class="mono">{{ k }}</span
            ><span class="chip" :style="{ color: v === 'open' ? 'var(--mu)' : 'var(--tx)' }"><i></i>{{ t(v) }}</span>
          </div>
        </section></FoldCard
      >
      <FoldCard id="logs"
        ><section class="card">
          <div class="card-h">
            <h2>{{ t('Logs') }}</h2>
            <button class="btn" @click="restartKlipper(true)">
              <Icon name="restart" :size="16" />{{ t('Firmware restart') }}
            </button>
            <CardCollapse />
          </div>
          <div v-for="l in logs" :key="l" class="row" style="height: 40px">
            <Icon name="file" :size="16" style="color: var(--mu)" /><span class="mono grow">{{ l }}</span
            ><button class="btn" @click="viewLog = l"><Icon name="eye" :size="15" />{{ t('View') }}</button
            ><a
              class="btn ibtn sm clear"
              :href="api.url('/server/files/logs/' + l)"
              download
              :aria-label="t('Download {f}', { f: l })"
              ><Icon name="download" :size="16"
            /></a>
          </div></section
      ></FoldCard>
      <FoldCard id="hardware"><HardwareCard /></FoldCard>
      <FoldCard v-if="hasVars" id="vars"
        ><section class="card">
          <div class="card-h">
            <h2>{{ t('Macro variables') }}</h2>
            <CardCollapse />
          </div>
          <MacroVars /></section
      ></FoldCard>
      <FoldCard id="backup"><BackupCard /></FoldCard>
      <FoldCard id="users"><UsersCard /></FoldCard>
    </div>
  </div>
  <LogViewer v-if="viewLog" :file="viewLog" @close="viewLog = null" />
</template>
<style scoped>
.mg {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
}
/* a file open in the editor under the list: the left column wider to give it room */
.mg.editing {
  grid-template-columns: minmax(0, 1.8fr) minmax(0, 1fr);
}
.left {
  position: relative;
  min-height: 520px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.sb {
  justify-content: space-between;
}
.m {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.m b {
  font-size: 13px;
}
.mu {
  color: var(--mu);
}
:root.ew-lt-1200 .mg {
  grid-template-columns: minmax(0, 1fr);
}
:root.ew-lt-1200 .left {
  min-height: 600px;
}
/* the file browser folded to its header: no empty space kept for it */
:root .mg .left:has(> .fold.collapsed) {
  min-height: 0;
}
</style>
