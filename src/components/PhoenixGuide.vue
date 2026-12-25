<script setup>
// The drawing next to the recovery steps. It follows the stage the printer reports: the nozzle leaves the part, the
// head goes to the X/Y home corner and to the park point, heats, primes and comes back. Before the lift it plays that
// movement in a loop, so it is clear what the button will do. It is a drawing, not the measured position, and says so.
import { t } from '../i18n';
defineProps({
  lifted: Boolean, // the nozzle is already above the part before the lift
  heating: Boolean, // the nozzle itself is heating up now
  pushing: { type: Number, default: 0 }, // filament: above 0 it comes out, below 0 it is pulled back
  stage: { type: String, required: true },
  homes: { type: Boolean, required: true }, // false: the printer does not home X and Y, the head goes straight to park
  parks: { type: Boolean, default: true }, // false: no park point, the head stays where the lift or the homing ended
});
</script>
<template>
  <figure
    class="pg"
    :data-stage="stage"
    :class="{ homes, stay: !parks, lifted, heating, push: pushing > 0, pull: pushing < 0 }"
  >
    <svg viewBox="0 0 320 200" role="img" :aria-label="t('Illustration only, not the actual printer position')">
      <path class="frame" d="M84 132V14H284V132" />
      <path class="bed" d="M36 176H236L284 132H84Z" />
      <path class="part" d="M124 162V112L144 94H210V144L190 162Z" />
      <path class="layers" d="M124 122H190L210 104M124 132H190L210 114M124 142H190L210 124M124 152H190L210 134" />
      <path class="layers" d="M124 112H190L210 94M190 112V162" />
      <!-- Y and Z move the rail with the head on it, X moves the head along the rail -->
      <g class="yz">
        <path class="rail" d="M56 74H276" />
        <g class="x">
          <circle class="glow" cx="167" cy="98" r="16" />
          <path class="filament" d="M167 105V126" />
          <rect class="head" x="150" y="60" width="34" height="28" rx="4" />
          <path class="tip" d="M160 88h14l-5 15h-4z" />
        </g>
      </g>
    </svg>
    <figcaption>
      {{
        stage === 'ready'
          ? t('Preview: this is what the button will do')
          : t('Illustration only, not the actual printer position')
      }}
    </figcaption>
  </figure>
</template>
<style scoped>
.pg {
  margin: 0;
  padding: 14px;
  border-radius: var(--rb);
  background: var(--s2);
  display: flex;
  flex-direction: column;
  gap: 8px;
  /* where the head stands, as offsets from the resume point on the part */
  --start-x: 0px;
  --start-y: 0px, 0px;
  --up: 0px, -26px;
  --home-x: 84px;
  --home-y: 18px, -42px;
  --park-x: -94px;
  --park-y: -14px, -14px;
}
.pg.lifted {
  --start-x: -94px;
  --start-y: -14px, -14px;
  --up: -14px, -34px;
}
.pg.stay {
  --park-x: var(--start-x);
  --park-y: var(--up);
}
.pg.stay.homes {
  --park-x: var(--home-x);
  --park-y: var(--home-y);
}
svg {
  display: block;
  width: 100%;
}
figcaption {
  color: var(--mu);
  font-size: 12px;
  text-align: center;
}
.frame,
.rail,
.layers,
.filament {
  fill: none;
}
.frame {
  stroke: var(--s3);
  stroke-width: 5;
  stroke-linejoin: round;
}
.bed {
  fill: var(--s3);
  stroke: var(--mu2);
  stroke-width: 2;
  stroke-linejoin: round;
  transition: stroke 0.8s;
}
.part {
  fill: var(--s1);
}
.layers {
  stroke: var(--mu2);
  stroke-width: 1.2;
}
.rail {
  stroke: var(--mu2);
  stroke-width: 4;
  stroke-linecap: round;
}
.head {
  fill: var(--ac);
}
.tip {
  fill: var(--mu);
  transition: fill 0.8s;
}
.glow {
  fill: var(--heat);
  opacity: 0;
  transition: opacity 0.8s;
}
.filament {
  stroke: var(--heat);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-dasharray: 21;
  stroke-dashoffset: 21;
}
.x,
.yz {
  transition: transform 1.6s ease-in-out;
}

/* where it stands before the lift, and sideways while it goes up */
:is([data-stage='offer'], [data-stage='checks'], [data-stage='warming'], [data-stage='lifting']) .x {
  transform: translateX(var(--start-x));
}
:is([data-stage='offer'], [data-stage='checks'], [data-stage='warming']) .yz {
  transform: translate(var(--start-y));
}
[data-stage='lifting'] .yz {
  transform: translate(var(--up));
}
/* X first, then Y */
[data-stage='homing'] .x {
  transform: translateX(var(--home-x));
}
[data-stage='homing'] .yz {
  transform: translate(var(--home-y));
  transition-delay: 1.6s;
}
:is([data-stage='parking'], [data-stage='parked'], [data-stage='heating'], [data-stage='heated']) .x,
:is([data-stage='primed'], [data-stage='countdown']) .x {
  transform: translateX(var(--park-x));
}
:is([data-stage='parking'], [data-stage='parked'], [data-stage='heating'], [data-stage='heated']) .yz,
:is([data-stage='primed'], [data-stage='countdown']) .yz {
  transform: translate(var(--park-y));
}
/* back over the part first, down last */
[data-stage='returning'] .yz {
  animation: down 3.6s ease-in-out both;
}
@keyframes down {
  from {
    transform: translate(var(--park-y));
  }
  45%,
  60% {
    transform: translate(0, -26px);
  }
}

/* warm from the release temperature on; it glows while it heats up and when it is at print temperature */
:is([data-stage='warming'], [data-stage='lifting'], [data-stage='homing'], [data-stage='parking']) .tip,
:is([data-stage='parked'], [data-stage='heating'], [data-stage='heated'], [data-stage='primed']) .tip,
:is([data-stage='countdown'], [data-stage='returning']) .tip {
  fill: var(--heat);
}
:is([data-stage='heated'], [data-stage='primed'], [data-stage='countdown'], [data-stage='returning']) .glow,
.heating .glow {
  opacity: 0.35;
}
/* the bed is switched on together with the lift */
:is([data-stage='warming'], [data-stage='lifting'], [data-stage='homing'], [data-stage='parking']) .bed,
:is([data-stage='parked'], [data-stage='heating'], [data-stage='heated'], [data-stage='primed']) .bed,
:is([data-stage='countdown'], [data-stage='returning']) .bed {
  stroke: var(--heat);
}
.heating .glow {
  animation: pulse 1.8s ease-in-out infinite alternate;
}
@keyframes pulse {
  to {
    opacity: 0.12;
  }
}
.push .filament {
  animation: push 1.2s ease-in infinite;
}
.pull .filament {
  animation: push 1.2s ease-out infinite reverse;
}
@keyframes push {
  to {
    stroke-dashoffset: 0;
  }
}

/* before the click: the whole movement, over and over */
[data-stage='ready'] .x {
  animation: show-x 8s ease-in-out infinite;
}
[data-stage='ready'] .yz {
  animation: show-yz 8s ease-in-out infinite;
}
[data-stage='ready'].homes .x {
  animation-name: show-x-home;
}
[data-stage='ready'].homes .yz {
  animation-name: show-yz-home;
}
@keyframes show-x {
  0%,
  30% {
    transform: translateX(var(--start-x));
  }
  60%,
  92% {
    transform: translateX(var(--park-x));
  }
}
@keyframes show-yz {
  0%,
  8% {
    transform: translate(var(--start-y));
  }
  26%,
  30% {
    transform: translate(var(--up));
  }
  60%,
  92% {
    transform: translate(var(--park-y));
  }
}
@keyframes show-x-home {
  0%,
  22% {
    transform: translateX(var(--start-x));
  }
  38%,
  58% {
    transform: translateX(var(--home-x));
  }
  78%,
  94% {
    transform: translateX(var(--park-x));
  }
}
@keyframes show-yz-home {
  0%,
  6% {
    transform: translate(var(--start-y));
  }
  18%,
  38% {
    transform: translate(var(--up));
  }
  54%,
  58% {
    transform: translate(var(--home-y));
  }
  78%,
  94% {
    transform: translate(var(--park-y));
  }
}
/* on a phone the steps and buttons need the height */
@media (max-width: 760px) {
  svg {
    height: 88px;
  }
  .pg {
    padding: 8px;
    gap: 4px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pg * {
    animation: none !important;
    transition: none !important;
  }
}
</style>
