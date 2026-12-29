// The photo work behind a shirt in the wardrobe: cutting the front out, cropping the back photo to
// the shirt and fitting it into the front's outline. It only needs a 2D canvas, so it runs in two
// places: in scripts/shirts.mjs when the site is built (the wardrobe then loads finished pictures),
// and in the browser for a shirt that has not been through that script.
import { fitBack } from "./fitBack.js";

export const TEX_H = 768;            // shirt pictures are brought down to this height before they go to the graphics card
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/**
 * The picture as the cloth it goes on: brought down to TEX_H and trimmed three pixels all round.
 * Shop photos are cut out of a white background and keep a pale rim; trimming takes that rim off,
 * and the colour of the cloth is carried a little past the new edge so nothing pale creeps back in
 * when the picture is drawn small.
 */
export function cutOut(img) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const h = Math.min(TEX_H, ih), w = Math.round((iw * h) / ih), n = w * h;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), px = im.data;
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = px[i * 4 + 3];
  // Three pixels off all round: the least of each pixel's neighbours, along the rows and then down the columns.
  const b = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) {
    let m = 255;
    for (let k = Math.max(0, x - 3), end = Math.min(w - 1, x + 3); k <= end; k++) if (a[o + k] < m) m = a[o + k];
    b[o + x] = m;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let m = 255;
    for (let k = Math.max(0, y - 3), end = Math.min(h - 1, y + 3); k <= end; k++) if (b[k * w + x] < m) m = b[k * w + x];
    a[y * w + x] = m;
  }
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = a[i] > 200 ? 1 : 0;
  for (let pass = 0; pass < 6; pass++) {
    const grown = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid[i]) continue;
      const from = x > 0 && solid[i - 1] ? i - 1 : x < w - 1 && solid[i + 1] ? i + 1 : y > 0 && solid[i - w] ? i - w : y < h - 1 && solid[i + w] ? i + w : -1;
      if (from < 0) continue;
      px[i * 4] = px[from * 4]; px[i * 4 + 1] = px[from * 4 + 1]; px[i * 4 + 2] = px[from * 4 + 2];
      grown.push(i);
    }
    grown.forEach((i) => { solid[i] = 1; });
  }
  for (let i = 0; i < n; i++) px[i * 4 + 3] = a[i];
  g.putImageData(im, 0, 0);
  return c;
}

/** A photo brought down to at most this height: the back photos are far larger than the cloth they end up on. */
export function broughtDown(img, maxH) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (ih <= maxH) return img;
  const c = document.createElement("canvas");
  c.height = maxH; c.width = Math.round((iw * maxH) / ih);
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

/**
 * A photo cropped to the shirt itself. On a white background the white is taken away first, working
 * inwards from the border of the picture, so white parts of the shirt itself stay.
 */
export function cropToShirt(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const im = g.getImageData(0, 0, w, h), px = im.data;
  if (px[3] > 128) {
    const white = (i) => px[i * 4 + 3] > 0 && Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) >= 251;
    const todo = [];
    const take = (i) => { if (white(i)) { px[i * 4 + 3] = 0; todo.push(i); } };
    for (let x = 0; x < w; x++) { take(x); take((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { take(y * w); take(y * w + w - 1); }
    while (todo.length) {
      const i = todo.pop(), x = i % w;
      if (x > 0) take(i - 1);
      if (x < w - 1) take(i + 1);
      if (i >= w) take(i - w);
      if (i < (h - 1) * w) take(i + w);
    }
    g.putImageData(im, 0, 0);
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] < 128) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < x0) return c;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * The real back of a shirt, from its own photo: turned round (you look at it from behind) and
 * fitted into the outline of the front (see lib/fitBack.js), so both sides of the cloth share one
 * edge. Where the fit leaves a gap, the back's own cloth is carried outwards to the edge, so the
 * two sides meet in the shirt's colours at the seam. Returns the picture for the back of the cloth.
 */
export function backCloth(front, backPhoto) {
  const c = document.createElement("canvas");
  c.width = front.width; c.height = front.height;
  const fitted = fitBack(front, backPhoto), backImg = fitted || backPhoto;   // part by part; box on box when a shape cannot be read
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.translate(c.width, 0); g.scale(-1, 1);
  if (fitted) g.drawImage(fitted, 0, 0);
  else g.drawImage(backImg, -c.width * 0.012, -c.height * 0.006, c.width * 1.024, c.height * 1.012);   // a touch larger: its pale rim falls outside the outline
  g.globalCompositeOperation = "destination-over";
  for (const grow of [ 1.04, 1.07, 1.11, 1.16, 1.24]) {
    const gw = c.width * grow, gh = c.height * (1 + (grow - 1) * 0.6);
    g.drawImage(backImg, (c.width - gw) / 2, (c.height - gh) / 2, gw, gh);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(front, 0, 0);
  meetAtSeam(c, front);
  return c;
}

/**
 * Lets the back run into the front's colours at the outline. The two photos never agree exactly
 * along the edge (a stripe ends a little higher, a pale rim is left over), and side-on that shows
 * as a ragged line where the halves meet. So in a narrow band along the outline the back takes on
 * the front's own cloth: fully at the edge, not at all a little way in.
 */
function meetAtSeam(back, front) {
  const w = back.width, h = back.height, band = Math.max(5, w * 0.022);
  const bg = back.getContext("2d", { willReadFrequently: true }), bi = bg.getImageData(0, 0, w, h), b = bi.data;
  const f = front.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const d = new Float32Array(w * h);   // distance to the outline, in pixels
  for (let i = 0; i < w * h; i++) d[i] = f[i * 4 + 3] > 128 ? 1e4 : 0;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (d[i]) d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x;
    if (d[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }
  for (let i = 0; i < w * h; i++) {
    if (!d[i] || d[i] >= band) continue;
    const t = d[i] / band, k = 1 - t * t * (3 - 2 * t), j = i * 4;
    b[j] += (f[j] - b[j]) * k; b[j + 1] += (f[j + 1] - b[j + 1]) * k; b[j + 2] += (f[j + 2] - b[j + 2]) * k;
  }
  bg.putImageData(bi, 0, 0);
}

