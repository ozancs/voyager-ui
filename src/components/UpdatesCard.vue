<script setup>
// Updates dashboard card: the update manager in a tile as small as the Phoenix one. Everything current shows a
// tick and "No updates"; otherwise how many and which, cut to the tile instead of overflowing it. Update all asks
// first (the same confirm as the Machine page); a tap on the status opens the full list to update one by one.
import { ref, computed, onMounted } from 'vue';
import Icon from './Icon.vue';
import Modal from './Modal.vue';
import CardTitle from './CardTitle.vue';
import CardCollapse from './CardCollapse.vue';
import UpdateManager from './UpdateManager.vue';
import { state, applyUpd } from '../store';
import { api } from '../api/moonraker';
import { needsUpdate } from '../updates';
import { t } from '../i18n';

const open = ref(null); // null, 'list' or 'all'
const list = computed(() =>
  Object.entries(state.updStatus?.version_info || {})
    .filter(([, v]) => needsUpdate(v))
    .map(([k]) => (k === 'system' ? t('System') : k)),
);
const running = computed(() => !!state.update && !state.update.complete);
// the periodic check fills updStatus; a page opened straight on the dashboard reads it once itself
onMounted(async () => {
  if (state.updStatus) return;
  try {
    applyUpd(await api.call('machine.update.status', {}));
  } catch {}
});
</script>
<template>
  <section class="card upc">
    <div class="card-h">
      <CardTitle :text="t('Updates')" icon="download" />
      <CardCollapse />
    </div>
    <div class="st" :class="running ? 'ac' : list.length ? 'ac' : state.updStatus ? 'ok' : 'mu'" role="status">
      <button class="tap" :aria-label="t('Update Manager')" @click="open = 'list'">
        <span class="ic"
          ><Icon
            :name="running ? 'refresh' : list.length || !state.updStatus ? 'download' : 'check'"
            :size="18"
            :stroke="2.4"
            :class="{ spin: running }"
        /></span>
        <b class="ti">{{
          running
            ? t('Updating…')
            : !state.updStatus
              ? t('Loading…')
              : list.length
                ? t('{n} updates', { n: list.length })
                : t('No updates')
        }}</b>
        <span v-if="list.length && !running" class="sub mono">{{ list.join(', ') }}</span>
      </button>
      <button v-if="list.length && !running" class="btn sm upb" @click="open = 'all'">
        {{ t('Update all') }}
      </button>
    </div>
  </section>
  <Modal v-if="open" :title="t('Update Manager')" width="640px" @close="open = null">
    <UpdateManager bare :start-all="open === 'all'" />
  </Modal>
</template>
<style scoped>
/* the card shrinks as a whole (data-scale); a leftover pixel must not bring up a scrollbar */
:global(.vgl-item .cell > .card.upc) {
  overflow: hidden;
}
.upc :deep(.ctt) {
  max-width: calc(100% - 28px);
}
.st {
  flex: 1 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 2px 4px 4px;
  text-align: center;
  min-width: 0;
  --tone: var(--mu);
}
.st.ok {
  --tone: var(--ok);
}
.st.ac {
  --tone: var(--ac);
}
.tap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  min-width: 0;
  padding: 2px 6px;
  border: 0;
  border-radius: 10px;
  background: none;
  color: var(--tx);
  font: inherit;
  cursor: pointer;
}
.tap:hover {
  background: var(--s2);
}
.ic {
  width: 34px;
  height: 34px;
  border-radius: 17px;
  display: grid;
  place-items: center;
  color: var(--tone);
  background: color-mix(in srgb, var(--tone) 14%, var(--s2));
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--tone) 35%, transparent);
}
.ti {
  font-size: 14px;
}
.sub {
  font-size: 11.5px;
  color: var(--mu);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.btn.sm {
  margin-top: 2px;
  height: 30px;
  padding: 0 12px;
  font-size: 12.5px;
}
/* the same accent tint as the update buttons on the Machine page */
.btn.upb {
  background: color-mix(in srgb, var(--ac) 18%, var(--s2));
  color: color-mix(in srgb, var(--ac) 55%, var(--tx));
}
.btn.upb:hover {
  background: color-mix(in srgb, var(--ac) 28%, var(--s2));
}
</style>
