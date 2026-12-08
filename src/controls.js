// Helpers of the Controls card: reading a value out of a printer object and testing a switch condition.
import { S } from './store';

// value of `obj`.`field`; "info.current_layer" walks into nested objects
export function readState(obj, field) {
  if (!obj) return undefined;
  let v = S(obj);
  for (const k of String(field || '').split('.')) {
    if (!k) continue;
    v = v?.[k];
  }
  return v;
}
// Two separately configured commands may report the same position. Prefer the one chosen here if it still matches.
export function selectedPosition(options, raw, preferred) {
  if (raw == null) return;
  const value = String(typeof raw === 'number' ? Math.round(raw * 1000) / 1000 : raw);
  if (preferred && options.includes(preferred) && String(preferred.value) === value) return preferred;
  return options.find((option) => String(option.value) === value);
}
const norm = (x) => {
  if (typeof x === 'boolean') return x ? 1 : 0;
  if (typeof x === 'number') return x;
  const s = String(x).trim().toLowerCase();
  if (s === 'true' || s === 'on') return 1;
  if (s === 'false' || s === 'off') return 0;
  return s !== '' && !isNaN(Number(s)) ? Number(s) : s;
};
// a switch is on when the state passes `when`: "> 0" (default), "= on", "!= 0", ">= 50", "= standby"
export function isOn(raw, when) {
  if (raw === undefined || raw === null) return false;
  const m = /^\s*(>=|<=|!=|=|>|<)?\s*(.*?)\s*$/.exec(String(when || '> 0'));
  const op = m[1] || '=';
  const a = norm(raw),
    b = norm(m[2]);
  if (op === '=') return a === b;
  if (op === '!=') return a !== b;
  if (typeof a !== 'number' || typeof b !== 'number') return false;
  return op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : a <= b;
}
// a value typed into a slider's box: a comma works as the decimal point; kept inside min..max and on the step.
// An empty or unreadable box gives null (the box goes back to the slider's value): Number('') is 0, which would
// have sent the minimum
export function typedValue(raw, lo, hi, st) {
  const s = String(raw ?? '')
    .trim()
    .replace(',', '.');
  const v = s === '' ? NaN : Number(s);
  if (!isFinite(v)) return null;
  const r = Math.min(hi, Math.max(lo, lo + Math.round((v - lo) / st) * st));
  return Math.round(r * 1e6) / 1e6;
}
