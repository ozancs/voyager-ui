// What the console leaves out (Settings > Console > Filters, and the filter button on the console card and page):
// temperature reports, timelapse frame macros, and the user's own filters: lines matching any of their patterns.
// Error lines always show (ConsoleView.vue). A pattern that matches every line (one that matches an empty text,
// like "|" or "a?") or a nested repeat that can take seconds on one line (like "(a+)+") is not used; each line is
// tested once per set of filters, and only its first 500 characters.
import { computed } from 'vue';
import { state } from './store';

const TEMP_RE = /^(ok\s+)?(B|T\d*|C):\s*-?\d/;
// moonraker-timelapse's frame macro, called and its variable set on every layer
const TIMELAPSE_RE = /\b_?TIMELAPSE_(TAKE|NEW)_FRAME\b/i;

// a pattern as the user wrote it: a regular expression, or plain text when it is not a valid one
export function patternOf(src) {
  try {
    return new RegExp(src, 'i');
  } catch {
    return new RegExp(src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  }
}
export const validPattern = (src) => {
  try {
    new RegExp(src);
    return true;
  } catch {
    return false;
  }
};
// a repeat inside a group that is itself repeated: (a+)+, (\w*)*, (x+){2,}
const NESTED_REPEAT = /\((?:[^()\\]|\\.)*[+*}]\)\s*[+*{]/;
// not used: it would hide every line, or it could freeze the page
export function unusablePattern(src) {
  if (NESTED_REPEAT.test(src)) return true;
  return patternOf(src).test('');
}
const linesOf = (f) =>
  String(f.rx || '')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

const userRes = computed(() =>
  (state.settings.consoleFilters || [])
    .filter((f) => f.on !== false)
    .flatMap((f) =>
      linesOf(f)
        .filter((x) => !unusablePattern(x))
        .map(patternOf),
    ),
);
// each line's answer, kept until the filters change (the console tests every line again for each new one)
const MAX = 500;
let cache = new Map();
const cacheKey = computed(() =>
  [!!state.settings.consoleHideTemps, !!state.settings.consoleHideTimelapse, ...userRes.value.map(String)].join('\n'),
);
let cacheFor = '';
// how many filters are on, for the button's mark
export const filtersOn = computed(
  () =>
    !!state.settings.consoleHideTemps +
    !!state.settings.consoleHideTimelapse +
    (state.settings.consoleFilters || []).filter((f) => f.on !== false && linesOf(f).length).length,
);
// true when the console should leave this line out
export function filteredOut(message) {
  const m = String(message || '').slice(0, MAX);
  if (cacheFor !== cacheKey.value || cache.size > 5000) {
    cache = new Map();
    cacheFor = cacheKey.value;
  }
  let out = cache.get(m);
  if (out === undefined) {
    out =
      (state.settings.consoleHideTemps && TEMP_RE.test(m)) ||
      (state.settings.consoleHideTimelapse && TIMELAPSE_RE.test(m)) ||
      userRes.value.some((re) => re.test(m));
    cache.set(m, out);
  }
  return out;
}
