import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import Header from "@/components/Header";
import MapView from "@/components/MapView";
import WallView from "@/components/WallView";
import TripPage, { PANEL_WIDTH } from "@/components/TripPage";
import Lightbox from "@/components/Lightbox";
import { VACATIONS } from "@/data/vacations";
import { SHIRTS } from "@/data/shirts";
import { visitedCountrySet } from "@/lib/helpers";
import { setLang as setI18nLang, initialLang, saveLang, t } from "@/lib/i18n";

const VIEWS = ["wall", "map", "world"];
// The football shirts are a second site behind the title: #rack and #stadiums.
const SHIRT_VIEWS = ["rack", "stadiums"];
const STADIUM_COUNT = new Set(SHIRTS.map((s) => s.stadium).filter(Boolean)).size;

// The world map pulls in d3; load it the first time someone opens that tab.
const WorldView = lazy(() => import("@/components/WorldView"));
const ShirtsView = lazy(() => import("@/components/ShirtsView"));

// Desktop (>= 1024px) docks the trip page on the right; smaller screens get it full screen.
const DESKTOP = "(min-width: 1024px)";
function useMediaQuery(query) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

function readHash() {
  return decodeURIComponent((window.location.hash || "").slice(1));
}

export default function App() {
  // Language first: set synchronously so every child renders in it.
  const [lang, setLang] = useState(initialLang);

  // Theme: "light" or "dark" when chosen with the header switch, null to
  // follow the system. index.html applies a saved choice before first paint.
  const [theme, setTheme] = useState(() => {
    try { const t = localStorage.getItem("theme"); return t === "light" || t === "dark" ? t : null; } catch { return null; }
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mq) return;
    const on = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const effectiveTheme = theme || (systemDark ? "dark" : "light");
  useEffect(() => {
    const root = document.documentElement;
    if (theme) root.setAttribute("data-theme", theme); else root.removeAttribute("data-theme");
    try { theme ? localStorage.setItem("theme", theme) : localStorage.removeItem("theme"); } catch { /* ignore */ }
    // Phone address bar colour follows the theme in use.
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
      if (!m.dataset.orig) m.dataset.orig = m.content;
      m.content = theme ? (theme === "dark" ? "#2a2622" : "#f8f5ef") : m.dataset.orig;
    });
  }, [theme]);
  const toggleTheme = () => setTheme(effectiveTheme === "dark" ? "light" : "dark");
  setI18nLang(lang);

  // Which side is open: the travels, or the football shirts behind the title.
  const [site, setSite] = useState(() => (SHIRT_VIEWS.includes(readHash()) ? "shirts" : "trips"));
  const [shirtView, setShirtView] = useState(() => (readHash() === "stadiums" ? "stadiums" : "rack"));
  const [shirtsSeen, setShirtsSeen] = useState(site === "shirts");
  useEffect(() => {
    if (site === "shirts") setShirtsSeen(true);
    // Swaps the red pin accent for pitch green (see index.css).
    document.documentElement.dataset.site = site;
  }, [site]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t(site === "shirts" ? "shirtsName" : "siteName");
    // Home-screen install picks up the app name in the current language.
    const m = document.getElementById("manifest");
    if (m) m.href = m.href.replace(/manifest(\.en)?\.webmanifest/, lang === "en" ? "manifest.en.webmanifest" : "manifest.webmanifest");
    saveLang(lang);
  }, [lang, site]);

  const vacations = useMemo(
    () => VACATIONS.slice().sort((a, b) => (b.startDate || "").localeCompare(a.startDate || "")),
    []
  );
  const countryCount = useMemo(() => visitedCountrySet(vacations).size, [vacations]);

  // Deep links: #map / #world switch views, #<trip-id> opens that trip.
  const [view, setView] = useState(() => (VIEWS.includes(readHash()) ? readHash() : "wall"));
  const [modalTripId, setModalTripId] = useState(() => {
    const h = readHash();
    return vacations.some((v) => v.id === h) ? h : null;
  });
  const [lightbox, setLightbox] = useState(null);
  const [worldSeen, setWorldSeen] = useState(view === "world");
  useEffect(() => { if (view === "world") setWorldSeen(true); }, [view]);
  const mapRef = useRef(null);
  const docked = useMediaQuery(DESKTOP);

  const modalIdx = useMemo(() => vacations.findIndex((v) => v.id === modalTripId), [vacations, modalTripId]);
  const modalTrip = modalIdx >= 0 ? vacations[modalIdx] : null;

  // A trip is a page: opening it adds a history entry, so the phone's back
  // gesture (or the browser back button) closes it. Moving to a neighbouring
  // trip replaces that entry, so back always returns to where you came from.
  function openTrip(id) {
    // On desktop the wall stays usable next to the panel: picking another trip
    // there swaps the panel's entry instead of stacking a new one.
    if (history.state?.trip) history.replaceState({ trip: id }, "", "#" + id);
    else if (readHash() !== id) history.pushState({ trip: id }, "", "#" + id);
    setModalTripId(id);
  }
  function goToTrip(id) {
    history.replaceState({ trip: id }, "", "#" + id);
    setModalTripId(id);
  }
  function closeTrip() {
    if (history.state?.trip) history.back();
    else setModalTripId(null);
  }
  function closeLightbox() { setLightbox(null); }

  // Switching views from the header (only reachable with the docked panel)
  // closes the trip; its history entry becomes the new view's.
  function changeView(v) {
    if (SHIRT_VIEWS.includes(v)) { setShirtView(v); return; }
    if (modalTripId) setModalTripId(null);
    setView(v);
  }
  function toggleSite() {
    if (modalTripId) setModalTripId(null);
    setSite((s) => (s === "shirts" ? "trips" : "shirts"));
  }

  function handleViewOnMap(id) {
    // Swap the trip entry for the map, so back from the map returns to the wall.
    setModalTripId(null);
    setView("map");
    setTimeout(() => mapRef.current?.openSheetById(id), 60);
  }

  function openLightbox(srcs, alts, index) { setLightbox({ srcs, alts, index }); }
  function navigateLightbox(dir) {
    setLightbox((s) => (s ? { ...s, index: (s.index + dir + s.srcs.length) % s.srcs.length } : s));
  }

  // Keep the URL in sync so a trip or a view can be shared.
  useEffect(() => {
    const target = modalTripId ? "#" + modalTripId : site === "shirts" ? "#" + shirtView : view === "wall" ? "" : "#" + view;
    const current = window.location.hash;
    if (current === target || (!target && !current)) return;
    history.replaceState(null, "", target || window.location.pathname + window.location.search);
  }, [modalTripId, view, site, shirtView]);

  useEffect(() => {
    function onHashChange() {
      const h = readHash();
      if (vacations.some((v) => v.id === h)) { setModalTripId(h); return; }
      setModalTripId(null);
      if (SHIRT_VIEWS.includes(h)) { setSite("shirts"); setShirtView(h); return; }
      setSite("trips");
      if (VIEWS.includes(h)) setView(h);
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [vacations]);

  useEffect(() => {
    function onKeyDown(e) {
      if (lightbox) {
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft") { e.preventDefault(); navigateLightbox(-1); }
        if (e.key === "ArrowRight") { e.preventDefault(); navigateLightbox(1); }
        return;
      }
      if (modalTrip) {
        if (e.key === "Escape") closeTrip();
        if (e.key === "ArrowLeft" && vacations[modalIdx - 1]) goToTrip(vacations[modalIdx - 1].id);
        if (e.key === "ArrowRight" && vacations[modalIdx + 1]) goToTrip(vacations[modalIdx + 1].id);
        return;
      }
      if (e.key === "Escape") mapRef.current?.closeSheet();
      if (!modalTrip && site === "trips" && view === "map" && !e.target.closest?.("[role=tablist]")) {
        if (e.key === "ArrowLeft") mapRef.current?.navigateTrip(-1);
        if (e.key === "ArrowRight") mapRef.current?.navigateTrip(1);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [lightbox, modalTrip, modalIdx, view, site, vacations]);

  // The map also resizes when the docked trip panel narrows or widens it.
  const panelOpen = docked && !!modalTrip;
  useEffect(() => {
    if (view === "map") setTimeout(() => mapRef.current?.invalidateSize(), 50);
  }, [view, panelOpen]);

  return (
    <>
      <Header site={site} onToggleSite={toggleSite} view={site === "shirts" ? shirtView : view} onViewChange={changeView} tripCount={vacations.length} countryCount={countryCount} shirtCount={SHIRTS.length} stadiumCount={STADIUM_COUNT} lang={lang} onLangChange={setLang} theme={effectiveTheme} onToggleTheme={toggleTheme} />

      <main
        className="fixed left-0 right-0 top-[calc(54px+env(safe-area-inset-top))] bottom-0 overflow-hidden"
        style={docked && modalTrip ? { right: PANEL_WIDTH } : undefined}
      >
        <div className={`absolute inset-0 overflow-y-auto transition-opacity duration-200 ${site === "trips" && view === "wall" ? "opacity-100 visible" : "opacity-0 invisible"}`}>
          <WallView vacations={vacations} countryCount={countryCount} onOpenModal={openTrip} />
        </div>
        <div className={`absolute inset-0 transition-opacity duration-200 ${site === "trips" && view === "map" ? "opacity-100 visible" : "opacity-0 invisible"}`}>
          <MapView ref={mapRef} vacations={vacations} lang={lang} onOpenModal={openTrip} onOpenLightbox={openLightbox} />
        </div>
        <div className={`absolute inset-0 transition-opacity duration-200 ${site === "trips" && view === "world" ? "opacity-100 visible" : "opacity-0 invisible"}`}>
          {worldSeen && (
            <Suspense fallback={null}>
              <WorldView vacations={vacations} active={site === "trips" && view === "world"} lang={lang} />
            </Suspense>
          )}
        </div>
        <div className={`absolute inset-0 transition-opacity duration-200 ${site === "shirts" ? "opacity-100 visible" : "opacity-0 invisible"}`}>
          {shirtsSeen && (
            <Suspense fallback={null}>
              <ShirtsView view={shirtView} onViewChange={changeView} lang={lang} />
            </Suspense>
          )}
        </div>
      </main>

      <AnimatePresence>
        {modalTrip && (
          <TripPage
            key="trip-page"
            trip={modalTrip}
            newer={vacations[modalIdx - 1] || null}
            older={vacations[modalIdx + 1] || null}
            docked={docked}
            onClose={closeTrip}
            onGoTo={goToTrip}
            onOpenLightbox={openLightbox}
            onViewOnMap={handleViewOnMap}
          />
        )}
      </AnimatePresence>
      <Lightbox state={lightbox} onClose={closeLightbox} onNavigate={navigateLightbox} />
    </>
  );
}
