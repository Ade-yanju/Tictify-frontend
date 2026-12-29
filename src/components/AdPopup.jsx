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

function seenKey(ad) {
  return `tf-ad-seen:${ad._id}:${ad.updatedAt || ""}`;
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
  const closeRef = useRef(null);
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
        const next = body?.ad;
        if (cancelled || !next?.imageUrl) return;
        if (next.audience !== "all" && PRIVATE.some((re) => re.test(window.location.pathname))) {
          checked.current = false; // try again once they reach a public page
          return;
        }
        if (sessionStorage.getItem(seenKey(next))) return;
        setAd(next);
        setOpen(true);
        sessionStorage.setItem(seenKey(next), "1");
        track(next, "view");
      } catch { /* ads must never break the app */ }
    }, 1200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [blocked, ad, path]);

  useEffect(() => {
    if (!open) return undefined;
    lastFocus.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    /* Lock scrolling on both, so no page scrollbar shows beside the advert */
    const root = document.documentElement;
    const prevOverflow = document.body.style.overflow;
    const prevRootOverflow = root.style.overflow;
    document.body.style.overflow = "hidden";
    root.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      root.style.overflow = prevRootOverflow;
      lastFocus.current?.focus?.();
    };
  }, [open]);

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
        <button ref={closeRef} type="button" className="tf-ad-close" onClick={() => setOpen(false)} aria-label="Close advert">×</button>
        <a
          className="tf-ad-image"
          onClick={go}
          {...linkProps}
          aria-label={`${ad.title} — open`}
          style={{ "--tf-ad-bg": `url("${String(ad.imageUrl).replace(/["\\]/g, "")}")` }}
        >
          <img src={ad.imageUrl} alt={ad.title} />
        </a>
        <div className="tf-ad-body" onClick={onBodyClick}>
          <div className="tf-ad-inner">
          <span className="tf-ad-badge">Sponsored</span>
          <h2 id="tf-ad-title">{ad.title}</h2>
          {ad.description && <p id="tf-ad-desc">{ad.description}</p>}
          <div className="tf-ad-actions">
            <a className="tf-ad-cta" onClick={go} {...linkProps}>{ad.ctaLabel || "Learn more"} →</a>
            <button type="button" className="tf-ad-later" onClick={() => setOpen(false)}>Maybe later</button>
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
@keyframes tf-ad-pop { from { opacity:0; transform:scale(.98); } }
@media (prefers-reduced-motion:reduce) { .tf-ad-backdrop, .tf-ad { animation:none; } }
`;
