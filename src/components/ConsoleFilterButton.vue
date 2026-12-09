<script setup>
// The console's filter button (console card and page): what the log leaves out, switched on and off here;
// the filters themselves are written in Settings > Console (consoleFilters.js).
import { ref } from 'vue';
import Icon from './Icon.vue';
import Popover from './Popover.vue';
import Toggle from './Toggle.vue';
import { state } from '../store';
import { t } from '../i18n';
import { filtersOn } from '../consoleFilters';
const open = ref(false);
const btn = ref(null);
function setUser(f, on) {
  f.on = on;
  state.settings.consoleFilters = [...state.settings.consoleFilters];
}
function edit() {
  open.value = false;
  state.settingsOpen = 'console';
}
</script>

<template>
  <button
    ref="btn"
    class="btn"
    :class="{ on: filtersOn > 0 }"
    :aria-expanded="open"
    :aria-label="t('Filters')"
    :data-tip="open ? '' : t('Filters')"
    @click="open = !open"
  >
    <Icon name="filter" :size="15" /><span class="bl">{{ t('Filters') }}</span>
  </button>
  <Popover v-if="open" :anchor="btn" :width="280" @close="open = false">
    <div class="cf">
      <b class="hd">{{ t('Hide in the console') }}</b>
      <label class="rw">
        <span>{{ t('Temperature lines') }}</span>
        <Toggle v-model="state.settings.consoleHideTemps" :label="t('Temperature lines')" />
      </label>
      <label class="rw">
        <span>{{ t('Timelapse frames') }}</span>
        <Toggle v-model="state.settings.consoleHideTimelapse" :label="t('Timelapse frames')" />
      </label>
      <label v-for="f in state.settings.consoleFilters || []" :key="f.id" class="rw">
        <span class="nm">{{ f.name || t('Filter') }}</span>
        <Toggle
          :model-value="f.on !== false"
          :label="f.name || t('Filter')"
          @update:model-value="(v) => setUser(f, v)"
        />
      </label>
      <button class="btn clear ed" @click="edit"><Icon name="pencil" :size="14" />{{ t('Edit filters') }}</button>
    </div>
  </Popover>
</template>

<style scoped>
.cf {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
}
.hd {
  font-size: 12px;
  color: var(--mu);
  padding: 4px 6px 6px;
}
.rw {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 13.5px;
}
.rw:hover {
  background: var(--s2);
}
.nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ed {
  margin-top: 6px;
  justify-content: flex-start;
  gap: 8px;
}
</style>
