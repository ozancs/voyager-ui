<script setup>
// Config backup to GitHub through Klipper-Backup (backup.js): the last result, Back up now, and backing up by
// itself after config changes. Without Klipper-Backup it says where to get it.
// Below it Moonraker's own database: print history and totals, Spoolman link and UI settings live there, not in
// the config folder, so Klipper-Backup does not keep them. Moonraker copies the database to
// printer_data/backup/database and restores from there (then restarts); not during a print, Moonraker refuses.
import { computed, ref, onMounted } from 'vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import Icon from './Icon.vue';
import Toggle from './Toggle.vue';
import { state, fmtDate, toast, askConfirm, isPrinting } from '../store';
import { api } from '../api/moonraker';
import { backup, backupCommand, runBackup } from '../backup';
import { t } from '../i18n';
const cmd = computed(() => backupCommand());
const last = computed(() => state.settings.backupLast);
const showLog = ref(false);

const dbs = ref(null); // backup file names, newest first; null until read
const dbBusy = ref(false);
async function loadDb() {
  try {
    dbs.value = ((await api.call('server.database.list')).backups || []).sort().reverse();
  } catch {
    dbs.value = [];
  }
}
onMounted(loadDb);
async function dbRun(fn, done) {
  dbBusy.value = true;
  try {
    await fn();
    if (done) toast(done);
  } catch (e) {
    toast(e?.message || String(e), 'error');
  }
  dbBusy.value = false;
  loadDb();
}
const dbBackup = () => dbRun(() => api.call('server.database.post_backup'), t('Database backed up'));
async function dbRestore(name) {
  const ok = await askConfirm({
    title: t('Restore database'),
    text: t('Print history, statistics and saved settings go back to {name}. Moonraker restarts.', { name }),
    ok: t('Restore'),
  });
  if (ok)
    dbRun(() => api.call('server.database.restore', { filename: name }), t('Database restored, Moonraker restarts'));
}
async function dbDelete(name) {
  const ok = await askConfirm({ title: t('Delete backup'), text: name, ok: t('Delete') });
  if (ok) dbRun(() => api.call('server.database.delete_backup', { filename: name }));
}
</script>
<template>
  <section class="card">
    <div class="card-h">
      <CardTitle :text="t('Config backup')" />
      <button v-if="cmd" class="btn" :disabled="backup.running || backup.waiting" @click="runBackup()">
        <Icon :name="backup.running ? 'refresh' : 'upload'" :size="16" :class="{ spin: backup.running }" />{{
          backup.running ? t('Backing up…') : t('Back up now')
        }}
      </button>
      <CardCollapse />
    </div>
    <template v-if="cmd">
      <div class="row sb">
        <span class="mu sm">{{ t('Last backup') }}</span>
        <span v-if="last" class="row" style="gap: 6px"
          ><Icon
            :name="last.ok ? 'check' : 'warn'"
            :size="15"
            :style="{ color: last.ok ? 'var(--ok)' : 'var(--dg)' }"
          /><span class="mono sm">{{ fmtDate(last.t / 1000) }}</span
          ><button v-if="last.lines?.length" class="btn clear sm" @click="showLog = !showLog">
            {{ showLog ? t('Hide') : t('Log') }}
          </button></span
        >
        <span v-else class="mu sm">{{ t('not from this interface yet') }}</span>
      </div>
      <pre v-if="showLog && last?.lines?.length" class="log mono">{{ last.lines.join('\n') }}</pre>
      <p v-if="backup.waiting" class="mu sm" style="margin: 0">
        {{ t('A print is running: the backup starts when it is done.') }}
      </p>
      <div class="row sb">
        <div class="col" style="gap: 2px; min-width: 0">
          <b class="sm">{{ t('Back up after config changes') }}</b>
          <span class="mu sm">{{
            t('A minute after a config file is saved or SAVE_CONFIG runs, never during a print.')
          }}</span>
        </div>
        <Toggle v-model="state.settings.backupAuto" :label="t('Back up after config changes')" />
      </div>
      <span class="mu xs mono">{{ cmd }}</span>
    </template>
    <template v-else>
      <p class="mu sm" style="margin: 0">
        {{
          t(
            'Klipper-Backup keeps the config folder in a GitHub repository. Install it and add the UPDATE_GIT macro from its manual page; this card then backs up with one click or after every config change.',
          )
        }}
      </p>
      <a class="row sm" href="https://klipperbackup.xyz/manual/" target="_blank" rel="noopener" style="gap: 6px"
        ><Icon name="ext" :size="15" />klipperbackup.xyz</a
      >
    </template>
    <div class="db">
      <div class="row sb">
        <div class="col" style="gap: 2px; min-width: 0">
          <b class="sm">{{ t('Print history and statistics') }}</b>
          <span class="mu sm">{{
            t(
              'Kept in the Moonraker database, not in the config folder. A backup stays on the printer in printer_data/backup/database.',
            )
          }}</span>
        </div>
        <button class="btn" :disabled="dbBusy || isPrinting" @click="dbBackup">
          <Icon name="database" :size="16" />{{ t('Back up') }}
        </button>
      </div>
      <span v-if="isPrinting" class="mu sm">{{ t('Not during a print') }}</span>
      <div v-for="n in dbs || []" :key="n" class="row" style="height: 34px; gap: 8px">
        <Icon name="file" :size="15" style="color: var(--mu)" /><span class="mono sm grow ell">{{ n }}</span
        ><button class="btn sm" :disabled="dbBusy || isPrinting" @click="dbRestore(n)">{{ t('Restore') }}</button
        ><button
          class="btn clear ibtn sm"
          :disabled="dbBusy"
          :aria-label="t('Delete backup')"
          :data-tip="t('Delete backup')"
          @click="dbDelete(n)"
        >
          <Icon name="trash" :size="15" />
        </button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.db {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--bd);
}
.ell {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sm {
  font-size: 13px;
}
.xs {
  font-size: 11px;
}
.mu {
  color: var(--mu);
}
.log {
  margin: 0;
  max-height: 160px;
  overflow: auto;
  font-size: 11.5px;
  line-height: 1.5;
  padding: 8px 10px;
  background: var(--bg);
  border: 1px solid var(--bd);
  border-radius: 8px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
