<script setup>
// Customize: the eye on a page of the menu, hides it or shows it again (also in Settings > Appearance > Menu).
// corner: the small one on the icon-only menus and the top tabs.
import Icon from './Icon.vue';
import { t } from '../i18n';
import { menuEditing, isInMenu, toggleInMenu } from '../nav';
defineProps({ k: { type: String, required: true }, corner: Boolean });
</script>
<template>
  <button
    v-if="menuEditing && k !== 'dashboard'"
    class="ney"
    :class="{ corner }"
    :aria-label="isInMenu(k) ? t('Hide page') : t('Show page')"
    :data-tip="isInMenu(k) ? t('Hide page') : t('Show page')"
    @click.stop="toggleInMenu(k)"
  >
    <Icon :name="isInMenu(k) ? 'eye' : 'eyeoff'" :size="corner ? 12 : 16" />
  </button>
</template>
<style scoped>
.ney {
  margin-left: auto;
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--mu);
  cursor: pointer;
}
.ney:hover,
.ney:focus-visible {
  color: var(--tx);
  background: var(--s3);
}
.ney.corner {
  position: absolute;
  top: -4px;
  right: -4px;
  width: 20px;
  height: 20px;
  margin: 0;
  border-radius: 7px;
  background: var(--s3);
  border: 1px solid var(--bd);
  z-index: 3;
}
</style>
