// What the console leaves out (Settings > Console > Filters, and the filter button on the console card and page):
// temperature reports, timelapse frame macros, and the user's own filters: lines matching any of their patterns.
// Error lines always show (ConsoleView.vue). A pattern that matches every line ("|", "a?", ".") or one that could
// take seconds on one line (unusablePattern) is not used; each line is tested once per set of filters, and only its
// first 500 characters.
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
// Patterns run on the page itself, and a regular expression that backtracks can lock the page for seconds on one
// short line, again on every reload since the pattern is saved. Spotting every such pattern is not possible, so
// the syntax that causes it is left out instead: a repeated group ((a|a)+, (.*a){20}, (\w+\s?)+) and more than
// two open-ended repeats (.*.*.*x). Plain text, anchors, classes and one or two .* or \d+ are what filters use.
function riskyRepeats(src) {
  let open = 0;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\\') {
      i++;
      continue;
    }
    if (c === '[') {
      // skip the class: its characters are literal, an escaped ] does not close it
      for (i++; i < src.length && src[i] !== ']'; i++) if (src[i] === '\\') i++;
      continue;
    }
    const next = src[i + 1];
    if (c === ')' && (next === '+' || next === '*' || next === '{')) return true;
    if (c === '*' || c === '+') open++;
    if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i));
      if (m && m[2] && (m[3] === '' || Number(m[3]) > 20)) open++;
    }
  }
  return open > 2;
}
// not used: it would hide every line (it matches an empty text, or any single character like "." does), or it
// could freeze the page
export function unusablePattern(src) {
  const re = patternOf(src);
  if (re.test('') || ['x', '7', '#'].every((t) => re.test(t))) return true;
  return validPattern(src) && riskyRepeats(src);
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
