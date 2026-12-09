<script setup>
// A page card that folds to its header: the header's chevron (CardCollapse) toggles it, and the folded cards are
// remembered per browser (settings.machineFold for the Machine page, settings.pageFold as "page:id" for the
// others). With phone set it folds only on a phone, where long pages of stacked cards mean a lot of scrolling;
// on a wider screen the card stays as it is and gets no chevron. Renders a box without a layout of its own
// (display: contents), so the page's column gap keeps working.
import { provide, computed } from 'vue';
import { state, isPhone } from '../store';
const props = defineProps({
  id: { type: String, required: true },
  page: { type: String, default: 'machine' },
  phone: Boolean,
});
const key = computed(() => (props.page === 'machine' ? 'machineFold' : 'pageFold'));
const fid = computed(() => (props.page === 'machine' ? props.id : props.page + ':' + props.id));
const can = computed(() => !props.phone || isPhone.value);
const collapsed = computed(() => can.value && !!state.settings[key.value]?.[fid.value]);
function toggle() {
  const f = { ...(state.settings[key.value] || {}) };
  if (f[fid.value]) delete f[fid.value];
  else f[fid.value] = true;
  state.settings[key.value] = f;
}
provide('cellCollapse', {
  collapsed,
  can,
  toggle,
  edit: computed(() => ''),
  openEdit: () => {},
});
</script>
<template>
  <div class="fold" :class="{ collapsed }"><slot /></div>
</template>
<style scoped>
.fold {
  display: contents;
}
/* folded: only the title and the chevron, the header buttons go too */
.collapsed > :deep(.card > *:not(.card-h)),
.collapsed > :deep(.card > .card-h > :not(:first-child, .cce)) {
  display: none !important;
}
.collapsed > :deep(.card) {
  gap: 0;
}
.collapsed > :deep(.card > .card-h > .cce) {
  margin-left: auto;
}
</style>
