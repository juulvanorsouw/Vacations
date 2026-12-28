import { useEffect, useRef, useState } from "react";
import photoUrl from "@/assets/paspop/juul.webp";
import mapUrl from "@/assets/paspop/shirt-map.png";
import { shirtSlug } from "@/data/shirts";
import { t } from "@/lib/i18n";

// The dress-up photo: Juul in action, wearing whichever shirt is picked.
// A shirt with own: true shows the photo as it was taken. A shirt with a picture in
// assets/paspop/shirts/ (same file name as its shirt photo) shows that picture: the same photo with
// that shirt put on by an image model, 1600 × 1300 like juul.webp. Any other shirt is recoloured on
// the photo with the club's colours and pattern; the stripes and folds come from the real shirt.
//
// juul.webp is 1600 × 1300 and the shirt sits in BOX. It is cut from juul-basis.png (1777 × 2000,
// starting at 100, 400), the full photo kept as the source for making pictures of the other shirts. shirt-map.png holds two tiles of BOX size:
//   left  R = stripe (0 white stripe .. 255 green stripe), G = sleeve, B = shirt mask
//   right R = shade of the cloth (128 = neutral)
const VIEW = { x: 0, y: 0, w: 1600, h: 1300 };
const BOX = { x: 992, y: 188, w: 460, h: 506 };
const FADE_MS = 260;

const FITTED_FILES = import.meta.glob("../assets/paspop/shirts/*.{jpg,jpeg,png,webp,avif}", { eager: true, query: "?url", import: "default" });
const FITTED = Object.fromEntries(Object.entries(FITTED_FILES).map(([path, url]) => [path.split("/").pop().replace(/\.[^.]+$/, "").toLowerCase(), url]));

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error(src));
  img.src = src;
});

/** The shirt as its own picture: club colours on the real stripes, shaded by the real folds. */
function drawShirt(shirt, mapPx, shadePx) {
  const main = rgb(shirt.colors[0]), second = rgb(shirt.colors[1] || shirt.colors[0]), trim = rgb(shirt.colors[2] || shirt.colors[1] || shirt.colors[0]);
  const c = document.createElement("canvas");
  c.width = BOX.w; c.height = BOX.h;
  const g = c.getContext("2d"), img = g.createImageData(BOX.w, BOX.h), d = img.data;
  const p = shirt.pattern;
  for (let y = 0; y < BOX.h; y++) {
    for (let x = 0; x < BOX.w; x++) {
      const i = (y * BOX.w + x) * 4, mask = mapPx[i + 2];
      if (!mask) continue;
      const stripe = mapPx[i] / 255, sleeve = mapPx[i + 1] / 255, shade = shadePx[i] / 128;
      let body = main, sleeveCol = main;
      if (p === "stripes") body = mix(second, main, stripe);
      else if (p === "hoops") body = Math.floor(y / 27) % 2 ? second : main;
      else if (p === "halves") body = x > 230 ? second : main;
      else if (p === "band") body = x > 203 && x < 257 ? second : main;
      else if (p === "hband") body = y >= 200 && y < 262 ? second : y >= 262 && y < 272 ? trim : main;
      else if (p === "sleeves") sleeveCol = second;
      const col = mix(body, sleeveCol, sleeve);
      for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, col[k] * shade * 0.93 + 16 * shade);
      d[i + 3] = mask;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// compact: only the photo and what Juul is wearing, for the corner of the wardrobe.
// onPaint(canvas) is called every time the photo is repainted, for whoever shows it somewhere else.
export default function Paspop({ shirt, meta, onDetails, onPaint, compact = false }) {
  const canvasRef = useRef(null);
  const res = useRef(null);          // { photo, mapPx, shadePx } once loaded
  const layers = useRef(new Map());  // shirt id → { src, x, y }: a fitted picture or a drawn shirt
  const shown = useRef(null);        // the layer on screen (null = the real photo)
  const raf = useRef(0);
  const painted = useRef(null);
  painted.current = onPaint;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    Promise.all([loadImage(photoUrl), loadImage(mapUrl)]).then(([photo, map]) => {
      if (gone) return;
      const c = document.createElement("canvas");
      c.width = BOX.w * 2; c.height = BOX.h;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(map, 0, 0);
      res.current = { photo, mapPx: g.getImageData(0, 0, BOX.w, BOX.h).data, shadePx: g.getImageData(BOX.w, 0, BOX.w, BOX.h).data };
      setReady(true);
    }).catch(() => { if (!gone) setFailed(true); });
    return () => { gone = true; cancelAnimationFrame(raf.current); };
  }, []);

  useEffect(() => {
    if (!ready || !canvasRef.current) return;
    const { photo, mapPx, shadePx } = res.current;
    const ctx = canvasRef.current.getContext("2d");
    let gone = false;
    const show = (next) => {
      if (gone) return;
      const prev = shown.current;
      shown.current = next;
      const put = (layer, alpha) => {
        if (!layer || alpha <= 0) return;
        ctx.globalAlpha = alpha;
        ctx.drawImage(layer.src, layer.x, layer.y);
        ctx.globalAlpha = 1;
      };
      const paint = (k) => {
        ctx.drawImage(photo, -VIEW.x, -VIEW.y);
        if (next) { put(prev, 1); put(next, k); } else put(prev, 1 - k);
        painted.current?.(canvasRef.current);
      };
      cancelAnimationFrame(raf.current);
      if (prev === next || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { paint(1); return; }
      const start = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - start) / FADE_MS);
        paint(k);
        if (k < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    };
    const keep = (layer) => { layers.current.set(shirt.id, layer); return layer; };
    const coloured = () => keep({ src: drawShirt(shirt, mapPx, shadePx), x: BOX.x - VIEW.x, y: BOX.y - VIEW.y });
    const fitted = FITTED[shirtSlug(shirt)];
    if (shirt.own) show(null);
    else if (layers.current.has(shirt.id)) show(layers.current.get(shirt.id));
    else if (fitted) loadImage(fitted).then((img) => show(keep({ src: img, x: -VIEW.x, y: -VIEW.y })), () => show(coloured()));
    else show(coloured());
    return () => { gone = true; };
  }, [ready, shirt]);

  return (
    <div className="paspop">
      {failed
        ? <img src={photoUrl} alt={t("paspopAlt", shirt.club)} className="paspop-photo" />
        : <canvas ref={canvasRef} width={VIEW.w} height={VIEW.h} role="img" aria-label={t("paspopAlt", shirt.club)} className="paspop-photo" />}
      <div className="paspop-text px-1 pt-2.5" aria-live="polite">
        <p className="m-0 text-[11px] tracking-[.09em] uppercase text-pencil font-bold">{t("paspopWearing")}</p>
        <p className="m-0 font-hand font-bold text-[26px] leading-[1.05] [overflow-wrap:anywhere]">{shirt.club}</p>
        <p className="m-0 text-xs text-ink-2 tabular-nums">{meta}</p>
        {!compact && <p className="m-0 mt-1.5 text-xs text-pencil">{shirt.own ? t("paspopReal") : FITTED[shirtSlug(shirt)] ? t("paspopFitted") : t("paspopColoured")}</p>}
      </div>
      {!compact && <button onClick={onDetails} className="mt-2.5 mx-1 mb-1 inline-flex items-center h-[34px] px-3.5 rounded-full bg-ink text-paper text-[13px] font-medium hover:opacity-90">{t("paspopDetails")}</button>}
    </div>
  );
}
