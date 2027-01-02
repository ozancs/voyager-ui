// Minimal Moonraker JSON-RPC websocket client + HTTP helpers.

export class Moonraker {
  constructor() {
    this.ws = null;
    this.id = 1;
    this.pending = new Map();
    this.handlers = {};
    this.host = '';
    this.retry = null;
    this.lastMsg = 0; // when the socket last brought anything
    this.watch = null;
    this.trustTimer = null; // runs while the login screen waits, see waitForTrust
    // Moonraker login (only used when Moonraker asks for it, trusted clients never see a login)
    this.auth = { token: '', refresh: '', user: '' };
    this.loadAuth();
  }

  // the login is kept per printer: a token of one printer is never sent to another
  get authKey() {
    return 'voyager-ui-auth' + (this.host ? '@' + this.host : '');
  }
  loadAuth() {
    this.auth = { token: '', refresh: '', user: '' };
    try {
      Object.assign(this.auth, JSON.parse(localStorage.getItem(this.authKey) || '{}'));
    } catch {}
  }
  saveAuth() {
    try {
      localStorage.setItem(this.authKey, JSON.stringify(this.auth));
    } catch {}
  }
  headers(extra = {}) {
    return this.auth.token ? { ...extra, Authorization: 'Bearer ' + this.auth.token } : extra;
  }
  // Moonraker endpoints get the token in the query when a header is impossible (<img>, downloads)
  isMoonrakerPath(p) {
    return /^\/(server|printer|machine|access|api)\//.test(p);
  }

  // host '' = same origin (served by our nginx). Otherwise another printer ('192.168.1.20:7125') or dev mode.
  get httpBase() {
    return this.host ? `${location.protocol}//${this.host}` : '';
  }
  // base for things nginx serves next to Moonraker (webcams). When the address points at Moonraker's own port
  // (71xx), those live on the same machine's port 80.
  get webBase() {
    if (!this.host) return '';
    const [h, port] = this.host.split(':');
    return `${location.protocol}//${port && /^71\d\d$/.test(port) ? h : this.host}`;
  }

  // /server/files/<root>/<path> with every path segment encoded (names with #, %, ? or spaces). `query` goes
  // before the login token, so a cache buster never ends up inside the token.
  fileUrl(root, path, query = '') {
    const enc = String(path || '')
      .split('/')
      .filter(Boolean)
      .map(encodeURIComponent)
      .join('/');
    return this.url(`/server/files/${root}/${enc}${query ? '?' + query : ''}`);
  }

  url(path) {
    if (!path) return '';
    if (/^https?:\/\//.test(path)) return path;
    const p = path.startsWith('/') ? path : '/' + path;
    const tok =
      this.auth.token && this.isMoonrakerPath(p)
        ? (p.includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(this.auth.token)
        : '';
    return (this.isMoonrakerPath(p) ? this.httpBase : this.webBase) + p + tok;
  }

  // fetch with the login token, refreshing it once when it expired
  async fetch(path, opts = {}, retry = true) {
    const r = await fetch(this.httpBase + (path.startsWith('/') ? path : '/' + path), {
      cache: 'no-store',
      ...opts,
      headers: this.headers(opts.headers),
    });
    if (r.status === 401 && retry && this.auth.refresh && (await this.refreshToken()))
      return this.fetch(path, opts, false);
    return r;
  }
  async refreshToken() {
    try {
      const r = await fetch(this.httpBase + '/access/refresh_jwt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: this.auth.refresh }),
      });
      if (!r.ok) return false;
      const j = (await r.json()).result;
      this.auth.token = j.token;
      this.saveAuth();
      return true;
    } catch {
      return false;
    }
  }
  async login(username, password, source = 'moonraker') {
    const r = await fetch(this.httpBase + '/access/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, source }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || 'HTTP ' + r.status);
    this.auth = { token: j.result.token, refresh: j.result.refresh_token, user: j.result.username };
    this.saveAuth();
    this.connect(this.host);
  }
  async logout() {
    try {
      await this.fetch('/access/logout', { method: 'POST' }, false);
    } catch {}
    this.auth = { token: '', refresh: '', user: '' };
    this.saveAuth();
    try {
      this.ws?.close();
    } catch {}
  }
  // Decide how to open the websocket: '' (trusted), '?token=…' (logged in) or null (login needed)
  async wsQuery() {
    let r;
    try {
      r = await this.fetch('/server/info', { signal: AbortSignal.timeout?.(6000) });
    } catch {
      return '';
    } // network error: let the websocket fail and retry
    if ((r.status === 401 || r.status === 403) && this.auth.token) {
      // a saved login Moonraker no longer accepts (the user was deleted, the secret changed, the refresh ran out)
      // makes even a trusted client look refused: Moonraker checks the token first. Forget it and ask again
      // without one, so a trusted browser gets in and only a real login requirement shows the login screen.
      this.auth = { token: '', refresh: '', user: '' };
      this.saveAuth();
      try {
        r = await this.fetch('/server/info', { signal: AbortSignal.timeout?.(6000) });
      } catch {
        return '';
      }
    }
    if (r.status === 401 || r.status === 403) {
      this.emit('auth-required', await this.authInfo());
      return null;
    }
    if (!this.auth.token) return '';
    try {
      const o = await this.fetch('/access/oneshot_token');
      if (o.ok) return '?token=' + encodeURIComponent((await o.json()).result);
    } catch {}
    return '';
  }
  async authInfo() {
    try {
      const r = await fetch(this.httpBase + '/access/info');
      return (await r.json()).result || {};
    } catch {
      return {};
    }
  }

  on(method, fn) {
    (this.handlers[method] ||= []).push(fn);
  }

  off(method, fn) {
    const l = this.handlers[method];
    if (l) this.handlers[method] = l.filter((f) => f !== fn);
  }

  emit(method, params) {
    for (const fn of this.handlers[method] || []) {
      try {
        fn(params);
      } catch (e) {
        console.error(method, e);
      }
    }
  }

  async connect(host = '') {
    if (host && !/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(host)) host = ''; // host[:port] only, never a path or credentials
    if (host !== this.host) {
      this.host = host;
      this.loadAuth();
    }
    clearTimeout(this.retry);
    this.stopTrustWait();
    const q = await this.wsQuery();
    if (q === null) return this.waitForTrust(); // login() connects again, or the address becomes trusted
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const target = host || location.host;
    // only one socket at a time: a retry and a login can both get here
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
      this.ws.onclose = null;
      this.ws.close();
      for (const [, p] of this.pending) p.reject(new Error('reconnecting')); // nothing answers on the old socket
      this.pending.clear();
    }
    const ws = new WebSocket(`${proto}://${target}/websocket${q}`);
    this.ws = ws;
    ws.onopen = () => {
      this.lastMsg = Date.now();
      this.startWatch();
      this.emit('open');
    };
    ws.onclose = () => {
      if (this.ws !== ws) return; // replaced by a newer socket
      for (const [, p] of this.pending) p.reject(new Error('disconnected'));
      this.pending.clear();
      this.emit('close');
      this.retry = setTimeout(() => this.connect(this.host), 2000);
    };
    ws.onerror = () => {};
    ws.onmessage = (ev) => {
      this.lastMsg = Date.now();
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error)
          p.reject(
            Object.assign(new Error(msg.error.message || 'error'), { code: msg.error.code, data: msg.error.data }),
          );
        else p.resolve(msg.result);
      } else if (msg.method) {
        this.emit(msg.method, msg.params);
      }
    };
  }

  // The login screen is up. A phone changes its address (IPv4 or IPv6 for a .local name, a VPN going on or off), so
  // the refusal may be over a moment later: ask again every 5 s and when the page is looked at again, and connect
  // once Moonraker lets this address in. Asked without a token and without touching the login, so a sign-in that is
  // under way is not disturbed.
  waitForTrust() {
    this.stopTrustWait();
    const wait = {};
    this.trustWait = wait;
    const check = async () => {
      clearTimeout(this.trustTimer);
      if (this.trustWait !== wait || wait.busy) return;
      if (!document.hidden) {
        wait.busy = true;
        const ok = await this.isTrusted();
        wait.busy = false;
        if (this.trustWait !== wait) return; // signed in meanwhile
        if (ok) return this.connect(this.host);
      }
      this.trustTimer = setTimeout(check, 5000);
    };
    wait.onVisible = () => !document.hidden && check();
    document.addEventListener('visibilitychange', wait.onVisible);
    this.trustTimer = setTimeout(check, 5000);
  }
  stopTrustWait() {
    clearTimeout(this.trustTimer);
    if (this.trustWait) document.removeEventListener('visibilitychange', this.trustWait.onVisible);
    this.trustWait = null;
  }
  async isTrusted() {
    try {
      // answers everyone, so a waiting page does not fill Moonraker's log with refused requests
      const r = await fetch(this.httpBase + '/access/info', {
        cache: 'no-store',
        signal: AbortSignal.timeout?.(6000),
      });
      const info = r.ok ? (await r.json()).result || {} : {};
      if (info.login_required || info.trusted === false) return false;
      const s = await fetch(this.httpBase + '/server/info', {
        cache: 'no-store',
        signal: AbortSignal.timeout?.(6000),
      });
      return s.ok;
    } catch {
      return false;
    }
  }

  // A printer switched off at the plug never closes its socket: the browser keeps it open for minutes and the page
  // keeps showing the last values. Moonraker sends something every second (proc stats), so after 10 s of silence
  // ask it something; no answer in 5 s and the socket counts as gone (closed here, the usual reconnect follows).
  startWatch() {
    clearInterval(this.watch);
    this.watch = setInterval(() => {
      const ws = this.ws;
      if (!ws || ws.readyState !== 1 || this.probing || Date.now() - this.lastMsg < 10e3) return;
      this.probing = true;
      const tm = setTimeout(() => {
        this.probing = false;
        if (this.ws !== ws || Date.now() - this.lastMsg < 10e3) return;
        ws.close();
        ws.onclose?.(); // a dead connection may not report its close for minutes
        ws.onclose = null;
      }, 5000);
      this._call('server.info').then(
        () => {
          clearTimeout(tm);
          this.probing = false;
        },
        () => {},
      );
    }, 2000);
  }

  // optional hook so the UI can show what is being loaded
  onTask = null;
  // Lock (read-only mode): while it returns an error message, calls that change the printer or its files are
  // refused here, whichever button sent them. E-STOP, reading and the UI's own settings still work.
  lockedMsg = null;
  static WRITES =
    /^printer\.(gcode\.script|print\.|restart|firmware_restart)|^machine\.(reboot|shutdown|services\.|device_power\.post|update\.(full|upgrade|client|klipper|moonraker|system|recover|rollback))|^machine\.timelapse\.(post_settings|render|saveframes)|^access\.(post_user|delete_user|user\.password|post_api_key)|^server\.(database\.(post_backup|delete_backup|restore)|files\.(delete|move|copy|post_directory|zip)|history\.delete|job_queue\.(post|delete|start|pause|jump)|webcams\.(post|delete)|spoolman\.post|announcements\.dismiss|restart)/;

  call(method, params) {
    const done = this.onTask ? this.onTask(method) : null;
    const p = this._call(method, params);
    if (done) {
      const tm = setTimeout(done, 30000);
      const fin = () => {
        clearTimeout(tm);
        done();
      };
      p.then(fin, fin);
    }
    return p;
  }

  // Wait (briefly) for the socket to come up. Pages that load data in onMounted otherwise fail with 'not connected'
  // when they are opened by deep link or reload, before the socket has finished connecting.
  ready() {
    if (this.ws?.readyState === 1) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const ok = () => {
        clearTimeout(tm);
        this.off('open', ok);
        resolve();
      };
      const tm = setTimeout(() => {
        this.off('open', ok);
        reject(new Error('not connected'));
      }, 8000);
      this.on('open', ok);
    });
  }

  // How long to wait for an answer. G-code is answered when it has finished: a PID tune of a big bed with a weak
  // heater, a long heat soak or a slow mesh can take well over half an hour while Klipper is fine, so G-code gets
  // hours (a dead connection is caught by the watchdog, which closes the socket and fails the call). Updates get
  // half an hour, everything else 30 s.
  static timeoutFor(method) {
    if (method === 'printer.gcode.script') return 6 * 3600_000;
    if (method.startsWith('machine.update.')) return 30 * 60_000;
    // Moonraker answers a zip when the archive is written: a whole config folder with old zip backups in it takes
    // the Pi well over 30 s, and the download then fell back to one file at a time
    if (method === 'server.files.zip') return 15 * 60_000;
    return 30_000;
  }

  // a Moonraker agent (aldis, the firmware updater) is only read with its status request
  static writes(method, params) {
    return Moonraker.WRITES.test(method) || (method === 'server.extensions.request' && params?.method !== 'status');
  }

  async _call(method, params) {
    const writes = Moonraker.writes(method, params);
    const lock = this.lockedMsg?.();
    if (lock && writes) throw new Error(lock);
    // anything that moves, heats or restarts the printer is sent now or not at all: queued while the socket is
    // down, a few clicks on a jog button would all run at once when it comes back
    const acts =
      /^printer\.(gcode\.script|print\.|restart|firmware_restart)|^machine\.(reboot|shutdown|device_power\.post)/;
    if ((acts.test(method) || (writes && method === 'server.extensions.request')) && this.ws?.readyState !== 1)
      throw new Error('not connected');
    await this.ready();
    const currentLock = this.lockedMsg?.();
    if (currentLock && writes) throw new Error(currentLock);
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) return reject(new Error('not connected'));
      const id = this.id++;
      const timeout = Moonraker.timeoutFor(method);
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(writes ? 'Request timed out. Check the printer before retrying.' : 'Request timed out.'));
      }, timeout);
      timer.unref?.();
      const fail = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      this.pending.set(id, {
        resolve: (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        reject: fail,
      });
      const msg = { jsonrpc: '2.0', method, id };
      if (params !== undefined) msg.params = params;
      try {
        this.ws.send(JSON.stringify(msg));
      } catch (error) {
        this.pending.delete(id);
        fail(error);
      }
    });
  }

  gcode(script) {
    return this.call('printer.gcode.script', { script });
  }

  async getText(path) {
    const done = this.onTask ? this.onTask('GET ' + path.split('/').pop()) : null;
    try {
      const r = await this.fetch(path);
      if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      return await r.text();
    } finally {
      done && done();
    }
  }

  // Upload a File/Blob. root: 'gcodes' | 'config'. Returns moonraker response.
  async upload(file, opts = {}) {
    const lock = this.lockedMsg?.();
    if (lock) throw new Error(lock);
    try {
      return await this.uploadOnce(file, opts);
    } catch (e) {
      // the token ran out while the page sat idle: refresh it and send once more, like fetch() does
      if (e.status === 401 && this.auth.refresh && (await this.refreshToken())) return this.uploadOnce(file, opts);
      throw e;
    }
  }
  uploadOnce(file, { root = 'gcodes', path = '', name, print = false, onProgress } = {}) {
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append('root', root);
      if (path) fd.append('path', path);
      if (print) fd.append('print', 'true');
      fd.append('file', file, name || file.name);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', this.httpBase + '/server/files/upload');
      if (this.auth.token) xhr.setRequestHeader('Authorization', 'Bearer ' + this.auth.token);
      xhr.upload.onprogress = (e) => onProgress && e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onload = () =>
        xhr.status < 300
          ? resolve(JSON.parse(xhr.responseText || '{}'))
          : reject(Object.assign(new Error(xhr.responseText || xhr.statusText), { status: xhr.status }));
      xhr.onerror = () => reject(new Error('upload failed'));
      xhr.send(fd);
    });
  }
}

export const api = new Moonraker();
