import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || "";
/* Never interrupt work-in-progress screens. */
const NEVER_ON = [/^\/admin/, /^\/gate/, /^\/checkout/, /^\/success/, /^\/payment/, /^\/reset-password/, /^\/organizer\/scan/, /^\/invite\//];
const PRIVATE = [/^\/organizer/, /^\/ambassador/, /^\/affiliate\/dashboard/];

/* Tictify's own addresses: a destination on one of these is opened inside
   the app instead of in a second tab. */
const OWN_HOSTS = ["tictify.ng", "www.tictify.ng", "tictify.vercel.app"];

/* Where a click should go. The server only saves http(s) links or in-app
   paths starting with "/", so anything else is ignored. */
function adTarget(destination) {
  const text = String(destination || "").trim();
  if (text.startsWith("/") && !text.startsWith("//")) return { internal: true, path: text };
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const here = typeof window !== "undefined" ? window.location : null;
    if (here && (url.origin === here.origin || OWN_HOSTS.includes(url.hostname))) {
      return { internal: true, path: `${url.pathname}${url.search}${url.hash}` || "/" };
    }
    return { internal: false, url: url.toString() };
  } catch {
    return null;
  }
}

/* Seconds before the advert can be closed. Nothing on screen counts down;
   the close button and "Maybe later" simply appear when it ends. Tapping
   the advert visits it at any time. */
const AD_SKIP_SECONDS = 30;

/* One pop-up per browser session, whichever ad is picked. */
const SEEN_KEY = "tf-ad-seen";

/* Picks one ad, weighted by the shares its priority level carries, so a
   Top ad is shown 8 times as often as a Low one when both are live. */
function pickWeighted(ads, random) {
  const total = ads.reduce((sum, a) => sum + (Number(a.shares) > 0 ? Number(a.shares) : 2), 0);
  let point = random * total;
  for (const a of ads) {
    point -= Number(a.shares) > 0 ? Number(a.shares) : 2;
    if (point < 0) return a;
  }
  return ads[ads.length - 1] || null;
}

function track(ad, kind) {
  const url = `${API}/api/ads/${ad._id}/${kind}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
  } catch { /* fall through */ }
  fetch(url, { method: "POST", keepalive: true }).catch(() => {});
}

/* Pop-up advert shown once per browser session when a visitor opens the app. */
export default function AdPopup() {
  const location = useLocation();
  const navigate = useNavigate();
  const [ad, setAd] = useState(null);
  const [open, setOpen] = useState(false);
  const [skipIn, setSkipIn] = useState(AD_SKIP_SECONDS);
  const closeRef = useRef(null);
  const ctaRef = useRef(null);
  const skipDeadline = useRef(0);
  const lastFocus = useRef(null);
  const checked = useRef(false);

  const path = location.pathname;
  const blocked = NEVER_ON.some((re) => re.test(path));

  useEffect(() => {
    if (blocked || ad || checked.current) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      checked.current = true;
      try {
        const res = await fetch(`${API}/api/ads/active`);
        const body = await res.json().catch(() => ({}));
        if (cancelled || sessionStorage.getItem(SEEN_KEY)) return;
        const all = (Array.isArray(body?.ads) ? body.ads : [body?.ad]).filter((a) => a?.imageUrl);
        const onPrivate = PRIVATE.some((re) => re.test(window.location.pathname));
        const choices = onPrivate ? all.filter((a) => a.audience === "all") : all;
        if (!choices.length) {
          if (all.length) checked.current = false; // try again once they reach a public page
          return;
        }
        const next = pickWeighted(choices, Math.random());
        setAd(next);
        skipDeadline.current = Date.now() + AD_SKIP_SECONDS * 1000;
        setSkipIn(AD_SKIP_SECONDS);
        setOpen(true);
        sessionStorage.setItem(SEEN_KEY, "1");
        track(next, "view");
      } catch { /* ads must never break the app */ }
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [blocked, ad, path]);

  useEffect(() => {
    if (!open) return undefined;
    lastFocus.current = document.activeElement;
    // The visit button gets focus first; the close button isn't there yet
    ctaRef.current?.focus({ preventScroll: true });
    /* Lock scrolling on both, so no page scrollbar shows beside the advert */
    const root = document.documentElement;
    const prevOverflow = document.body.style.overflow;
    const prevRootOverflow = root.style.overflow;
    document.body.style.overflow = "hidden";
    root.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      root.style.overflow = prevRootOverflow;
      lastFocus.current?.focus?.();
    };
  }, [open]);

  /* Countdown to the close button, measured against a fixed end time so a
     busy or throttled phone can't stretch it past AD_SKIP_SECONDS */
  useEffect(() => {
    if (!open || skipIn <= 0) return undefined;
    const t = setInterval(() => {
      const left = Math.max(0, Math.ceil((skipDeadline.current - Date.now()) / 1000));
      setSkipIn(left);
    }, 200);
    return () => clearInterval(t);
  }, [open, skipIn]);

  const canClose = skipIn <= 0;

  /* Escape closes it only once the countdown is over */
  useEffect(() => {
    if (!open || !canClose) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, canClose]);

  if (!open || !ad || blocked) return null;

  const target = adTarget(ad.destinationUrl);
  /* The popup sends the visitor itself instead of leaving it to the link,
     because closing the popup removes the link from the page, and some
     browsers don't follow a link that is no longer on the page. */
  const go = (event) => {
    event?.preventDefault?.();
    if (!target) return;
    track(ad, "click");
    setOpen(false);
    if (target.internal) {
      navigate(target.path);
      return;
    }
    const tab = window.open(target.url, "_blank");
    if (tab) tab.opener = null;
    else window.location.assign(target.url); // new tabs blocked (e.g. in-app browsers)
  };
  const linkProps = target
    ? target.internal
      ? { href: target.path }
      : { href: target.url, target: "_blank", rel: "noopener noreferrer sponsored" }
    : {};
  /* A click anywhere on the advert's text opens it too */
  const onBodyClick = (event) => {
    if (event.target.closest("a, button")) return;
    go(event);
  };

  return (
    <div className="tf-ad-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <style>{CSS}</style>
      <div className="tf-ad" role="dialog" aria-modal="true" aria-labelledby="tf-ad-title" aria-describedby="tf-ad-desc">
        {canClose && (
          <button ref={closeRef} type="button" className="tf-ad-close" onClick={() => setOpen(false)} aria-label="Close advert">×</button>
        )}
        <a
          className="tf-ad-image"
          onClick={go}
          {...linkProps}
          aria-label={`${ad.title} — open`}
          style={{ "--tf-ad-bg": `url("${String(ad.imageUrl).replace(/["\\]/g, "")}")` }}
        >
          <img src={ad.imageUrl} alt={ad.title} />
          <span className="tf-ad-tap" aria-hidden="true">Tap to visit →</span>
        </a>
        <div className="tf-ad-body" onClick={onBodyClick}>
          <div className="tf-ad-inner">
          <span className="tf-ad-badge">Sponsored</span>
          <h2 id="tf-ad-title">{ad.title}</h2>
          {ad.description && <p id="tf-ad-desc">{ad.description}</p>}
          <div className="tf-ad-actions">
            <a ref={ctaRef} className="tf-ad-cta" onClick={go} {...linkProps}>{ad.ctaLabel || "Learn more"} →</a>
            {canClose && (
              <button type="button" className="tf-ad-later" onClick={() => setOpen(false)}>Maybe later</button>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* Full screen: the picture fills everything above the text, scaled to
   fit without cropping; a blurred copy of it fills any empty edges. */
const CSS = `
.tf-ad-backdrop { position:fixed; inset:0; z-index:9999; background:#07050C; animation:tf-ad-fade .25s ease; }
.tf-ad { position:absolute; inset:0; display:flex; flex-direction:column; overflow:hidden; background:#0B0812; color:#F5F1FB; animation:tf-ad-pop .3s cubic-bezier(.2,.9,.3,1.2); }
.tf-ad-close { position:absolute; top:calc(12px + env(safe-area-inset-top)); right:calc(12px + env(safe-area-inset-right)); z-index:3; width:48px; height:48px; border:1px solid rgba(255,255,255,.25); border-radius:50%; background:rgba(0,0,0,.65); color:#fff; font-size:30px; line-height:1; cursor:pointer; backdrop-filter:blur(4px); }
.tf-ad-close:hover { background:#000; }
.tf-ad-close { animation:tf-ad-fade .3s ease; }
.tf-ad-tap { position:absolute; left:50%; bottom:16px; transform:translateX(-50%); padding:10px 18px; border-radius:999px; background:rgba(99,32,174,.92); color:#fff; font:800 16px 'Inter Tight',sans-serif; white-space:nowrap; box-shadow:0 8px 24px rgba(0,0,0,.45); animation:tf-ad-bob 1.6s ease-in-out infinite; pointer-events:none; }
.tf-ad-image { position:relative; flex:1 1 auto; min-height:0; display:flex; align-items:center; justify-content:center; overflow:hidden; background:#0F0A18; cursor:pointer; isolation:isolate; }
.tf-ad-image::before { content:""; position:absolute; inset:-40px; z-index:-1; background:var(--tf-ad-bg) center/cover no-repeat; filter:blur(36px) brightness(.55) saturate(1.2); }
.tf-ad-image img { display:block; width:100%; height:100%; object-fit:contain; }
.tf-ad-body { flex:0 0 auto; padding:18px 20px calc(20px + env(safe-area-inset-bottom)); background:#150F22; border-top:1px solid rgba(201,178,247,.25); cursor:pointer; }
.tf-ad-inner { width:min(760px,100%); margin:0 auto; }
.tf-ad-badge { display:inline-block; padding:3px 10px; border-radius:999px; background:rgba(201,178,247,.16); color:#DCCBFA; font:800 12px/1.5 'Inter Tight',sans-serif; letter-spacing:.06em; text-transform:uppercase; }
.tf-ad h2 { margin:8px 0 6px; color:#F5F1FB; font:800 clamp(22px,4.5vw,34px)/1.15 'Inter Tight',sans-serif; }
.tf-ad p { margin:0; color:#E6DFF0; font-size:17px; line-height:1.55; white-space:pre-line; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; }
.tf-ad-actions { display:flex; gap:10px; flex-wrap:wrap; margin-top:16px; }
.tf-ad-cta { flex:1 1 auto; display:inline-flex; align-items:center; justify-content:center; min-height:56px; padding:14px 22px; border-radius:14px; background:#6320AE; color:#fff; font:800 18px 'Inter Tight',sans-serif; text-decoration:none; }
.tf-ad-cta:hover { background:#7735CC; }
.tf-ad-cta { animation:tf-ad-pulse 1.8s ease-out infinite; }
.tf-ad-later { min-height:56px; padding:12px 18px; border:1px solid rgba(255,255,255,.25); border-radius:14px; background:transparent; color:#F5F1FB; font:700 15px 'Inter Tight',sans-serif; cursor:pointer; }
@media (max-height:560px) { .tf-ad p { -webkit-line-clamp:1; } .tf-ad-actions { margin-top:10px; } }
/* Phones turned sideways: picture on the left, text on the right */
@media (orientation:landscape) and (max-height:600px) {
  .tf-ad { flex-direction:row; }
  .tf-ad-body { width:min(42%,400px); display:flex; align-items:center; overflow:auto; border-top:0; border-left:1px solid rgba(201,178,247,.25); padding:calc(16px + env(safe-area-inset-top)) calc(18px + env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) 18px; }
  .tf-ad-close { right:auto; left:calc(12px + env(safe-area-inset-left)); }
  .tf-ad p { -webkit-line-clamp:3; }
  .tf-ad-cta, .tf-ad-later { min-height:48px; }
}
@keyframes tf-ad-fade { from { opacity:0; } }
@keyframes tf-ad-pulse { 0% { box-shadow:0 0 0 0 rgba(140,82,230,.7); } 70% { box-shadow:0 0 0 14px rgba(140,82,230,0); } 100% { box-shadow:0 0 0 0 rgba(140,82,230,0); } }
@keyframes tf-ad-bob { 0%,100% { transform:translate(-50%,0); } 50% { transform:translate(-50%,-6px); } }
@keyframes tf-ad-pop { from { opacity:0; transform:scale(.98); } }
@media (prefers-reduced-motion:reduce) { .tf-ad-backdrop, .tf-ad, .tf-ad-cta, .tf-ad-tap, .tf-ad-close { animation:none; } }
`;
