/* ═══════════════════════════════════════════════════════════
   Billboard — paid adverts in a bar at the top of every public
   page. It sits in the normal page flow above each page (so
   sticky headers still stick) and is separate from AdPopup.
   Airtime follows payment: each advert's share of the rotation
   is its `weight` from the server (one share per ₦25,000 paid),
   and the highest-paid advert leads when a page opens.
   Times shown and clicks are counted in batches.
   Styles: styles/billboard.css
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import BillboardArt from "./BillboardArt";
import { billboardTarget, rotationOrder } from "../utils/billboard";
import "../styles/billboard.css";

const API = import.meta.env.VITE_API_URL || "";
const ROTATE_MS = 8000;
const REFRESH_MS = 5 * 60 * 1000;
/* Private dashboards and mid-payment screens never show it */
const HIDDEN_ON = [/^\/admin/, /^\/organizer/, /^\/gate/, /^\/checkout/, /^\/payment/, /^\/ambassador/, /^\/affiliate\/dashboard/, /^\/invite\//, /^\/reset-password/];
/* With no paid advert live, a small "advertise here" card shows instead.
   VITE_BILLBOARD_HOUSE_AD=off hides the bar completely when empty. */
const HOUSE_ON = import.meta.env.VITE_BILLBOARD_HOUSE_AD !== "off";
const HOUSE = { id: "house", house: true, headline: "Your event or brand here", message: "Reach people buying tickets on Tictify, from ₦50,000 a week", ctaLabel: "Advertise", linkUrl: "/advertise", brand: "Tictify", weight: 1 };

/* Counts wait here and are sent together */
const pending = { views: {}, clicks: {} };
function flush() {
  if (!Object.keys(pending.views).length && !Object.keys(pending.clicks).length) return;
  const body = JSON.stringify(pending);
  pending.views = {};
  pending.clicks = {};
  const url = `${API}/api/billboard/track`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }))) return;
  } catch { /* fall through */ }
  fetch(url, { method: "POST", headers: { "Content-Type": "text/plain" }, body, keepalive: true }).catch(() => {});
}
const count = (kind, id) => { if (id && id !== "house") pending[kind][id] = (pending[kind][id] || 0) + 1; };

export default function Billboard() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const hidden = HIDDEN_ON.some((re) => re.test(pathname));
  const [ads, setAds] = useState(null);
  const [seed] = useState(() => Math.random()); // which top-paid advert leads
  const [position, setPosition] = useState({ path: pathname, step: 0 });
  const [paused, setPaused] = useState(false);
  const barRef = useRef(null);
  const onScreen = useRef(false);
  // Each page opens on the leading advert
  const step = position.path === pathname ? position.step : 0;

  // Load the live adverts, and again every few minutes
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`${API}/api/billboard/live`);
        const body = await res.json().catch(() => ({}));
        if (!cancelled) setAds(Array.isArray(body.ads) ? body.ads.filter((a) => a.headline && a.linkUrl) : []);
      } catch {
        if (!cancelled) setAds((prev) => prev || []);
      }
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);

  const cards = useMemo(() => (ads?.length ? ads : HOUSE_ON && ads ? [HOUSE] : []), [ads]);
  const order = useMemo(() => {
    const base = rotationOrder(cards);
    // The highest payment leads: start the cycle on one of the top-paid adverts
    const top = Math.max(...cards.map((c) => Number(c.weight) || 1));
    const leadSlots = base.map((c, i) => ((Number(cards[c]?.weight) || 1) === top ? i : -1)).filter((i) => i >= 0);
    if (!leadSlots.length) return base;
    const start = leadSlots[Math.floor(seed * leadSlots.length)];
    return [...base.slice(start), ...base.slice(0, start)];
  }, [cards, seed]);

  const slot = order.length ? step % order.length : 0;
  const current = cards[order[slot]] || null;
  const currentIndex = order[slot] ?? 0;

  // Rotate, unless hovered / focused or the tab is hidden
  useEffect(() => {
    if (hidden || paused || order.length < 2) return undefined;
    const timer = setInterval(() => {
      if (!document.hidden) setPosition((p) => ({ path: pathname, step: ((p.path === pathname ? p.step : 0) + 1) % order.length }));
    }, ROTATE_MS);
    return () => clearInterval(timer);
  }, [hidden, paused, order.length, pathname, step]);

  // Jump to an advert from the dots
  const show = (cardIndex) => {
    const at = order.findIndex((c, i) => c === cardIndex && i >= slot);
    const next = at >= 0 ? at : order.indexOf(cardIndex);
    if (next >= 0) setPosition({ path: pathname, step: next });
  };

  // Is the bar actually on screen?
  useEffect(() => {
    const el = barRef.current;
    if (!el || !("IntersectionObserver" in window)) { onScreen.current = true; return undefined; }
    const io = new IntersectionObserver(([entry]) => { onScreen.current = entry.isIntersecting && entry.intersectionRatio >= 0.5; }, { threshold: [0, 0.5, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [current?.id, hidden]);

  // Count a "time shown" once an advert has been visible for a full second
  useEffect(() => {
    if (hidden || !current || current.house) return undefined;
    const timer = setTimeout(() => { if (onScreen.current && !document.hidden) count("views", current.id); }, 1000);
    return () => clearTimeout(timer);
  }, [hidden, current, step, pathname]);

  // Send counts every 20 seconds and when the visitor leaves
  useEffect(() => {
    const timer = setInterval(flush, 20000);
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onHide); window.removeEventListener("pagehide", flush); flush(); };
  }, []);

  const open = useCallback((e) => {
    const target = billboardTarget(current?.linkUrl);
    count("clicks", current?.id);
    flush();
    if (target?.internal) { e.preventDefault(); navigate(target.path); }
    // outside links open in a new tab through the <a> itself
  }, [current, navigate]);

  if (hidden || !current) return null;
  const target = billboardTarget(current.linkUrl);
  if (!target) return null;
  const href = target.internal ? target.path : target.url;
  const tag = current.house ? "Advertise on Tictify" : "Sponsored";

  return (
    <aside
      ref={barRef}
      className={`tbb ${current.house ? "is-house" : ""} ${paused ? "is-paused" : ""}`}
      aria-label={tag}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="tbb-inner">
        <a
          key={`${current.id}-${step}`}
          className="tbb-card"
          href={href}
          onClick={open}
          {...(target.internal ? {} : { target: "_blank", rel: "sponsored noopener noreferrer" })}
        >
          <BillboardArt imageUrl={current.imageUrl} brand={current.brand} headline={current.headline} />
          <span className="tbb-text">
            <span className="tbb-tag">{tag}{current.brand && !current.house ? <> · <em>{current.brand}</em></> : null}</span>
            <span className="tbb-headline">{current.headline}</span>
            {current.message && <span className="tbb-message">{current.message}</span>}
          </span>
          <span className="tbb-cta">{current.ctaLabel || "Learn more"}</span>
        </a>
        <div className="tbb-side">
          {cards.length > 1 && (
            <div className="tbb-dots" role="group" aria-label="Choose advert">
              {cards.map((c, i) => (
                <button key={c.id} type="button" className={i === currentIndex ? "is-on" : ""} aria-label={`Show advert ${i + 1} of ${cards.length}: ${c.headline}`} aria-pressed={i === currentIndex} onClick={() => show(i)} />
              ))}
            </div>
          )}
          {!current.house && (
            <a className="tbb-own" href="/advertise" onClick={(e) => { e.preventDefault(); navigate("/advertise"); }}>Advertise here</a>
          )}
        </div>
      </div>
      {order.length > 1 && <span key={`t-${step}-${pathname}`} className="tbb-timer" style={{ animationDuration: `${ROTATE_MS}ms` }} aria-hidden="true" />}
    </aside>
  );
}
