// Draw the Cutest Puppy — a golden retriever puppy, face forward, drawn
// entirely in code with a tiny software rasteriser and a hand-rolled PNG
// encoder (node:zlib only, no dependencies, no network).
//
// Composition: one puppy, huge in frame, warm cream background with soft
// bokeh, a cosy rug at the bottom, floppy ears, oversized glossy eyes,
// a little pink tongue and two tiny paws peeking over the bottom edge.

import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// Tiny raster canvas (supersampled 2x, then downsampled for smooth edges)
// ---------------------------------------------------------------------------

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2; // supersample factor
const W = OUT_W * SS;
const H = OUT_H * SS;

type RGB = [number, number, number];

const buf = new Float32Array(W * H * 3);

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function setPx(x: number, y: number, c: RGB, a = 1): void {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const o = (iy * W + ix) * 3;
  buf[o] = buf[o] * (1 - a) + c[0] * a;
  buf[o + 1] = buf[o + 1] * (1 - a) + c[1] * a;
  buf[o + 2] = buf[o + 2] * (1 - a) + c[2] * a;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mix(c1: RGB, c2: RGB, t: number): RGB {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Fill an axis-aligned ellipse centred at (cx, cy) with radii rx, ry.
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) / ry;
    const dxMax = Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
    for (let x = x0; x <= x1; x++) {
      if (Math.abs(x + 0.5 - cx) <= dxMax) setPx(x, y, c, a);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}

// Scanline polygon fill.
function polygon(pts: Array<[number, number]>, c: RGB, a = 1): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1p] = pts[i];
      const [x2, y2p] = pts[(i + 1) % pts.length];
      if ((y1p <= yc && y2p > yc) || (y2p <= yc && y1p > yc)) {
        xs.push(x1 + ((yc - y1p) / (y2p - y1p)) * (x2 - x1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.floor(xs[k]));
      const xb = Math.min(W - 1, Math.ceil(xs[k + 1]));
      for (let x = xa; x <= xb; x++) setPx(x, y, c, a);
    }
  }
}

// Cubic bezier flattened into a polygon, then filled.
function bezierShape(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  c: RGB,
  a = 1,
  extra: Array<[number, number]> = [],
): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0[0] +
      3 * mt * mt * t * p1[0] +
      3 * mt * t * t * p2[0] +
      t * t * t * p3[0];
    const y =
      mt * mt * mt * p0[1] +
      3 * mt * mt * t * p1[1] +
      3 * mt * t * t * p2[1] +
      t * t * t * p3[1];
    pts.push([x, y]);
  }
  polygon([...pts, ...extra], c, a);
}

// Thick round-capped line drawn as a chain of circles.
function thickLine(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB, a = 1): void {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(2, Math.ceil(dist / (w * 0.4)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    circle(lerp(x1, x2, t), lerp(y1, y2, t), w / 2, c, a);
  }
}

// Little heart: two circles over a downward triangle.
function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  circle(cx - s * 0.42, cy - s * 0.18, s * 0.5, c, a);
  circle(cx + s * 0.42, cy - s * 0.18, s * 0.5, c, a);
  polygon(
    [
      [cx - s * 0.86, cy - s * 0.05],
      [cx + s * 0.86, cy - s * 0.05],
      [cx, cy + s * 0.95],
    ],
    c,
    a,
  );
}

// Quadratic bezier stroke (for the smile and ear curves).
function quadStroke(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  w: number,
  c: RGB,
  a = 1,
): void {
  let px = x0;
  let py = y0;
  for (let i = 1; i <= 40; i++) {
    const t = i / 40;
    const mt = 1 - t;
    const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    thickLine(px, py, x, y, w, c, a);
    px = x;
    py = y;
  }
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

const CREAM_BG: RGB = [255, 244, 224];
const PEACH_BG: RGB = [255, 226, 196];
const RUG: RGB = [244, 205, 168];
const RUG_EDGE: RGB = [232, 182, 138];
const FUR: RGB = [240, 196, 128]; // golden head
const FUR_LIGHT: RGB = [252, 224, 178]; // forehead + muzzle
const FUR_DARK: RGB = [214, 154, 84]; // ears
const FUR_DEEP: RGB = [186, 124, 58]; // ear shading
const EYE_DARK: RGB = [46, 28, 16];
const NOSE: RGB = [52, 32, 24];
const TONGUE: RGB = [244, 140, 160];
const TONGUE_DARK: RGB = [228, 110, 134];
const BLUSH: RGB = [248, 170, 150];
const BANDANA: RGB = [214, 74, 74];
const WHITE: RGB = [255, 255, 255];
const SHADOW: RGB = [120, 70, 30];

// Deterministic pseudo-random (seeded) for speckles and bokeh.
let seed = 20261206;
function rnd(): number {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return seed / 0x7fffffff;
}

// ---------------------------------------------------------------------------
// Background: warm radial glow, soft bokeh dots, a rug at the bottom
// ---------------------------------------------------------------------------

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = (x - W / 2) / (W / 2);
    const dy = (y - H * 0.42) / (H * 0.55);
    const d = Math.min(1, Math.sqrt(dx * dx + dy * dy));
    const c = mix(CREAM_BG, PEACH_BG, d * d * 0.9);
    const o = (y * W + x) * 3;
    buf[o] = c[0];
    buf[o + 1] = c[1];
    buf[o + 2] = c[2];
  }
}

// Soft bokeh circles, slightly out of focus, warm tones.
const BOKEH: Array<[number, number, number, RGB, number]> = [];
for (let i = 0; i < 26; i++) {
  const bx = rnd() * W;
  const by = rnd() * H * 0.55;
  const br = 26 + rnd() * 90;
  const warm: RGB = rnd() > 0.5 ? [255, 214, 160] : [255, 236, 200];
  BOKEH.push([bx, by, br, warm, 0.10 + rnd() * 0.12]);
}
for (const [bx, by, br, bc, ba] of BOKEH) circle(bx, by, br, bc, ba);

// Rug: big soft ellipse the puppy sits on.
ellipse(W / 2, H * 1.02, W * 0.62, H * 0.20, RUG_EDGE, 1);
ellipse(W / 2, H * 1.0, W * 0.58, H * 0.18, RUG, 1);
// Rug stitching ring.
for (let i = 0; i < 46; i++) {
  const t = (i / 46) * Math.PI * 2;
  const sx = W / 2 + Math.cos(t) * W * 0.52;
  const sy = H * 1.0 + Math.sin(t) * H * 0.155;
  if (sy < H) circle(sx, sy, 5, [255, 240, 214], 0.55);
}

// Soft contact shadow under the puppy (subtle, tucked under the body).
ellipse(W / 2, H * 0.955, W * 0.36, H * 0.038, SHADOW, 0.10);

// Floating hearts in the background corners — small, soft, extra "aww".
heart(W * 0.115, H * 0.16, W * 0.030, [244, 150, 160], 0.55);
heart(W * 0.885, H * 0.13, W * 0.024, [244, 150, 160], 0.45);
heart(W * 0.845, H * 0.235, W * 0.018, [244, 150, 160], 0.4);

// ---------------------------------------------------------------------------
// The puppy — golden retriever pup, face forward, huge in frame
// ---------------------------------------------------------------------------

const CX = W / 2; // face centre x
const CY = H * 0.42; // face centre y
const HEAD_RX = W * 0.315;
const HEAD_RY = H * 0.29;

// Body first (behind the head): a round chest the head rests on.
ellipse(CX, H * 0.80, W * 0.30, H * 0.26, FUR);
ellipse(CX, H * 0.82, W * 0.20, H * 0.20, FUR_LIGHT, 0.85);

// Red bandana around the neck, with white polka dots.
bezierShape(
  [CX - W * 0.26, H * 0.665],
  [CX - W * 0.10, H * 0.60],
  [CX + W * 0.10, H * 0.60],
  [CX + W * 0.26, H * 0.665],
  BANDANA,
);
polygon(
  [
    [CX - W * 0.10, H * 0.665],
    [CX + W * 0.10, H * 0.665],
    [CX, H * 0.775],
  ],
  BANDANA,
);
for (const [dx, dy] of [
  [-0.16, 0.645],
  [-0.06, 0.63],
  [0.05, 0.635],
  [0.15, 0.65],
  [0.0, 0.70],
] as Array<[number, number]>) {
  circle(CX + dx * W, dy * H, W * 0.011, WHITE, 0.9);
}

// Floppy ears first (behind the head), wide and round, hugging the head.
bezierShape(
  [CX - W * 0.27, CY - H * 0.18],
  [CX - W * 0.42, CY - H * 0.14],
  [CX - W * 0.42, CY + H * 0.13],
  [CX - W * 0.30, CY + H * 0.19],
  FUR_DARK,
);
bezierShape(
  [CX + W * 0.27, CY - H * 0.18],
  [CX + W * 0.42, CY - H * 0.14],
  [CX + W * 0.42, CY + H * 0.13],
  [CX + W * 0.30, CY + H * 0.19],
  FUR_DARK,
);
// Ear inner shading: a smaller inset shape so the ear reads as folded.
bezierShape(
  [CX - W * 0.29, CY - H * 0.12],
  [CX - W * 0.385, CY - H * 0.08],
  [CX - W * 0.385, CY + H * 0.11],
  [CX - W * 0.315, CY + H * 0.15],
  FUR_DEEP,
  0.5,
);
bezierShape(
  [CX + W * 0.29, CY - H * 0.12],
  [CX + W * 0.385, CY - H * 0.08],
  [CX + W * 0.385, CY + H * 0.11],
  [CX + W * 0.315, CY + H * 0.15],
  FUR_DEEP,
  0.5,
);

// Head.
ellipse(CX, CY, HEAD_RX, HEAD_RY, FUR);
// Forehead highlight: lighter patch.
ellipse(CX, CY - H * 0.09, W * 0.20, H * 0.135, FUR_LIGHT, 0.9);
// Little forehead fur cowlick — two overlapping tufts, clearly visible.
bezierShape(
  [CX - W * 0.045, CY - H * 0.27],
  [CX - W * 0.085, CY - H * 0.345],
  [CX - W * 0.01, CY - H * 0.35],
  [CX + W * 0.005, CY - H * 0.27],
  FUR_LIGHT,
);
bezierShape(
  [CX + W * 0.01, CY - H * 0.265],
  [CX + W * 0.045, CY - H * 0.335],
  [CX + W * 0.10, CY - H * 0.325],
  [CX + W * 0.075, CY - H * 0.26],
  FUR_LIGHT,
);

// Muzzle: light cream oval.
ellipse(CX, CY + H * 0.115, W * 0.175, H * 0.115, FUR_LIGHT);

// Eyes: oversized, glossy, set wide apart.
function eye(ex: number, ey: number): void {
  const r = W * 0.052;
  // Eye white rim (barely there — puppies have dark eyes, rim adds pop).
  circle(ex, ey, r * 1.06, [255, 250, 240]);
  circle(ex, ey, r, EYE_DARK);
  // Big glossy highlight, upper-left.
  circle(ex - r * 0.34, ey - r * 0.38, r * 0.34, WHITE);
  circle(ex + r * 0.30, ey + r * 0.34, r * 0.13, WHITE, 0.9);
  // Tiny lower sparkle.
  circle(ex - r * 0.1, ey + r * 0.42, r * 0.08, WHITE, 0.7);
}
eye(CX - W * 0.135, CY - H * 0.035);
eye(CX + W * 0.135, CY - H * 0.035);

// Eyebrow dots above the eyes (classic puppy expression).
circle(CX - W * 0.135, CY - H * 0.115, W * 0.016, FUR_LIGHT);
circle(CX + W * 0.135, CY - H * 0.115, W * 0.016, FUR_LIGHT);

// Blush cheeks.
ellipse(CX - W * 0.205, CY + H * 0.075, W * 0.048, H * 0.032, BLUSH, 0.5);
ellipse(CX + W * 0.205, CY + H * 0.075, W * 0.048, H * 0.032, BLUSH, 0.5);

// Nose: soft rounded shape, glossy, with ONE highlight (top-left).
ellipse(CX, CY + H * 0.082, W * 0.048, H * 0.032, NOSE);
polygon(
  [
    [CX - W * 0.046, CY + H * 0.062],
    [CX + W * 0.046, CY + H * 0.062],
    [CX + W * 0.026, CY + H * 0.105],
    [CX, CY + H * 0.114],
    [CX - W * 0.026, CY + H * 0.105],
  ],
  NOSE,
);
circle(CX - W * 0.021, CY + H * 0.070, W * 0.012, WHITE, 0.85);

// Mouth: gentle smile curving down from the nose, then the tongue.
quadStroke(CX, CY + H * 0.115, CX - W * 0.045, CY + H * 0.155, CX - W * 0.075, CY + H * 0.135, 7, NOSE, 0.85);
quadStroke(CX, CY + H * 0.115, CX + W * 0.045, CY + H * 0.155, CX + W * 0.075, CY + H * 0.135, 7, NOSE, 0.85);

// Tongue: round and pink, peeking out below the muzzle.
ellipse(CX, CY + H * 0.20, W * 0.042, H * 0.048, TONGUE);
bezierShape(
  [CX - W * 0.036, CY + H * 0.15],
  [CX - W * 0.048, CY + H * 0.225],
  [CX + W * 0.048, CY + H * 0.225],
  [CX + W * 0.036, CY + H * 0.15],
  TONGUE,
);
quadStroke(CX, CY + H * 0.175, CX, CY + H * 0.215, CX, CY + H * 0.225, 5, TONGUE_DARK, 0.7);

// Fur speckles on the head for a soft, hand-drawn feel.
for (let i = 0; i < 260; i++) {
  const a = rnd() * Math.PI * 2;
  const rr = Math.sqrt(rnd());
  const sx = CX + Math.cos(a) * rr * HEAD_RX * 0.96;
  const sy = CY + Math.sin(a) * rr * HEAD_RY * 0.96;
  const shade: RGB = rnd() > 0.5 ? FUR_DARK : FUR_LIGHT;
  circle(sx, sy, 2.2 + rnd() * 2.5, shade, 0.10 + rnd() * 0.08);
}

// ---------------------------------------------------------------------------
// Paws peeking over the bottom edge
// ---------------------------------------------------------------------------

function paw(px: number, py: number): void {
  ellipse(px, py, W * 0.095, H * 0.058, FUR);
  // Toe bumps: small, low, mostly inside the paw so they read as toes.
  circle(px - W * 0.048, py - H * 0.028, W * 0.022, FUR_LIGHT, 0.9);
  circle(px, py - H * 0.034, W * 0.024, FUR_LIGHT, 0.9);
  circle(px + W * 0.048, py - H * 0.028, W * 0.022, FUR_LIGHT, 0.9);
  // Toe lines.
  thickLine(px - W * 0.026, py - H * 0.038, px - W * 0.026, py + H * 0.008, 5, FUR_DARK, 0.45);
  thickLine(px + W * 0.026, py - H * 0.038, px + W * 0.026, py + H * 0.008, 5, FUR_DARK, 0.45);
}
paw(CX - W * 0.185, H * 0.955);
paw(CX + W * 0.185, H * 0.955);

// ---------------------------------------------------------------------------
// Downsample 2x -> 1024x1024 and encode PNG
// ---------------------------------------------------------------------------

function downsample(): Uint8Array {
  const out = new Uint8Array(OUT_W * OUT_H * 3);
  for (let y = 0; y < OUT_H; y++) {
    for (let x = 0; x < OUT_W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const o = ((y * SS + dy) * W + (x * SS + dx)) * 3;
          r += buf[o];
          g += buf[o + 1];
          b += buf[o + 2];
        }
      }
      const n = SS * SS;
      const oo = (y * OUT_W + x) * 3;
      out[oo] = clamp255(r / n);
      out[oo + 1] = clamp255(g / n);
      out[oo + 2] = clamp255(b / n);
    }
  }
  return out;
}

const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePNG(rgb: Uint8Array): Uint8Array {
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, OUT_W);
  dv.setUint32(4, OUT_H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = new Uint8Array(OUT_H * (1 + OUT_W * 3));
  for (let y = 0; y < OUT_H; y++) {
    raw[y * (1 + OUT_W * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * OUT_W * 3, (y + 1) * OUT_W * 3), y * (1 + OUT_W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}

const png = encodePNG(downsample());
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png (${png.length} bytes, ${OUT_W}x${OUT_H})`);
