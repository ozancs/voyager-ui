// Devices Customizable: its devices in the order set in its options (o.order), any device not in it (a new one) after
// them in Klipper's order
export function devOrder(all, o) {
  const pos = new Map((o?.order || []).map((id, i) => [id, i]));
  return [...all].sort((a, b) => (pos.get(a.id) ?? 1e6 + all.indexOf(a)) - (pos.get(b.id) ?? 1e6 + all.indexOf(b)));
}
