// Home screen icons (phones, installed web app): PNGs in public/ drawn from the Voyager mark. Run: node scripts/make-icons.mjs
import { chromium } from 'playwright';
const out = process.argv[2] || 'public';
// full-bleed square (the phone rounds it); the mark scaled into the middle so maskable crops keep it whole
const svg = (pad) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3036"/><stop offset="1" stop-color="#1b1d21"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/><g transform="translate(32 32) scale(${pad}) translate(-32 -32)"><path d="M12 48 L52 16 L40 50 L33 36 Z" fill="#f5b23a"/><path d="M33 36 L52 16" stroke="#1f2226" stroke-width="2.5"/><g fill="#f5b23a"><circle cx="15" cy="20" r="2"/><circle cx="24" cy="15" r="1.5"/><circle cx="20" cy="30" r="1.5"/></g></g></svg>`;
const b = await chromium.launch();
const p = await b.newPage();
for (const [name, size, pad] of [
  ['apple-touch-icon.png', 180, 0.86],
  ['icon-192.png', 192, 0.86],
  ['icon-512.png', 512, 0.86],
  ['icon-maskable-512.png', 512, 0.7],
]) {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(
    `<html><body style="margin:0">${svg(pad).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  await p.screenshot({ path: out + '/' + name, clip: { x: 0, y: 0, width: size, height: size } });
}
await b.close();
