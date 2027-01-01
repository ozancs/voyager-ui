<script setup>
// Happy Hare sync feedback (a filament buffer between the MMU and the extruder) and FlowGuard, from printer.mmu:
//   sync_feedback_state          'compressed' | 'tension' | 'neutral' (or 'unavailable', 'inactive', 'disabled')
//   sync_feedback_flow_rate      estimated flow rate in % (proportional buffer sensors)
//   flowguard                    { level -1 tangle .. +1 clog, max_clog, max_tangle, active, enabled, trigger, reason }
//   encoder                      { enabled, flow_rate %, detection_length, headroom, detection_mode (2 = auto) }
// Like Happy Hare's own Mainsail panel: Flowrate shows the encoder's measured flow rate (with the clog detection
// headroom as a mark) when there is an encoder, and FlowGuard then carries the buffer's estimate. Each is one line, so
// both fit in a row under the filament path.
// Shown only when there is a flow rate or FlowGuard. The buffer itself is drawn on the filament path (MmuPath).
import { computed } from 'vue';
import { t } from '../i18n';
const props = defineProps({ mmu: Object });

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);

const sfState = computed(() => props.mmu.sync_feedback_state);
const hasBuffer = computed(() => !!sfState.value && sfState.value !== 'unavailable');
const bufFlow = computed(() => num(props.mmu.sync_feedback_flow_rate));
const enc = computed(() => (props.mmu.encoder?.enabled !== false && props.mmu.encoder) || null);
const encFlow = computed(() => num(enc.value?.flow_rate));
// the Flowrate line: the encoder's measurement when there is one, else the buffer's estimate
const flow = computed(() => encFlow.value ?? (hasBuffer.value ? bufFlow.value : null));
const detLen = computed(() => num(enc.value?.detection_length) || 0);
// headroom mark: left = all of detection_length left before a clog trips, right = none
const headF = computed(() =>
  encFlow.value != null && detLen.value > 0
    ? clamp(1 - (num(enc.value.headroom) ?? detLen.value) / detLen.value, 0, 1)
    : null,
);
const fg = computed(() => props.mmu.flowguard || null);
const show = computed(() => flow.value != null || !!fg.value);

const flowF = computed(() => clamp((flow.value ?? 0) / 100, 0, 1));
const flowCol = computed(() =>
  (flow.value ?? 0) >= 85 ? 'var(--ac)' : (flow.value ?? 0) >= 60 ? 'var(--wn)' : 'var(--dg)',
);

// FlowGuard: a mark at the level, the band from the centre to it; ticks at the worst tangle and clog seen
const fgLevel = computed(() => clamp(num(fg.value?.level) ?? 0, -1, 1));
const fgF = computed(() => (fgLevel.value + 1) / 2);
const fgCol = computed(() => {
  const a = Math.abs(fgLevel.value);
  return a >= 0.7 ? 'var(--dg)' : a >= 0.35 ? 'var(--wn)' : 'var(--ac)';
});
const maxClog = computed(() => clamp(num(fg.value?.max_clog) ?? 0, 0, 1));
const maxTangle = computed(() => clamp(num(fg.value?.max_tangle) ?? 0, -1, 0));
const fgOn = computed(() => !!fg.value?.enabled);
const fgTrip = computed(() => fg.value?.trigger || '');
// the buffer's own estimate, when the line beside it shows the encoder's measurement
const fgTip = computed(
  () =>
    fg.value?.reason ||
    [
      t('FlowGuard: clog and tangle detection'),
      encFlow.value != null &&
        hasBuffer.value &&
        bufFlow.value != null &&
        `${t('Estimated flow rate from the buffer')}: ${Math.floor(bufFlow.value)}%`,
    ]
      .filter(Boolean)
      .join(' · '),
);
const fgLbl = computed(() =>
  fgTrip.value
    ? fgTrip.value === 'clog'
      ? t('Clog')
      : fgTrip.value === 'tangle'
        ? t('Tangle')
        : fgTrip.value
    : !fgOn.value
      ? t('Off')
      : fg.value?.active
        ? t('Watching')
        : t('Standby'),
);
</script>

<template>
  <div v-if="show" class="fb">
    <div
      v-if="flow != null"
      class="g"
      :data-tip="
        encFlow != null
          ? t('Flow rate measured by the encoder; the needle shows the clog detection headroom')
          : t('Estimated flow rate from the buffer')
      "
    >
      <span class="gl">{{ t('Flowrate') }}</span>
      <span class="ln">
        <i class="val" :style="{ width: flowF * 100 + '%', background: flowCol }"></i>
        <i v-if="headF != null" class="tk" :style="{ left: headF * 100 + '%' }"></i>
      </span>
      <b class="num">{{ Math.round(flow) }}%</b>
    </div>
    <div v-if="fg" class="g" :class="{ off: !fgOn }" :data-tip="fgTip">
      <span class="gl">FlowGuard</span>
      <span class="end">{{ t('Tangle') }}</span>
      <span class="ln">
        <i class="mid"></i>
        <template v-if="fgOn">
          <i
            class="val"
            :style="{
              left: Math.min(50, fgF * 100) + '%',
              width: Math.abs(fgF - 0.5) * 100 + '%',
              background: fgCol,
            }"
          ></i>
          <i v-if="maxTangle < 0" class="tk" :style="{ left: ((maxTangle + 1) / 2) * 100 + '%' }"></i>
          <i v-if="maxClog > 0" class="tk" :style="{ left: ((maxClog + 1) / 2) * 100 + '%' }"></i>
          <i class="mk" :style="{ left: fgF * 100 + '%' }"></i>
        </template>
      </span>
      <span class="end">{{ t('Clog') }}</span>
      <b class="stt" :style="{ color: fgTrip ? 'var(--dg)' : fgOn && fg.active ? 'var(--ok)' : 'var(--mu)' }">{{
        fgLbl
      }}</b>
    </div>
  </div>
</template>

<style scoped>
.fb {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 28px;
}
.g {
  flex: 1 1 260px;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 20px;
  font-size: 12px;
  white-space: nowrap;
}
.g.off {
  opacity: 0.5;
}
.gl,
.end {
  color: var(--mu);
}
.end {
  font-size: 10.5px;
}
.num {
  font-variant-numeric: tabular-nums;
}
.stt {
  font-weight: 600;
}
.ln {
  position: relative;
  flex: 1;
  min-width: 40px;
  height: 5px;
  border-radius: 3px;
  background: var(--s3);
}
.ln i {
  position: absolute;
  display: block;
}
.val {
  top: 0;
  height: 100%;
  border-radius: 3px;
  transition:
    left 0.4s ease,
    width 0.4s ease;
}
.mid {
  left: 50%;
  top: -2px;
  width: 1px;
  height: 9px;
  background: var(--mu2);
}
/* where it is now, and the worst it has been */
.mk {
  top: -4px;
  width: 3px;
  height: 13px;
  margin-left: -1.5px;
  border-radius: 2px;
  background: var(--tx);
  transition: left 0.4s ease;
}
.tk {
  top: -2px;
  width: 1.5px;
  height: 9px;
  background: var(--mu);
}
</style>
