<script setup>
// Heaters of a print recovery on their way to a temperature: name, bar, current / goal.
// rows: [{ name, current, goal }]
defineProps({ rows: { type: Array, required: true } });
// counted from room temperature: a cold bed is an empty bar
const ROOM = 20;
const share = (h) => Math.min(1, Math.max(0, (h.current - ROOM) / Math.max(1, h.goal - ROOM)));
const degrees = (v) => Math.round(v ?? 0) + '°';
</script>
<template>
  <ul>
    <li v-for="h in rows" :key="h.name" :class="{ warm: h.current >= h.goal - 2 }">
      <span class="nm">{{ h.name }}</span>
      <span class="meter"><span :style="{ width: share(h) * 100 + '%' }"></span></span>
      <span class="mono">{{ degrees(h.current) }} / {{ degrees(h.goal) }}</span>
    </li>
  </ul>
</template>
<style scoped>
ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
li {
  display: grid;
  grid-template-columns: minmax(0, 110px) minmax(0, 1fr) 96px;
  align-items: center;
  gap: 12px;
}
.nm {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mono {
  text-align: right;
}
.meter {
  height: 6px;
  border-radius: 3px;
  background: var(--s3);
  overflow: hidden;
}
.meter > span {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: var(--heat);
  transition: width 0.5s linear;
}
.warm .meter > span {
  background: var(--ok);
}
.warm .mono {
  color: var(--ok);
}
</style>
