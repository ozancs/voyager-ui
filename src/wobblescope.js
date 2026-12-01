// Wobblescope (github.com/mjonuschat/wobblescope): resonance testing and analysis for Klipper and Kalico, a
// separate service on the printer. Its setup adds /wobblescope/ to every nginx site that proxies Moonraker,
// Voyager's included; without nginx it answers on its own port, 7140. Voyager shows the Wobblescope page only on
// a printer that has it: its favicon is loaded as an image, which works across ports and fails on a 404 or on
// an HTML fallback page (the same discovery as the Terminal and Lightspeed pages).
import { ref, computed } from 'vue';

export const WOBBLE_PORT = '7140';
export const wobbleUrl = ref(''); // the page to show, '' when the printer has no Wobblescope
export const wobbleChecked = ref(false);
export const hasWobblescope = computed(() => !!wobbleUrl.value);

const probe = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 2500);
    img.onload = img.onerror = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0);
    };
    img.src = url + '?t=' + Date.now();
  });

// where to look, in order: /wobblescope/ on the selected printer's address, then on its usual web ports
// (Voyager on 80 or 1977, Mainsail on 80 or 81), then the service's own port
export function wobbleCandidates(host, loc = globalThis.location) {
  const selected = new URL(host ? loc.protocol + '//' + host : loc.origin);
  const out = [selected.origin + '/wobblescope/'];
  for (const port of ['', '80', '81', '1977']) {
    const c = new URL(selected.origin);
    c.port = port;
    const u = c.origin + '/wobblescope/';
    if (!out.includes(u)) out.push(u);
  }
  const own = new URL(selected.origin);
  own.port = WOBBLE_PORT;
  out.push(own.origin + '/');
  return out;
}

export async function findWobblescope(host) {
  wobbleUrl.value = '';
  wobbleChecked.value = false;
  try {
    for (const url of wobbleCandidates(host)) {
      if (await probe(url + 'favicon.svg')) {
        wobbleUrl.value = url;
        return;
      }
    }
  } finally {
    wobbleChecked.value = true;
  }
}
