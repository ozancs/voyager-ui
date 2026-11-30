// Voyager Terminal: a web terminal on the printer (ttyd), installed with voyager-terminal/install.sh. It is served
// by Voyager's own web server at /terminal/ and asks for the printer user's Linux password on every session.
// Voyager shows the Terminal page only on a printer that has it: the installer puts a tiny image at
// /terminal/ping.svg (and /terminal/kiauh.svg when KIAUH is installed), and an image load works across ports and
// fails on a 404 or an HTML fallback page, like the Lightspeed page's discovery.
import { ref, computed } from 'vue';

export const termBase = ref(''); // origin of the printer's web server that has /terminal/, '' when none
export const termKiauh = ref(false);
export const termChecked = ref(false); // the search has finished
export const hasTerminal = computed(() => !!termBase.value);

const probe = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 2500);
    img.onload = img.onerror = () => {
      clearTimeout(timer);
      resolve(img.naturalWidth > 0);
    };
    img.src = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
  });

// the selected printer's address first, then its usual web ports (Voyager on 1977, or on 80 after a swap)
export function terminalCandidates(host, loc = globalThis.location) {
  const selected = new URL(host ? loc.protocol + '//' + host : loc.origin);
  const out = [selected.origin];
  for (const port of ['', '80', '81', '1977']) {
    const c = new URL(selected.origin);
    c.port = port;
    if (!out.includes(c.origin)) out.push(c.origin);
  }
  return out;
}

export async function findTerminal(host) {
  termBase.value = '';
  termKiauh.value = false;
  termChecked.value = false;
  try {
    await search(host);
  } finally {
    termChecked.value = true;
  }
}
async function search(host) {
  for (const base of terminalCandidates(host)) {
    if (await probe(base + '/terminal/ping.svg')) {
      termBase.value = base;
      termKiauh.value = await probe(base + '/terminal/kiauh.svg');
      return;
    }
  }
}

// the page's address for a session: a login shell, or KIAUH after the password
export const terminalUrl = (base, mode) => base + '/terminal/' + (mode === 'kiauh' ? '?arg=kiauh' : '');
