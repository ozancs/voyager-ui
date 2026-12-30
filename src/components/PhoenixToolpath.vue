<script setup>
import { t } from '../i18n';
defineProps({ path: { type: Object, required: true } });
</script>

<template>
  <section class="path">
    <header>
      <b>{{ t('Resume point') }}</b>
      <span v-if="path.info.layer > 0">{{
        path.info.total
          ? t('Layer {cur}/{total}', { cur: path.info.layer, total: path.info.total })
          : t('Layer') + ' ' + path.info.layer
      }}</span>
    </header>
    <svg viewBox="0 0 300 200" role="img" :aria-label="t('G-code path')">
      <path v-for="(d, key) in path.groups" :key="key" :class="key" :d="d" />
      <g :transform="'translate(' + path.marker.join(' ') + ')'">
        <circle r="11" fill="#3488ff" opacity=".23" />
        <circle r="5" fill="#2376ed" stroke="white" stroke-width="2" />
      </g>
    </svg>
    <div class="legend">
      <span class="earlier">{{ t('Before') }}</span
      ><span class="last">{{ t('Last move') }}</span
      ><span class="later">{{ t('After') }}</span>
    </div>
    <div class="mono">X {{ path.x.toFixed(2) }} · Y {{ path.y.toFixed(2) }}</div>
    <div class="details">
      <span v-if="path.info.hop > 0" class="hop">Z-hop +{{ path.info.hop }} mm</span>
      <span v-else-if="path.info.move === 'travel'">{{ t('Travel') }}</span>
      <span v-else-if="path.info.move === 'extrusion'">{{ t('Extrusion') }}</span>
      <span v-if="path.info.feature">{{ path.info.feature }}</span>
      <span v-if="path.info.speed > 0">{{ +path.info.speed.toFixed(1) }} mm/s</span>
    </div>
    <span class="mu">{{
      t('G-code path around the saved point. The actual stop may differ. Dashed lines show travel.')
    }}</span>
  </section>
</template>

<style scoped>
.path {
  display: grid;
  gap: 10px;
  min-width: 0;
  background: var(--s2);
  padding: 14px;
  border-radius: var(--rb);
  font-size: 13px;
  overflow-wrap: anywhere;
}
header,
.legend,
.details {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
}
header,
.legend {
  justify-content: space-between;
}
header b {
  font-size: 15px;
}
svg {
  width: 100%;
  border-radius: var(--rb);
  background:
    radial-gradient(circle at 1px 1px, var(--bd) 1px, transparent 1.2px) center / 16px 16px,
    var(--s1);
}
path {
  stroke: var(--line);
  stroke-width: 2;
  stroke-linecap: round;
  fill: none;
}
path.travel {
  stroke-dasharray: 4 4;
  stroke-width: 1.5;
}
.earlier {
  --line: var(--ok);
}
.last {
  --line: var(--wn);
}
.later {
  --line: var(--mu2);
}
.legend {
  font-size: 12px;
}
.legend span:before {
  content: '';
  display: inline-block;
  width: 12px;
  height: 3px;
  background: var(--line);
  vertical-align: middle;
  margin-right: 5px;
  border-radius: 2px;
}
.details span {
  background: var(--s3);
  padding: 4px 7px;
  border-radius: 6px;
}
.details .hop {
  color: var(--wn);
  font-weight: 600;
  background: color-mix(in srgb, var(--wn) 12%, var(--s2));
}
.mu {
  line-height: 1.4;
}
</style>
