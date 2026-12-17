import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import * as topojson from "topojson-client";
import { ISO2_TO_NUM, LAND_NAMEN, CONTINENT_BOUNDS, CONTINENT_COUNTRIES, MAINLAND_BOUNDS } from "@/data/worldMeta";
import { visitedCountrySet, flagSrc } from "@/lib/helpers";
import { t, getLang, countryName } from "@/lib/i18n";

// The map is painted on a canvas, not built as SVG: on a dark phone Samsung
// Internet repaints SVG in its own night mode (whatever colour scheme the page
// declares), which greyed out the flags. Browsers leave canvas pixels alone.

const NUM_TO_ISO2 = Object.fromEntries(Object.entries(ISO2_TO_NUM).map(([iso, n]) => [n, iso]));

function getVisitedNums(vacations) {
  const iso = visitedCountrySet(vacations);
  const set = new Set();
  iso.forEach((c) => { const n = ISO2_TO_NUM[c]; if (n) set.add(n); });
  return set;
}

// Flag pictures, loaded once. The flag files have no width or height, and not
// every browser will paint such an SVG on a canvas, so a size is added first.
const flagCache = new Map();
function loadFlag(src, onReady) {
  let entry = flagCache.get(src);
  if (!entry) {
    entry = { img: null, waiting: [] };
    flagCache.set(src, entry);
    const loading = entry;
    fetch(src)
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.text(); })
      .then((text) => {
        const sized = /<svg[^>]*\swidth=/.test(text) ? text : text.replace("<svg", '<svg width="640" height="480"');
        const img = new Image();
        img.onload = () => { loading.img = img; loading.waiting.splice(0).forEach((fn) => fn()); };
        img.src = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml" }));
      })
      .catch((err) => console.warn("Vlag kon niet laden:", src, err));
  }
  if (!entry.img) entry.waiting.push(onReady);
  return entry;
}

export default function WorldView({ vacations, active, lang }) { // eslint-disable-line no-unused-vars
  const canvasRef = useRef(null);
  const tooltipRef = useRef(null);
  const stateRef = useRef({ worldData: null, projection: null, zoom: null, sel: null });
  const [stats, setStats] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [focus, setFocus] = useState("world");

  useEffect(() => {
    if (!active || loaded) return;
    // Bundled with the site (public/data) so the view also works offline or
    // when a CDN is blocked.
    // 50m detail: the coarser 110m file has no Monaco, Liechtenstein, San Marino,
    // Vatican, Andorra or Malta at all, so those could never light up.
    fetch(import.meta.env.BASE_URL + "data/countries-50m.json")
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json(); })
      .then((data) => { stateRef.current.worldData = data; drawWorldMap(data); setLoaded(true); })
      .catch((err) => { console.warn("Wereldkaart kon niet laden:", err); setError("worldMapError"); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // A canvas does not stretch or recolour by itself: rebuild it when its box
  // changes size, and repaint it when the theme changes.
  useEffect(() => {
    if (!loaded || !active) return;
    const el = canvasRef.current;
    let frame = 0;
    const later = (fn) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fn); };
    const resized = new ResizeObserver(() => later(() => {
      const s = stateRef.current;
      if (!el.clientWidth || !el.clientHeight || (el.clientWidth === s.W && el.clientHeight === s.H)) return;
      drawWorldMap(s.worldData);
    }));
    resized.observe(el);
    const repaint = () => later(() => stateRef.current.render?.());
    const themed = new MutationObserver(repaint);
    themed.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", repaint);
    return () => { cancelAnimationFrame(frame); resized.disconnect(); themed.disconnect(); mq?.removeEventListener?.("change", repaint); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, active]);

  function drawWorldMap(world) {
    const visited = getVisitedNums(vacations);
    const el = canvasRef.current;
    const prev = stateRef.current;
    // Everything is laid out in screen pixels. `unit` is the size of one step of
    // the 960-wide drawing the map was designed on, so line widths and size
    // limits below stay the same on every screen.
    const W = el.clientWidth || 960, H = el.clientHeight || 500;
    const unit = Math.min(W / 960, H / Math.max(500, 960 * (H / W)));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    el.width = Math.round(W * dpr);
    el.height = Math.round(H * dpr);
    const ctx = el.getContext("2d");
    const projection = d3.geoNaturalEarth1().scale(153 * unit).translate([W / 2, H / 2]);
    const pathGen = d3.geoPath().projection(projection);
    const shape = (geo) => new Path2D(pathGen(geo) || "");
    const countries = topojson.feature(world, world.objects.countries);
    const borders = topojson.mesh(world, world.objects.countries, (a, b) => a !== b);

    const sel = d3.select(el);
    // Keep the view inside the globe, so zooming in never shows the empty
    // space above the Arctic (a wide band on portrait phones).
    const sphereBounds = pathGen.bounds({ type: "Sphere" });
    const zoom = d3.zoom().scaleExtent([1, 14]).extent([[0, 0], [W, H]]).translateExtent(sphereBounds).on("zoom", () => render());

    const spherePath = shape({ type: "Sphere" });
    const gridPath = shape(d3.geoGraticule()());
    const bordersPath = shape(borders);

    function centroid(ring) {
      let lx = 0, ly = 0;
      ring.forEach(([x, y]) => { lx += x; ly += y; });
      return [lx / ring.length, ly / ring.length];
    }

    let hideTimer = 0;
    function nameOf(id) {
      const iso = NUM_TO_ISO2[id];
      if (getLang() === "en" && iso) return countryName(iso);
      return LAND_NAMEN[id] || (iso ? countryName(iso) : "");
    }
    function showName(e, id, isVis, forMs) {
      const name = nameOf(id), tip = tooltipRef.current;
      if (!name || !tip) return;
      tip.textContent = name + (isVis ? " ✓" : "");
      tip.style.opacity = "1";
      tip.style.left = e.clientX + 14 + "px";
      tip.style.top = e.clientY - 36 + "px";
      clearTimeout(hideTimer);
      if (forMs) hideTimer = setTimeout(hideName, forMs);
    }
    function hideName() { if (tooltipRef.current) tooltipRef.current.style.opacity = "0"; }

    // Land: one shape to paint, plus a piece per country to find what the
    // pointer is on. Visited countries are shown by the flags on top.
    const landPath = new Path2D();
    const pieces = [];
    function addPiece(geom, id, isVis) {
      const feat = { type: "Feature", geometry: geom };
      const d = pathGen(feat);
      if (!d) return;
      const path = new Path2D(d);
      landPath.addPath(path);
      pieces.push({ path, bounds: pathGen.bounds(feat), id, isVis });
    }

    countries.features.forEach((feat) => {
      const id = +feat.id;
      const isVis = visited.has(id);
      const bounds = MAINLAND_BOUNDS[id];
      const geom = feat.geometry;
      if (!isVis || !bounds || geom?.type !== "MultiPolygon") { addPiece(geom, id, isVis); return; }
      const main = [], over = [];
      geom.coordinates.forEach((poly) => {
        const c = centroid(poly[0]);
        (c[0] >= bounds.minLon && c[0] <= bounds.maxLon && c[1] >= bounds.minLat && c[1] <= bounds.maxLat ? main : over).push(poly);
      });
      if (main.length) addPiece({ type: "MultiPolygon", coordinates: main }, id, true);
      if (over.length) addPiece({ type: "MultiPolygon", coordinates: over }, id, false);
    });

    // Flags: each visited country's flag, cut to the country's outline.
    // The mainland (the largest piece and what lies near it) shares one flag;
    // every far-away piece (Svalbard, the Canaries) gets its own, so a flag is
    // never stretched across an ocean and no piece is left without one.
    // Pieces the map leaves unvisited (French Guiana) get no flag either.
    let frame = 0;
    const renderSoon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (stateRef.current.render === render) render(); }); };
    const flags = [];
    countries.features.filter((f) => visited.has(+f.id)).forEach((f) => {
      const id = +f.id, src = flagSrc(NUM_TO_ISO2[id]);
      if (!src || !f.geometry) return;
      const mb = MAINLAND_BOUNDS[id];
      const polys = (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates]).filter((poly) => {
        if (!mb) return true;
        const c = centroid(poly[0]);
        return c[0] >= mb.minLon && c[0] <= mb.maxLon && c[1] >= mb.minLat && c[1] <= mb.maxLat;
      });
      if (!polys.length) return;
      const feats = polys.map((c) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: c } }));
      const main = feats.reduce((a, b) => (d3.geoArea(b) > d3.geoArea(a) ? b : a));
      const [[mx0, my0], [mx1, my1]] = pathGen.bounds(main);
      const padX = (mx1 - mx0) * 0.25, padY = (my1 - my0) * 0.25;
      // The mainland shares its flag only with small islands just off its coast.
      // Every sizeable separate piece (Sicily, Sardinia, Crete, European Turkey,
      // Svalbard) and every far-away one gets a whole flag of its own.
      const withMain = [main], own = [];
      feats.forEach((p) => {
        if (p === main) return;
        const [[x0, y0], [x1, y1]] = pathGen.bounds(p);
        const [cx, cy] = pathGen.centroid(p);
        const small = Math.max(x1 - x0, y1 - y0) < 2 * unit;
        const close = cx >= mx0 - padX && cx <= mx1 + padX && cy >= my0 - padY && cy <= my1 + padY;
        (small && close ? withMain : own).push(p);
      });
      const picture = loadFlag(src, renderSoon);
      const FLAG_RATIO = 4 / 3, MAX_STRETCH = 1.8;
      const addFlag = (geom) => {
        const d = pathGen(geom);
        if (!d) return;
        const [[x0, y0], [x1, y1]] = pathGen.bounds(geom);
        const w = x1 - x0 + unit, h = y1 - y0 + unit; // a hair larger, so no sliver stays uncovered
        // Show the whole flag: stretch it to the piece's box (up to MAX_STRETCH),
        // and only crop what is left after that, so emblems like Turkey's
        // crescent or Norway's cross stay in view on wide or tall countries.
        let iw = w, ih = h;
        const boxRatio = w / h;
        if (boxRatio > FLAG_RATIO * MAX_STRETCH) ih = w / (FLAG_RATIO * MAX_STRETCH);
        else if (boxRatio < FLAG_RATIO / MAX_STRETCH) iw = h * (FLAG_RATIO / MAX_STRETCH);
        flags.push({ path: new Path2D(d), picture, x: x0 - unit / 2 - (iw - w) / 2, y: y0 - unit / 2 - (ih - h) / 2, iw, ih });
      };
      addFlag({ type: "Feature", geometry: { type: "MultiPolygon", coordinates: withMain.map((p) => p.geometry.coordinates) } });
      own.forEach(addFlag);
    });

    // Countries too small to see as a shape at world view (Monaco, Andorra,
    // Liechtenstein, Vatican City, Malta, ...; Luxembourg is just big enough) get a dot: red when
    // visited, grey when not. Only countries the counter counts, so overseas
    // islands and territories don't clutter the map; bigger ones stay shapes.
    const counted = new Set(Object.values(CONTINENT_COUNTRIES).flat().map((iso) => ISO2_TO_NUM[iso]).filter(Boolean));
    // Size per country across all its pieces: the map data gives some remote
    // islands their country's code (Ashmore Reef is "Australia"), and those
    // must not count as a tiny country.
    const sizeOf = (f) => { const [[x0, y0], [x1, y1]] = pathGen.bounds(f); return Math.max(x1 - x0, y1 - y0); };
    const biggest = new Map();
    countries.features.forEach((f) => biggest.set(+f.id, Math.max(biggest.get(+f.id) || 0, sizeOf(f))));
    const dots = countries.features
      .filter((f) => counted.has(+f.id) && biggest.get(+f.id) < 1.5 * unit)
      .map((f) => ({ id: +f.id, isVis: visited.has(+f.id), at: pathGen.centroid(f) }))
      .sort((a, b) => a.isVis - b.isVis); // red dots on top
    const dotRadius = (dot) => (dot.isVis ? 5.5 : 4); // screen pixels, whatever the zoom

    // Colours come from CSS variables (index.css) so the map follows dark mode.
    function render() {
      const css = getComputedStyle(el);
      const colour = (name) => css.getPropertyValue(name).trim();
      const tr = d3.zoomTransform(el), k = tr.k;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * tr.x, dpr * tr.y);
      ctx.lineJoin = "round";

      ctx.fillStyle = colour("--world-water"); ctx.fill(spherePath);
      ctx.strokeStyle = colour("--world-border"); ctx.lineWidth = 0.6 * unit; ctx.stroke(spherePath);
      ctx.strokeStyle = colour("--world-grid"); ctx.lineWidth = 0.35 * unit; ctx.stroke(gridPath);
      ctx.fillStyle = colour("--world-land"); ctx.fill(landPath);
      ctx.strokeStyle = colour("--world-border"); ctx.lineWidth = 0.45 * unit; ctx.stroke(bordersPath);

      ctx.strokeStyle = colour("--world-flag-edge"); ctx.lineWidth = 0.8 / k; // same thin edge at every zoom
      flags.forEach((flag) => {
        if (flag.picture.img) {
          ctx.save();
          ctx.clip(flag.path);
          ctx.drawImage(flag.picture.img, flag.x, flag.y, flag.iw, flag.ih);
          ctx.restore();
        }
        ctx.stroke(flag.path);
      });

      const pin = colour("--pin"), small = colour("--world-small");
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.5 / k;
      dots.forEach((dot) => {
        ctx.beginPath();
        ctx.arc(dot.at[0], dot.at[1], dotRadius(dot) / k, 0, 2 * Math.PI);
        ctx.fillStyle = dot.isVis ? pin : small;
        ctx.fill(); ctx.stroke();
      });
    }

    // What lies under a point of the screen: a dot first, then a country.
    function countryAt(e) {
      const [sx, sy] = d3.pointer(e, el);
      const tr = d3.zoomTransform(el);
      for (let i = dots.length - 1; i >= 0; i--) {
        const [dx, dy] = tr.apply(dots[i].at);
        if (Math.hypot(sx - dx, sy - dy) <= dotRadius(dots[i]) + 3) return dots[i];
      }
      const [x, y] = tr.invert([sx, sy]);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const hit = pieces.find((p) => x >= p.bounds[0][0] && x <= p.bounds[1][0] && y >= p.bounds[0][1] && y <= p.bounds[1][1] && ctx.isPointInPath(p.path, x, y));
      ctx.restore();
      return hit;
    }
    sel.call(zoom)
      .on("mousemove.name", (e) => { const hit = countryAt(e); if (hit) showName(e, hit.id, hit.isVis); else hideName(); })
      .on("mouseleave.name", hideName)
      // Touch screens get no hover: a tap shows the name for a moment.
      .on("click.name", (e) => { const hit = countryAt(e); if (hit) showName(e, hit.id, hit.isVis, 1800); });

    stateRef.current = { ...prev, projection, zoom, sel, W, H, render };

    if (prev.projection) {
      // Rebuilt after a resize: keep looking at the same place, as far in.
      const old = d3.zoomTransform(el);
      const centre = prev.projection.invert(old.invert([prev.W / 2, prev.H / 2]));
      const p = centre && projection(centre);
      const next = p && p.every(Number.isFinite) ? d3.zoomIdentity.translate(W / 2 - old.k * p[0], H / 2 - old.k * p[1]).scale(old.k) : d3.zoomIdentity;
      sel.call(zoom.transform, zoom.constrain()(next, [[0, 0], [W, H]], zoom.translateExtent()));
    } else {
      computeStats(visited);
      // 20 of the 21 countries are in Europe: on a phone, start there.
      if (W < 640) zoomToContinent("Europa", false);
    }
    render();
  }

  function computeStats(visitedNums) {
    const visitedIso2 = new Set();
    Object.entries(ISO2_TO_NUM).forEach(([iso, num]) => { if (visitedNums.has(num)) visitedIso2.add(iso); });
    let totalAll = 0, visitedAll = 0;
    const contStats = {};
    Object.entries(CONTINENT_COUNTRIES).forEach(([cont, arr]) => {
      const vis = arr.filter((c) => visitedIso2.has(c)).length;
      contStats[cont] = { visited: vis, total: arr.length };
      totalAll += arr.length; visitedAll += vis;
    });
    setStats({ visitedAll, totalAll, contStats });
  }

  function zoomToContinent(cont, animate = true) {
    const { projection, zoom, sel, W, H } = stateRef.current;
    if (!projection || !zoom || !sel) return;
    setFocus(cont);
    const target = animate ? sel.transition().duration(cont === "world" ? 600 : 750) : sel;
    if (cont === "world") { target.call(zoom.transform, d3.zoomIdentity); return; }
    const bounds = CONTINENT_BOUNDS[cont];
    if (!bounds) return;
    const corners = [[bounds[0][0], bounds[0][1]], [bounds[1][0], bounds[0][1]], [bounds[1][0], bounds[1][1]], [bounds[0][0], bounds[1][1]]];
    const proj = corners.map((c) => projection(c));
    const xs = proj.map((p) => p[0]), ys = proj.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const scale = Math.min(14, 0.88 * Math.min(W / (x1 - x0), H / (y1 - y0)));
    const tx = W / 2 - scale * (x0 + x1) / 2, ty = H / 2 - scale * (y0 + y1) / 2;
    // zoom.transform applies a transform as-is, so clamp it to the globe ourselves
    // (the same clamp dragging and pinching get).
    const clamped = zoom.constrain()(d3.zoomIdentity.translate(tx, ty).scale(scale), [[0, 0], [W, H]], zoom.translateExtent());
    target.call(zoom.transform, clamped);
  }


  return (
    <div className="flex flex-col overflow-hidden wall-bg h-full">
      <div className="flex-1 min-h-0 overflow-hidden relative">
        <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing bg-[var(--world-water)] touch-none" role="img" aria-label={t("worldMapLabel")} />
        {error && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-ink-2">{t(error)}</div>
        )}
      </div>

      {/* One bar: the total on the left, continents to zoom to on the right. */}
      <div className="flex items-center gap-x-5 gap-y-1 py-2.5 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pb-[max(.625rem,env(safe-area-inset-bottom))] border-t border-line bg-paper/80 shrink-0 min-w-0">
        {stats && (
          <>
            <p className="m-0 text-[13px] text-ink-2 tabular-nums whitespace-nowrap shrink-0">
              <strong className="text-ink font-semibold">{stats.visitedAll}</strong> {t("ofCountries", stats.totalAll)}
            </p>
            <nav className="flex gap-4 overflow-x-auto text-[13px] tabular-nums min-w-0 sm:ml-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label={t("zoomToContinent")}>
              <ContinentLink active={focus === "world"} onClick={() => zoomToContinent("world")} label={t("world")} />
              {Object.entries(stats.contStats).map(([cont, s]) => (
                <ContinentLink key={cont} active={focus === cont} onClick={() => zoomToContinent(cont)} label={t("continents")[cont] || cont} visited={s.visited} total={s.total} />
              ))}
            </nav>
          </>
        )}
      </div>

      <div
        ref={tooltipRef}
        className="fixed bg-paper border border-line rounded-md px-2.5 py-1 text-xs text-ink pointer-events-none opacity-0 transition-opacity shadow-md z-[9999] whitespace-nowrap"
      />
    </div>
  );
}

function ContinentLink({ active, onClick, label, visited, total }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`py-1 whitespace-nowrap shrink-0 underline-offset-4 decoration-2 transition-colors ${
        active ? "text-ink underline decoration-pin" : "text-ink-2 hover:text-ink hover:underline decoration-line-h"
      }`}
    >
      {label}{total ? <span className="text-pencil"> {visited}/{total}</span> : null}
    </button>
  );
}
