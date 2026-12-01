<script setup>
// Happy Hare sync feedback (a filament buffer between the MMU and the extruder) and FlowGuard, from printer.mmu:
//   sync_feedback_state          'compressed' | 'tension' | 'neutral' (or 'unavailable', 'inactive', 'disabled')
//   sync_feedback_flow_rate      estimated flow rate in % (proportional buffer sensors)
//   flowguard                    { level -1 tangle .. +1 clog, max_clog, max_tangle, active, enabled, trigger, reason }
//   encoder                      { enabled, flow_rate %, detection_length, headroom, detection_mode (2 = auto) }
// Like Happy Hare's own Mainsail panel: the Flowrate dial shows the encoder's measured flow rate (with the clog
// detection headroom as its needle) when there is an encoder, and the FlowGuard dial carries the buffer's estimate.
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
// the Flowrate dial: the encoder's measurement when there is one, else the buffer's estimate
const flow = computed(() => encFlow.value ?? (hasBuffer.value ? bufFlow.value : null));
const detLen = computed(() => num(enc.value?.detection_length) || 0);
// headroom needle: left = all of detection_length left before a clog trips, right = none
const headF = computed(() =>
  encFlow.value != null && detLen.value > 0
    ? clamp(1 - (num(enc.value.headroom) ?? detLen.value) / detLen.value, 0, 1)
    : null,
);
const fg = computed(() => props.mmu.flowguard || null);
const show = computed(() => flow.value != null || !!fg.value);

// semicircle gauges: angle 180° (left) .. 0° (right), centre (30, 30), radius 24
const R = 24;
const pt = (f) => {
  const a = Math.PI * (1 - f); // f 0 = left end, 1 = right end
  return [30 + R * Math.cos(a), 30 - R * Math.sin(a)];
};
const arc = (f0, f1) => {
  if (f1 < f0) [f0, f1] = [f1, f0];
  if (f1 - f0 < 0.002) return '';
  const [x0, y0] = pt(f0),
    [x1, y1] = pt(f1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
const TRACK = arc(0, 1);
// the headroom is a marker across the arc, clear of the number in the middle
const headMark = computed(() => {
  const a = Math.PI * (1 - (headF.value ?? 0));
  const c = Math.cos(a),
    s = Math.sin(a);
  return `M${(30 + (R - 6) * c).toFixed(2)} ${(30 - (R - 6) * s).toFixed(2)} L${(30 + (R + 4) * c).toFixed(2)} ${(30 - (R + 4) * s).toFixed(2)}`;
});

const flowF = computed(() => clamp((flow.value ?? 0) / 100, 0, 1));
const flowCol = computed(() =>
  (flow.value ?? 0) >= 85 ? 'var(--ac)' : (flow.value ?? 0) >= 60 ? 'var(--wn)' : 'var(--dg)',
);

// FlowGuard: needle at the level, the band from the centre to it; ticks at the worst tangle and clog seen
const fgLevel = computed(() => clamp(num(fg.value?.level) ?? 0, -1, 1));
const fgF = computed(() => (fgLevel.value + 1) / 2);
const fgCol = computed(() => {
  const a = Math.abs(fgLevel.value);
  return a >= 0.7 ? 'var(--dg)' : a >= 0.35 ? 'var(--wn)' : 'var(--ac)';
});
const needle = computed(() => {
  const a = Math.PI * (1 - fgF.value);
  const len = encFlow.value != null && hasBuffer.value && bufFlow.value != null ? 9 : R - 7; // short under the number
  return [30 + len * Math.cos(a), 30 - len * Math.sin(a)];
});
const tick = (f) => {
  const a = Math.PI * (1 - f);
  const c = Math.cos(a),
    s = Math.sin(a);
  return `M${(30 + (R - 4) * c).toFixed(2)} ${(30 - (R - 4) * s).toFixed(2)} L${(30 + (R + 4) * c).toFixed(2)} ${(30 - (R + 4) * s).toFixed(2)}`;
};
const maxClog = computed(() => clamp(num(fg.value?.max_clog) ?? 0, 0, 1));
const maxTangle = computed(() => clamp(num(fg.value?.max_tangle) ?? 0, -1, 0));
const fgOn = computed(() => !!fg.value?.enabled);
const fgTrip = computed(() => fg.value?.trigger || '');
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
  <div v-if="show" class="gs">
    <div
      v-if="flow != null"
      class="g"
      :data-tip="
        encFlow != null
          ? t('Flow rate measured by the encoder; the needle shows the clog detection headroom')
          : t('Estimated flow rate from the buffer')
      "
    >
      <svg viewBox="0 0 60 38">
        <path :d="TRACK" class="trk" />
        <path :d="arc(0, flowF)" class="val" :style="{ stroke: flowCol }" />
        <path v-if="headF != null" :d="headMark" class="ndl" />
        <text x="30" y="27" class="num">{{ Math.round(flow) }}%</text>
        <template v-if="headF != null">
          <text x="5" y="37" class="end">{{ Math.round(detLen) }}</text>
          <text x="55" y="37" class="end r">0</text>
          <text v-if="enc.detection_mode === 2" x="30" y="37" class="end c">{{ t('Auto') }}</text>
        </template>
      </svg>
      <span class="gl">{{ t('Flowrate') }}</span>
    </div>
    <div v-if="fg" class="g" :class="{ off: !fgOn }" :data-tip="fg.reason || t('FlowGuard: clog and tangle detection')">
      <svg viewBox="0 0 60 38">
        <path :d="TRACK" class="trk" />
        <path v-if="fgOn" :d="arc(0.5, fgF)" class="val" :style="{ stroke: fgCol }" />
        <path v-if="fgOn && maxTangle < 0" :d="tick((maxTangle + 1) / 2)" class="tk" />
        <path v-if="fgOn && maxClog > 0" :d="tick((maxClog + 1) / 2)" class="tk" />
        <line v-if="fgOn" x1="30" y1="30" :x2="needle[0]" :y2="needle[1]" class="ndl" />
        <circle cx="30" cy="30" r="2.2" class="hub" />
        <text v-if="encFlow != null && hasBuffer && bufFlow != null" x="30" y="17" class="num sm">
          {{ Math.floor(bufFlow) }}%
        </text>
        <text x="5" y="37" class="end">{{ t('Tangle') }}</text>
        <text x="55" y="37" class="end r">{{ t('Clog') }}</text>
      </svg>
      <span class="gl" :style="{ color: fgTrip ? 'var(--dg)' : null }">FlowGuard · {{ fgLbl }}</span>
    </div>
  </div>
</template>

<style scoped>
.gs {
  display: flex;
  gap: 10px;
  flex: none;
}
.g {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 86px;
}
.g.off {
  opacity: 0.5;
}
.g svg {
  width: 86px;
  height: 54px;
  overflow: visible;
}
.trk,
.val,
.tk {
  fill: none;
  stroke-linecap: round;
}
.trk {
  stroke: var(--s3);
  stroke-width: 5;
}
.val {
  stroke-width: 5;
  transition: d 0.4s ease;
}
.tk {
  stroke: var(--mu);
  stroke-width: 1.2;
}
.ndl {
  stroke: var(--tx);
  stroke-width: 1.6;
  stroke-linecap: round;
}
.hub {
  fill: var(--tx);
}
.num {
  fill: var(--tx);
  font-size: 10px;
  font-weight: 700;
  text-anchor: middle;
}
.end {
  fill: var(--mu);
  font-size: 5.5px;
  text-anchor: start;
}
.end.r {
  text-anchor: end;
}
.end.c {
  text-anchor: middle;
}
.num.sm {
  font-size: 7.5px;
}
.gl {
  font-size: 10.5px;
  color: var(--mu);
  white-space: nowrap;
}
/* a narrow MMU card: smaller dials, so they still fit beside the spool */
@container mmu (max-width: 560px) {
  .gs {
    gap: 6px;
  }
  .g,
  .g svg {
    width: 62px;
  }
  .g svg {
    height: 39px;
  }
  .gl {
    font-size: 9.5px;
    white-space: normal;
    text-align: center;
    line-height: 1.15;
  }
}
/* a very narrow card: the dials on top of each other, each name on one line, as tall as the spool block */
@container mmu (max-width: 440px) {
  .gs {
    flex-direction: column;
    gap: 2px;
  }
  .g {
    width: auto;
  }
  .g svg {
    width: 48px;
    height: 30px;
  }
  .gl {
    font-size: 9.5px;
    white-space: nowrap;
  }
}
</style>
