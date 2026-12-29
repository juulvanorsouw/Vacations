import { useEffect, useId, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import * as topojson from "topojson-client";
import { SHIRTS, STADIUMS, COUNTRY_NAMES, shirtSlug } from "@/data/shirts";
import { t, getLang, locale, countryName } from "@/lib/i18n";
import Paspop from "@/components/Paspop";
import Wardrobe3D from "@/components/Wardrobe3D";

const TYPES = ["home", "away", "third", "keeper", "special", "retro", "other"];
const TYPE_KEY = { home: "typeHome", away: "typeAway", third: "typeThird", keeper: "typeKeeper", special: "typeSpecial", other: "typeOther", retro: "typeRetro" };

// Items in the "other" group may have no season and no stadium.
const seasonLabel = (s) => s.season || (!s.year ? "" : s.national ? String(s.year) : `${s.year}/${String((s.year + 1) % 100).padStart(2, "0")}`);
const metaLabel = (s) => [seasonLabel(s), t(TYPE_KEY[s.type])].filter(Boolean).join(" · ");
const capOf = (s) => STADIUMS[s.stadium]?.capacity || 0;
const landLabel = (code) => COUNTRY_NAMES[code]?.[getLang()] || countryName(code);
const cityLabel = (st) => (getLang() === "en" && st.cityEn) || st.city;
const fmt = (n) => new Intl.NumberFormat(locale()).format(n);
const OWN_ID = SHIRTS.find((s) => s.own)?.id ?? 0;
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// ── The shirt itself: its photo when there is one, otherwise drawn in club colours. ──
// Pictures dropped into src/assets/shirts/, keyed by file name without extension.
const PHOTO_FILES = import.meta.glob("../assets/shirts/*.{jpg,jpeg,png,webp,avif}", { eager: true, query: "?url", import: "default" });
const PHOTOS = Object.fromEntries(Object.entries(PHOTO_FILES).map(([path, url]) => [path.split("/").pop().replace(/\.[^.]+$/, "").toLowerCase(), url]));

const SHAPE = "M38 8 20 14 4 34 18 48 28 40V102H92V40l10 8 14-14-16-20-18-6Q60 22 38 8Z";
const photoOf = (shirt) => (shirt.photo ? import.meta.env.BASE_URL + shirt.photo : PHOTOS[shirtSlug(shirt)]);
function ShirtArt({ shirt }) {
  const clip = "sc" + useId().replace(/:/g, "");
  const photo = photoOf(shirt);
  if (photo) return <img className="shirt-photo" src={photo} alt="" loading="lazy" />;
  const [a, b, trim] = shirt.colors;
  const marks = [];
  if (shirt.pattern === "stripes") for (let x = 5; x < 120; x += 20) marks.push(<rect key={x} x={x} y="0" width="10" height="110" fill={b} />);
  if (shirt.pattern === "hoops") for (let y = 14; y < 110; y += 20) marks.push(<rect key={y} x="0" y={y} width="120" height="10" fill={b} />);
  if (shirt.pattern === "halves") marks.push(<rect key="h" x="60" y="0" width="60" height="110" fill={b} />);
  if (shirt.pattern === "band") marks.push(<rect key="b" x="47" y="0" width="26" height="110" fill={b} />);
  if (shirt.pattern === "hband") marks.push(<rect key="hb" x="0" y="46" width="120" height="18" fill={b} />);
  if (shirt.pattern === "sleeves") marks.push(<rect key="l" x="0" y="0" width="28" height="110" fill={b} />, <rect key="r" x="92" y="0" width="28" height="110" fill={b} />);
  return (
    <svg viewBox="0 0 120 110" aria-hidden="true" className="block w-full h-auto">
      <clipPath id={clip}><path d={SHAPE} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="120" height="110" fill={a} />
        {marks}
      </g>
      <path d="M38 8Q60 22 82 8" fill="none" stroke={trim || b} strokeWidth="3.5" strokeLinecap="round" />
      <path d={SHAPE} fill="none" stroke="var(--shirt-edge)" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

// What the 3D wardrobe needs of every shirt: its picture and the colour of its cloth.
// A photo of the back is the same file name with -back behind it.
// The same photos as scripts/shirts.mjs prepared them for the wardrobe: cut out, the back fitted to
// the front. A shirt with its own `photo` path, or one the script could not prepare, has none.
const READY_FILES = import.meta.glob("../assets/shirts-ready/*.webp", { eager: true, query: "?url", import: "default" });
const READY = Object.fromEntries(Object.entries(READY_FILES).map(([p, url]) => [p.split("/").pop().replace(/\.webp$/, "").toLowerCase(), url]));
const readyOf = (s, side = "") => (s.photo ? undefined : READY[shirtSlug(s) + side]);
const RAIL = SHIRTS.map((s) => ({ id: s.id, url: photoOf(s), back: PHOTOS[shirtSlug(s) + "-back"], ready: readyOf(s), readyBack: readyOf(s, "-back"), color: s.colors[0] }));

function Pitch() {
  return (
    <svg viewBox="0 0 220 140" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" className="block w-full max-w-[220px] text-pin mb-3">
      <rect x="3" y="3" width="214" height="134" rx="34" strokeWidth="5" opacity=".28" />
      <rect x="24" y="22" width="172" height="96" /><path d="M110 22v96" /><circle cx="110" cy="70" r="15" />
      <rect x="24" y="44" width="26" height="52" /><rect x="170" y="44" width="26" height="52" />
      <rect x="24" y="58" width="9" height="24" /><rect x="187" y="58" width="9" height="24" />
    </svg>
  );
}

// A real photo of the ground when Wikipedia has one, the pitch drawing otherwise.
function StadiumPhoto({ st }) {
  const [broken, setBroken] = useState(false);
  if (!st.photo || broken) return <Pitch />;
  return (
    <figure className="m-0 mb-3">
      <img src={st.photo} alt={st.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="block w-full aspect-[16/10] max-h-[260px] object-cover rounded-md bg-cream" />
      <figcaption className="mt-1 text-[11px] text-pencil">
        <a href={st.photoPage || `https://en.wikipedia.org/wiki/${encodeURIComponent(st.wiki)}`} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">{t("photoCredit")}</a>
      </figcaption>
    </figure>
  );
}

function Facts({ rows }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px] m-0 mb-3 tabular-nums">
      {rows.filter(Boolean).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-pencil">{k}</dt>
          <dd className="m-0">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// ── Stadium map: d3 on the same country outlines as the world view. ──
function StadiumMap({ active, counts, selected, onSelect, apiRef }) {
  const svgRef = useRef(null);
  const inner = useRef(null);
  const [failed, setFailed] = useState(false);
  const live = useRef({});
  live.current = { counts, selected, onSelect };

  function paint() {
    if (!inner.current) return;
    const { counts, selected } = live.current;
    inner.current.pins.each(function (d) {
      const n = counts.get(d.key) || 0, sel = selected === d.key, g = d3.select(this);
      g.classed("off", n === 0).classed("sel", sel);
      g.select("circle").attr("r", sel ? 11 : n > 1 ? 9 : 6.5);
      g.select(".n").text(n > 1 ? n : "");
    });
    inner.current.pins.filter((d) => d.key === selected).raise();
  }

  // Built the first time the tab is shown, because it needs the box's real size.
  useEffect(() => {
    if (!active || inner.current) return;
    const el = svgRef.current, W = el.clientWidth || 900, H = el.clientHeight || 560;
    const svg = d3.select(el).attr("viewBox", `0 0 ${W} ${H}`);
    const proj = d3.geoNaturalEarth1().scale(Math.min(W / 5.6, H / 2.9)).translate([W / 2, H / 2]);
    const path = d3.geoPath(proj);
    const root = svg.append("g");
    root.append("path").attr("class", "sphere").attr("d", path({ type: "Sphere" }));
    root.append("path").attr("class", "grat").attr("d", path(d3.geoGraticule10()));
    const gLand = root.append("g"), gPins = root.append("g");
    const pts = Object.entries(STADIUMS).map(([key, st]) => { const [x, y] = proj([st.lon, st.lat]); return { key, st, x, y }; });
    let k = 1;
    const place = () => gPins.selectAll("g.pin").attr("transform", (d) => `translate(${d.x},${d.y}) scale(${1 / k})`);
    const zoom = d3.zoom().scaleExtent([1, 80]).translateExtent([[0, 0], [W, H]])
      .on("zoom", (e) => { k = e.transform.k; root.attr("transform", e.transform); place(); });
    svg.call(zoom).on("dblclick.zoom", null);
    const pins = gPins.selectAll("g.pin").data(pts).join("g").attr("class", "pin").attr("tabindex", 0).attr("role", "button")
      .attr("aria-label", (d) => `${d.st.name}, ${d.st.city}`)
      .on("click", (e, d) => live.current.onSelect(d.key))
      .on("keydown", (e, d) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); live.current.onSelect(d.key); } });
    pins.append("circle");
    pins.append("text").attr("class", "n");
    pins.append("text").attr("class", "lbl").attr("x", 14).attr("y", 4).text((d) => d.st.name);
    place();

    const go = (tf, anim) => (anim && !reducedMotion() ? svg.transition().duration(900) : svg).call(zoom.transform, tf);
    const box = (lon0, lat0, lon1, lat1, anim) => {
      const [x0, y1] = proj([lon0, lat0]), [x1, y0] = proj([lon1, lat1]);
      const s = Math.min(80, 0.94 / Math.max((x1 - x0) / W, (y1 - y0) / H));
      go(d3.zoomIdentity.translate(W / 2, H / 2).scale(s).translate(-(x0 + x1) / 2, -(y0 + y1) / 2), anim);
    };
    const fly = (key, anim = true) => {
      const d = pts.find((p) => p.key === key);
      if (d) go(d3.zoomIdentity.translate(W / 2, H / 2).scale(Math.max(k, 14)).translate(-d.x, -d.y), anim);
    };
    inner.current = { pins };
    apiRef.current = {
      fly,
      europe: (anim = true) => box(-11, 35, 31, 59, anim),
      world: () => go(d3.zoomIdentity, true),
      zoomBy: (f) => (reducedMotion() ? svg : svg.transition().duration(250)).call(zoom.scaleBy, f),
    };
    if (live.current.selected) fly(live.current.selected, false); else apiRef.current.europe(false);
    paint();

    fetch(import.meta.env.BASE_URL + "data/countries-50m.json")
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((world) => {
        const feats = topojson.feature(world, world.objects.countries).features;
        const home = new Set();
        Object.values(STADIUMS).forEach((st) => { const f = feats.find((f) => d3.geoContains(f, [st.lon, st.lat])); if (f) home.add(f); });
        gLand.selectAll("path").data(feats).join("path").attr("class", (f) => "landp" + (home.has(f) ? " has" : "")).attr("d", path);
      })
      .catch(() => setFailed(true));
  }, [active]);

  useEffect(paint, [counts, selected, active]);

  const ctl = "min-w-[34px] h-[34px] px-2 rounded-lg bg-paper border border-line-h text-[13px] font-medium shadow-[var(--shadow-sm)] hover:bg-cream";
  return (
    <div className="relative rounded-[10px] overflow-hidden border border-line-h shadow-[var(--shadow-sm)] h-[56vh] min-h-[340px] lg:h-[min(68vh,620px)]" style={{ background: "var(--world-water)" }}>
      <svg ref={svgRef} className="st-map" role="group" aria-label={t("stadiumMapLabel")} />
      <div className="absolute right-2.5 top-2.5 flex flex-col gap-1.5">
        <button className={ctl} aria-label={t("zoomIn")} onClick={() => apiRef.current?.zoomBy(1.8)}>+</button>
        <button className={ctl} aria-label={t("zoomOut")} onClick={() => apiRef.current?.zoomBy(1 / 1.8)}>−</button>
        <button className={ctl} onClick={() => apiRef.current?.europe()}>{t("continents").Europa}</button>
        <button className={ctl} onClick={() => apiRef.current?.world()}>{t("world")}</button>
      </div>
      {failed && <p className="absolute left-2.5 bottom-2.5 m-0 text-xs text-ink-2 bg-paper px-2 py-1 rounded-md">{t("worldMapError")}</p>}
    </div>
  );
}

export default function ShirtsView({ view, onViewChange }) {
  const [q, setQ] = useState("");
  const [land, setLand] = useState("");
  const [brand, setBrand] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState("club");
  const [sel, setSel] = useState(null);
  const [detailId, setDetailId] = useState(null);
  const [wornId, setWornId] = useState(OWN_ID);
  const mapApi = useRef(null);
  const lastFocus = useRef(null);
  const photo = useRef({ canvas: null, version: 0 });   // the dress-up photo, for the frame in the wardrobe
  const lang = getLang();

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const out = SHIRTS.filter((s) => {
      const st = STADIUMS[s.stadium] || {};
      if (land && s.country !== land) return false;
      if (brand && s.brand !== brand) return false;
      if (type && s.type !== type) return false;
      if (needle && ![s.club, landLabel(s.country), s.brand, s.player, st.name, st.city, st.cityEn].join(" ").toLowerCase().includes(needle)) return false;
      return true;
    });
    const name = (a, b) => a.club.localeCompare(b.club, lang);
    const by = {
      club: (a, b) => name(a, b) || (b.year || 0) - (a.year || 0),
      new: (a, b) => (b.year || 0) - (a.year || 0) || name(a, b),
      old: (a, b) => (a.year || 9999) - (b.year || 9999) || name(a, b),
      cap: (a, b) => capOf(b) - capOf(a) || name(a, b),
    }[sort];
    return out.sort(by);
  }, [q, land, brand, type, sort, lang]);

  const counts = useMemo(() => {
    const m = new Map();
    list.forEach((s) => { if (s.stadium) m.set(s.stadium, (m.get(s.stadium) || 0) + 1); });
    return m;
  }, [list]);
  useEffect(() => { if (sel && !counts.has(sel)) setSel(null); }, [counts, sel]);

  const tally = (key) => { const m = new Map(); SHIRTS.forEach((s) => m.set(s[key], (m.get(s[key]) || 0) + 1)); return m; };
  const lands = useMemo(() => [...tally("country")].map(([c, n]) => [c, landLabel(c), n]).sort((a, b) => a[1].localeCompare(b[1], lang)), [lang]);
  const brands = useMemo(() => [...tally("brand")].filter(([b]) => b).sort((a, b) => a[0].localeCompare(b[0], lang)), [lang]);
  const types = useMemo(() => tally("type"), []);
  const filtering = !!(q || land || brand || type);
  function reset() { setQ(""); setLand(""); setBrand(""); setType(""); }

  // The rail holds every shirt, club by club; the filters only belong to the stadium map.
  const order = useMemo(() => [...SHIRTS].sort((a, b) => a.club.localeCompare(b.club, lang) || (b.year || 0) - (a.year || 0)).map((s) => s.id), [lang]);
  const railLabel = (id) => [SHIRTS[id].club, seasonLabel(SHIRTS[id])].filter(Boolean).join(" · ");

  function selectStadium(key) { setSel(key); mapApi.current?.fly(key); }

  // Taking a shirt out happens in the wardrobe itself: it comes forward, its card opens beside it,
  // and Juul wears it in the photo.
  function take(id) { setDetailId(id); setWornId(id); }
  function openDetail(id) {
    lastFocus.current = document.activeElement;
    if (view !== "rack") onViewChange("rack");
    take(id);
  }
  function closeDetail() { setDetailId(null); lastFocus.current?.focus?.(); }
  function step(d) {
    const i = order.indexOf(detailId);
    take(order[i < 0 ? 0 : (i + d + order.length) % order.length]);
  }
  function showOnMap(key) {
    setDetailId(null);
    setSel(key);
    onViewChange("stadiums");
    setTimeout(() => mapApi.current?.fly(key), 80);
  }
  useEffect(() => {
    if (detailId == null) return;
    const onKey = (e) => {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === "Escape") closeDetail();
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const detail = detailId == null ? null : SHIRTS[detailId];
  const selSt = sel ? STADIUMS[sel] : null;
  const detailSt = detail ? STADIUMS[detail.stadium] : null;
  const ranked = [...counts.keys()].sort((a, b) => STADIUMS[b].capacity - STADIUMS[a].capacity);
  const maxCap = ranked.length ? STADIUMS[ranked[0]].capacity : 1;
  const totalCap = ranked.reduce((n, k) => n + STADIUMS[k].capacity, 0);

  const field = "h-9 rounded-full border border-line-h bg-paper px-3.5 text-sm min-w-0";

  return (
    <div className="absolute inset-0 overflow-y-auto wall-bg">
      {/* The wardrobe is the whole page; taking a shirt out also puts it on in the photo. */}
      <section hidden={view !== "rack"} className="kast3d-wrap" data-out={detail ? "" : undefined}>
        <Wardrobe3D shirts={RAIL} order={order} outId={detailId} wornId={wornId} onPick={openDetail} onClose={closeDetail} label={railLabel} photo={photo} lampLabels={[t("lampOn"), t("lampOff")]} fallback={(
          <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-3 p-4">
            {order.map((id) => <button key={id} onClick={() => openDetail(id)} className="text-[11px] text-center text-[#e9dcc0]"><ShirtArt shirt={SHIRTS[id]} />{SHIRTS[id].club}</button>)}
          </div>
        )} />
        <aside className="kast3d-paspop">
          <Paspop compact shirt={SHIRTS[wornId]} meta={metaLabel(SHIRTS[wornId])} onPaint={(c) => { photo.current.canvas = c; photo.current.version++; }} />
        </aside>
        {detail && (
          <div role="dialog" aria-labelledby="shirt-title" className="kast3d-card">
            <div className="flex items-center gap-1.5 mb-3">
              <button onClick={() => step(-1)} aria-label={t("prevShirt")} className="w-[34px] h-[34px] rounded-full border border-line-h text-lg leading-none text-ink-2 hover:bg-cream hover:text-ink">‹</button>
              <button onClick={() => step(1)} aria-label={t("nextShirt")} className="w-[34px] h-[34px] rounded-full border border-line-h text-lg leading-none text-ink-2 hover:bg-cream hover:text-ink">›</button>
              <span className="ml-1 text-xs text-pencil tabular-nums">{order.indexOf(detail.id) + 1} / {order.length}</span>
              <button onClick={closeDetail} aria-label={t("close")} className="ml-auto w-[34px] h-[34px] rounded-full text-xl leading-none text-ink-2 hover:bg-cream hover:text-ink">×</button>
            </div>
            <h2 id="shirt-title" className="font-hand text-[34px] leading-none m-0 mb-1 text-balance">{detail.club}</h2>
            <p className="m-0 text-sm text-ink-2 tabular-nums">{metaLabel(detail)}</p>
            <h3 className="text-[11px] tracking-[.09em] uppercase text-pencil font-bold mt-3.5 mb-1.5">{t("shirtLabel")}</h3>
            <Facts rows={[[t("brand"), detail.brand || "–"], [t("country"), landLabel(detail.country)], detail.player && [t("printing"), detail.player]]} />
            {detailSt && (
              <>
                <h3 className="text-[11px] tracking-[.09em] uppercase text-pencil font-bold mt-3.5 mb-1.5">{t("homeGround")}</h3>
                <StadiumPhoto key={detail.stadium} st={detailSt} />
                <Facts rows={[[t("stadium"), detailSt.name], [t("city"), cityLabel(detailSt)], [t("capacity"), t("about", fmt(detailSt.capacity))], detailSt.opened && [t("opened"), detailSt.opened]]} />
                <button onClick={() => showOnMap(detail.stadium)} className="inline-flex items-center h-[38px] px-4 rounded-full border border-line-h text-sm font-medium hover:bg-cream">{t("showStadium")}</button>
              </>
            )}
          </div>
        )}
      </section>
      <div hidden={view !== "stadiums"} className="max-w-[1240px] mx-auto pt-5 pb-14 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="flex flex-wrap items-center gap-2.5 mb-2">
          <input id="shirt-q" type="search" className={`${field} flex-[1_1_180px] max-w-[280px]`} placeholder={t("shirtSearch")} aria-label={t("shirtSearch")} value={q} onChange={(e) => setQ(e.target.value)} />
          <select id="shirt-land" className={field} aria-label={t("allCountries")} value={land} onChange={(e) => setLand(e.target.value)}>
            <option value="">{t("allCountries")}</option>
            {lands.map(([c, label, n]) => <option key={c} value={c}>{label} ({n})</option>)}
          </select>
          <select id="shirt-brand" className={field} aria-label={t("allBrands")} value={brand} onChange={(e) => setBrand(e.target.value)}>
            <option value="">{t("allBrands")}</option>
            {brands.map(([b, n]) => <option key={b} value={b}>{b} ({n})</option>)}
          </select>
          <select id="shirt-sort" className={field} aria-label={t("sortBy")} value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="club">{t("sortClub")}</option>
            <option value="new">{t("sortNew")}</option>
            <option value="old">{t("sortOld")}</option>
            <option value="cap">{t("sortCap")}</option>
          </select>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("shirtType")}>
            {[["", t("typeAll"), SHIRTS.length], ...TYPES.filter((k) => types.has(k)).map((k) => [k, t(TYPE_KEY[k]), types.get(k)])].map(([v, label, n]) => (
              <button
                key={v || "all"}
                aria-pressed={type === v}
                onClick={() => setType(v)}
                className={`h-8 px-3 rounded-full border text-[13px] transition-colors ${type === v ? "bg-pin-soft border-pin text-ink font-medium" : "bg-paper border-line-h text-ink-2 hover:text-ink"}`}
              >
                {label}<span className="ml-1 text-[11px] text-pencil tabular-nums">{n}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-baseline gap-3 text-[13px] text-ink-2 tabular-nums mb-5">
          <span>{filtering ? t("shirtsOf", list.length, SHIRTS.length) : t("shirtsN", SHIRTS.length)}</span>
          {filtering && <button className="text-pin underline underline-offset-[3px]" onClick={reset}>{t("clearFilters")}</button>}
        </div>

        <section hidden={view !== "stadiums"}>
          <div className="grid gap-[18px] items-start lg:grid-cols-[minmax(0,1fr)_320px]">
            <StadiumMap active={view === "stadiums"} counts={counts} selected={sel} onSelect={selectStadium} apiRef={mapApi} />
            <aside className="bg-paper border border-line rounded-[10px] p-4 shadow-[var(--shadow-sm)] lg:max-h-[min(68vh,620px)] lg:overflow-auto" aria-live="polite">
              {selSt ? (
                <>
                  <h2 className="font-hand text-[26px] leading-[1.1] m-0 text-balance">{selSt.name}</h2>
                  <p className="text-[13px] text-ink-2 m-0 mb-3">{cityLabel(selSt)}</p>
                  <StadiumPhoto key={sel} st={selSt} />
                  <Facts rows={[[t("capacity"), t("about", fmt(selSt.capacity))], selSt.opened && [t("opened"), selSt.opened], [t("shirtsLabel"), counts.get(sel) || 0]]} />
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2 mb-3">
                    {list.filter((s) => s.stadium === sel).map((s) => (
                      <button key={s.id} onClick={() => openDetail(s.id)} className="border border-line hover:border-pin rounded-md px-1.5 pt-2 pb-1.5 text-[11px] text-ink-2 text-center bg-wall">
                        <ShirtArt shirt={s} />
                        {s.club}<br />{seasonLabel(s)}
                      </button>
                    ))}
                  </div>
                  <button className="text-pin underline underline-offset-[3px] text-[13px]" onClick={() => { setSel(null); mapApi.current?.europe(); }}>{t("allStadiums")}</button>
                </>
              ) : (
                <>
                  <h2 className="font-hand text-[26px] leading-[1.1] m-0">{t("stadiumsN", ranked.length)}</h2>
                  <p className="text-[13px] text-ink-2 m-0 mb-3">{t("stadiumsRoom", fmt(totalCap))}</p>
                  <ol className="list-none m-0 p-0 flex flex-col gap-0.5">
                    {ranked.map((k) => (
                      <li key={k}>
                        <button onClick={() => selectStadium(k)} className="w-full text-left p-1.5 rounded-md hover:bg-cream grid grid-cols-[1fr_auto] gap-x-2 gap-y-0.5 text-[13px]">
                          <span>{STADIUMS[k].name}</span>
                          <span className="text-ink-2 tabular-nums">{fmt(STADIUMS[k].capacity)}</span>
                          <span className="col-span-2 h-1 rounded-sm bg-cream overflow-hidden">
                            <i className="block h-full bg-pin rounded-sm" style={{ width: `${(STADIUMS[k].capacity / maxCap) * 100}%` }} />
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </aside>
          </div>
        </section>
      </div>

    </div>
  );
}
