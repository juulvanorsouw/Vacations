// Fits the photo of a shirt's back into the outline of its front.
//
// The two photos rarely hold the shirt alike: the sleeves stand wider or hang lower, the hem curves
// differently. Stretching one box onto the other squeezes the name and number and cuts off whatever
// sticks out, such as a badge on a sleeve. So the shirt is fitted in three parts instead:
//   the trunk   keeps its proportions; only near the collar and the hem is it eased onto the outline
//   each sleeve is laid row by row onto the front's sleeve, from its outer edge to where it meets the trunk
// Both pictures are cut-outs (transparent around the shirt). The result has the size of the front and
// the orientation of the back photo, so it lines up with the front once it is turned round.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function read(img) {
  const w = img.width, h = img.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  return { w, h, px: g.getImageData(0, 0, w, h).data };
}

function smooth(a, from, to, rad) {
  const out = Float32Array.from(a);
  for (let x = from; x < to; x++) {
    let s = 0, n = 0;
    for (let k = Math.max(from, x - rad); k <= Math.min(to - 1, x + rad); k++) { s += a[k]; n++; }
    out[x] = s / n;
  }
  return out;
}

/**
 * One sleeve, read two ways: per row the stretch of cloth outside the trunk (and how firmly that row
 * hangs on the trunk), and per column its top and bottom. A long sleeve hangs down and is fitted by
 * its rows; a short one sticks out sideways and is fitted by its columns.
 */
function sleeveOf(on, w, h, x0, x1, inner) {
  const a = new Int32Array(h).fill(-1), b = new Int32Array(h).fill(-1), hold = new Float32Array(h), touch = new Uint8Array(h);
  const out = inner === "right" ? 1 : -1;   // scanning a row from the sleeve's outer edge towards the trunk
  for (let y = 0; y < h; y++) {
    // the outermost run of cloth in the row: further in, a corner of the hem may stick out of the trunk
    let x = inner === "right" ? x0 : x1 - 1, first = -1, last = -1, gap = 0;
    for (; x >= x0 && x < x1; x += out) {
      if (on[y * w + x]) { if (first < 0) first = x; last = x; gap = 0; } else if (first >= 0 && ++gap > 3) break;
    }
    if (first < 0 || Math.abs(last - first) < 2) continue;
    a[y] = Math.min(first, last); b[y] = Math.max(first, last) + 1;
    touch[y] = inner === "right" ? b[y] >= x1 - 1 : a[y] <= x0;
  }
  // The sleeve is the longest unbroken stretch of rows; a stray speck further down is not part of it.
  let y0 = -1, y1 = -1, from = -1, gap = 0;
  for (let y = 0; y <= h; y++) {
    if (y < h && a[y] >= 0) { if (from < 0) from = y; gap = 0; continue; }
    if (from < 0 || ++gap <= 2 && y < h) continue;
    const to = y - gap;
    if (to - from > y1 - y0) { y0 = from; y1 = to; }
    from = -1;
  }
  if (y0 < 0 || y1 - y0 < 4) return null;
  // Once the sleeve has come loose from the trunk, cloth low down that touches the trunk again is the hem.
  for (let y = y0, held = false, loose = false; y <= y1; y++) {
    if (a[y] < 0) continue;
    if (touch[y]) { if (loose && y > h * 0.6) { y1 = y - 1; break; } held = true; } else if (held) loose = true;
  }
  for (let y = 0; y < h; y++) if (y < y0 || y > y1) a[y] = b[y] = -1;
  for (let y = y0 + 1; y <= y1; y++) if (a[y] < 0) { a[y] = a[y - 1]; b[y] = b[y - 1]; }
  // Rows that touch the trunk hold on fully; below the armpit the hold fades out.
  const fade = Math.max(2, h * 0.03);
  let since = 1e9;
  for (let y = y0; y <= y1; y++) {
    since = touch[y] ? 0 : since + 1;
    hold[y] = Math.exp(-since / fade);
  }
  // Per column: the first run of cloth from the top.
  let top = new Float32Array(w), bot = new Float32Array(w), tip = -1;
  const end = new Int32Array(w).fill(-1);
  for (let x = inner === "right" ? x1 - 1 : x0; x >= x0 && x < x1; x -= out) {
    let t = y0;
    while (t <= y1 && !on[t * w + x]) t++;
    if (t > y1) { top[x] = top[x + out] || y0; bot[x] = bot[x + out] || y0 + 1; continue; }
    let u = t;
    for (let y = t, gap2 = 0; y <= y1 && gap2 <= 3; y++) { if (on[y * w + x]) { u = y; gap2 = 0; } else gap2++; }
    top[x] = t; bot[x] = u + 1; end[x] = u + 1; tip = x;
  }
  if (tip < 0) return null;
  const rad = Math.max(1, Math.round(w * 0.006));
  top = smooth(top, x0, x1, rad); bot = smooth(bot, x0, x1, rad);
  const seam = inner === "right" ? x1 : x0 - 1;
  let free = 0;   // the share of the sleeve's rows that hang free of the trunk
  for (let y = y0; y <= y1; y++) if (!touch[y]) free++;
  free /= y1 - y0 + 1;
  return { a, b, y0, y1, hold, top, bot, end, tip, seam, free, wide: Math.abs(seam - tip) >= 0.4 * (y1 - y0) };
}

/** The shape of a cut-out shirt: trunk sides, the top and bottom of every trunk column, and both sleeves. */
function shapeOf(px, w, h, mirror) {
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) on[y * w + x] = px[(y * w + (mirror ? w - 1 - x : x)) * 4 + 3] > 128 ? 1 : 0;
  // Trunk sides: the run of cloth through the middle, row by row below the sleeves. Just above the
  // hem it is the trunk alone; higher up it counts as long as it is not much wider than that, so a
  // bulge of the trunk is kept but a long sleeve lying against it is not.
  const mid = w >> 1, rows = [];
  for (let y = Math.floor(h * 0.55); y < Math.floor(h * 0.95); y++) {
    if (!on[y * w + mid]) continue;
    let l = mid, r = mid;
    while (l > 0 && on[y * w + l - 1]) l--;
    while (r < w - 1 && on[y * w + r + 1]) r++;
    rows.push({ y, l, r });
  }
  const low = rows.filter((q) => q.y >= h * 0.82).map((q) => q.r - q.l).sort((p, q) => p - q);
  if (!low.length) return null;
  const kept = rows.filter((q) => q.r - q.l <= low[low.length >> 1] * 1.12);
  const lefts = kept.map((q) => q.l).sort((p, q) => p - q), rights = kept.map((q) => q.r).sort((p, q) => p - q);
  // the trunk at its widest below the sleeves, so that no bulge of the trunk is taken for a sleeve
  const l = lefts[Math.floor(lefts.length * 0.1)], r = rights[Math.floor(rights.length * 0.9)] + 1;
  if (r - l < w * 0.3) return null;
  let top = new Float32Array(w), bot = new Float32Array(w), lo = h, hi = 0;
  for (let x = l; x < r; x++) {
    let t = 0, b = h - 1;
    while (t < h && !on[t * w + x]) t++;
    while (b > t && !on[b * w + x]) b--;
    if (t >= h) { t = x > l ? top[x - 1] : 0; b = x > l ? bot[x - 1] - 1 : h - 1; }
    top[x] = t; bot[x] = b + 1;
    if (t < lo) lo = t;
    if (b + 1 > hi) hi = b + 1;
  }
  if (hi - lo < h * 0.5) return null;
  const rad = Math.max(2, Math.round(w * 0.012));
  top = smooth(top, l, r, rad); bot = smooth(bot, l, r, rad);
  return { w, h, on, l, r, top, bot, lo, hi, left: sleeveOf(on, w, h, 0, l, "right"), right: sleeveOf(on, w, h, r, w, "left") };
}

const FOLDED = 0.4;   // a back sleeve that hangs free for under this share of the front's length counts as folded against the trunk
const TOP_EASE = 0.12, HEM_EASE = 0.1;   // share of a trunk column, from either end, that is eased onto the outline

/**
 * @param front  cut-out of the front (canvas or image)
 * @param back   cut-out of the back, cropped to the shirt
 * @returns a canvas of the front's size holding the back, or null when either shape cannot be read
 */
export function fitBack(front, back) {
  const fr = read(front), bk = read(back);
  const F = shapeOf(fr.px, fr.w, fr.h, true), B = shapeOf(bk.px, bk.w, bk.h, false);
  if (!F || !B) return null;
  const W = F.w, H = F.h, src = bk.px, bw = B.w, bh = B.h;
  const rim = Math.max(1, Math.round(bw * 0.004));   // the pale rim a white background leaves on the back's own edge
  const out = new ImageData(W, H), dst = out.data;

  const inF = (x) => clamp(x, F.l, F.r - 1);
  const colB = (x) => clamp(Math.floor(B.l + ((x + 0.5 - F.l) / (F.r - F.l)) * (B.r - B.l)), B.l, B.r - 1);
  const lin = (y) => B.lo + ((y - F.lo) / (F.hi - F.lo)) * (B.hi - B.lo);
  const scale = (B.hi - B.lo) / (F.hi - F.lo);
  /**
   * The row of the back that belongs at (x, y) of the front's trunk. The middle of a column keeps
   * its place; towards the collar and the hem it is eased onto the back's own edge, over a stretch
   * long enough that the cloth is never folded over or pulled off the picture.
   */
  const trunkY = (x, y) => {
    const cb = colB(x), ft = F.top[inF(x)], fb = F.bot[inF(x)], col = Math.max(1, fb - ft);
    const dt = B.top[cb] + rim - lin(ft), db = B.bot[cb] - rim - lin(fb);
    const lt = Math.min(col * 0.5, Math.max(col * TOP_EASE, (2.5 * Math.abs(dt)) / scale)), lb = Math.min(col * 0.5, Math.max(col * HEM_EASE, (2.5 * Math.abs(db)) / scale));
    const u = clamp((y - ft) / lt, 0, 1), v = clamp((fb - y) / lb, 0, 1);
    return clamp(lin(y) + dt * (1 - u) ** 2 + db * (1 - v) ** 2, B.top[cb] + rim, B.bot[cb] - rim);
  };
  /** Copies the back's colour at (sx, sy) to pixel i of the result; pixels off the cloth do not count. */
  const put = (i, sx, sy) => {
    const x0 = clamp(Math.floor(sx - 0.5), 0, bw - 1), y0 = clamp(Math.floor(sy - 0.5), 0, bh - 1), x1 = Math.min(x0 + 1, bw - 1), y1 = Math.min(y0 + 1, bh - 1);
    const tx = clamp(sx - 0.5 - x0, 0, 1), ty = clamp(sy - 0.5 - y0, 0, 1);
    let r = 0, g = 0, b = 0, n = 0;
    const add = (x, y, k) => { if (k > 0 && B.on[y * bw + x]) { const j = (y * bw + x) * 4; r += src[j] * k; g += src[j + 1] * k; b += src[j + 2] * k; n += k; } };
    add(x0, y0, (1 - tx) * (1 - ty)); add(x1, y0, tx * (1 - ty)); add(x0, y1, (1 - tx) * ty); add(x1, y1, tx * ty);
    if (n < 0.01) {   // just off the cloth: take the nearest cloth instead
      for (const d of [2, 4, 7]) {
        for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
          const x = clamp(x0 + dx, 0, bw - 1), y = clamp(y0 + dy, 0, bh - 1);
          if (B.on[y * bw + x]) { add(x, y, 1); break; }
        }
        if (n) break;
      }
      if (!n) return false;
    }
    dst[i] = r / n; dst[i + 1] = g / n; dst[i + 2] = b / n; dst[i + 3] = 255;
    return true;
  };

  // The trunk, and under the sleeves whatever else sticks out of its sides (a corner of the hem).
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!F.on[y * W + x]) continue;
    const sx = B.l + ((x + 0.5 - F.l) / (F.r - F.l)) * (B.r - B.l), sy = trunkY(x, y + 0.5);
    if (!put((y * W + x) * 4, sx, sy) && (x < F.l || x >= F.r)) put((y * W + x) * 4, clamp(sx, B.l + rim + 0.5, B.r - rim - 0.5), sy);
  }
  const borrowed = [];
  const free = (S) => ((S.left ? S.left.free : 0) + (S.right ? S.right.free : 0)) / 2;
  const folded = free(F) > 0.3 && free(B) < FOLDED * free(F);   // judged for both sleeves together, so they match
  for (const side of ["left", "right"]) {
    const f = F[side], b = B[side];
    if (!f) continue;
    const seam = side === "left" ? F.l : F.r - 1, x0 = side === "left" ? 0 : F.r, x1 = side === "left" ? F.l : W;
    // A back photographed with its long sleeves lying against the trunk shows only a sliver of
    // them. Stretching that sliver over a sleeve that hangs free on the front smears it, so the
    // sleeve is then taken from the front photo: the same sleeve, seen from the other side.
    if (!b || folded) {
      for (let y = f.y0; y <= f.y1; y++) for (let x = Math.max(x0, f.a[y]); x < Math.min(x1, f.b[y]); x++) {
        if (!F.on[y * W + x]) continue;
        const i = (y * W + x) * 4, j = (y * W + (W - 1 - x)) * 4;
        dst[i] = fr.px[j]; dst[i + 1] = fr.px[j + 1]; dst[i + 2] = fr.px[j + 2]; dst[i + 3] = 255;
      }
      borrowed.push(side);
      continue;
    }
    if (f.wide && b.wide) {   // short sleeves: column on column, from the tip to the trunk
      for (let x = Math.min(f.tip, seam); x <= Math.max(f.tip, seam); x++) {
        if (x < x0 || x >= x1) continue;
        const s = Math.abs(x + 0.5 - (f.tip + (side === "left" ? 0 : 1))) / (Math.abs(f.seam - f.tip) + 0.5);   // 0 at the tip, 1 at the trunk
        const bx = b.tip + (side === "left" ? 0 : 1) + (b.seam - b.tip + (side === "left" ? 0 : -1)) * s, cb = side === "left" ? clamp(Math.floor(bx), b.tip, b.seam - 1) : clamp(Math.floor(bx), b.seam + 1, b.tip);
        const ft = f.top[x], fh = Math.max(1, f.bot[x] - ft), bt = b.top[cb] + rim * (1 - s), bh2 = Math.max(1, b.bot[cb] - rim - bt);
        for (let y = f.y0; y <= Math.min(f.y1, f.end[x] + 2); y++) {
          if (!F.on[y * W + x]) continue;
          const own = bt + clamp((y + 0.5 - ft) / fh, 0, 1) * bh2;
          // towards the trunk the sleeve follows the trunk's rows, as far as this column of the back has cloth
          put((y * W + x) * 4, cb + 0.5, clamp(own + (trunkY(seam, y + 0.5) - own) * s * s * s * f.hold[y], bt, bt + bh2));
        }
      }
      continue;
    }
    for (let y = f.y0; y <= f.y1; y++) {
      const fa = f.a[y], fb = f.b[y];
      if (fa < 0) continue;
      const own = b.y0 + ((y + 0.5 - f.y0) / (f.y1 - f.y0 + 1)) * (b.y1 - b.y0 + 1), joined = trunkY(seam, y + 0.5);
      for (let x = Math.max(x0, fa); x < Math.min(x1, fb); x++) {
        if (!F.on[y * W + x]) continue;
        const s = side === "left" ? (x + 0.5 - fa) / (fb - fa) : (fb - (x + 0.5)) / (fb - fa);   // 0 at the outer edge, 1 at the trunk
        const sy = own + (joined - own) * s * s * f.hold[y], row = clamp(Math.floor(sy), b.y0, b.y1);
        let ba = b.a[row], bb = b.b[row];
        // keep off the back's own pale rim, except where the sleeve runs on into the trunk
        if (side === "left") { ba += rim; if (bb < B.l - 1) bb -= rim; } else { bb -= rim; if (ba > B.r) ba += rim; }
        if (bb - ba < 1) bb = ba + 1;
        put((y * W + x) * 4, side === "left" ? ba + s * (bb - ba) : bb - s * (bb - ba), sy);
      }
    }
  }
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  c.getContext("2d").putImageData(out, 0, 0);
  c.dataset.frontSleeves = borrowed.join(" ");
  return c;
}
