// Dependency-free PNG reader for smoke-test screenshots (8-bit truecolor, no interlace —
// exactly what Chromium emits). Returns scanlines as Buffers of RGB(A) triples.
import zlib from 'node:zlib';

export function decodePNG(buf) {
  let p = 8; // skip signature
  let w = 0, h = 0, ct = 0, bitdepth = 0;
  const idat = [];
  while (true) {
    const len = buf.readUInt32BE(p); p += 4;
    const type = buf.slice(p, p + 4).toString('ascii'); p += 4;
    if (type === 'IHDR') { w = buf.readUInt32BE(p); h = buf.readUInt32BE(p + 4); bitdepth = buf[p + 8]; ct = buf[p + 9]; }
    else if (type === 'IDAT') idat.push(buf.slice(p, p + len));
    else if (type === 'IEND') break;
    p += len + 4; // data + crc
  }
  if (bitdepth !== 8 || !(ct === 2 || ct === 6)) throw new Error(`unsupported PNG: bitdepth ${bitdepth} colorType ${ct}`);
  const n = ct === 2 ? 3 : 4;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * n;
  if (raw.length < h * (stride + 1)) throw new Error('truncated PNG stream');
  const out = Buffer.alloc(h * stride);
  let prevRow = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    const cur = Buffer.from(raw.slice(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride));
    for (let x = 0; x < stride; x++) {
      const left = x >= n ? cur[x - n] : 0, up = prevRow[x], ul = (x >= n && y > 0) ? prevRow[x - n] : 0;
      let pred = 0;
      if (f === 1) pred = left; else if (f === 2) pred = up; else if (f === 3) pred = Math.round((left + up) / 2);
      else if (f === 4) { const pp = left + up - 2 * ul; const pa = Math.abs(pp - left), pb = Math.abs(pp - up), pc = Math.abs(pp - ul); pred = pa <= pb && pa <= pc ? left : pb <= pc ? up : ul; }
      cur[x] = (cur[x] + pred) & 0xff;
    }
    prevRow = cur;
    out.set(cur, y * stride);
  }
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(out.slice(y * stride, (y + 1) * stride));
  return { w, h, n, rows };
}

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

// Whole-frame brightness statistics: a blank/black/broken frame fails these.
export function frameStats(img) {
  const { w, h, n, rows } = img;
  let sum = 0, dark = 0, bright = 0;
  for (const row of rows) {
    for (let x = 0; x < w; x++) {
      const i = x * n; const l = lum(row[i], row[i + 1], row[i + 2]);
      sum += l; if (l < 35) dark++; else if (l > 190) bright++;
    }
  }
  const px = w * h;
  return { meanLum: +(sum / px).toFixed(1), darkPct: +(dark / px * 100).toFixed(1), brightPct: +(bright / px * 100).toFixed(1) };
}

// Mean absolute luma delta on a coarse grid — proves the camera actually moved between frames.
export function frameDiff(a, b) {
  const stepX = Math.max(1, Math.floor(Math.min(a.w, b.w) / 24)), stepY = Math.max(1, Math.floor(Math.min(a.h, b.h) / 24));
  let sum = 0, count = 0;
  for (let y = 0; y < Math.min(a.h, b.h); y += stepY) { const ra = a.rows[y], rb = b.rows[y];
    for (let x = 0; x < Math.min(a.w, b.w); x += stepX) {
      const i = x * a.n; sum += Math.abs(lum(ra[i], ra[i + 1], ra[i + 2]) - lum(rb[i], rb[i + 1], rb[i + 2])); count++;
    } }
  return +(sum / count).toFixed(2);
}