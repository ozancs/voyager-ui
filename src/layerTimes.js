// How long the current layer has taken, and the average of the layers seen whole so far, on the print's own clock
// (print_duration: pauses do not count). Kept while the app is open; a reload starts over from the layer the print
// is on (that first layer is not counted in the average, its start was not seen).
import { reactive, computed, watch } from 'vue';
import { S, layerInfo, printState } from './store';

const lt = reactive({ file: '', layer: 0, start: null, sum: 0, n: 0 });
watch(
  () => [S('print_stats').filename, layerInfo.value.cur, printState.value],
  ([file, layer, st]) => {
    const dur = S('print_stats').print_duration || 0;
    if (!['printing', 'paused'].includes(st) || file !== lt.file) {
      Object.assign(lt, { file, layer: 0, start: null, sum: 0, n: 0 });
      if (!['printing', 'paused'].includes(st)) return;
    }
    if (!(layer > 0) || layer === lt.layer) return;
    // a layer finished: counted when its start was seen
    if (lt.start != null && layer > lt.layer) {
      lt.sum += dur - lt.start;
      lt.n += layer - lt.layer;
    }
    // a new layer starts now; the first one seen after a reload started earlier, at a time not known (a print's
    // first layer is seen from its start)
    lt.start = lt.layer || layer <= 1 ? dur : null;
    lt.layer = layer;
  },
  { immediate: true },
);
// seconds: the current layer (null until its start is known), the average (null until one layer is done)
export const layerTimes = computed(() => {
  const dur = S('print_stats').print_duration || 0;
  return {
    cur: lt.start != null ? Math.max(0, dur - lt.start) : null,
    avg: lt.n ? lt.sum / lt.n : null,
  };
});
// 42s, 3:05, 1:02:10
export function fmtLayerTime(s) {
  if (s == null) return '--';
  s = Math.round(s);
  if (s < 60) return s + 's';
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
