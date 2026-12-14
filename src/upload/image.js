// A graphic as delivered (step 17b): a whole page, transparent round the
// art, drawn in its place on it. Read in the browser as
// scripts/designs/build_designs.py does: find the art, crop it, scale it to
// print resolution, fewer levels (so it packs small), lossless WebP.
import { padBox, pageScale, storeScale, squareOf } from './layout.js';

// What the owner is told when a page can't be used.
export class PageError extends Error {}

const canvas = (w, h) => (typeof OffscreenCanvas === 'function'
  ? new OffscreenCanvas(w, h)
  : Object.assign(document.createElement('canvas'), { width: w, height: h }));

// The art's bounding box on the page ([x0, y0, x1, y1]), scanned a band at a
// time so the whole page never needs a canvas of its own (a phone's limit is
// smaller than a 300 dpi page). null: nothing drawn. full: no transparent
// background round it.
function findArt(bitmap) {
  const W = bitmap.width, H = bitmap.height, BAND = 256;
  const cv = canvas(W, BAND);
  const c = cv.getContext('2d', { willReadFrequently: true });
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let top = 0; top < H; top += BAND) {
    const h = Math.min(BAND, H - top);
    c.clearRect(0, 0, W, BAND);
    c.drawImage(bitmap, 0, top, W, h, 0, 0, W, h);
    const px = c.getImageData(0, 0, W, h).data;
    for (let y = 0; y < h; y++) {
      const row = y * W * 4;
      let first = -1, last = -1;
      for (let x = 0; x < W; x++) if (px[row + x * 4 + 3]) { first = x; break; }
      if (first < 0) continue;
      for (let x = W - 1; x >= first; x--) if (px[row + x * 4 + 3]) { last = x; break; }
      if (first < x0) x0 = first;
      if (last + 1 > x1) x1 = last + 1;
      if (top + y < y0) y0 = top + y;
      y1 = top + y + 1;
    }
  }
  if (x1 <= x0) return null;
  return { box: [x0, y0, x1, y1], full: x1 - x0 >= W * 0.98 && y1 - y0 >= H * 0.98 };
}

// Scales the box of the page to w x h: halving first while it is more than
// twice as big, so no browser skips pixels in one big step.
function scaled(bitmap, [x0, y0, x1, y1], w, h) {
  let from = bitmap, sx = x0, sy = y0, sw = x1 - x0, sh = y1 - y0;
  while (sw >= w * 2 && sh >= h * 2) {
    const hw = Math.ceil(sw / 2), hh = Math.ceil(sh / 2);
    const step = canvas(hw, hh);
    const c = step.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(from, sx, sy, sw, sh, 0, 0, hw, hh);
    from = step; sx = 0; sy = 0; sw = hw; sh = hh;
  }
  const out = canvas(w, h);
  const c = out.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high';
  c.drawImage(from, sx, sy, sw, sh, 0, 0, w, h);
  return c.getImageData(0, 0, w, h);
}

// Fewer levels, so lossless WebP packs the art tightly (as the script's
// compact()): black-and-white art as 16 greys and 16 steps of transparency,
// art with colour (more than a speck of its solid part clearly tinted) 32
// levels a channel. Changes the pixels in place; returns whether it is grey.
export function compact(img) {
  const d = img.data;
  let solid = 0, tinted = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    solid++;
    if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 40) tinted++;
  }
  const mono = solid === 0 || tinted / solid < 0.001;
  const lv16 = (v) => Math.round(v / 17) * 17;
  const lv32 = (v) => Math.floor(Math.round(v / (255 / 31)) * (255 / 31) + 1e-6);
  for (let i = 0; i < d.length; i += 4) {
    const a = lv16(d[i + 3]);
    d[i + 3] = a;
    if (!a) { d[i] = d[i + 1] = d[i + 2] = 0; continue; }
    if (mono) d[i] = d[i + 1] = d[i + 2] = lv16(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    else for (let k = 0; k < 3; k++) d[i + k] = lv32(d[i + k]);
  }
  return mono;
}

// Lossless WebP, in a worker (encode-worker.js).
let worker = null;
let nextId = 0;
const waiting = new Map();
function encodeWebp(img) {
  if (!worker) {
    worker = new Worker(new URL('./encode-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) w?.reject(new Error(data.error));
      else w?.resolve(new Uint8Array(data.bytes));
    };
    worker.onerror = (e) => {
      for (const w of waiting.values()) w.reject(new Error(e.message || 'The encoder stopped.'));
      waiting.clear();
      worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, pixels: img.data.buffer, width: img.width, height: img.height }, [img.data.buffer]);
  });
}

// A short name from the file's bytes: a changed graphic gets a new name, so
// no phone keeps showing an old one from its cache.
export async function hashOf(bytes) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...h.slice(0, 5)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Reads a page (a File). `page`: the list's page ({ width, height }), or
 * null for the first graphic; `boxes`: the other graphics' boxes, for the
 * print's scale. Returns { box (in the list's page pixels), bytes (WebP),
 * width, height, mono, page }. Throws PageError with what to fix.
 */
export async function readPage(file, { page, boxes }) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { colorSpaceConversion: 'none' });
  } catch {
    throw new PageError('This file isn\'t a picture the browser can open. Send the page as a PNG.');
  }
  try {
    const { width: w, height: h } = bitmap;
    const k = pageScale(w, h, page);
    if (k == null) {
      throw new PageError(`This page is ${w} × ${h} pixels, a different shape from the others (${page.width} × ${page.height}). Send the whole page, laid out like the others.`);
    }
    const art = findArt(bitmap);
    if (!art) throw new PageError('This page is empty: there is no art on it.');
    if (art.full) throw new PageError('This page has no transparent background round the art. Export it with transparency (a PNG).');
    const src = padBox(art.box, w, h);
    const box = src.map((v) => v * k);
    const scale = storeScale(squareOf([...boxes, box], page?.width ?? w));
    const pw = Math.max(1, Math.round((box[2] - box[0]) * scale));
    const ph = Math.max(1, Math.round((box[3] - box[1]) * scale));
    const pixels = scaled(bitmap, src, pw, ph);
    const mono = compact(pixels);
    const bytes = await encodeWebp(pixels);
    return { box, bytes, width: pw, height: ph, mono, page: page ?? { width: w, height: h } };
  } finally {
    bitmap.close();
  }
}
