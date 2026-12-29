import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { fitBack } from "@/lib/fitBack";

// The wardrobe as a real 3D room: a dark dressing room with one brass rail, every shirt on a
// hanger. A shirt is its own photo wrapped over a body with thickness: the cut-out of the photo
// says how far each point is from the edge of the cloth, and the cloth bulges out by that much,
// front and back. The back has no photo, so it is plain cloth: the colours of the front smeared
// from top to bottom, which keeps stripes and sleeves and drops crest, sponsor and print.
//
// Units are roughly metres. The wardrobe fills the page: on anything but a very wide screen the
// shirts hang on two rails, one above the other. The camera looks straight at them and steps back
// until every shirt fits the width; when that would make the room too small (a phone) you drag it sideways.
const FOV = 28, TAN = Math.tan((FOV / 2) * Math.PI / 180);
const ROW = 0.98;                    // from one rail to the next: a shirt on its hanger and some air
const RAIL_Y = 1.02, HOOK = 0.1, SHIRT_H = 0.68, THICK = 0.062;
const HUNG_RY = 0.74;                // how far a shirt on the rail is turned away from you
const TEX_H = 768;                   // shirt pictures are brought down to this height before they go to the graphics card
const FRAME_ZONE = 0.8;              // room kept free on the left of the rail for the framed photo
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error(src));
  img.src = src;
});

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
  let a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = px[i * 4 + 3];
  for (let pass = 0; pass < 3; pass++) {
    const b = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let m = 255;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const v = a[clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)];
        if (v < m) m = v;
      }
      b[y * w + x] = m;
    }
    a = b;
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

/** Distance to the edge of the cut-out (0 at the edge, 1 well inside) on a small grid, plus the cut-out itself. */
function fieldOf(img) {
  const fw = 128, fh = Math.max(8, Math.round((fw * img.height) / img.width));
  const c = document.createElement("canvas");
  c.width = fw; c.height = fh;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(img, 0, 0, fw, fh);
  const px = g.getImageData(0, 0, fw, fh).data;
  const d = new Float32Array(fw * fh), mask = new Uint8Array(fw * fh);
  for (let i = 0; i < fw * fh; i++) { mask[i] = px[i * 4 + 3] > 128 ? 1 : 0; d[i] = mask[i] ? 1e4 : 0; }
  const at = (x, y) => (x < 0 || y < 0 || x >= fw || y >= fh ? 0 : d[y * fw + x]);
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    const i = y * fw + x;
    if (d[i]) d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
  }
  for (let y = fh - 1; y >= 0; y--) for (let x = fw - 1; x >= 0; x--) {
    const i = y * fw + x;
    if (d[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
  }
  for (let i = 0; i < d.length; i++) d[i] /= fw;   // as a share of the picture's width
  // Where the trunk ends and the sleeves begin: the sides of the trunk just above the hem.
  const lefts = [], rights = [];
  for (let y = Math.floor(fh * 0.82); y < Math.floor(fh * 0.95); y++) {
    const mid = y * fw + (fw >> 1);
    if (!mask[mid]) continue;
    let l = fw >> 1, r = fw >> 1;
    while (l > 0 && mask[y * fw + l - 1]) l--;
    while (r < fw - 1 && mask[y * fw + r + 1]) r++;
    lefts.push(l); rights.push(r);
  }
  const middle = (a, or) => (a.length ? a.sort((p, q) => p - q)[a.length >> 1] : or);
  const sideL = middle(lefts, 0) / fw, sideR = (middle(rights, fw - 1) + 1) / fw;
  return { fw, fh, d, mask, sideL, sideR };
}
function sample(f, u, v) {
  const x = clamp(u * f.fw - 0.5, 0, f.fw - 1), y = clamp(v * f.fh - 0.5, 0, f.fh - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(x0 + 1, f.fw - 1), y1 = Math.min(y0 + 1, f.fh - 1), tx = x - x0, ty = y - y0;
  const a = f.d[y0 * f.fw + x0], b = f.d[y0 * f.fw + x1], c = f.d[y1 * f.fw + x0], e = f.d[y1 * f.fw + x1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
}
const inCut = (f, u, v) => f.mask[clamp(Math.floor(v * f.fh), 0, f.fh - 1) * f.fw + clamp(Math.floor(u * f.fw), 0, f.fw - 1)] === 1;

/**
 * Front and back of the cloth; the top edge (the collar) sits at y = 0.
 * The shirt is round like something with a body in it: the further from the edge, the further the
 * cloth stands out, so the trunk is full and the sleeves are slimmer tubes. It is fullest at the
 * chest, where the hanger holds it open, and hangs in folds that deepen towards the hem.
 */
const SEAL = 0.0025;   // along the outline the two halves pass through each other by this much, so no slit shows side-on
function shirtGeometry(field, w, h) {
  const front = new THREE.PlaneGeometry(w, h, 104, 124);
  front.translate(0, -h / 2, 0);
  const pos = front.attributes.position, uv = front.attributes.uv, back0 = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = 1 - uv.getY(i), d = sample(field, u, v);
    const t = clamp((d - 0.012) / 0.2, 0, 1);                                   // front and back meet just inside the edge, so no seam gapes
    const round = Math.sqrt(1 - (1 - t) * (1 - t));
    const full = 0.72 + 0.28 * Math.exp(-((v - 0.3) * (v - 0.3)) / 0.05);       // fullest at the chest
    const drop = v * v;
    const folds = (Math.sin(u * 27 + Math.sin(v * 3.1) * 1.3) * 0.0075 + Math.sin(u * 11 + 1.7 + v * 1.4) * 0.006) * (0.12 + drop)
      + Math.sin(v * 16 - Math.abs(u - 0.5) * 9) * 0.0022 * (1 - v);            // and a few creases pulling from the shoulders
    // The sleeves are their own tubes: a crease runs down the seam where a sleeve meets the trunk,
    // and from there the sleeve falls back a little, the way it hangs off the end of a hanger.
    const out = Math.max(field.sideL - u, u - field.sideR), arm = clamp(out / 0.1, 0, 1), top = clamp((v - 0.05) / 0.1, 0, 1);
    const sleeved = inCut(field, u < 0.5 ? field.sideL - 0.05 : field.sideR + 0.05, v) ? top : 0;
    const crease = 1 - 0.6 * sleeved * Math.exp(-(out * out) / 0.0005);
    const slim = 1 - 0.22 * arm;
    back0[i] = -0.03 * arm * arm * (3 - 2 * arm) * top;
    pos.setZ(i, Math.max(0.0008, THICK * round * full * crease * slim + folds * Math.min(1, t * 2.2)));
  }
  const back = front.clone(), bp = back.attributes.position, idx = back.index.array;
  for (let i = 0; i < bp.count; i++) {
    bp.setZ(i, -bp.getZ(i) * 0.8 + back0[i] + SEAL);                           // the back hangs a little flatter
    pos.setZ(i, pos.getZ(i) + back0[i] - SEAL);
  }
  front.computeVertexNormals();
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  back.computeVertexNormals();
  return [front, back];
}

/** The knit of a football shirt as a bump picture: rows of small raised stitches. */
function knitNormals() {
  const n = 64, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d"), im = g.createImageData(n, n), px = im.data;
  const height = (x, y) => Math.sin((x / n) * Math.PI * 16) * Math.sin((y / n) * Math.PI * 16 + (Math.floor((x / n) * 8) % 2) * Math.PI);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = height(x + 1, y) - height(x - 1, y), dy = height(x, y + 1) - height(x, y - 1), i = (y * n + x) * 4;
    px[i] = 128 + dx * 90; px[i + 1] = 128 - dy * 90; px[i + 2] = 255; px[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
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
 * two sides meet in the shirt's colours at the seam.
 */
function backTexture(front, backPhoto) {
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
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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

/** The cloth of the back: the front squeezed into a few rows and stretched out again, inside the same cut-out. */
function clothTexture(img) {
  const w = 384, h = Math.round((384 * img.height) / img.width);
  const small = document.createElement("canvas");
  small.width = w; small.height = 3;
  small.getContext("2d").drawImage(img, 0, img.height * 0.12, img.width, img.height * 0.88, 0, 0, w, 3);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(small, 0, 0.5, w, 2, 0, 0, w, h);
  g.drawImage(small, 0, 0.5, w, 2, 0, 0, w, h);   // twice: the half-see-through edges of the squeeze fill up
  g.fillStyle = "rgba(0, 0, 0, .12)";
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = "destination-in";
  g.drawImage(img, 0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A shirt without a photo: the plain shape in its main colour. */
function drawnShirt(color) {
  const c = document.createElement("canvas");
  c.width = 480; c.height = 440;
  const g = c.getContext("2d");
  g.scale(4, 4);
  g.fillStyle = color;
  g.fill(new Path2D("M38 8 20 14 4 34 18 48 28 40V102H92V40l10 8 14-14-16-20-18-6Q60 22 38 8Z"));
  return loadImage(c.toDataURL());
}

/** A football as a picture to wrap round a sphere: the classic twelve black pentagons with seams between the white panels. */
function ballTexture() {
  const W = 768, H = 384, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d"), im = g.createImageData(W, H), px = im.data;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const t = (1 + Math.sqrt(5)) / 2;
  const corners = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(unit);
  // Per corner of the icosahedron: the five edges of its pentagon and the seams running on to its neighbours.
  const faces = corners.map((p) => {
    const u = unit(cross(p, Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(p, u);
    const near = corners.filter((q) => q !== p && dot(p, q) > 0.4).sort((a, b) => Math.atan2(dot(a, w), dot(a, u)) - Math.atan2(dot(b, w), dot(b, u)));
    const cut = near.map((q) => unit([p[0] * 2 + q[0], p[1] * 2 + q[1], p[2] * 2 + q[2]]));
    const edges = cut.map((a, k) => { const n = unit(cross(a, cut[(k + 1) % 5])); return dot(n, p) > 0 ? n : [-n[0], -n[1], -n[2]]; });
    const seams = near.map((q) => ({ n: unit(cross(p, q)), mid: unit([p[0] + q[0], p[1] + q[1], p[2] + q[2]]) }));
    return { p, edges, seams };
  });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lon = (x / W) * Math.PI * 2, lat = (0.5 - (y + 0.5) / H) * Math.PI;
    const d = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
    let f = faces[0], best = -2;
    for (const k of faces) { const v = dot(k.p, d); if (v > best) { best = v; f = k; } }
    let inside = 1;
    for (const n of f.edges) inside = Math.min(inside, dot(n, d));
    let shade = inside > 0.006 ? 22 : 238;
    if (Math.abs(inside) <= 0.006) shade = 70;
    else if (inside < 0) for (const e of f.seams) if (Math.abs(dot(e.n, d)) < 0.006 && dot(e.mid, d) > 0.97) shade = 150;
    const i = (y * W + x) * 4;
    px[i] = shade; px[i + 1] = shade; px[i + 2] = inside > 0.006 ? shade + 4 : shade - 4; px[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function slatTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const g = c.getContext("2d");
  for (let i = 0; i < 4; i++) {
    const x = i * 64, grad = g.createLinearGradient(x, 0, x + 64, 0);
    grad.addColorStop(0, "#1a110c"); grad.addColorStop(0.06, "#5a3e2b"); grad.addColorStop(0.5, "#6b4a33"); grad.addColorStop(0.94, "#4b3324"); grad.addColorStop(1, "#150d09");
    g.fillStyle = grad;
    g.fillRect(x, 0, 64, 256);
    g.globalAlpha = 0.1;
    for (let k = 0; k < 14; k++) { g.fillStyle = k % 2 ? "#000" : "#c9a27a"; g.fillRect(x + 6 + ((k * 37 + i * 11) % 50), 0, 1, 256); }   // grain
    g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export default function Wardrobe3D({ shirts, order, outId, wornId, onPick, onClose, label, photo, fallback }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const tipRef = useRef(null);
  const live = useRef({});
  const [failed, setFailed] = useState(false);
  live.current = { ...live.current, order, outId, wornId, onPick, onClose, label, photo };

  useEffect(() => {
    const box = boxRef.current, canvas = canvasRef.current, tip = tipRef.current;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" }); }
    catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0d0907");
    scene.fog = new THREE.Fog("#0d0907", 5, 12);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;
    const camera = new THREE.PerspectiveCamera(FOV, 2, 0.1, 30);

    // Light: a warm lamp above and in front of you, a little fill from the room.
    const hemi = new THREE.HemisphereLight("#fff0dc", "#20140d", 0.55);
    const lamp = new THREE.DirectionalLight("#ffe9cf", 2.6);
    lamp.position.set(1.4, 3.2, 4);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.bias = -0.0006;
    lamp.shadow.normalBias = 0.012;
    Object.assign(lamp.shadow.camera, { left: -4.5, right: 4.5, top: 2.6, bottom: -2.6, near: 0.5, far: 14 });
    scene.add(hemi, lamp, lamp.target);

    // The room. Everything in `dimmable` goes dark when a shirt is taken out.
    const dimmable = [];
    const mat = (opts) => { const m = new THREE.MeshStandardMaterial(opts); dimmable.push({ m, base: m.color.clone() }); return m; };
    const slats = slatTexture();
    slats.repeat.set(26, 1);
    const wood = mat({ color: "#3a281c", roughness: 0.75 });
    const darkWood = mat({ color: "#231710", roughness: 0.8 });
    const brass = mat({ color: "#d9b46a", roughness: 0.28, metalness: 1 });
    const add = (geo, m, x, y, z, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.receiveShadow = shadow; scene.add(o); return o; };
    slats.repeat.set(26, 2);
    add(new THREE.PlaneGeometry(16, 5.2), mat({ map: slats, roughness: 0.7 }), 0, 2, -0.46);
    const shelf = add(new THREE.BoxGeometry(16, 0.07, 0.62), wood, 0, 1.3, -0.16);                    // shelf above the top rail
    add(new RoundedBoxGeometry(16, 0.1, 0.92, 4, 0.03), mat({ color: "#5e1722", roughness: 0.55 }), 0, 0.0, -0.02);  // bench
    add(new THREE.BoxGeometry(16, 0.5, 0.86), darkWood, 0, -0.3, -0.03);
    const floor = add(new THREE.PlaneGeometry(16, 8), mat({ color: "#1c130e", roughness: 0.5 }), 0, -0.55, 3.5);
    floor.rotation.x = -Math.PI / 2;
    const railGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 20);
    const rails = [0, 1].map(() => { const r = add(railGeo, brass, 0, RAIL_Y, 0); r.rotation.z = Math.PI / 2; r.castShadow = true; return r; });
    const postGeo = new THREE.BoxGeometry(0.07, 1, 0.07), endGeo = new THREE.BoxGeometry(0.08, 1, 0.62), armGeo = new THREE.BoxGeometry(0.02, 0.02, 0.44);
    const posts = [0, 1, 2, 3].map(() => ({ post: add(postGeo, wood, 0, 0.64, -0.4), arms: [add(armGeo, brass, 0, RAIL_Y, -0.2), add(armGeo, brass, 0, RAIL_Y, -0.2)] }));
    const ends = [add(endGeo, wood, 0, 0.64, -0.16), add(endGeo, wood, 0, 0.64, -0.16)];
    // On the bench: the Footy cup under the framed photo, and a football further along.
    // The cup is modelled after the real one: black plinth with a plate, ringed foot, knobbed stem,
    // tall flared bowl with a rim band, stepped lid, two leaf-shaped handles and the Footy badge in
    // its laurel wreath on top. It stands 55 cm tall before scaling.
    const silver = mat({ color: "#f1f3f6", roughness: 0.09, metalness: 1, envMapIntensity: 3 });
    const satin = mat({ color: "#d9dce2", roughness: 0.32, metalness: 1, envMapIntensity: 2.2, side: THREE.DoubleSide });
    const cup = new THREE.Group();
    const part = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; cup.add(o); return o; };
    const turned = (pts) => part(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 72), silver);
    part(new RoundedBoxGeometry(0.135, 0.062, 0.135, 3, 0.005), mat({ color: "#0c0c0d", roughness: 0.22 }), 0, 0.031, 0);
    part(new THREE.PlaneGeometry(0.082, 0.03), mat({ color: "#cfd2d8", roughness: 0.3, metalness: 1 }), 0, 0.03, 0.0682);
    turned([[0, 0.062], [0.06, 0.062], [0.06, 0.07], [0.054, 0.073], [0.054, 0.08], [0.046, 0.084], [0.044, 0.093], [0.03, 0.104], [0.018, 0.118], [0.014, 0.134],
      [0.024, 0.144], [0.026, 0.152], [0.015, 0.162], [0.014, 0.176], [0.024, 0.188], [0.044, 0.203], [0.062, 0.228], [0.074, 0.262], [0.084, 0.31], [0.092, 0.36],
      [0.0945, 0.364], [0.0965, 0.368], [0.0965, 0.388], [0.094, 0.392]]);                                                              // foot, stem and bowl
    turned([[0.099, 0.392], [0.099, 0.4], [0.092, 0.404], [0.088, 0.416], [0.076, 0.43], [0.058, 0.44], [0.052, 0.45], [0.036, 0.457], [0.026, 0.468],
      [0.017, 0.482], [0.022, 0.492], [0.013, 0.502], [0.009, 0.52], [0, 0.522]]);                                                    // lid
    [0.376, 0.384].forEach((y) => { part(new THREE.TorusGeometry(0.0968, 0.0016, 6, 72), satin, 0, y, 0).rotation.x = Math.PI / 2; });   // beading on the rim band
    // A handle: a scroll of tube from the rim down to the bowl, and a scalloped leaf standing on it.
    const scroll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.09, 0.372], [0.118, 0.392], [0.15, 0.386], [0.166, 0.352], [0.158, 0.308], [0.13, 0.272], [0.1, 0.262], [0.078, 0.272], [0.084, 0.292], [0.1, 0.29]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 48, 0.0058, 10);
    const leafShape = new THREE.Shape();
    leafShape.moveTo(0.1, 0.376);
    leafShape.quadraticCurveTo(0.104, 0.42, 0.128, 0.452);
    leafShape.quadraticCurveTo(0.136, 0.428, 0.15, 0.424);
    leafShape.quadraticCurveTo(0.152, 0.404, 0.166, 0.396);
    leafShape.quadraticCurveTo(0.164, 0.376, 0.176, 0.362);
    leafShape.quadraticCurveTo(0.17, 0.34, 0.176, 0.318);
    leafShape.quadraticCurveTo(0.158, 0.33, 0.15, 0.352);
    leafShape.quadraticCurveTo(0.136, 0.372, 0.118, 0.376);
    leafShape.quadraticCurveTo(0.108, 0.37, 0.1, 0.376);
    const leaf = new THREE.ExtrudeGeometry(leafShape, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2, curveSegments: 10 });
    leaf.translate(0, 0, -0.0035);
    [1, -1].forEach((side) => { [part(scroll, satin), part(leaf, satin)].forEach((o) => { o.scale.x = side; }); });
    // The badge: FOOTY on a white disc, in a wreath of laurel leaves, on a short neck.
    const badgeArt = document.createElement("canvas");
    badgeArt.width = badgeArt.height = 256;
    const bg = badgeArt.getContext("2d");
    bg.fillStyle = "#f6f6f4"; bg.fillRect(0, 0, 256, 256);
    bg.strokeStyle = "#9a9da3"; bg.lineWidth = 6; bg.beginPath(); bg.arc(128, 128, 122, 0, Math.PI * 2); bg.stroke();
    bg.fillStyle = "#0e0e0e"; bg.font = "900 74px 'Arial Black', 'DM Sans', Arial, sans-serif"; bg.textAlign = "center"; bg.textBaseline = "middle";
    bg.fillText("FOOTY", 128, 134, 208);
    const badgeTex = new THREE.CanvasTexture(badgeArt);
    badgeTex.colorSpace = THREE.SRGBColorSpace;
    const badgeFace = mat({ map: badgeTex, roughness: 0.45 });
    const badge = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.008, 48), silver);
    disc.rotation.x = Math.PI / 2;
    badge.add(disc);
    [1, -1].forEach((side) => { const f = new THREE.Mesh(new THREE.CircleGeometry(0.04, 48), badgeFace); f.position.z = side * 0.0046; if (side < 0) f.rotation.y = Math.PI; badge.add(f); });
    const leafGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let k = 0; k < 26; k++) {
      const half = k < 13 ? 1 : -1, i = k % 13, ang = -Math.PI / 2 + half * (0.22 + (i * (Math.PI - 0.36)) / 12);   // two branches, from the bottom up each side
      [0.047, 0.055].forEach((rad, ring) => {
        const l = new THREE.Mesh(leafGeo, satin);
        l.scale.set(0.0095, 0.0042, 0.0034);
        l.position.set(Math.cos(ang) * rad, Math.sin(ang) * rad, 0);
        l.rotation.z = ang + half * (Math.PI / 2 + (ring ? -0.55 : 0.5));
        l.castShadow = true;
        badge.add(l);
      });
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 10), silver);
    knot.position.y = -0.051;
    badge.add(knot);
    badge.position.y = 0.578;
    cup.add(badge);
    part(new THREE.CylinderGeometry(0.006, 0.009, 0.012, 16), silver, 0, 0.526, 0);
    cup.scale.setScalar(1.05);
    cup.position.set(0, 0.05, 0.02);
    cup.rotation.y = 0.12;
    scene.add(cup);
    const ballTex = ballTexture();
    ballTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const ball = add(new THREE.SphereGeometry(0.11, 48, 32), mat({ map: ballTex, roughness: 0.42 }), 0, 0.16, 0.18);
    ball.castShadow = true;
    ball.rotation.set(0.5, 0.9, 0.2);

    // The dress-up photo in a gilt frame on the wall, left of the rail. It keeps its light when
    // the room dims, so you see what you just put on. The picture itself is the canvas Paspop paints.
    const PW = 0.5, PH = (PW * 1300) / 1600, FW = PW + 0.13, FH = PH + 0.13;
    const picture = new THREE.Group();
    const gilt = new THREE.MeshStandardMaterial({ color: "#c79a4b", roughness: 0.32, metalness: 0.9 });
    [[FW, 0.04, 0, FH / 2 - 0.02], [FW, 0.04, 0, -FH / 2 + 0.02], [0.04, FH, -FW / 2 + 0.02, 0], [0.04, FH, FW / 2 - 0.02, 0]].forEach(([w, h, x, y]) => {
      const bar = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.035, 2, 0.008), gilt);
      bar.position.set(x, y, 0.0175);
      bar.castShadow = true;
      picture.add(bar);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(FW - 0.04, FH - 0.04), new THREE.MeshBasicMaterial({ color: "#efe9dd" }));
    board.position.z = 0.006;
    const photoMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const print = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), photoMat);
    print.position.z = 0.01;
    picture.add(board, print);
    picture.position.set(0, 0.62, -0.45);
    picture.visible = false;
    scene.add(picture);
    let photoTex = null, photoSeen = -1;

    // The shirts.
    const hookGeo = new THREE.TorusGeometry(0.024, 0.004, 8, 24, Math.PI * 1.45);
    const stemGeo = new THREE.CylinderGeometry(0.004, 0.004, HOOK - 0.046, 8);
    const steel = mat({ color: "#c9c4bb", roughness: 0.35, metalness: 1 });
    const wornSteel = mat({ color: "#4fb47a", roughness: 0.4, metalness: 0.6 });
    const items = new Map();   // shirt id → { group, body, hook, hookMeshes, mats, field, cur }
    const pickable = [];
    let gone = false;
    const aniso = renderer.capabilities.getMaxAnisotropy(), knit = knitNormals();
    shirts.forEach((s) => {
      Promise.all([s.url ? loadImage(s.url) : drawnShirt(s.color), s.back ? loadImage(s.back).catch(() => null) : null]).then(([loaded, backPhoto]) => {
        if (gone) return;
        const img = cutOut(loaded), field = fieldOf(img), h = SHIRT_H, w = (h * img.width) / img.height;
        const [gf, gb] = shirtGeometry(field, w, h);
        const tex = new THREE.CanvasTexture(img);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = aniso; tex.needsUpdate = true;
        const knitOf = () => { const k = knit.clone(); k.repeat.set(w * 150, h * 150); k.needsUpdate = true; return k; };
        const cloth = { alphaTest: 0.5, roughness: 0.86, envMapIntensity: 0.55, normalScale: new THREE.Vector2(0.22, 0.22), sheen: 0.1, sheenRoughness: 0.8 };
        const backTex = backPhoto ? backTexture(img, cropToShirt(backPhoto)) : clothTexture(img);
        backTex.anisotropy = aniso;
        const mf = new THREE.MeshPhysicalMaterial({ ...cloth, map: tex, normalMap: knitOf() });
        const mb = new THREE.MeshPhysicalMaterial({ ...cloth, map: backTex, normalMap: knitOf() });
        const front = new THREE.Mesh(gf, mf), back = new THREE.Mesh(gb, mb);
        front.castShadow = front.receiveShadow = back.receiveShadow = true;
        front.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
        front.userData.id = back.userData.id = s.id;
        const body = new THREE.Group();
        front.position.y = back.position.y = -HOOK + 0.012;
        body.add(front, back);
        const hook = new THREE.Group(), ring = new THREE.Mesh(hookGeo, steel), stem = new THREE.Mesh(stemGeo, steel);
        ring.rotation.z = -Math.PI * 0.2; ring.position.y = -0.014;
        stem.position.y = -0.04 - (HOOK - 0.046) / 2;
        hook.add(ring, stem);
        const group = new THREE.Group();
        group.add(body, hook);
        group.visible = false;
        scene.add(group);
        pickable.push(front, back);
        items.set(s.id, { group, body, hook, hookMeshes: [ring, stem], mats: [mf, mb], field, cur: null, dim: 1 });
      }).catch(() => {});
    });

    // Size, layout and the sideways drag.
    let W = 0, H = 0, visW = 1, pan = 0, panTo = 0, panMax = 0, roomDim = 1, hoverId = null, spin = 0, lastOut = null, last = performance.now(), raf = 0;
    const resize = () => {
      W = box.clientWidth; H = box.clientHeight;
      if (!W || !H) return;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();

    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), v3 = new THREE.Vector3();
    const hit = (e) => {
      const r = canvas.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      for (const h of ray.intersectObjects(pickable, false)) {
        const it = items.get(h.object.userData.id);
        if (it?.group.visible && h.uv && inCut(it.field, h.uv.x, 1 - h.uv.y)) return h.object.userData.id;
      }
      return null;
    };
    let down = null;
    const onDown = (e) => { down = { x: e.clientX, lastX: e.clientX, moved: false }; canvas.setPointerCapture?.(e.pointerId); };
    const onMove = (e) => {
      if (!down) { if (e.pointerType === "mouse") hoverId = hit(e); return; }
      const dx = e.clientX - down.lastX;
      down.lastX = e.clientX;
      if (Math.abs(e.clientX - down.x) > 5) down.moved = true;
      if (!down.moved) return;
      if (live.current.outId != null) spin += dx * 0.012;
      else panTo = clamp(panTo - (dx * visW) / W, -panMax, panMax);
    };
    const onUp = (e) => {
      const d = down;
      down = null;
      if (!d || d.moved) return;
      const id = hit(e), out = live.current.outId;
      if (id != null && id !== out) live.current.onPick(id);
      else if (id == null && out != null) live.current.onClose();
    };
    const onLeave = () => { hoverId = null; };
    const onWheel = (e) => {
      if (!panMax || live.current.outId != null || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      panTo = clamp(panTo + (e.deltaX * visW) / W, -panMax, panMax);
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", () => { down = null; });
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (!W || !H || document.hidden) { last = now; return; }
      const dt = Math.min(0.05, (now - last) / 1000), still = reducedMotion();
      last = now;
      const ease = (rate) => (still ? 1 : 1 - Math.exp(-dt * rate));
      const { order, outId, wornId } = live.current, n = order.length;
      const hover = live.current.focusId ?? hoverId;

      // Two rails unless the page is very wide; the room is as tall as its rails and the camera frames it.
      const wide = W >= 760, rows = n > 10 && camera.aspect < 2.3 ? 2 : 1, per = Math.ceil(n / rows);
      const zone = wide ? FRAME_ZONE * (rows === 2 ? 1.45 : 1) : 0;
      const tall = rows * ROW + 0.45, lookY = (rows * ROW + 0.27) / 2;
      const viewH = clamp((per * 0.1 + 1 + zone) / camera.aspect, tall + 0.12, wide ? tall * 1.5 : tall + 0.3), dist = viewH / (2 * TAN);
      visW = viewH * camera.aspect;
      scene.fog.near = dist + 1.2; scene.fog.far = dist + 6;
      // Far enough apart that neighbours do not hang through each other and each can be picked; a
      // rail that then no longer fits the page is swiped along.
      const step = clamp((visW - 1 - zone) / Math.max(per - 1, 1), wide ? 0.15 : 0.19, 0.22), len = (per - 1) * step;
      panMax = Math.max(0, (len + 1 + zone - visW) / 2);
      panTo = clamp(panTo, -panMax, panMax);
      pan += (panTo - pan) * ease(10);
      camera.position.set(pan, lookY + 0.14, dist);
      camera.lookAt(pan, lookY, 0);
      lamp.position.set(pan * 0.5 + 1.4, lookY + 2.6, 4);
      lamp.target.position.set(pan * 0.5, lookY, 0);

      const span = Math.max(len, Math.min(visW - 1 - zone, 3));   // with few shirts the wardrobe keeps its width
      const total = span + zone, left = -total / 2 - 0.42, mid = zone / 2;   // mid: the middle of the shirts
      const railY = (row) => RAIL_Y + (rows - 1 - row) * ROW, inside = rows * ROW + 0.36;
      shelf.position.y = railY(0) + 0.28;
      rails.forEach((r, k) => { r.visible = k < rows; r.position.y = railY(Math.min(k, rows - 1)); r.scale.y = total + 0.86; });
      ends.forEach((e, k) => { e.position.set((k ? 1 : -1) * (total / 2 + 0.46), inside / 2 - 0.05, -0.16); e.scale.y = inside; });
      const firstPost = zone ? left + zone + 0.02 : -total / 2 - 0.25;
      posts.forEach((p, i) => {
        const x = firstPost + ((total / 2 + 0.25 - firstPost) * i) / 3;
        p.post.position.set(x, inside / 2 - 0.05, -0.4); p.post.scale.y = inside;
        p.arms.forEach((arm, k) => { arm.visible = k < rows; arm.position.x = x; arm.position.y = railY(Math.min(k, rows - 1)); });
      });
      // On a wide page the cup stands under the framed photo; on a phone it stands in front of the
      // middle shirts. Cup and ball keep their place on the bench while you swipe along the rail.
      cup.position.x = zone ? left + zone / 2 : mid - 0.3;
      cup.position.z = zone ? 0.02 : 0.3;
      cup.scale.setScalar(zone ? 1.05 : 1.2);
      ball.position.x = zone ? mid + span * 0.33 : mid + 0.36;

      const ph = live.current.photo?.current;
      if (ph?.canvas && ph.version !== photoSeen) {
        photoSeen = ph.version;
        if (!photoTex || photoTex.image !== ph.canvas) {
          photoTex?.dispose();
          photoTex = new THREE.CanvasTexture(ph.canvas);
          photoTex.colorSpace = THREE.SRGBColorSpace;
          photoTex.anisotropy = aniso;
          photoTex.wrapS = THREE.RepeatWrapping;   // mirrored, so Juul kicks towards the shirts
          photoTex.repeat.x = -1;
          photoMat.map = photoTex;
          photoMat.needsUpdate = true;
        }
        photoTex.needsUpdate = true;
      }
      picture.visible = !!zone && !!photoTex;
      picture.position.set(left + zone / 2, lookY + 0.06, -0.45);
      picture.scale.setScalar(rows === 2 ? 1.5 : 1);

      if (outId !== lastOut) { spin = 0; lastOut = outId; }
      // A shirt you took out comes so close that it fills most of the height (the top half on a phone,
      // where its card covers the bottom); `near` is how far from the camera, as a share of the way to the rail.
      const near = Math.min(0.93, Math.max((wide ? 0.9 : 1.5) / viewH, 0.75 / visW));
      const outZ = dist * (1 - near), outX = pan + (wide ? -0.05 * visW * near : 0), outY = lookY + 0.41 + (wide ? 0 : 0.2 * viewH * near);
      const place = new Map(order.map((id, i) => [id, i]));
      items.forEach((it, id) => {
        const i = place.get(id);
        if (i == null) { it.group.visible = false; it.cur = null; return; }
        const row = Math.floor(i / per), col = i % per;
        const out = id === outId, hov = !out && outId == null && id === hover;
        const sway = still ? 0 : Math.sin(now / 1100 + id * 1.7) * 0.02;
        const to = out
          ? { x: outX, y: outY, z: outZ, ry: spin + (still ? 0 : Math.sin(now / 1500) * 0.16), dim: 1 }
          : { x: mid + (col - (per - 1) / 2) * step, y: railY(row), z: hov ? 0.16 : 0, ry: hov ? 0.25 : HUNG_RY + sway, dim: outId != null ? 0.22 : 1 };
        if (!it.cur) it.cur = { ...to, y: to.y + 0.25 };   // a new shirt drops onto the rail
        const c = it.cur, k = ease(out ? 7 : 9);
        c.x += (to.x - c.x) * k; c.y += (to.y - c.y) * k; c.z += (to.z - c.z) * k; c.ry += (to.ry - c.ry) * k; c.dim += (to.dim - c.dim) * ease(6);
        it.group.visible = true;
        it.group.position.set(c.x, c.y, c.z);
        it.body.rotation.y = c.ry;
        const hung = clamp(1 - c.z / 0.5, 0, 1);            // on the rail the hook stays square to it
        it.hook.rotation.y = c.ry + (Math.PI / 2 - c.ry) * hung;
        it.mats.forEach((m) => m.color.setScalar(c.dim));
        const hm = id === wornId ? wornSteel : steel;
        if (it.hookMeshes[0].material !== hm) it.hookMeshes.forEach((o) => { o.material = hm; });
      });
      roomDim += ((outId != null ? 0.2 : 1) - roomDim) * ease(6);
      dimmable.forEach(({ m, base }) => m.color.copy(base).multiplyScalar(roomDim));

      const tipFor = outId == null ? items.get(hover) : null;
      if (tipFor?.cur && tip) {
        v3.set(tipFor.cur.x, tipFor.cur.y - HOOK - SHIRT_H - 0.05, tipFor.cur.z).project(camera);
        tip.style.transform = `translate(-50%, 0) translate(${((v3.x + 1) / 2) * W}px, ${((1 - v3.y) / 2) * H}px)`;
        tip.textContent = live.current.label(hover);
        tip.style.opacity = 1;
      } else if (tip) tip.style.opacity = 0;
      canvas.style.cursor = outId != null ? "grab" : hover != null ? "pointer" : panMax ? "ew-resize" : "default";

      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      scene.traverse((o) => { o.geometry?.dispose?.(); [].concat(o.material || []).forEach((m) => { m.map?.dispose?.(); m.dispose?.(); }); });
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  if (failed) return fallback;
  return (
    <div ref={boxRef} className="kast3d">
      <canvas ref={canvasRef} aria-hidden="true" />
      <span ref={tipRef} className="kast3d-tip" aria-hidden="true" />
      {/* The same shirts as buttons, for the keyboard and screen readers. */}
      <ul className="sr-only">
        {order.map((id) => (
          <li key={id}>
            <button onFocus={() => { live.current.focusId = id; }} onBlur={() => { live.current.focusId = null; }} onClick={() => onPick(id)}>{label(id)}</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
