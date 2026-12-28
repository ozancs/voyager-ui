// What the Print Status card (PrintCard.vue) can show, and what it shows without options: the numbers it always
// had, in their order. Its options (cardOpts.print) turn each part on or off and set the numbers' order.
export const PRINT_STATS = [
  ['layer', 'Layer'],
  ['z', 'Z'],
  ['speed', 'Speed'],
  ['flow', 'Flow'],
  ['filament', 'Filament'],
  ['time', 'Print time'],
  ['total', 'Total time'],
  ['slicer', 'Slicer'],
  ['left', 'Left'],
  ['eta', 'ETA'],
  ['layertime', 'Layer time'],
  ['tool', 'Tool'],
];
export const PRINT_DEFAULT = {
  thumb: true, // the model's picture
  head: true, // the state, the file name and the progress bar
  fill: false, // the parts sized by the card's height (off: the card as it always was)
  stats: ['layer', 'z', 'speed', 'flow', 'filament', 'time', 'slicer', 'left', 'eta'],
};

// the order the numbers show in: as arranged in the card's options (o.order), any number not in it (a newer one)
// after them in its own place
export function printOrder(o) {
  const all = PRINT_STATS.map(([k]) => k);
  const own = (o?.order || []).filter((k) => all.includes(k));
  return [...own, ...all.filter((k) => !own.includes(k))];
}
