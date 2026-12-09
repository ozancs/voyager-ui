<script setup>
// Shake&Tune tab of the Calibrations page (Klippain Shake&Tune, a Klipper plugin): run its tests with their parameters, browse the
// graphs it saves in the config folder, put two graphs side by side, and for the input shaper test apply the
// recommended shaper right away (SET_INPUT_SHAPER) or write it into the config.
// The recommendation is read from the console lines the test prints ("Recommended filters: ... MZV @ 48.2 Hz").
import { ref, computed, watch, onMounted } from 'vue';
import FoldCard from '../components/FoldCard.vue';
import CardCollapse from '../components/CardCollapse.vue';
import Icon from '../components/Icon.vue';
import Modal from '../components/Modal.vue';
import ImageViewer from '../components/ImageViewer.vue';
import CalibSide from '../components/CalibSide.vue';
import { state, S, gcode, toast, isPrinting, useApiEvent, fmtDate, restartKlipper } from '../store';
import { api } from '../api/moonraker';
import { writeOptions } from '../cfgwrite';
import { t } from '../i18n';
import { undoable, isHidden, stillSame } from '../undo';
import { cleanVal } from '../calibrations';
import { st, startRun, loadGraphResults, tieGraphs, dropGone } from '../shaketuneResults';

// the tests and their parameters (names and defaults from the Shake&Tune docs and its commands' code; an empty
// field is left out, so Shake&Tune uses its own default: [resonance_tester] for the frequencies and ACCEL_PER_HZ)
const TESTS = [
  {
    cmd: 'AXES_SHAPER_CALIBRATION',
    name: 'Input shaper',
    folder: 'input_shaper',
    desc: 'Measures the resonances of X and Y and recommends an input shaper.',
    params: [
      ['AXIS', 'all', 'all, X or Y'],
      ['FREQ_START', '', 'Hz'],
      ['FREQ_END', '', 'Hz'],
      ['HZ_PER_SEC', '1', ''],
      ['ACCEL_PER_HZ', '', ''],
      ['SCV', '', 'mm/s'],
      ['MAX_SMOOTHING', '', ''],
      ['TRAVEL_SPEED', '120', 'mm/s'],
      ['Z_HEIGHT', '', 'mm'],
      ['MAX_SCALE', '', ''],
      ['ACCEL_CHIP', '', ''],
    ],
  },
  {
    cmd: 'COMPARE_BELTS_RESPONSES',
    name: 'Belts',
    folder: 'belts',
    desc: 'Compares the two belts of a CoreXY to check their tension.',
    params: [
      ['FREQ_START', '', 'Hz'],
      ['FREQ_END', '', 'Hz'],
      ['HZ_PER_SEC', '1', ''],
      ['ACCEL_PER_HZ', '', ''],
      ['TRAVEL_SPEED', '120', 'mm/s'],
      ['Z_HEIGHT', '', 'mm'],
      ['MAX_SCALE', '', ''],
      ['ACCEL_CHIP', '', ''],
    ],
  },
  {
    cmd: 'CREATE_VIBRATIONS_PROFILE',
    name: 'Vibrations profile',
    folder: 'vibrations',
    desc: 'Records vibrations over speeds and directions to find the smoothest print speeds.',
    params: [
      ['SIZE', '100', 'mm'],
      ['Z_HEIGHT', '20', 'mm'],
      ['MAX_SPEED', '200', 'mm/s'],
      ['SPEED_INCREMENT', '2', 'mm/s'],
      ['ACCEL', '3000', 'mm/s²'],
      ['TRAVEL_SPEED', '120', 'mm/s'],
      ['ACCEL_CHIP', '', ''],
    ],
  },
  {
    cmd: 'AXES_MAP_CALIBRATION',
    name: 'Axes map',
    folder: 'axes_map',
    desc: 'Finds the axes_map of the accelerometer.',
    params: [
      ['Z_HEIGHT', '20', 'mm'],
      ['SPEED', '80', 'mm/s'],
      ['ACCEL', '1500', 'mm/s²'],
      ['TRAVEL_SPEED', '120', 'mm/s'],
    ],
  },
  {
    cmd: 'EXCITATE_AXIS_AT_FREQ',
    name: 'Excitate at frequency',
    folder: 'static_freq',
    desc: 'Shakes an axis at one frequency, to find what rattles at a peak of a graph.',
    params: [
      ['FREQUENCY', '25', 'Hz'],
      ['DURATION', '30', 's'],
      ['AXIS', 'x', 'x, y, a or b'],
      ['CREATE_GRAPH', '0', '0 or 1'],
      ['ACCEL_PER_HZ', '', ''],
      ['TRAVEL_SPEED', '120', 'mm/s'],
      ['Z_HEIGHT', '', 'mm'],
      ['ACCEL_CHIP', '', ''],
    ],
  },
];
const installed = computed(() => Object.keys(state.commands || {}).some((c) => /^_?AXES_SHAPER_CALIBRATION$/i.test(c)));
const test = ref(TESTS[0]);
const vals = ref({});
const invalid = computed(() =>
  test.value.params
    .map(([k]) => k)
    .filter((k) => cleanVal(vals.value[k]) && !/^[A-Za-z0-9._-]+$/.test(cleanVal(vals.value[k]))),
);
const cmdLine = computed(() => {
  const p = test.value.params
    .map(([k]) => [k, cleanVal(vals.value[k])])
    .filter(([, v]) => v && /^[A-Za-z0-9._-]+$/.test(v))
    .map(([k, v]) => `${k}=${v}`);
  return [test.value.cmd, ...p].join(' ');
});

// ---- running a test and reading its result from the console ----
// the last run and what it recommended live in shaketuneResults.js, so they are still here after leaving the page
const run = computed(() => st.run);
async function start() {
  const r = startRun({
    cmd: test.value.cmd,
    folder: test.value.folder,
    axis: vals.value.AXIS,
    before: images.value.map((i) => i.path),
  });
  try {
    await gcode(cmdLine.value);
  } catch (e) {
    toast(e.message, 'error');
  }
  r.running = false;
  loadImages();
}
// The result card shows the result kept with the picked graph; while a test runs, or for a graph that has none
// (made before results were kept), the last run's.
const selResult = computed(() => (sel.value && st.graphs[sel.value]) || null);
const fromGraph = computed(
  () => !!selResult.value && !(run.value && (run.value.running || run.value.graphs.includes(sel.value))),
);
const shown = computed(() => (fromGraph.value ? selResult.value : run.value));
const recs = computed(() => shown.value?.recs || []);
const axesMap = computed(() => shown.value?.axesMap || null);
// the damping ratio goes along with the shaper when Shake&Tune measured one
const dampArg = (r) => (r.zeta ? ` DAMPING_RATIO_${r.axis.toUpperCase()}=${r.zeta}` : '');
const shaperOpts = (r) => [
  { section: 'input_shaper', key: 'shaper_type_' + r.axis, value: r.type },
  { section: 'input_shaper', key: 'shaper_freq_' + r.axis, value: String(r.freq) },
  ...(r.zeta ? [{ section: 'input_shaper', key: 'damping_ratio_' + r.axis, value: String(r.zeta) }] : []),
];
function applyNow(r) {
  const A = r.axis.toUpperCase();
  gcode(`SET_INPUT_SHAPER SHAPER_TYPE_${A}=${r.type} SHAPER_FREQ_${A}=${r.freq}${dampArg(r)}`);
  toast(t('Input shaper {axis} set until Klipper restarts', { axis: A }));
}
// both axes measured: the best shaper of each, applied or saved together (one write, one restart)
const bestOf = (axis) => {
  const l = recs.value.filter((r) => r.axis === axis);
  return l.find((r) => /best/i.test(r.kind)) || l[0] || null; // older Shake&Tune: no "Best", the first one listed
};
const both = computed(() => {
  const x = bestOf('x'),
    y = bestOf('y');
  return x && y ? [x, y] : null;
});
function applyBoth() {
  const [x, y] = both.value;
  gcode(
    `SET_INPUT_SHAPER SHAPER_TYPE_X=${x.type} SHAPER_FREQ_X=${x.freq}${dampArg(x)} SHAPER_TYPE_Y=${y.type} SHAPER_FREQ_Y=${y.freq}${dampArg(y)}`,
  );
  toast(t('Input shaper X and Y set until Klipper restarts'));
}
function askSaveBoth() {
  saveLog.value = null;
  saveAsk.value = both.value.flatMap(shaperOpts);
}
const saveAsk = ref(null); // [{ section, key, value }]
const saving = ref(false);
const saveLog = ref(null);
function askSave(r) {
  saveLog.value = null;
  saveAsk.value = shaperOpts(r);
}
async function doSave() {
  saving.value = true;
  try {
    saveLog.value = await writeOptions(saveAsk.value);
  } catch (e) {
    toast(e.message, 'error');
  }
  saving.value = false;
}

// ---- graphs saved by Shake&Tune ----
// The folder comes from result_folder in [shaketune] when it is inside the config folder (Moonraker only serves
// files there); without the option, any folder ending in ShakeTune_results (K-ShakeTune_results, older
// ShakeTune_results).
const images = ref([]); // { path, name, folder, modified }
const visibleImages = computed(() => images.value.filter((i) => !isHidden('graph:' + i.path)));
const picked = ref(new Set());
const deleteAsk = ref(null);
const outside = ref(''); // result_folder when it is outside the config folder
async function resultFolder() {
  const raw = String(S('configfile').config?.shaketune?.result_folder || '').trim();
  if (!raw) return null;
  let root = '';
  try {
    root = (await api.call('server.files.roots')).find((r) => r.name === 'config')?.path || '';
  } catch {}
  const r = root.replace(/\/+$/, ''),
    f = raw.replace(/\/+$/, '');
  if (r && (f + '/').startsWith(r + '/')) return f.slice(r.length + 1);
  // "~/printer_data/config/X" (home unknown here): match the end of the config path, longest first
  if (f.startsWith('~/')) {
    const rel = f.slice(2),
      segs = r.split('/').filter(Boolean);
    for (let k = 0; k < segs.length - 1; k++) {
      const tail = segs.slice(k).join('/');
      if (rel.startsWith(tail + '/')) return rel.slice(tail.length + 1);
    }
  }
  const m = f.match(/(?:^|\/)config\/(.+)$/); // no roots answer: the part after config/
  if (!r && m) return m[1];
  outside.value = raw;
  return '';
}
async function loadImages() {
  try {
    const dir = await resultFolder();
    const inDir =
      dir == null ? (p) => /ShakeTune_results\//i.test(p) : dir ? (p) => p.startsWith(dir + '/') : () => false;
    const r = await api.call('server.files.list', { root: 'config' });
    images.value = r
      .filter((f) => inDir(f.path) && /\.png$/i.test(f.path))
      .map((f) => {
        const parts = f.path.split('/');
        return {
          path: f.path,
          name: parts[parts.length - 1],
          folder: parts[parts.length - 2],
          modified: f.modified,
          size: f.size,
        };
      })
      .sort((a, b) => b.modified - a.modified);
    tieGraphs(images.value);
    if (images.value.length) dropGone(images.value);
  } catch {
    images.value = [];
  }
}
onMounted(async () => {
  await loadGraphResults();
  loadImages();
});
useApiEvent('notify_filelist_changed', ([p]) => {
  if (p?.item?.root === 'config' && /\.png$/i.test(p.item.path || '')) loadImages();
});
const folder = ref('input_shaper');
// the graph tabs and the test go together: picking one picks the other
watch(test, (x) => (folder.value = x.folder));
watch(folder, (f) => {
  const x = TESTS.find((x) => x.folder === f);
  if (x && x !== test.value) test.value = x;
});
const FOLDERS = computed(() => {
  const known = TESTS.map((x) => [x.folder, x.name]);
  const extra = [...new Set(visibleImages.value.map((i) => i.folder))].filter((f) => !known.some(([k]) => k === f));
  return [...known, ...extra.map((f) => [f, f])].map(([k, n]) => ({
    k,
    n,
    count: visibleImages.value.filter((i) => i.folder === k).length,
  }));
});
const list = computed(() => visibleImages.value.filter((i) => i.folder === folder.value));
const allPicked = computed(() => list.value.length > 0 && list.value.every((i) => picked.value.has(i.path)));
function togglePick(path) {
  const next = new Set(picked.value);
  next.has(path) ? next.delete(path) : next.add(path);
  picked.value = next;
}
function toggleAll() {
  picked.value = allPicked.value ? new Set() : new Set(list.value.map((i) => i.path));
}
watch(folder, () => (picked.value = new Set()));
watch(visibleImages, (items) => {
  const paths = new Set(items.map((i) => i.path));
  picked.value = new Set([...picked.value].filter((path) => paths.has(path)));
});
function deleteGraphs() {
  const items = deleteAsk.value;
  deleteAsk.value = null;
  picked.value = new Set();
  if (items.some((i) => i.path === viewer.value)) viewer.value = null;
  undoable(t('{n} graphs deleted', { n: items.length }), {
    hideKeys: items.map((i) => 'graph:' + i.path),
    commit: async () => {
      let fail = 0;
      try {
        const dirs = new Map();
        for (const i of items) {
          const dir = 'config/' + i.path.split('/').slice(0, -1).join('/');
          if (!dirs.has(dir)) dirs.set(dir, []);
          dirs.get(dir).push({ name: i.name, modified: i.modified, size: i.size });
        }
        for (const [dir, files] of dirs) {
          for (const file of await stillSame(dir, files)) {
            try {
              await api.call('server.files.delete_file', { path: dir + '/' + file.name });
            } catch {
              fail++;
            }
          }
        }
        if (fail) toast(t('{n} file(s) could not be deleted', { n: fail }), 'error');
      } finally {
        await loadImages();
      }
    },
  });
}
const sel = ref(null); // path of the main image
const cmp = ref(null); // path of the image to compare with
const comparing = ref(false);
watch(list, (l) => {
  if (!l.some((i) => i.path === sel.value)) sel.value = l[0]?.path || null;
  if (cmp.value && !l.some((i) => i.path === cmp.value)) cmp.value = null;
});
// a new graph after a run: show it
watch(
  () => images.value[0]?.path,
  (p, old) => {
    if (old && p && p !== old) {
      folder.value = images.value[0].folder;
      sel.value = p;
    }
  },
);
function pick(i) {
  if (comparing.value && sel.value && i.path !== sel.value) cmp.value = i.path;
  else sel.value = i.path;
}
const url = (p) => api.fileUrl('config', p);
const viewer = ref(null);
const shortName = (n) => n.replace(/\.png$/i, '');
</script>

<template>
  <div class="split st">
    <section class="card grow res">
      <div class="card-h">
        <h2>{{ t('Graphs') }}</h2>
        <div class="acts">
          <button
            v-if="picked.size"
            class="btn dg"
            :disabled="state.locked"
            @click="deleteAsk = list.filter((i) => picked.has(i.path))"
          >
            <Icon name="trash" :size="16" />{{ t('Delete ({n})', { n: picked.size }) }}
          </button>
          <button class="btn" :class="{ on: comparing }" :aria-pressed="comparing" @click="comparing = !comparing">
            <Icon name="diff" :size="16" />{{ t('Compare') }}
          </button>
          <button class="btn ibtn" :aria-label="t('Refresh')" @click="loadImages">
            <Icon name="refresh" :size="16" />
          </button>
        </div>
      </div>
      <div class="seg fold">
        <button v-for="f in FOLDERS" :key="f.k" :class="{ on: folder === f.k }" @click="folder = f.k">
          {{ t(f.n) }} <span class="mu">{{ f.count }}</span>
        </button>
      </div>
      <div v-if="outside" class="empty">
        {{
          t('Shake&Tune saves its graphs in {dir}, outside the config folder, where this page cannot read them.', {
            dir: outside,
          })
        }}
      </div>
      <div v-else-if="!list.length" class="empty">{{ t('No graphs yet. Run a test and it shows up here.') }}</div>
      <div v-else class="body">
        <div class="thumbs">
          <label class="row">
            <input
              type="checkbox"
              class="cb"
              :checked="allPicked"
              :indeterminate="picked.size > 0 && !allPicked"
              :disabled="state.locked"
              @change="toggleAll"
            />
            {{ t('Select all') }}
          </label>
          <div v-for="i in list" :key="i.path" class="graph-row">
            <input
              type="checkbox"
              class="cb"
              :checked="picked.has(i.path)"
              :disabled="state.locked"
              :aria-label="t('Select {name}', { name: i.name })"
              @change="togglePick(i.path)"
            />
            <button class="th" :class="{ on: i.path === sel, cmp: i.path === cmp }" @click="pick(i)">
              <b class="mono">{{ shortName(i.name) }}</b>
              <span class="mu">{{ fmtDate(i.modified) }}</span>
              <span v-if="i.path === cmp" class="tag">{{ t('Compare') }}</span>
            </button>
          </div>
        </div>
        <div class="imgs" :class="{ two: comparing && cmp }">
          <figure v-if="sel">
            <img :src="url(sel)" alt="" @click="viewer = sel" />
            <figcaption class="mono">{{ sel.split('/').pop() }}</figcaption>
          </figure>
          <figure v-if="comparing && cmp">
            <img :src="url(cmp)" alt="" @click="viewer = cmp" />
            <figcaption class="mono">{{ cmp.split('/').pop() }}</figcaption>
          </figure>
          <div v-else-if="comparing" class="hint mu">{{ t('Pick a second graph in the list to compare.') }}</div>
        </div>
      </div>
    </section>

    <div class="side-col">
      <CalibSide part="status" />
      <FoldCard page="shaketune" id="tool" phone>
        <section class="card">
          <div class="card-h">
            <h2>Shake&amp;Tune</h2>
            <CardCollapse />
          </div>
          <div v-if="!installed" class="empty">
            {{ t('Shake&Tune is not installed on this printer.') }}
            <a href="https://github.com/Frix-x/klippain-shaketune" target="_blank" rel="noopener">GitHub</a>
          </div>
          <template v-else>
            <select v-model="test" class="input" :aria-label="t('Test')">
              <option v-for="x in TESTS" :key="x.cmd" :value="x">{{ t(x.name) }}</option>
            </select>
            <p class="mu sm" style="margin: 0">{{ t(test.desc) }}</p>
            <div class="params">
              <label v-for="[k, def, hint] in test.params" :key="test.cmd + k" class="pr">
                <span class="mono">{{ k }}</span>
                <input
                  v-model="vals[k]"
                  class="input mono"
                  :placeholder="def || t('optional')"
                  spellcheck="false"
                  :aria-label="k"
                /><span class="mu sm">{{ hint }}</span>
              </label>
            </div>
            <code class="cl">{{ cmdLine }}</code>
            <button class="btn lg acc" :disabled="isPrinting || run?.running || invalid.length > 0" @click="start">
              <Icon :name="run?.running ? 'refresh' : 'play'" :class="{ spin: run?.running }" :size="18" />{{
                run?.running ? t('Running…') : t('Run test')
              }}
            </button>
            <p v-if="invalid.length" class="mu sm" style="margin: 0; color: var(--dg)">
              {{ t('Only letters, numbers, dot, minus and underscore: {list}', { list: invalid.join(', ') }) }}
            </p>
            <p class="mu sm" style="margin: 0">{{ t('The toolhead moves and shakes. Keep the bed clear.') }}</p>
          </template>
        </section>
      </FoldCard>

      <FoldCard page="shaketune" id="result" phone>
        <section v-if="shown" class="card">
          <div class="card-h">
            <h2>{{ t('Result') }}</h2>
            <span class="mono mu sm" :data-tip="fromGraph ? sel.split('/').pop() : null">{{
              fromGraph ? shortName(sel.split('/').pop()) : shown.cmd
            }}</span>
            <CardCollapse />
          </div>
          <template v-if="recs.length">
            <div v-for="(r, i) in recs" :key="i" class="rec">
              <div class="grow">
                <b class="mono"
                  >{{ r.axis.toUpperCase() }} · {{ r.type.toUpperCase() }} @ {{ r.freq }} Hz<template v-if="r.zeta">
                    · ζ {{ r.zeta }}</template
                  ></b
                >
                <span class="mu sm">{{ r.kind }}</span>
              </div>
              <button class="btn" :data-tip="t('SET_INPUT_SHAPER, until Klipper restarts')" @click="applyNow(r)">
                {{ t('Apply') }}
              </button>
              <button class="btn" :disabled="isPrinting" @click="askSave(r)">{{ t('Save to config') }}</button>
            </div>
            <div v-if="both" class="rec bothr">
              <div class="grow">
                <b>{{ t('Both axes') }}</b>
                <span class="mu sm"
                  >X {{ both[0].type.toUpperCase() }} {{ both[0].freq }} Hz · Y {{ both[1].type.toUpperCase() }}
                  {{ both[1].freq }} Hz</span
                >
              </div>
              <button class="btn" :data-tip="t('SET_INPUT_SHAPER, until Klipper restarts')" @click="applyBoth">
                {{ t('Apply both') }}
              </button>
              <button class="btn acc" :disabled="isPrinting" @click="askSaveBoth">{{ t('Save both') }}</button>
            </div>
            <p class="mu sm rhint">
              {{
                t(
                  'Apply uses the shaper now, until Klipper restarts, to try it. Save writes it into [input_shaper] in the config; it stays after a restart.',
                )
              }}
            </p>
          </template>
          <div v-if="axesMap" class="rec">
            <div class="grow">
              <b class="mono">axes_map: {{ axesMap }}</b
              ><span class="mu sm">{{ t('Set it in your accelerometer section.') }}</span>
            </div>
          </div>
          <pre v-if="!fromGraph" class="log">{{
            run.lines.join('\n') || (run.running ? t('Waiting for output…') : '')
          }}</pre>
        </section>
      </FoldCard>
      <CalibSide part="cam" />
    </div>
  </div>

  <Modal v-if="saveAsk" :title="t('Save to config')" @close="saveAsk = null">
    <template v-if="!saveLog">
      <p class="mu" style="margin: 0">
        {{ t('These lines are written into [input_shaper] in your config (a backup is saved first):') }}
      </p>
      <code v-for="c in saveAsk" :key="c.key" class="cl">{{ c.key }}: {{ c.value }}</code>
      <p class="mu sm" style="margin: 0">{{ t('Klipper uses them after a restart.') }}</p>
    </template>
    <template v-else>
      <div v-for="l in saveLog" :key="l.key" class="mono sm">
        {{ l.key }}: {{ l.value }} ·
        <span :style="{ color: l.error ? 'var(--dg)' : null }">{{
          l.error ? t('No [input_shaper] section found') : l.file + ', ' + l.where
        }}</span>
      </div>
    </template>
    <template #foot>
      <button class="btn lg" @click="saveAsk = null">{{ saveLog ? t('Close') : t('Cancel') }}</button>
      <button v-if="!saveLog" class="btn lg acc" :disabled="saving" @click="doSave">{{ t('Save') }}</button>
      <button
        v-else-if="!saveLog.some((l) => l.error)"
        class="btn lg acc"
        :disabled="isPrinting"
        @click="
          restartKlipper();
          saveAsk = null;
        "
      >
        {{ t('Restart Klipper') }}
      </button>
    </template>
  </Modal>
  <Modal v-if="deleteAsk" :title="t('Delete graphs')" @close="deleteAsk = null">
    <p>{{ t('Delete {n} selected graphs? Only the PNG files will be deleted.', { n: deleteAsk.length }) }}</p>
    <template #foot>
      <button class="btn lg" @click="deleteAsk = null">{{ t('Cancel') }}</button>
      <button class="btn lg dg" :disabled="state.locked" @click="deleteGraphs">{{ t('Delete') }}</button>
    </template>
  </Modal>
  <ImageViewer v-if="viewer" :list="list.map((i) => i.path)" :start="viewer" @close="viewer = null" />
</template>

<style scoped>
.rhint {
  margin: 0;
  padding: 8px 0 0;
}
.st {
  min-height: calc(var(--main-h, 100vh) - 105px);
}
.res {
  min-width: 0;
}
.fold {
  flex-wrap: wrap;
  align-self: flex-start;
}
.fold .mu {
  font-weight: 400;
  margin-left: 4px;
}
.body {
  display: flex;
  gap: 14px;
  min-height: 0;
  flex: 1;
}
.thumbs {
  width: 230px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: auto;
  max-height: calc(80vh / var(--zoom, 1));
}
.graph-row {
  display: flex;
  align-items: center;
  gap: 6px;
}
.graph-row .th {
  flex: 1;
  min-width: 0;
}
.th {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: var(--s2);
  color: var(--tx);
  font-size: 12px;
}
.th b {
  font-size: 11.5px;
  word-break: break-all;
}
.th.on {
  border-color: var(--ac);
}
.th.cmp {
  border-color: var(--mu2);
  border-style: dashed;
}
.tag {
  font-size: 10.5px;
  color: var(--mu2);
}
.imgs {
  flex: 1;
  min-width: 0;
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
  align-content: start;
}
.imgs.two {
  grid-template-columns: 1fr 1fr;
}
figure {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
figure img {
  width: 100%;
  height: auto;
  background: #fff;
  border-radius: 8px;
  cursor: zoom-in;
}
figcaption {
  font-size: 11px;
  color: var(--mu);
}
.hint {
  padding: 24px;
  font-size: 13px;
}
.params {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pr {
  display: grid;
  grid-template-columns: 140px 1fr 70px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.cl {
  font-family: var(--fm);
  font-size: 11.5px;
  background: var(--s2);
  padding: 8px 10px;
  border-radius: 8px;
  word-break: break-all;
}
.rec {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--bd);
}
.rec .grow {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.log {
  margin: 0;
  font-family: var(--fm);
  font-size: 11px;
  color: var(--mu);
  white-space: pre-wrap;
  max-height: 200px;
  overflow: auto;
}
.mu {
  color: var(--mu);
}
.sm {
  font-size: 12px;
}
@media (max-width: 900px) {
  .body {
    flex-direction: column;
  }
  .thumbs {
    width: auto;
    max-height: 200px;
  }
  .imgs.two {
    grid-template-columns: 1fr;
  }
}
</style>
