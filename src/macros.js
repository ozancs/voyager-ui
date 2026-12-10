// Macro parameters, read from the macro's gcode template (params.X / params.X|default(...)).
import { S } from './store';

const cache = new Map();
export function macroSection(name) {
  const cfg = S('configfile').config || {};
  const want = 'gcode_macro ' + name.toLowerCase();
  const key = Object.keys(cfg).find((k) => k.toLowerCase() === want);
  return key ? cfg[key] : null;
}
// what a macro does, for its tooltip: a text typed in the card options first, then the description: line of its
// [gcode_macro], then Klipper's help text (which is only "G-Code macro" when the macro has no description)
export function macroDesc(name, custom, help) {
  const own = String(custom?.[name] || '').trim();
  if (own) return own;
  const d = String(macroSection(name)?.description || '').trim();
  if (d) return d;
  const h = String(help || '').trim();
  return h && !/^g-code macro$/i.test(h) ? h : '';
}
export function macroParams(name) {
  const sec = macroSection(name);
  const g = sec?.gcode || '';
  if (cache.has(g)) return cache.get(g);
  const out = [],
    seen = new Set();
  // params.X, params['X'] and params.get('X', default); "params.get(" itself is not a parameter called GET
  const re =
    /params\.([A-Za-z_][A-Za-z0-9_]*)(?!\s*\()|params\[\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]\s*\]|params\.get\(\s*['"]([A-Za-z_][A-Za-z0-9_]*)['"]/g;
  let m;
  while ((m = re.exec(g))) {
    const p = (m[1] || m[2] || m[3]).toUpperCase();
    if (seen.has(p)) continue;
    seen.add(p);
    // default value right after the param: |default(...)
    const tail = g.slice(m.index + m[0].length, m.index + m[0].length + 80);
    const d = tail.match(/^\s*\|\s*default\(\s*([^)]*?)\s*\)/);
    let def = d ? d[1].replace(/^['"]|['"]$/g, '') : '';
    if (/^(printer|params)\b/.test(def)) def = '';
    out.push({ name: p, def });
  }
  cache.set(g, out);
  return out;
}
// the parameter a single number most likely means ("CHAMBER 40" -> TEMP=40)
export function mainParam(params) {
  if (!params.length) return null;
  const pref = ['TEMP', 'TARGET', 'TEMPERATURE', 'T', 'S', 'VALUE', 'SPEED', 'AMOUNT', 'LENGTH', 'DISTANCE'];
  return params.find((p) => pref.includes(p.name)) || (params.length === 1 ? params[0] : null);
}

// Macros in the order the user set on the Macros card: the ones in `order` first, in that order, then the rest
// alphabetically (a macro added to the config later shows up at the end).
export function orderMacros(list, order) {
  const pos = new Map((order || []).map((m, i) => [m, i]));
  return [...list].sort((a, b) => {
    const pa = pos.has(a) ? pos.get(a) : Infinity,
      pb = pos.has(b) ? pos.get(b) : Infinity;
    return pa !== pb ? pa - pb : a.localeCompare(b);
  });
}
// the name shown for a macro: the user's own label, or the macro name with spaces for underscores
export const macroLabel = (m, labels) => (labels?.[m] || '').trim() || m.replace(/_/g, ' ');

// A one-line command split the way Klipper does (shell-like: quotes group words, ; or # starts a comment).
// Every token keeps its exact text, so changing one parameter leaves the rest of the command as it was written.
function tokenize(line) {
  const tokens = [];
  let i = 0,
    tail = '';
  const n = line.length;
  while (i < n) {
    while (i < n && /\s/.test(line[i])) i++;
    if (i >= n) break;
    if (line[i] === ';' || line[i] === '#') {
      tail = line.slice(i);
      break;
    }
    let raw = '',
      val = '',
      q = '';
    while (i < n && (q || !/\s/.test(line[i]))) {
      const c = line[i];
      if (q) {
        if (c === q) q = '';
        else val += c;
      } else if (c === '"' || c === "'") q = c;
      else val += c;
      raw += c;
      i++;
    }
    const eq = raw.indexOf('=');
    const key = eq > 0 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(raw.slice(0, eq)) ? raw.slice(0, eq) : '';
    tokens.push(key ? { raw, key, k: key.toUpperCase(), v: val.slice(val.indexOf('=') + 1) } : { raw });
  }
  return { tokens, tail };
}
// "MY_MACRO VALUE=50 NAME='a b'" -> { word: 'MY_MACRO', args: { VALUE: '50', NAME: 'a b' } }. A command over several
// lines, or one with Jinja in it, is not split (word is empty) so nothing offers to edit it.
export function parseCmd(line) {
  const s = String(line || '').trim();
  if (!s || /[\n\r]|\{[{%]/.test(s)) return { word: '', args: {} };
  const { tokens } = tokenize(s);
  const word = tokens[0] && !tokens[0].k ? tokens[0].raw : '';
  const args = {};
  for (const t of tokens.slice(1)) if (t.k) args[t.k] = t.v;
  return { word, args };
}
// characters Klipper cuts a command at (or that break it): such a value cannot be sent
export const badParamValue = (v) => /[#;*"\n\r]/.test(String(v ?? ''));
const quote = (v) => (/^[^\s'"]*$/.test(v) ? v : !v.includes("'") ? `'${v}'` : `"${v}"`);
// The same command with some parameters changed: an empty value removes the parameter (the macro's default
// applies), a new one is added at the end, before any comment. Everything else stays as written.
export function withArgs(line, updates) {
  const s = String(line || '').trim();
  if (!parseCmd(s).word) return s;
  const { tokens, tail } = tokenize(s);
  for (const [K, v0] of Object.entries(updates || {})) {
    const v = String(v0 ?? '').trim();
    const i = tokens.findIndex((t) => t.k === K.toUpperCase());
    if (i > 0) {
      if (v === '') tokens.splice(i, 1);
      else tokens[i] = { ...tokens[i], raw: `${tokens[i].key}=${quote(v)}`, v };
    } else if (v !== '') tokens.push({ raw: `${K}=${quote(v)}`, k: K.toUpperCase(), v });
  }
  return [...tokens.map((t) => t.raw), tail].filter(Boolean).join(' ');
}

// The lines of a command that have values to ask for, for "ask when clicked": a button can run several lines
// ("M104 S0" then "_NOZZLE_COOL_WAIT MAX=60") and only the macro lines have values to ask for. A value written as ?
// or left empty (SET_PRESSURE_ADVANCE ADVANCE=?) is always asked, on any command, macro or not: the user marks what
// to ask instead of Voyager having to know the command's parameters. Such a parameter has ph: true and an empty
// value in args.
const isPh = (v) => v === '?' || v === '';
export function askLines(text) {
  const out = [];
  String(text || '')
    .split(/\r?\n/)
    .forEach((line, i) => {
      const c = parseCmd(line);
      if (!c.word) return;
      const ph = Object.keys(c.args).filter((k) => isPh(c.args[k]));
      const params = macroParams(c.word).map((p) => (ph.includes(p.name) ? { ...p, ph: true } : p));
      for (const k of ph) if (!params.some((p) => p.name === k)) params.push({ name: k, def: '', ph: true });
      const args = ph.length ? { ...c.args, ...Object.fromEntries(ph.map((k) => [k, ''])) } : c.args;
      if (params.length) out.push({ i, word: c.word, params, args });
    });
  return out;
}
// a command with a value marked to be asked (?): it asks on every click, even without "ask when clicked", so the
// ? itself is never sent
export const hasAskMarks = (text) => askLines(text).some((g) => g.params.some((p) => p.ph));
// the command with the parameters of line i changed, the other lines as they were
export function withLineArgs(text, i, updates) {
  const lines = String(text || '').split(/\r?\n/);
  lines[i] = withArgs(lines[i], updates);
  return lines.join('\n');
}

// a value from Klipper's status (JSON) written back as the Python literal SET_GCODE_VARIABLE expects
export function pyLiteral(v) {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(pyLiteral).join(', ') + ']';
  return (
    '{' +
    Object.entries(v)
      .map(([k, x]) => JSON.stringify(k) + ': ' + pyLiteral(x))
      .join(', ') +
    '}'
  );
}
// what was typed, as the Python literal to send: a variable that holds text takes plain words without quotes,
// true / false become True / False. Returns { value } or { error: 'chars' | 'number' | 'empty' }.
export function typedLiteral(text, old) {
  const s = String(text).trim();
  if (/[#;*\n\r]/.test(s)) return { error: 'chars' };
  if (typeof old === 'string' && !/^(["']).*\1$/s.test(s)) return { value: JSON.stringify(s) };
  if (typeof old === 'boolean' || /^(true|false)$/i.test(s)) {
    if (/^(true|1)$/i.test(s)) return { value: 'True' };
    if (/^(false|0)$/i.test(s)) return { value: 'False' };
  }
  if (typeof old === 'number' && !/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(s)) return { error: 'number' };
  if (!s) return { error: 'empty' };
  return { value: s };
}
// SET_GCODE_VARIABLE with the value quoted for Klipper's command line (it splits words like a shell does)
export function setVarCommand(macro, variable, literal) {
  const v = /^[\w.+-]+$/.test(literal) ? literal : '"' + literal.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  return `SET_GCODE_VARIABLE MACRO=${macro} VARIABLE=${variable} VALUE=${v}`;
}
