// The dryer of a Happy Hare MMU: a heater and an environment sensor in the MMU's enclosure, or one of each per gate.
// Happy Hare runs the drying itself (MMU_HEATER); this reads what an MMU has and what Happy Hare would choose:
//   printer.mmu_machine.unit_<n>   filament_heater, environment_sensor (per gate: filament_heaters,
//                                  environment_sensors), vent_servo(s)
//   printer.mmu.drying_state       per gate: active, queued, complete, cancelled or ''
//   printer.mmu.drying             per unit: { temp, time, humidity_target, start_time, end_time }, from 4.3 on
//   drying_data, heater_*          its configuration

const clean = (s) =>
  String(s ?? '')
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2');
// older versions give the name as it is in the config, without its type
const full = (objects, name) => {
  const n = clean(name);
  return !n ? '' : objects.includes(n) ? n : objects.find((o) => o.endsWith(' ' + n)) || n;
};

// the units of an MMU: [{ i, name, label, first, n, heaters, sensors, perGate, vent }]
export function mmuUnits(machine, numGates, objects = []) {
  const out = [];
  let next = 0;
  for (let i = 0; i < (machine?.num_units || 1); i++) {
    const u = machine?.['unit_' + i] || {};
    const first = u.first_gate ?? next;
    const n = u.num_gates ?? Math.max(0, numGates - first);
    next = first + n;
    const perGate = !!(u.filament_heaters?.length || u.environment_sensors?.length);
    const list = (many, one) => (perGate ? many || [] : [one]).map((x) => full(objects, x));
    out.push({
      i,
      first,
      n,
      perGate,
      name: u.name || '',
      label: u.display_name || u.name || '',
      heaters: list(u.filament_heaters, u.filament_heater),
      sensors: list(u.environment_sensors, u.environment_sensor),
      vent: !!(clean(u.vent_servo) || (u.vent_servos || []).some(clean)),
    });
  }
  return out;
}

// drying_data: { 'pla': (45, 300), ... } -> { PLA: [temperature, minutes] }
export function dryingData(text) {
  const out = {};
  for (const m of String(text || '').matchAll(/(['"])(.+?)\1\s*:\s*[([]\s*([\d.]+)\s*,\s*([\d.]+)/g))
    out[m[2].toUpperCase()] = [+m[3], +m[4]];
  return out;
}

// Happy Hare's settings for a unit, from the printer's configuration (4.x: a section per unit, before: [mmu])
export function dryerConfig(configfile, unit) {
  const secs = [`mmu_unit_parameters ${unit}`, 'mmu_unit_parameters', 'mmu_parameters', 'mmu'].flatMap((s) => [
    configfile?.settings?.[s.toLowerCase()],
    configfile?.config?.[s],
  ]);
  const get = (...keys) => {
    for (const k of keys) for (const s of secs) if (s?.[k] != null && s[k] !== '') return s[k];
  };
  const num = (d, ...keys) => {
    const v = parseFloat(get(...keys));
    return Number.isFinite(v) ? v : d;
  };
  return {
    data: dryingData(get('drying_data')),
    max: num(65, 'heater_max_temp'),
    temp: num(45, 'heater_default_dry_temp'),
    time: num(300, 'heater_default_dry_time'),
    humidity: num(25, 'heater_default_dry_humidity', 'heater_default_humidity'),
    vent: num(0, 'heater_vent_interval'),
  };
}

// What Happy Hare would dry these gates at: everything in one enclosure gets warm, so the lowest temperature any of
// them takes, for the longest time. gate: the one that sets the temperature
export function dryingPlan(gates, cfg) {
  let plan = null;
  for (const g of gates) {
    if (g.status === 0) continue;
    const [temp, time] = cfg.data[String(g.material || '').toUpperCase()] || [cfg.temp, cfg.time];
    const top = Math.min(temp, cfg.max);
    if (!plan) plan = { temp: top, time, gate: g };
    else {
      if (top < plan.temp) Object.assign(plan, { temp: top, gate: g });
      plan.time = Math.max(plan.time, time);
    }
  }
  return plan || { temp: Math.min(cfg.temp, cfg.max), time: cfg.time, gate: null };
}

// o: { unit (only with more than one), gates (only with a heater per gate), temp, time, humidity, vent, rotate, hold }
export function heaterCommand(o) {
  const out = ['MMU_HEATER'];
  if (o.unit != null) out.push('UNIT=' + o.unit);
  if (o.stop) return [...out, 'STOP=1'].join(' ');
  if (!o.hold) out.push('DRY=1');
  if (o.temp != null) out.push('TEMP=' + o.temp);
  if (!o.hold) {
    if (o.time != null) out.push('TIMER=' + Math.round(o.time));
    if (o.humidity != null) out.push('HUMIDITY=' + o.humidity);
    if (o.vent != null) out.push('VENT_INTERVAL=' + o.vent);
    if (o.rotate) out.push('ROTATE=1');
  }
  if (o.gates?.length) out.push('GATES=' + o.gates.join(','));
  return out.join(' ');
}

// 'drying', 'done', 'heating' or 'off', from the gates' states and the heaters' targets
export function dryerState(states, targets) {
  if (states.some((s) => s === 'active' || s === 'queued')) return 'drying';
  if (targets.some((x) => x > 0)) return 'heating';
  return states.includes('complete') ? 'done' : 'off';
}

// The vent is only reported in the console: "Opening MMU vent on <unit> ...", "Closing MMU vent on <unit> ..."
export function ventOpen(lines, unit) {
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = /(Opening|Closing) MMU vent on (\S+)/.exec(lines[i]);
    if (m && m[2] === unit) return m[1] === 'Opening';
  }
  return false;
}
