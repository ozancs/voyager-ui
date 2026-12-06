// The light button of a camera (Webcam card header). Each camera can have its own: a light Klipper has
// (output_pin, led, neopixel, dotstar, pca9632, pca9533) or a "macro light": a gcode_macro with a `light`
// variable, run as `NAME STATE=1` / `NAME STATE=0`, its variable saying whether it is on. That is how a light
// Klipper cannot drive itself is switched, such as the LEDs on a 3DO camera's ribbon cable (a camera setting,
// set with v4l2-ctl from a G-Code Shell Command). The choice is kept per printer and camera name in
// settings.camLights: 'none', an object name, or nothing (automatic: the first light whose name says light,
// led, lamp, case or chamber, as before).
import { state, S, gcode, shortName } from './store';
import { stripsOf, lsStrips, parseEffect, switchStrip } from './lightspeed';

const KINDS = /^(output_pin|led|neopixel|dotstar|pca9632|pca9533) /i;
const AUTO = /^(output_pin|led|neopixel|dotstar|pca9632|pca9533) .*(light|led|lamp|case|kasa|isik|chamber)/i;

export const isMacroLight = (o) =>
  /^gcode_macro /i.test(o) && !/^gcode_macro _/i.test(o) && typeof S(o)?.light === 'number';

// every light a camera button can switch: Klipper's lights, then the macro lights
export function lightChoices() {
  const objs = state.objects || [];
  return [...objs.filter((o) => KINDS.test(o) && !/^output_pin _/.test(o)), ...objs.filter(isMacroLight)];
}

export function camLight(camName) {
  const pick = state.settings.camLights?.[camName];
  if (pick === 'none') return null;
  if (pick && (state.objects || []).includes(pick)) return pick;
  return (state.objects || []).find((o) => AUTO.test(o) && !/^output_pin _/.test(o)) || null;
}

export function lightIsOn(id) {
  const s = id && S(id);
  if (!s) return false;
  if (isMacroLight(id)) return s.light > 0;
  // a light Lightspeed drives: on while its effect is not off (Klipper's own colour stays 0 there)
  const ls = stripsOf(id).map((n) => lsStrips.value[n]);
  if (ls.length) return ls.some((x) => x && !x.disabled && parseEffect(x.effect)[0] !== 'off');
  if (id.startsWith('output_pin')) return (s.value || 0) > 0;
  return (s.color_data?.[0] || []).some((x) => x > 0.001);
}

export function toggleLight(id) {
  const on = !lightIsOn(id);
  if (isMacroLight(id)) gcode(`${shortName(id).toUpperCase()} STATE=${on ? 1 : 0}`);
  else if (stripsOf(id).length) stripsOf(id).forEach((n) => switchStrip(n, on));
  else if (id.startsWith('output_pin')) gcode(`SET_PIN PIN=${shortName(id)} VALUE=${on ? 1 : 0}`);
  else gcode(`SET_LED LED=${shortName(id)} RED=${+on} GREEN=${+on} BLUE=${+on} SYNC=0 TRANSMIT=1`);
}
