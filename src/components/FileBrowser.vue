<script setup>
// File browser for any Moonraker root (config, logs, gcodes...) used on the Machine page: list,
// sort, upload by drag and drop, new file or folder, rename, delete, download (folders as zip), move by
// dragging onto a folder. Text files open in the config editor, images in ImageViewer.
import { ref, computed, onMounted, nextTick, watch } from 'vue';
import Icon from './Icon.vue';
import CardCollapse from './CardCollapse.vue';
import Modal from './Modal.vue';
import ImageViewer from './ImageViewer.vue';
import { state, fmtBytes, fmtDate, toast, useApiEvent } from '../store';
import { api } from '../api/moonraker';
import { go, route } from '../router';
import { downloadMany } from '../features';
import { t } from '../i18n';
import { undoable, isHidden, stillSame } from '../undo';
import { nameTaken } from '../fileNames';
import { droppedFiles, pickedFolderFiles, moveItems, DRAG_TYPE, isRowDrag } from '../fileMove';
import FolderPicker from './FolderPicker.vue';
import { navRoot, navDir, showDir } from '../configNav';
const roots = ref(['config']);
// the folder last opened here or on the Config files page (configNav.js), and the one shown there next
const root = ref(navRoot());
const path = ref(navDir());
watch([root, path], () => showDir(root.value, path.value));
const dirs = ref([]),
  files = ref([]),
  disk = ref(null);
const sort = ref({ k: 'filename', d: 1 });
const up = ref(null);
const fileInput = ref(null);
const context = ref(null);
const contextEl = ref(null);
async function showContext(event, item) {
  // the menu is placed in the zoomed page (Interface size): window pixels are divided by the zoom, as in Files.vue
  const z = window.__uiZoom || 1;
  context.value = {
    item,
    x: Math.max(8, Math.min(event.clientX, innerWidth - 232 * z)) / z,
    y: Math.max(8, Math.min(event.clientY, innerHeight - 290 * z)) / z,
  };
  await nextTick();
  contextEl.value?.querySelector('button')?.focus();
}
function contextAction(action) {
  const it = context.value.item;
  context.value = null;
  if (action === 'open') open(it);
  else if (action === 'move')
    moveOf.value = picked.value.has(key(it)) ? pickedRows.value.map((x) => x.name) : [it.name];
  else if (action === 'pin') togglePin(it);
  else if (action === 'download') {
    picked.value = new Set([key(it)]);
    dlPicked();
  } else modal.value = { kind: action, item: it, value: it.name };
}
watch([root, path], () => {
  context.value = null;
});
const modal = ref(null); // { kind: 'newfile'|'newdir'|'rename'|'delete', item, value }
// images open in a viewer (Shake&Tune and similar tools save their graphs as png next to the config)
const IMG = /\.(png|jpe?g|gif|webp|svg|bmp)$/i;
const img = ref(null); // { list, start }
const EDITABLE = /\.(cfg|conf|txt|py|json|md|sh|log|ini|yaml|yml|gcode_macro)$/i;
const full = computed(() => root.value + (path.value ? '/' + path.value : ''));
async function load() {
  try {
    const r = await api.call('server.files.get_directory', { path: full.value, extended: false });
    const ok = (n) => !n.startsWith('.') && !n.includes('::TMPNAME');
    dirs.value = r.dirs.filter((d) => ok(d.dirname));
    files.value = r.files.filter((f) => ok(f.filename));
    disk.value = r.disk_usage;
  } catch (e) {
    // the folder left last time is gone (deleted or renamed elsewhere): back to the top of its root. Any other
    // error (Moonraker briefly away) keeps the folder for the next try.
    if (path.value && (e?.code === 404 || /does not exist|not found/i.test(e?.message || ''))) {
      path.value = '';
      return load();
    }
    toast(e.message, 'error');
  }
}
onMounted(async () => {
  try {
    roots.value = (await api.call('server.files.roots')).map((r) => r.name);
  } catch {}
  load();
});
let rt;
useApiEvent('notify_filelist_changed', () => {
  clearTimeout(rt);
  rt = setTimeout(load, 300);
});
const rows = computed(() => {
  const { k, d } = sort.value;
  const cmp = (a, b) => (k === 'filename' ? String(a.name).localeCompare(b.name) : (a[k] ?? 0) - (b[k] ?? 0)) * d;
  const gone = (n) => isHidden('f:' + full.value + '/' + n);
  const ds = dirs.value
    .filter((x) => !gone(x.dirname))
    .map((x) => ({ ...x, name: x.dirname, dir: true }))
    .sort(cmp);
  const fs = files.value
    .filter((x) => !gone(x.filename))
    .map((x) => ({ ...x, name: x.filename }))
    .sort(cmp);
  // pinned folders and files go first, each group keeping the chosen sort
  const all = [...ds, ...fs];
  return [...all.filter(pinned), ...all.filter((it) => !pinned(it))];
});
// Files and folders pinned to the top of their folder (row button or right-click > Pin to top), kept by their full
// path with the root (config/printer.cfg) so the same name in another folder or root is not pinned too.
const pinPath = (it, base = full.value) => base + '/' + it.name + (it.dir ? '/' : '');
const pinned = (it) => (state.settings.pinnedMachine || []).includes(pinPath(it));
function togglePin(it) {
  const l = [...(state.settings.pinnedMachine || [])];
  const i = l.indexOf(pinPath(it));
  i >= 0 ? l.splice(i, 1) : l.push(pinPath(it));
  state.settings.pinnedMachine = l;
}
// a renamed item keeps its pin, and so do the pinned items inside a renamed folder
function repin(from, to) {
  // a folder's path ends in '/', so it matches only what is inside it; a file's must match whole
  const hit = (x) => (from.endsWith('/') ? x.startsWith(from) : x === from);
  const l = state.settings.pinnedMachine || [];
  if (l.some(hit)) state.settings.pinnedMachine = l.map((x) => (hit(x) ? to + x.slice(from.length) : x));
}
function sortBy(k) {
  sort.value = { k, d: sort.value.k === k ? -sort.value.d : k === 'filename' ? 1 : -1 };
}
function changeRoot(r) {
  root.value = r;
  path.value = '';
  picked.value = new Set();
  load();
}
function open(it) {
  if (it.dir) {
    path.value = path.value ? path.value + '/' + it.name : it.name;
    picked.value = new Set();
    load();
    return;
  }
  const rel = (path.value ? path.value + '/' : '') + it.name;
  if (IMG.test(it.name)) {
    const dir = path.value ? path.value + '/' : '';
    img.value = { list: rows.value.filter((x) => !x.dir && IMG.test(x.name)).map((x) => dir + x.name), start: rel };
    return;
  }
  // on the Machine page the editor opens next to the files, elsewhere on the Config files page
  if (EDITABLE.test(it.name)) go(route.name === 'machine' ? 'machine' : 'config', root.value + '/' + rel);
  else window.open(api.fileUrl(root.value, rel), '_blank', 'noopener');
}
// the file open in the editor next to this list (Machine page, #/machine/<root>/<file>): marked in the list
function isOpen(it) {
  if (it.dir || route.name !== 'machine' || !route.arg) return false;
  return route.arg === root.value + '/' + (path.value ? path.value + '/' : '') + it.name;
}
// the path above the list, each part clickable: the root and every folder on the way go back there
const crumbs = computed(() => {
  const parts = path.value ? path.value.split('/') : [];
  return [{ name: root.value, to: '' }, ...parts.map((n, i) => ({ name: n, to: parts.slice(0, i + 1).join('/') }))];
});
const pathLbl = computed(() => t('Current path: /{p}', { p: '\u0000' }).split('\u0000')[0]);
function goDir(to) {
  if (to === path.value) return;
  path.value = to;
  picked.value = new Set();
  load();
}
function upDir() {
  path.value = path.value.split('/').slice(0, -1).join('/');
  picked.value = new Set();
  load();
}
async function upload(e, sub = '') {
  const fs = [...e.target.files].map((file) => ({ file, dir: '' }));
  e.target.value = '';
  return uploadList(fs, sub);
}
function uploadFolder(e) {
  const list = pickedFolderFiles(e.target.files);
  e.target.value = '';
  return uploadList(list);
}
// files with the folder each goes into (inside the one shown, or the folder row they were dropped on)
async function uploadList(list, sub = '') {
  const fs = list.map((x) => x.file);
  let ok = 0;
  for (const { file: f, dir } of list) {
    const dest = [path.value, sub, dir].filter(Boolean).join('/');
    up.value = 0;
    try {
      await api.upload(f, { root: root.value, path: dest, onProgress: (p) => (up.value = p) });
      ok++;
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  up.value = null;
  if (ok) {
    toast(ok === 1 ? t('Uploaded {name}', { name: fs[0].name }) : t('Uploaded {n} files', { n: ok }));
    load();
  }
}
// drag files from the computer onto the card (or onto a folder row to put them inside it)
const over = ref(false),
  overDir = ref(null);
let depth = 0;
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
function dEnter(e) {
  if (!hasFiles(e)) return;
  depth++;
  over.value = true;
}
function dLeave(e) {
  if (!hasFiles(e)) return;
  if (--depth <= 0) {
    depth = 0;
    over.value = false;
    overDir.value = null;
  }
}
async function dDrop(e, dir = '') {
  depth = 0;
  over.value = false;
  overDir.value = null;
  if (isRowDrag(e)) return dir || dir === '..' ? moveDropped(e, dir) : undefined;
  if (e.dataTransfer?.files?.length) uploadList(await droppedFiles(e.dataTransfer), dir); // folders too
}
// ---- moving rows: dragged onto a folder row or "..", or "Move to…" ----
const folderInput = ref(null);
const moveOf = ref(null);
function dragStart(e, it) {
  const names = picked.value.has(key(it)) && picked.value.size > 1 ? pickedRows.value.map((x) => x.name) : [it.name];
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(names));
  e.dataTransfer.effectAllowed = 'move';
}
function rowOver(e, it) {
  if (!it.dir) return;
  if (isRowDrag(e)) e.preventDefault();
  overDir.value = it.name;
}
async function moveDropped(e, dir) {
  let names = [];
  try {
    names = JSON.parse(e.dataTransfer.getData(DRAG_TYPE) || '[]');
  } catch {}
  const to = dir === '..' ? full.value.split('/').slice(0, -1).join('/') || root.value : full.value + '/' + dir;
  if (
    await moveItems(
      full.value,
      names.filter((n) => n !== dir),
      to,
    )
  ) {
    picked.value = new Set();
    load();
  }
}
async function moveTo(dest) {
  const names = moveOf.value || [];
  moveOf.value = null;
  if (await moveItems(full.value, names, dest)) {
    picked.value = new Set();
    load();
  }
}
let modalBusy = false;
async function confirmModal() {
  const m = modal.value;
  if (!m || modalBusy) return;
  const base = full.value;
  const name = (m.value || '').trim();
  modalBusy = true;
  try {
    if (m.kind !== 'delete') {
      if (!name || (m.kind === 'rename' && name === m.item.name)) return (modal.value = null);
      // Moonraker replaces a file of that name without asking: a new empty file would wipe it. The dialog stays.
      if (await nameTaken(base, name)) return toast(t('{name} already exists in this folder.', { name }), 'error');
    }
    modal.value = null;
    if (m.kind === 'newdir') await api.call('server.files.post_directory', { path: `${base}/${name}` });
    else if (m.kind === 'newfile')
      await api.upload(new Blob([''], { type: 'text/plain' }), { root: root.value, path: path.value, name });
    else if (m.kind === 'rename') {
      await api.call('server.files.move', { source: `${base}/${m.item.name}`, dest: `${base}/${name}` });
      repin(pinPath(m.item, base), pinPath({ ...m.item, name }, base));
    } else if (m.kind === 'delete') deleteLater([m.item], base);
  } catch (e) {
    toast(e.message, 'error');
  } finally {
    modalBusy = false;
  }
}
// multi select for download / delete
const picked = ref(new Set());
const key = (it) => (it.dir ? 'd:' : 'f:') + it.name;
function togglePick(it) {
  const s = new Set(picked.value);
  s.has(key(it)) ? s.delete(key(it)) : s.add(key(it));
  picked.value = s;
}
const pickedRows = computed(() => rows.value.filter((it) => picked.value.has(key(it))));
const allPicked = computed(() => rows.value.length > 0 && rows.value.every((it) => picked.value.has(key(it))));
function toggleAll() {
  picked.value = allPicked.value ? new Set() : new Set(rows.value.map(key));
}
function dlPicked() {
  const its = pickedRows.value;
  if (its.length === 1 && !its[0].dir) {
    const a = document.createElement('a');
    a.href = api.fileUrl(root.value, (path.value ? path.value + '/' : '') + its[0].name);
    a.download = its[0].name;
    a.click();
    return;
  }
  downloadMany(
    root.value,
    its.map((it) => ({ path: (path.value ? path.value + '/' : '') + it.name, dir: it.dir })),
    root.value,
  );
}
function deletePicked() {
  modal.value = null;
  deleteLater(pickedRows.value, full.value);
  picked.value = new Set();
}
// hidden at once, deleted after the undo time (undo.js)
async function directorySnapshot(path) {
  const { files = [], dirs = [] } = await api.call('server.files.get_directory', { path, extended: false });
  const entries = files.map((f) => [f.filename, f.modified, f.size]);
  for (const d of dirs) entries.push([d.dirname, d.modified, await directorySnapshot(path + '/' + d.dirname)]);
  return JSON.stringify(entries.sort((a, b) => a[0].localeCompare(b[0])));
}
function deleteLater(its, base) {
  if (!its.length) return;
  const snapshots = new Map(
    its.filter((it) => it.dir).map((it) => [it.name, directorySnapshot(base + '/' + it.name).catch(() => null)]),
  );
  undoable(its.length === 1 ? t('{f} deleted', { f: its[0].name }) : t('{n} files deleted', { n: its.length }), {
    hideKeys: its.map((it) => 'f:' + base + '/' + it.name),
    commit: async () => {
      let fail = 0;
      for (const it of await stillSame(base, its)) {
        try {
          if (it.dir) {
            const path = base + '/' + it.name;
            const before = await snapshots.get(it.name);
            if (!before || before !== (await directorySnapshot(path))) {
              fail++;
              continue;
            }
            await api.call('server.files.delete_directory', { path, force: true });
          } else await api.call('server.files.delete_file', { path: `${base}/${it.name}` });
        } catch {
          fail++;
        }
      }
      if (fail) toast(t('{n} file(s) could not be deleted', { n: fail }), 'error');
      load();
    },
  });
}
// the files that run the printer, marked so they are quick to find among the rest
const MAIN = { 'printer.cfg': 'Printer config', 'moonraker.conf': 'Moonraker config' };
const main = (it) => !it.dir && root.value === 'config' && !path.value && MAIN[it.name];
const TITLES = { newdir: 'New folder', newfile: 'New file', rename: 'Rename', delete: 'Delete', bulkdelete: 'Delete' };
</script>
<template>
  <section
    class="card drop"
    :class="{ over }"
    @dragenter="dEnter"
    @dragleave="dLeave"
    @dragover.prevent
    @drop.prevent="dDrop($event)"
  >
    <div v-if="over" class="dz">
      <div class="big">
        <span class="ring"><Icon name="upload" :size="34" :stroke="2.2" /></span>
        <b>{{
          overDir ? t('Drop to upload into {dir}', { dir: overDir }) : t('Drop to upload to /{p}', { p: full })
        }}</b>
      </div>
    </div>
    <div class="card-h">
      <h2 class="row"><Icon name="folder" :size="18" />{{ t('Config Files') }}</h2>
      <CardCollapse />
    </div>
    <div class="row" style="flex-wrap: wrap">
      <select
        class="input"
        style="flex: 1; min-width: 160px"
        :value="root"
        :aria-label="t('Root')"
        @change="changeRoot($event.target.value)"
      >
        <option v-for="r in roots" :key="r" :value="r">{{ r }}</option>
      </select>
      <button
        class="btn ibtn"
        style="width: 40px; height: 40px"
        :aria-label="t('Upload file')"
        @click="fileInput.click()"
      >
        <Icon name="upload" :size="18" />
      </button>
      <button
        class="btn ibtn"
        style="width: 40px; height: 40px"
        :aria-label="t('New file')"
        @click="modal = { kind: 'newfile', value: '' }"
      >
        <Icon name="file" :size="18" />
      </button>
      <button
        class="btn ibtn"
        style="width: 40px; height: 40px"
        :aria-label="t('New folder')"
        @click="modal = { kind: 'newdir', value: '' }"
      >
        <Icon name="folder" :size="18" />
      </button>
      <button class="btn ibtn" style="width: 40px; height: 40px" :aria-label="t('Refresh')" @click="load">
        <Icon name="refresh" :size="18" />
      </button>
      <button
        class="btn ibtn"
        style="width: 40px; height: 40px"
        :aria-label="t('Upload a folder')"
        :data-tip="t('Upload a folder')"
        @click="folderInput.click()"
      >
        <Icon name="folder" :size="18" /><Icon name="up" :size="11" :stroke="3" class="fu" />
      </button>
      <input ref="fileInput" type="file" multiple hidden @change="upload" />
      <input ref="folderInput" type="file" webkitdirectory multiple hidden @change="uploadFolder" />
    </div>
    <div v-if="picked.size" class="bulk row">
      <b>{{ t('{n} selected', { n: picked.size }) }}</b>
      <span class="grow"></span>
      <button class="btn" @click="dlPicked"><Icon name="download" :size="16" />{{ t('Download') }}</button>
      <button class="btn" @click="moveOf = pickedRows.map((x) => x.name)">
        <Icon name="folder" :size="16" />{{ t('Move to…') }}
      </button>
      <button class="btn dg" @click="modal = { kind: 'bulkdelete' }">
        <Icon name="trash" :size="16" />{{ t('Delete') }}
      </button>
      <button class="btn clear" @click="picked = new Set()">{{ t('Cancel') }}</button>
    </div>
    <div class="row mono" style="justify-content: space-between; font-size: 12px">
      <b class="crumbs"
        >{{ pathLbl
        }}<template v-for="(c, i) in crumbs" :key="c.to"
          ><span v-if="i" class="sep">/</span
          ><button v-if="i < crumbs.length - 1" class="crumb" @click="goDir(c.to)">{{ c.name }}</button
          ><span v-else>{{ c.name }}</span></template
        ></b
      ><span class="mu" v-if="disk">{{
        up != null
          ? t('Uploading {n}%', { n: Math.round(up * 100) })
          : t('Free disk: {free}', { free: fmtBytes(disk.free) })
      }}</span>
    </div>
    <div style="overflow: auto; flex: 1; min-height: 0">
      <table class="tbl">
        <thead>
          <tr>
            <th style="width: 34px">
              <input
                type="checkbox"
                class="cb"
                :checked="allPicked"
                :indeterminate="picked.size > 0 && !allPicked"
                :aria-label="t('Select all')"
                @change="toggleAll"
              />
            </th>
            <th style="width: 36px"></th>
            <th class="s" @click="sortBy('filename')">{{ t('Name') }}</th>
            <th class="s" @click="sortBy('size')" style="text-align: right">{{ t('Filesize') }}</th>
            <th class="s" @click="sortBy('modified')" style="text-align: right">{{ t('Last modified') }}</th>
            <th style="width: 110px"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-if="path"
            class="click"
            :class="{ tgt: overDir === '..' }"
            @click="upDir"
            @dragover="isRowDrag($event) && ($event.preventDefault(), (overDir = '..'))"
            @dragleave="overDir === '..' && (overDir = null)"
            @drop.prevent.stop="dDrop($event, '..')"
          >
            <td></td>
            <td><Icon name="folder" :size="18" style="color: var(--mu)" /></td>
            <td colspan="4" class="mono">..</td>
          </tr>
          <tr
            v-for="it in rows"
            :key="(it.dir ? 'd' : 'f') + it.name"
            class="click fr"
            :class="{ tgt: it.dir && overDir === it.name, sel: picked.has(key(it)), cur: isOpen(it) }"
            @click="open(it)"
            @contextmenu.prevent.stop="showContext($event, it)"
            @keydown.shift.f10.prevent="
              showContext(
                {
                  clientX: $event.currentTarget.getBoundingClientRect().left,
                  clientY: $event.currentTarget.getBoundingClientRect().top,
                },
                it,
              )
            "
            tabindex="0"
            draggable="true"
            @dragstart="dragStart($event, it)"
            @dragover="rowOver($event, it)"
            @dragleave="it.dir && overDir === it.name && (overDir = null)"
            @drop.prevent.stop="dDrop($event, it.dir ? it.name : '')"
          >
            <td @click.stop>
              <input
                type="checkbox"
                class="cb"
                :checked="picked.has(key(it))"
                :aria-label="t('Select {name}', { name: it.name })"
                @change="togglePick(it)"
              />
            </td>
            <td>
              <Icon
                :name="it.dir ? 'folder' : 'file'"
                :size="18"
                :style="{ color: it.dir || main(it) ? 'var(--ac)' : 'var(--mu)' }"
              />
            </td>
            <td class="nm" :class="{ main: main(it) }">
              <Icon v-if="pinned(it)" name="bookmark" :size="13" class="pinm" />{{ it.name
              }}<span v-if="main(it)" class="tag">{{ t(main(it)) }}</span>
            </td>
            <td class="mono mu r">{{ it.dir ? '--' : fmtBytes(it.size) }}</td>
            <td class="mono mu r">{{ fmtDate(it.modified) }}</td>
            <td>
              <div class="acts">
                <button
                  class="btn clear ibtn sm"
                  :class="{ on: pinned(it) }"
                  :aria-label="pinned(it) ? t('Unpin') : t('Pin to top')"
                  :data-tip="pinned(it) ? t('Unpin') : t('Pin to top')"
                  :aria-pressed="pinned(it)"
                  @click.stop="togglePin(it)"
                >
                  <Icon name="bookmark" :size="16" />
                </button>
                <a
                  v-if="!it.dir"
                  class="btn clear ibtn sm"
                  :href="api.fileUrl(root, (path ? path + '/' : '') + it.name)"
                  download
                  :aria-label="t('Download')"
                  @click.stop
                  ><Icon name="download" :size="16"
                /></a>
                <button
                  class="btn clear ibtn sm"
                  :aria-label="t('Rename')"
                  @click.stop="modal = { kind: 'rename', item: it, value: it.name }"
                >
                  <Icon name="pencil" :size="16" />
                </button>
                <button
                  class="btn clear ibtn sm"
                  :aria-label="t('Delete')"
                  @click.stop="modal = { kind: 'delete', item: it }"
                >
                  <Icon name="trash" :size="16" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  <Teleport to="body">
    <div
      v-if="context"
      ref="contextEl"
      class="file-context card"
      role="menu"
      v-away="() => (context = null)"
      :style="{ left: context.x + 'px', top: context.y + 'px' }"
    >
      <span class="mu">{{ context.item.name }}</span>
      <button class="btn clear" role="menuitem" @click="contextAction('open')">
        <Icon name="file" :size="16" />{{
          context.item.dir ? t('Open folder') : EDITABLE.test(context.item.name) ? t('Edit') : t('Open')
        }}
      </button>
      <button class="btn clear" role="menuitem" @click="contextAction('pin')">
        <Icon name="bookmark" :size="16" />{{ pinned(context.item) ? t('Unpin') : t('Pin to top') }}
      </button>
      <button class="btn clear" role="menuitem" @click="contextAction('download')">
        <Icon name="download" :size="16" />{{ t('Download') }}
      </button>
      <button class="btn clear" role="menuitem" @click="contextAction('rename')">
        <Icon name="pencil" :size="16" />{{ t('Rename') }}
      </button>
      <button class="btn clear" role="menuitem" @click="contextAction('move')">
        <Icon name="folder" :size="16" />{{ t('Move to…') }}
      </button>
      <button class="btn clear" role="menuitem" @click="contextAction('delete')">
        <Icon name="trash" :size="16" />{{ t('Delete') }}
      </button>
    </div>
  </Teleport>
  <Modal v-if="modal" :title="t(TITLES[modal.kind])" @close="modal = null">
    <template v-if="modal.kind === 'bulkdelete'">
      <p style="margin: 0">
        {{ t('Delete {n} items? Folders are deleted with everything inside.', { n: pickedRows.length }) }}
      </p>
      <div class="mono mu" style="font-size: 12px; max-height: 160px; overflow: auto">
        {{ pickedRows.map((it) => it.name + (it.dir ? '/' : '')).join(', ') }}
      </div>
    </template>
    <!-- prettier-ignore -->
    <p v-else-if="modal.kind === 'delete'" style="margin: 0">{{ t('Delete') }} <b class="mono">{{ modal.item.name }}</b>{{ modal.item.dir ? t(' and everything inside it') : '' }}?</p>
    <input
      v-else
      v-model="modal.value"
      class="input mono"
      autofocus
      :aria-label="t(TITLES[modal.kind])"
      @keydown.enter="confirmModal"
    />
    <template #foot
      ><button class="btn lg" @click="modal = null">{{ t('Cancel') }}</button
      ><button
        class="btn lg"
        :class="modal.kind.endsWith('delete') ? 'dgf' : 'acc'"
        :disabled="!modal.kind.endsWith('delete') && !modal.value"
        @click="modal.kind === 'bulkdelete' ? deletePicked() : confirmModal()"
      >
        {{ modal.kind.endsWith('delete') ? t('Delete') : t('OK') }}
      </button></template
    >
  </Modal>
  <ImageViewer v-if="img" :root="root" :list="img.list" :start="img.start" @close="img = null" />
  <FolderPicker v-if="moveOf" :root="root" :start="full" :count="moveOf.length" @pick="moveTo" @close="moveOf = null" />
</template>
<style scoped>
.drop {
  position: relative;
}
.bulk {
  padding: 8px 8px 8px 14px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--ac) 12%, var(--s2));
  flex-wrap: wrap;
}
tr.cur td {
  background: color-mix(in srgb, var(--ac) 12%, transparent);
}
tr.cur td:first-child {
  box-shadow: inset 3px 0 0 var(--ac);
}
tr.sel td {
  background: color-mix(in srgb, var(--ac) 8%, transparent);
}
.dz {
  position: absolute;
  inset: 0;
  z-index: 5;
  border-radius: inherit;
  border: 2px dashed var(--ac);
  background: color-mix(in srgb, var(--bg) 70%, transparent);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
/* the drop target in the middle: what will happen when the files are let go */
.dz .big {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 28px 36px;
  border-radius: 20px;
  background: var(--s1);
  border: 1px solid color-mix(in srgb, var(--ac) 45%, var(--bd));
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
  font-size: 15px;
}
.dz .ring {
  width: 76px;
  height: 76px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--ac);
  color: var(--oa);
}
.pinm {
  color: var(--ac);
  margin-right: 6px;
  vertical-align: -1px;
}
.acts .on {
  color: var(--ac);
}
/* rows: a little tighter than the general table */
tr.fr td {
  padding-top: 7px;
  padding-bottom: 7px;
}
.nm.main {
  color: var(--tx);
}
.tag {
  margin-left: 8px;
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--ac);
  background: color-mix(in srgb, var(--ac) 12%, transparent);
  vertical-align: 1px;
  white-space: nowrap;
}
.dz .pill {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border-radius: 14px;
  background: var(--ac);
  color: var(--oa);
  font-size: 14px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
}
tr.tgt td {
  background: color-mix(in srgb, var(--ac) 18%, transparent) !important;
}
.nm {
  font-weight: 600;
  word-break: break-all;
}
.mu {
  color: var(--mu);
}
.r {
  text-align: right;
  white-space: nowrap;
  font-size: 12px;
}
th.s {
  cursor: pointer;
}
.acts {
  display: flex;
  gap: 2px;
  justify-content: flex-end;
  opacity: 0;
}
/* shown on hover, but also when a row button has keyboard focus and always on touch screens (no hover there) */
.fr:hover .acts,
.fr:focus-within .acts {
  opacity: 1;
}
@media (hover: none) {
  .acts {
    opacity: 1;
  }
}
.crumbs {
  min-width: 0;
  overflow-wrap: anywhere;
}
.crumb {
  background: none;
  border: 0;
  padding: 0 1px;
  font: inherit;
  color: inherit;
  cursor: pointer;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}
.crumb:hover {
  text-decoration-style: solid;
}
.sep {
  color: var(--mu);
  padding: 0 1px;
}
</style>

<style scoped>
.file-context {
  position: fixed;
  z-index: 10000;
  width: 224px;
  max-width: calc(100vw - 16px);
  padding: 8px;
  gap: 4px;
  box-shadow: 0 8px 30px #0006;
}
.file-context > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 4px 8px;
  font-size: 12px;
}
.file-context button {
  justify-content: flex-start;
}
.fu {
  position: absolute;
  margin: 3px 0 0 1px;
}
</style>
