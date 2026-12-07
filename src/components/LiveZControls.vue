<script>
import { state, gcode, askConfirm } from '../store';
// Write the Z offset to the config (needs SAVE_CONFIG): against the probe when there is one, otherwise the endstop
export const hasProbe = () =>
  state.objects.some(
    (o) =>
      o === 'probe' ||
      o.startsWith('probe_eddy') ||
      o === 'bltouch' ||
      o.startsWith('beacon') ||
      o.startsWith('cartographer') ||
      o === 'scanner' ||
      o.startsWith('probe_eddy_ng'),
  );
export const saveZOffset = () => gcode(hasProbe() ? 'Z_OFFSET_APPLY_PROBE' : 'Z_OFFSET_APPLY_ENDSTOP');
</script>
<script setup>
// The Z offset with its baby-step arrows and step choices: the Live Z card and the More print controls card.
import { computed, ref } from 'vue';
import Icon from './Icon.vue';
import { S } from '../store';
import { t } from '../i18n';
defineProps({ compact: Boolean });
const zoff = computed(() => S('gcode_move').homing_origin?.[2] ?? 0);
const steps = computed(() =>
  [...(state.settings.control?.zOffset || [0.005, 0.01, 0.025, 0.05])]
    .map(Number)
    .filter((x) => x > 0)
    .sort((a, b) => a - b),
);
const step = ref(null);
const cur = computed(() =>
  steps.value.includes(step.value) ? step.value : steps.value[Math.min(1, steps.value.length - 1)] || 0.01,
);
// d > 0: nozzle farther from the bed (Z offset up). By default the arrows change the value: up raises the Z offset,
// down lowers it, on any printer. With "Live Z arrows follow the Z offset value" off they follow the Invert Z
// setting like the Toolhead card: with a moving bed the up arrow lifts the bed, closer to the nozzle.
const adj = (d) => gcode(`SET_GCODE_OFFSET Z_ADJUST=${d > 0 ? '' : '-'}${cur.value} MOVE=1`);
const byValue = computed(() => state.settings.liveZValue !== false);
const bedMoves = computed(() => !byValue.value && !!state.settings.invertZ);
const downTip = computed(() =>
  byValue.value
    ? t('Lower the Z offset (nozzle closer to the bed)')
    : bedMoves.value
      ? t('Bed down, farther from the nozzle')
      : t('Nozzle down, closer to the bed'),
);
const upTip = computed(() =>
  byValue.value
    ? t('Raise the Z offset (nozzle farther from the bed)')
    : bedMoves.value
      ? t('Bed up, closer to the nozzle')
      : t('Nozzle up, farther from the bed'),
);
const reset = () => gcode('SET_GCODE_OFFSET Z=0 MOVE=1');
async function askReset() {
  const ok = await askConfirm({
    title: t('Reset the Z offset?'),
    text: t('The Z offset goes back to 0 and the nozzle moves there now. A tuned value that was not saved is lost.'),
    ok: t('Reset'),
  });
  if (ok) reset();
}
</script>
<template>
  <!-- compact: "Live Z" (tapping it puts the offset back to 0), the value between its arrows and Save on one line,
       the steps under the value -->
  <div v-if="compact" class="zc">
    <!-- the name is only a name: a stray tap during a print must not throw the tuned offset away. Reset is its own
         button and asks first -->
    <div class="nmr">
      <span class="nm">{{ t('Live Z') }}</span
      ><button
        v-if="zoff"
        class="btn clear sm rs2"
        :aria-label="t('Reset the Z offset to 0')"
        :data-tip="t('Reset the Z offset to 0')"
        @click="askReset"
      >
        <Icon name="refresh" :size="12" />{{ t('Reset') }}
      </button>
    </div>
    <div class="zmid">
      <button class="btn zb" :aria-label="downTip" :data-tip="downTip" @click="adj(bedMoves ? 1 : -1)">
        <Icon name="down" :size="16" :stroke="2.6" />
      </button>
      <b class="mono zval" :style="{ color: zoff ? 'var(--ac)' : null }" :data-tip="t('Z offset')">{{
        (zoff >= 0 ? '+' : '') + zoff.toFixed(3)
      }}</b>
      <button class="btn zb" :aria-label="upTip" :data-tip="upTip" @click="adj(bedMoves ? -1 : 1)">
        <Icon name="up" :size="16" :stroke="2.6" />
      </button>
    </div>
    <button
      class="btn sm zr"
      :disabled="!zoff"
      :data-tip="t('Write the offset to the config (needs SAVE_CONFIG)')"
      @click="saveZOffset"
    >
      {{ t('Save') }}
    </button>
    <div class="seg zs">
      <button v-for="z in steps" :key="z" :class="{ on: z === cur }" @click="step = z">{{ z }}</button>
    </div>
  </div>
  <div v-else class="lzc">
    <div class="zo">
      <button class="btn big" :aria-label="downTip" :data-tip="downTip" @click="adj(bedMoves ? 1 : -1)">
        <Icon name="down" :size="18" :stroke="2.6" />
      </button>
      <div class="zv">
        <span class="lbl">{{ t('Z offset') }}</span
        ><b class="mono" :style="{ color: zoff ? 'var(--ac)' : null }">{{ (zoff >= 0 ? '+' : '') + zoff.toFixed(3) }}</b
        ><button class="btn sm rst" :disabled="!zoff" :data-tip="t('Reset the Z offset to 0')" @click="reset">
          <Icon name="refresh" :size="13" />{{ t('Reset') }}
        </button>
      </div>
      <button class="btn big" :aria-label="upTip" :data-tip="upTip" @click="adj(bedMoves ? -1 : 1)">
        <Icon name="up" :size="18" :stroke="2.6" />
      </button>
    </div>
    <div class="seg st">
      <button v-for="z in steps" :key="z" :class="{ on: z === cur }" @click="step = z">{{ z }}</button>
    </div>
  </div>
</template>
<style scoped>
.zc {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 6px 8px;
}
.zc .nmr {
  grid-column: 1;
  justify-self: start;
  padding-left: 0;
}
.zc .zmid {
  grid-column: 2;
}
.zc .zr {
  grid-column: 3;
  justify-self: end;
}
.nmr {
  display: flex;
  align-items: center;
  gap: 4px;
}
.nm {
  font-size: 13px;
  font-weight: 600;
  color: var(--mu);
}
.rs2 {
  height: 24px;
  padding: 0 6px;
  gap: 3px;
  font-size: 11.5px;
  color: var(--ac);
}
.zmid {
  display: flex;
  align-items: center;
  gap: 6px;
}
.zb {
  height: 32px;
  width: 54px;
  padding: 0;
  flex-shrink: 0;
}
.zval {
  font-size: 18px;
  min-width: 72px;
  text-align: center;
}
.zs {
  grid-column: 2;
  justify-self: center;
}
.zs button {
  min-width: 0;
  padding: 0 9px;
  font-size: 12px;
  height: 28px;
}
.lzc {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.zo {
  display: flex;
  align-items: center;
  gap: 8px;
}
.zo .big {
  height: 44px;
  width: 52px;
  padding: 0;
  flex-shrink: 0;
}
.zv {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.zv b {
  font-size: 22px;
}
.zv .rst {
  height: 24px;
  padding: 0 8px;
  gap: 4px;
  font-size: 11.5px;
}
.st {
  width: 100%;
}
.st button {
  flex: 1;
  font-size: 12px;
}
</style>
