// Customize: the menu's pages are dragged to a new place, in every menu style. The page does not float over
// the others: it sits in the place it would land in now and pushes them aside, step by step as the pointer moves, so
// the menu always shows the order a drop would give. The dashboard stays first. `group` is 'pages' or
// 'setup' (two groups, a page stays in its own), `axis` the direction the menu runs in.
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { state } from './store';
import { menuEditing, setNavOrder } from './nav';

// Where the dragged item goes and how far the others move. slots: [{ id, start, size }] in their order, centre: the
// middle of the dragged item now. Sizes may differ (the top tabs), so places are added up again for the new order.
export function insertPlan(slots, id, centre) {
  const me = slots.find((s) => s.id === id);
  const others = slots.filter((s) => s.id !== id);
  if (!me || !others.length) return { ids: slots.map((s) => s.id), shift: {} };
  const gap = slots[1].start - slots[0].start - slots[0].size;
  let p = slots[0].start,
    at = 0;
  for (const s of others) {
    // half way between lying before this one and lying after it
    if (centre > p + (s.size + gap + me.size) / 2) at++;
    p += s.size + gap;
  }
  const next = [...others];
  next.splice(at, 0, me);
  const shift = {};
  p = slots[0].start;
  for (const s of next) {
    if (Math.abs(p - s.start) > 0.5) shift[s.id] = p - s.start;
    p += s.size + gap;
  }
  return { ids: next.map((s) => s.id), shift };
}

export function useNavDrag(group, axis = () => 'y') {
  const drag = ref(null); // { id, shift, ids } while a page is dragged, in the menu's own CSS pixels
  const settle = ref(false); // on drop: no slide, the new order puts every page where it was shown
  let start = null;
  let dragged = false; // the click that ends a drag must not open the page
  const vert = () => axis() === 'y';
  const canDrag = (k) => menuEditing.value && k !== 'dashboard';
  function down(k, e) {
    if (!canDrag(k) || e.button !== 0 || e.target.closest('button')) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const slots = [...el.parentElement.children]
      .filter((c) => c.dataset.nav === group && c.dataset.id !== 'dashboard')
      .map((c) => {
        const b = c.getBoundingClientRect();
        return { id: c.dataset.id, start: vert() ? b.top : b.left, size: vert() ? b.height : b.width };
      });
    // the pointer and the boxes are in screen pixels, the pages move in CSS pixels (interface scale, the short menu)
    // (offsetWidth is a whole number, so a narrow page gives a slightly wrong scale: only where the browser has no better)
    const zoom = el.currentCSSZoom || r.width / (el.offsetWidth || r.width) || 1;
    start = { k, at: vert() ? e.clientY : e.clientX, slots, zoom };
    el.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  }
  function move(e) {
    if (!start) return;
    let by = (vert() ? e.clientY : e.clientX) - start.at;
    if (!drag.value && Math.abs(by) < 5) return;
    const me = start.slots.find((s) => s.id === start.k);
    const last = start.slots.at(-1);
    by = Math.max(start.slots[0].start - me.start, Math.min(last.start + last.size - me.start - me.size, by));
    const { ids, shift } = insertPlan(start.slots, start.k, me.start + me.size / 2 + by);
    const css = Object.fromEntries(Object.entries(shift).map(([k, v]) => [k, v / start.zoom]));
    drag.value = { id: start.k, shift: css, ids, from: start.slots.map((s) => s.id) };
  }
  function stop() {
    start = null;
    drag.value = null;
  }
  function up() {
    const d = drag.value;
    stop();
    if (!d) return;
    dragged = true;
    setTimeout(() => (dragged = false));
    if (d.ids.join() === d.from.join()) return;
    settle.value = true;
    setNavOrder(d.ids);
    requestAnimationFrame(() => requestAnimationFrame(() => (settle.value = false)));
  }
  // the same with the arrow keys on a focused page
  function key(k, e) {
    const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!by || !canDrag(k) || e.target !== e.currentTarget) return;
    e.preventDefault();
    const el = e.currentTarget;
    const ids = [...el.parentElement.children]
      .filter((c) => c.dataset.nav === group && c.dataset.id !== 'dashboard')
      .map((c) => c.dataset.id);
    const i = ids.indexOf(k),
      j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setNavOrder(ids);
    requestAnimationFrame(() => el.focus()); // moving it in the page takes the focus away
  }
  const onClick = (e) => {
    if (dragged) {
      e.stopPropagation();
      e.preventDefault();
    }
  };
  watch(menuEditing, (on) => !on && stop());
  onBeforeUnmount(stop);
  // everything a page of the menu needs: v-bind="bind(k)"
  const bind = (k) => {
    if (!menuEditing.value) return {};
    const d = drag.value;
    const by = d?.shift[k] || 0;
    return {
      'data-nav': group,
      'data-id': k,
      tabindex: 0,
      class: ['ned', { nfix: k === 'dashboard', ndrag: d?.id === k, nset: settle.value }],
      style: { translate: vert() ? `0 ${by}px` : `${by}px 0` },
      onPointerdown: (e) => down(k, e),
      onPointermove: move,
      onPointerup: up,
      onPointercancel: stop,
      onKeydown: (e) => key(k, e),
      onClickCapture: onClick,
    };
  };
  // a page holds the eye button in Customize, and a button cannot sit in a button
  const tag = computed(() => (menuEditing.value ? 'div' : 'button'));
  return { bind, tag, drag };
}
