// Where the config files were left, shared by the Machine page's file browser (FileBrowser.vue) and the Config
// files page's tree (ConfigEditor.vue): the folder last opened, and which folders of the tree are open, per root.
// A folder opened on one page is open on the other, and a file opened from either shows in its folder. Kept while
// the app is open (state.cache, per printer).
import { state } from './store';

const nav = () => (state.cache.configNav ||= { root: 'config', dir: '', open: {} });

export const navRoot = () => nav().root;
export const navDir = () => nav().dir;
// the folders open in the tree of a root ('' is the root itself, always open)
export function openDirsOf(root) {
  return new Set(['', ...(nav().open[root] || [])]);
}
export function setOpenDirs(root, dirs) {
  nav().open[root] = [...dirs].filter(Boolean);
}
// the folders on the way to a folder, itself included: a/b/c -> a, a/b, a/b/c
export function parentsOf(dir) {
  const parts = dir ? dir.split('/') : [];
  return parts.map((_, i) => parts.slice(0, i + 1).join('/'));
}
// a folder was opened (or a file in it): it is the folder both pages show, and it and its parents are open
export function showDir(root, dir) {
  const n = nav();
  n.root = root;
  n.dir = dir || '';
  const open = openDirsOf(root);
  for (const d of parentsOf(n.dir)) open.add(d);
  setOpenDirs(root, open);
}
// a folder was closed in the tree: the pages show its parent when they showed it or a folder in it
export function closeDir(root, dir) {
  const n = nav();
  setOpenDirs(
    root,
    [...openDirsOf(root)].filter((d) => d !== dir && !d.startsWith(dir + '/')),
  );
  if (n.root === root && (n.dir === dir || n.dir.startsWith(dir + '/'))) n.dir = dir.split('/').slice(0, -1).join('/');
}
export const dirOf = (path) => path.split('/').slice(0, -1).join('/');
