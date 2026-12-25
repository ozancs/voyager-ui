<script setup>
// Dialog frame: title, close button, content and a footer row for buttons. Escape closes only the dialog on top.
import Icon from './Icon.vue';
import { t } from '../i18n';
import { useDragBox } from '../dragBox';
// z: stacking for dialogs that must come over everything else (the print guard over a macro prompt)
// locked: cannot be closed for now (no X, Escape and a click outside do nothing)
const props = defineProps({
  title: String,
  width: { type: String, default: '520px' },
  z: { type: Number, default: 0 },
  locked: Boolean,
  // pinned: the top edge stays where it is while the content changes, instead of the dialog being centred again
  pinned: Boolean,
});
const emit = defineEmits(['close']);
// Esc closes the topmost dialog only (a confirm on top of another dialog must not close both)
import { nextTick, onMounted, onBeforeUnmount, ref } from 'vue';
const stack = (window.__modalStack ||= []);
const dialog = ref(null);
const me = { z: () => props.z || 100 };
const top = () => stack.reduce((a, b) => (!a || b.z() >= a.z() ? b : a), null);
let previous;
function focusables() {
  return [
    ...dialog.value.querySelectorAll('button, input, select, textarea, a[href], [tabindex], [contenteditable="true"]'),
  ].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
}
function keepFocus(e) {
  if (top() === me && !dialog.value.contains(e.target)) (focusables()[0] || dialog.value).focus();
}
const esc = (e) => {
  if (top() !== me) return;
  if (e.key === 'Tab') {
    const items = focusables();
    const index = items.indexOf(document.activeElement);
    if (index < 0 || (e.shiftKey ? index === 0 : index === items.length - 1)) {
      e.preventDefault();
      (items[e.shiftKey ? items.length - 1 : 0] || dialog.value).focus();
    }
  }
  if (e.key === 'Escape') {
    e.stopPropagation();
    if (!props.locked) emit('close');
  }
};
onMounted(() => {
  previous = document.activeElement;
  stack.push(me);
  document.addEventListener('focusin', keepFocus);
  nextTick(() => {
    if (top() !== me || !dialog.value) return;
    // the browser only honours `autofocus` when the page loads, so it is done here: the field or button marked
    // with it takes the keys when the dialog opens (the name to type, Cancel in a risky confirm). A text field
    // only with a mouse: on a touch screen it would bring the keyboard up over the dialog.
    const auto = dialog.value.querySelector('[autofocus]');
    const typing = auto?.matches('input, textarea') && !window.matchMedia?.('(pointer: fine)').matches;
    if (auto && !typing && auto.getClientRects().length) auto.focus({ preventScroll: true });
    else if (!dialog.value.contains(document.activeElement)) dialog.value.focus();
  });
  window.addEventListener('keydown', esc);
});
onBeforeUnmount(() => {
  const i = stack.indexOf(me);
  if (i >= 0) stack.splice(i, 1);
  window.removeEventListener('keydown', esc);
  document.removeEventListener('focusin', keepFocus);
  if (previous?.isConnected) nextTick(() => previous.focus());
});
const { down: dragDown, style: dragStyle } = useDragBox(dialog);
</script>
<template>
  <Teleport to="body">
    <div class="ov" :class="{ pinned }" :style="z ? { zIndex: z } : null" @mousedown.self="!locked && emit('close')">
      <div
        class="md card"
        :style="{ width, ...dragStyle() }"
        @pointerdown="dragDown"
        ref="dialog"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        :aria-label="title"
      >
        <!-- the header moves the dialog (drag it aside to see the page under it) -->
        <div class="card-h mdh">
          <h2>{{ title }}</h2>
          <button v-if="!locked" class="btn clear ibtn sm" :aria-label="t('Close')" @click="emit('close')">
            <Icon name="x" :size="18" />
          </button>
        </div>
        <slot />
        <div v-if="$slots.foot" class="row ft"><slot name="foot" /></div>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.ov {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  padding: 16px;
  /* the top bar stays above dialogs (E-STOP): a tall dialog starts under it, so its close button is never covered */
  padding-top: max(16px, calc(var(--tb-bottom, 0px) + 8px));
}
.ov.pinned {
  align-items: flex-start;
}
.md {
  max-width: 100%;
  max-height: min(calc(90vh / var(--zoom, 1)), calc(100vh / var(--zoom, 1) - var(--tb-bottom, 0px) - 24px));
  /* on a phone 100vh is the height with the browser's bars hidden: the visible height keeps Save on the screen */
  max-height: min(calc(90dvh / var(--zoom, 1)), calc(100dvh / var(--zoom, 1) - var(--tb-bottom, 0px) - 24px));
  overflow: auto;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}
@media (max-width: 760px) {
  .ov.pinned .ibtn.sm {
    width: 44px;
    height: 44px;
  }
  /* the footer stays in reach while a long dialog scrolls under it */
  .ov.pinned .ft {
    position: sticky;
    bottom: 0;
    z-index: 1;
    background: var(--s1);
    box-shadow: 0 16px 0 var(--s1);
  }
}
/* a long file name as the title breaks instead of widening the dialog past the screen */
.md > .card-h h2 {
  min-width: 0;
  overflow-wrap: anywhere;
}
/* footer buttons wrap onto a second row on a phone instead of running off the side */
.ft {
  justify-content: flex-end;
  flex-wrap: wrap;
  row-gap: 8px;
}
.mdh {
  cursor: grab;
  touch-action: none;
}
.mdh:active {
  cursor: grabbing;
}
</style>
