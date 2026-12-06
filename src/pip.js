// Picture in picture on the Camera page (PipView): its choices, kept with the other card options so they follow
// the settings to every device. { main, small: camera names, corner: 'tr' | 'tl' | 'br' | 'bl', size: 's' | 'm' | 'l',
// info: false to hide the print }
import { computed } from 'vue';
import { state } from './store';

export const pipConf = computed(() => state.settings.cardOpts?.pip || {});
export function setPip(k, v) {
  const o = (state.settings.cardOpts ||= {});
  o.pip = { ...(o.pip || {}), [k]: v };
}
