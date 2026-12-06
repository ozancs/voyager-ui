<script setup>
// The pictures kept at the end of each print (endShot.js), newest first, as a gallery on the Camera page: the
// file, how it ended and when. A picture opens large. The same pictures are also behind the camera icon of each
// job in History.
import { ref, computed, onMounted, watch } from 'vue';
import Icon from './Icon.vue';
import Modal from './Modal.vue';
import { api } from '../api/moonraker';
import { state, fmtDate, fmtTime, useApiEvent } from '../store';
import { shots, loadShots, getShot } from '../endShot';
import { jobStatus } from '../jobStatus';
import { t } from '../i18n';

const jobs = ref({}); // job id -> job, for the file name and times
const imgs = ref({}); // job id -> picture (loaded one by one)
const open = ref(null); // job id shown large
const ids = computed(() => [...shots.ids].reverse());

async function loadJobs() {
  try {
    const list = state.cache.jobs || (await api.call('server.history.list', { limit: 200, order: 'desc' })).jobs || [];
    jobs.value = Object.fromEntries(list.map((j) => [String(j.job_id), j]));
  } catch {
    // the pictures still show, only without their file names
  }
}
let loading = false;
async function loadImgs() {
  if (loading) return;
  loading = true;
  try {
    for (const id of ids.value) {
      if (imgs.value[id]) continue;
      try {
        imgs.value[id] = (await getShot(id)) || { img: '' };
      } catch {
        imgs.value[id] = { img: '' };
      }
    }
  } finally {
    loading = false;
  }
}
onMounted(async () => {
  await Promise.all([loadShots(), loadJobs()]);
  loadImgs();
});
watch(() => shots.ids.length, loadImgs);
useApiEvent('notify_history_changed', () => {
  setTimeout(async () => {
    await Promise.all([loadShots(), loadJobs()]);
    loadImgs();
  }, 12000); // the picture is taken a few seconds after the job ends
});

const name = (id) => (jobs.value[id]?.filename || imgs.value[id]?.cam || '').split('/').pop();
const status = (id) => jobs.value[id]?.status || imgs.value[id]?.status || '';
const when = (id) => {
  const j = jobs.value[id];
  const s = j?.end_time || j?.start_time || imgs.value[id]?.time;
  return s ? fmtDate(s) : '';
};
const shown = computed(() => (open.value ? imgs.value[open.value] : null));
</script>

<template>
  <div class="ps">
    <div v-if="!ids.length" class="empty mu">
      {{
        state.settings.endShot === false
          ? t('Picture at the end of each print is off (Settings > Cameras).')
          : t('No pictures yet. One is kept when a print ends while a Voyager page is open.')
      }}
    </div>
    <div v-else class="gal">
      <button v-for="id in ids" :key="id" class="tile" @click="open = id">
        <div class="ph">
          <img v-if="imgs[id]?.img" :src="imgs[id].img" :alt="name(id)" loading="lazy" />
          <span v-else-if="!imgs[id]" class="mu sm">{{ t('Loading…') }}</span>
          <Icon v-else name="camera" :size="20" class="mu" />
        </div>
        <div class="cap">
          <span class="fn" :title="name(id)">{{ name(id) || '#' + id }}</span>
          <span class="meta">
            <Icon
              v-if="status(id)"
              :name="jobStatus(status(id)).i"
              :size="13"
              :stroke="2.4"
              :style="{ color: jobStatus(status(id)).c }"
            />
            <span class="mono mu">{{ when(id) }}</span>
          </span>
        </div>
      </button>
    </div>
  </div>
  <Modal v-if="open" :title="name(open) || '#' + open" width="min(860px, 96vw)" @close="open = null">
    <div class="big">
      <img v-if="shown?.img" :src="shown.img" :alt="name(open)" />
    </div>
    <div class="row meta2">
      <span v-if="status(open)" :style="{ color: jobStatus(status(open)).c }"
        ><Icon :name="jobStatus(status(open)).i" :size="15" :stroke="2.4" style="vertical-align: -2px" />
        {{ t(status(open).replace('_', ' ')) }}</span
      >
      <span class="mono">{{ when(open) }}</span>
      <span v-if="jobs[open]?.print_duration" class="mono">{{ fmtTime(jobs[open].print_duration) }}</span>
    </div>
  </Modal>
</template>

<style scoped>
.ps {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
.empty {
  padding: 40px 16px;
  text-align: center;
  font-size: 13px;
}
.gal {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 12px;
}
.tile {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  background: transparent;
  border: 0;
  text-align: left;
  color: var(--tx);
  min-width: 0;
}
.ph {
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  overflow: hidden;
  background: var(--s2);
  display: grid;
  place-items: center;
  border: 1px solid var(--bd);
}
.tile:hover .ph {
  border-color: var(--ac);
}
.ph img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.cap {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  padding: 0 2px;
}
.fn {
  font-size: 12.5px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
}
.mu {
  color: var(--mu);
}
.sm {
  font-size: 12px;
}
.big img {
  width: 100%;
  border-radius: 8px;
  display: block;
}
.meta2 {
  gap: 16px;
  margin-top: 10px;
  font-size: 13px;
  flex-wrap: wrap;
}
</style>
