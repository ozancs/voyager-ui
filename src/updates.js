// Whether an update manager entry has something to install: packages for the system entry, commits behind or a
// newer version for the rest. Shared by the Update Manager card and the dashboard's Updates tile.
export function needsUpdate(v) {
  if (!v) return false;
  if (v.package_count) return v.package_count > 0;
  if (v.commits_behind?.length) return true;
  if (v.version && v.remote_version && v.remote_version !== '?' && v.version !== v.remote_version) return true;
  return false;
}
