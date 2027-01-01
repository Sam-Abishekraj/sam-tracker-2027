import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / (abx * abx + aby * aby)));
  const dx = px - (ax + t * abx);
  const dy = py - (ay + t * aby);
  return Math.hypot(dx, dy);
}

function blend(dst, idx, r, g, b, a) {
  const srcA = Math.max(0, Math.min(1, a));
  const inv = 1 - srcA;
  dst[idx] = Math.round(r * srcA + dst[idx] * inv);
  dst[idx + 1] = Math.round(g * srcA + dst[idx + 1] * inv);
  dst[idx + 2] = Math.round(b * srcA + dst[idx + 2] * inv);
  dst[idx + 3] = 255;
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const scale = maskable ? 0.72 : 0.88;
  const ringR = size * 0.30 * scale;
  const ringW = size * 0.056 * scale;
  const borderR = size * 0.44;
  const corner = size * 0.21;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const tGrad = (x + y) / (2 * size);
      // Deep navy background gradient (#0B1120 -> #080B12)
      let r = Math.round(11 * (1 - tGrad) + 8 * tGrad);
      let g = Math.round(17 * (1 - tGrad) + 11 * tGrad);
      let b = Math.round(32 * (1 - tGrad) + 18 * tGrad);
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;

      // Subtle radial glow from center
      const d = Math.hypot(x - cx, y - cy);
      if (d < size * 0.45) {
        const gA = Math.pow(1 - d / (size * 0.45), 2.2) * 0.14;
        blend(rgba, idx, 34, 211, 238, gA);
      }

      // Subtle rounded frame on non-maskable icons
      if (!maskable) {
        const qx = Math.abs(x - cx) - (borderR - corner);
        const qy = Math.abs(y - cy) - (borderR - corner);
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - corner;
        if (Math.abs(sd) < size * 0.006) {
          blend(rgba, idx, 34, 211, 238, 0.26);
        }
      }

      // Track ring
      const dr = Math.abs(d - ringR);
      if (dr < ringW * 0.5 + 1.5) {
        const edge = Math.max(0, Math.min(1, ringW * 0.5 + 0.75 - dr));
        blend(rgba, idx, 148, 163, 184, 0.18 * edge);
      }

      // Active arc (~74% starting from top -90 deg)
      let ang = Math.atan2(y - cy, x - cx) + Math.PI / 2;
      if (ang < 0) ang += Math.PI * 2;
      const frac = ang / (Math.PI * 2);
      const arcEnd = 0.76;
      const inArc = frac <= arcEnd;

      // Round caps
      const endAng = arcEnd * Math.PI * 2 - Math.PI / 2;
      const capStartD = Math.hypot(x - cx, y - (cy - ringR));
      const capEndD = Math.hypot(x - (cx + Math.cos(endAng) * ringR), y - (cy + Math.sin(endAng) * ringR));

      let arcAlpha = 0;
      let gradPos = frac / arcEnd;
      if (inArc && dr < ringW * 0.5 + size * 0.03) {
        const glow = Math.exp(-Math.pow(dr / (ringW * 0.85), 2)) * 0.26;
        const core = Math.max(0, Math.min(1, ringW * 0.5 + 0.75 - dr));
        arcAlpha = Math.max(glow, core);
      }
      const capD = Math.min(capStartD, capEndD);
      if (capD < ringW * 0.5 + 1.2) {
        const cCore = Math.max(0, Math.min(1, ringW * 0.5 + 0.75 - capD));
        arcAlpha = Math.max(arcAlpha, cCore);
        gradPos = capStartD < capEndD ? 0 : 1;
      }
      if (arcAlpha > 0) {
        // Cyan (#22D3EE) -> Violet (#A78BFA)
        const ar = Math.round(34 * (1 - gradPos) + 167 * gradPos);
        const ag = Math.round(211 * (1 - gradPos) + 139 * gradPos);
        const ab = Math.round(238 * (1 - gradPos) + 250 * gradPos);
        blend(rgba, idx, ar, ag, ab, arcAlpha);
      }

      // Checkmark in neon green (#4ADE80)
      const s = size * 0.145 * scale;
      const p1x = cx - s * 0.85, p1y = cy + s * 0.05;
      const p2x = cx - s * 0.18, p2y = cy + s * 0.72;
      const p3x = cx + s * 0.95, p3y = cy - s * 0.62;
      const cd = Math.min(
        distToSegment(x, y, p1x, p1y, p2x, p2y),
        distToSegment(x, y, p2x, p2y, p3x, p3y),
      );
      const cw = size * 0.052 * scale;
      if (cd < cw * 0.5 + size * 0.025) {
        const glow = Math.exp(-Math.pow(cd / (cw * 0.9), 2)) * 0.25;
        const core = Math.max(0, Math.min(1, cw * 0.5 + 0.75 - cd));
        blend(rgba, idx, 74, 222, 128, Math.max(glow, core));
      }
    }
  }
  return encodePng(size, size, rgba);
}

const specs = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: true },
];

for (const s of specs) {
  const buf = renderIcon(s.size, s.maskable);
  fs.writeFileSync(path.join(outDir, s.name), buf);
  console.log(`Generated ${s.name} (${buf.length} bytes)`);
}
