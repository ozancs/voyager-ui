// Older tablets (Chrome before 93/97, Safari before 15.4) lack these two; without them the start stopped with
// "Object.hasOwn is not a function". Added here because this file runs before everything else.
if (!Object.hasOwn) Object.hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
if (!Array.prototype.findLast)
  Object.defineProperty(Array.prototype, 'findLast', {
    configurable: true,
    writable: true,
    value(fn, self) {
      for (let i = this.length - 1; i >= 0; i--) if (fn.call(self, this[i], i, this)) return this[i];
    },
  });

// Runs before anything else reads localStorage: browser data saved under the earlier names of this UI
// (oznlab_klipperui, carbon-ui) is moved to the current name once.
const APP = 'voyager-ui';
const OLD = ['oznlab_klipperui', 'carbon-ui'];
try {
  for (const old of OLD)
    for (const k of ['settings', 'objects', 'heaters', 'dismissed', 'host', 'theme', 'scale', 'lang', 'auth']) {
      const o = localStorage.getItem(old + '-' + k);
      if (o !== null && localStorage.getItem(APP + '-' + k) === null) localStorage.setItem(APP + '-' + k, o);
      localStorage.removeItem(old + '-' + k);
    }
} catch {}
