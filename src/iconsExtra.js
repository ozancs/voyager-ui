// The larger icon set for the pickers (src/icons-extra.js, Lucide) is its own chunk: it loads the first time a
// picker opens or a button that uses one of its icons is shown. Its names are stored with an 'l:' prefix.
import { shallowRef } from 'vue';
export const extra = shallowRef(null);
let p = null;
export function loadExtra() {
  // a load that fails (a dropped connection) or comes back empty (main.js reloads for a replaced UI and stops
  // the error) is tried again the next time an extra icon is needed, instead of failing for good
  return (p ||= import('./icons-extra.js').then(
    (m) => {
      if (!m?.default) p = null;
      return (extra.value = m?.default || extra.value);
    },
    () => {
      p = null;
      return extra.value;
    },
  ));
}
export const isExtra = (n) => typeof n === 'string' && n.startsWith('l:');
