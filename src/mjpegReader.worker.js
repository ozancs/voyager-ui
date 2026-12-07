// Reads an MJPEG stream (one JPEG after another in a multipart response) in a worker and posts each complete
// picture to the page, so WebcamView can show it and count the frames per second, like Mainsail's MJPEG
// streamer. A part's Content-Length says where its JPEG ends; without one the end-of-image marker does.
// Messages in: { type: 'start', url } / { type: 'stop' }. Out: { type: 'frame', buf } (ArrayBuffer, moved, not
// copied), { type: 'error', message } when the stream cannot be read (from another address without CORS, say),
// { type: 'end' } when the camera closed it.
let reader = null;
let run = 0;

const find2 = (b, x, y, from) => {
  for (let i = Math.max(0, from); i < b.length - 1; i++) if (b[i] === x && b[i + 1] === y) return i;
  return -1;
};
const lengthIn = (head) => {
  const m = /content-length:\s*(\d+)/i.exec(head);
  return m ? +m[1] : 0;
};

async function read(my) {
  let buf = new Uint8Array(0);
  for (;;) {
    const { done, value } = await reader.read();
    if (my !== run) return;
    if (done) {
      self.postMessage({ type: 'end' });
      return;
    }
    const n = new Uint8Array(buf.length + value.length);
    n.set(buf);
    n.set(value, buf.length);
    buf = n;
    for (;;) {
      const soi = find2(buf, 0xff, 0xd8, 0);
      if (soi < 0) {
        if (buf.length > 4096) buf = buf.slice(-1); // only part headers so far: keep the last byte
        break;
      }
      const head = new TextDecoder().decode(buf.subarray(Math.max(0, soi - 300), soi));
      const len = lengthIn(head);
      let end;
      if (len > 0) {
        if (buf.length < soi + len) break;
        end = soi + len;
      } else {
        const eoi = find2(buf, 0xff, 0xd9, soi + 2);
        if (eoi < 0) break;
        end = eoi + 2;
      }
      const frame = buf.slice(soi, end);
      buf = buf.slice(end);
      self.postMessage({ type: 'frame', buf: frame.buffer }, [frame.buffer]);
    }
  }
}

self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'stop') {
    run++;
    try {
      await reader?.cancel();
    } catch {}
    reader = null;
    return;
  }
  if (m.type !== 'start') return;
  const my = ++run;
  try {
    const r = await fetch(m.url, { mode: 'cors', cache: 'no-store' });
    if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
    if (!r.body) throw new Error('no stream');
    if (my !== run) return r.body.cancel();
    reader = r.body.getReader();
    await read(my);
  } catch (err) {
    if (my === run) self.postMessage({ type: 'error', message: String(err?.message || err) });
  }
};
