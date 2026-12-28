// While the printing layout is edited (Customize, Printing) and nothing prints, the print cards and the top bar's
// print pill show an example print, so they can be laid out as they will look. Nothing is sent to the printer.
import { computed } from 'vue';
import { state, isPrinting } from './store';

export const printPreview = computed(() => !!state.editDash && !!state.editPrintLayout && !isPrinting.value);

// the example print: a little under half way through
export const PREVIEW = {
  state: 'printing',
  filename: 'Example_part_0.2mm_PLA_2h30m.gcode',
  message: 'Example: Heat soaking 95%',
  progress: 0.421,
  layer: { cur: 84, total: 210 },
  z: 16.8,
  speed: 187,
  reqSpeed: 200,
  flow: 15.3,
  filamentUsed: 12420, // mm
  filamentTotal: 29500,
  printDuration: 3780, // s
  totalDuration: 4260, // s, with the heating before it
  slicer: 9000,
  left: 5220,
  objects: 2,
  objectHeight: 42,
  layerTime: 38,
  layerAvg: 41,
  tool: { name: 'T2', sub: 'Gate 2', color: '#e0662d', mat: 'PLA' },
};
