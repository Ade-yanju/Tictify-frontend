/* ═══════════════════════════════════════════════════════════
   Home.jsx — Tictify "The Ticket"
   The page is built from the thing Tictify sells: a ticket.
   Brand purple #6320AE comes from /logo.png. Styles live in
   styles/tictify-ticket.css (all classes are prefixed tk-).
   Guests never need an account; only organizers sign up.
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { botNumber, whatsappBuyEnabled } from "../utils/whatsapp";
import "../styles/tictify-ticket.css";

const logo = "/logo.png";

const PHOTOS = [
  "/hero/hero1.jpg",
  "/hero/hero2.jpg",
  "/hero/hero3.jpg",
  "/hero/hero4.jpg",
  "/hero/hero5.jpg",
  "/hero/hero6.jpg",
  "/hero/hero7.jpg",
  "/hero/hero8.jpg",
  "/hero/hero9.jpg",
  "/hero/hero10.jpg",
];

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* ── Event helpers (shared by the stub and the board) ─────── */
function lowestPrice(ev) {
  return (ev.ticketTypes || []).reduce(
    (min, t) =>
      typeof t.price === "number" && (min == null || t.price < min) ? t.price : min,
    null,
  );
}
function priceLabel(price, prefix = "") {
  if (price == null) return "See prices";
  if (price === 0) return "Free";
  return `${prefix}₦${price.toLocaleString("en-NG")}`;
}
function validDate(value) {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}
function eventPath(ev) {
  return ev && ev._id ? `/events/${ev.slug || ev._id}` : "/events";
}
function eventStatus(ev) {
  const remaining = Number(ev.remaining);
  const price = lowestPrice(ev);
  if (Number.isFinite(remaining) && remaining > 0 && remaining <= 25)
    return { label: `${remaining} left`, kind: "low" };
  if (price === 0) return { label: "Free entry", kind: "free" };
  if (ev.installmentsEnabled) return { label: "Pay in parts", kind: "parts" };
  return { label: "On sale", kind: "sale" };
}
function eventPlace(ev) {
  return ev.city || ev.location || "Nigeria";
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function Home() {
  const navigate = useNavigate();

  /* Real events. Failure is silent: the board hides itself and the
     hero stub falls back to photos, so the page always renders. */
  const [events, setEvents] = useState([]);
  const [evLoading, setEvLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.VITE_API_URL}/api/events`)
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!active) return;
        const list = Array.isArray(d) ? d : d.events || [];
        setEvents(list.slice(0, 8));
        setEvLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setEvents([]);
        setEvLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="tk-page" id="home">
      <Header />
      <main>
        <Hero events={events} />
        <Board events={events} loading={evLoading} onOpen={(to) => navigate(to)} />
        <PhotoWall />
        <Journey />
        <WhatsAppSection events={events} />
        <Pricing />
        <ClosingCTA />
      </main>
      <Footer />
    </div>
  );
}

/* ── Header ──────────────────────────────────────────────── */
function Header() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const scrollTo = (id) => {
    setOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  };
  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  const links = [
    { label: "Events", onClick: () => go("/events") },
    { label: "How it works", onClick: () => scrollTo("how") },
    { label: "Pricing", onClick: () => scrollTo("pricing") },
    { label: "Find my tickets", onClick: () => go("/my-tickets") },
  ];

  return (
    <header className={`tk-header ${scrolled || open ? "is-scrolled" : ""}`}>
      <div className="tk-wrap tk-nav">
        <button className="tk-logo-btn" onClick={() => scrollTo("home")} aria-label="Tictify home">
          <img src={logo} alt="Tictify" className="tk-logo" width="113" height="36" />
        </button>

        <nav className="tk-links" aria-label="Primary">
          {links.map((l) => (
            <button key={l.label} className="tk-link" onClick={l.onClick}>
              {l.label}
            </button>
          ))}
          <button className="tk-btn tk-btn--ghost" onClick={() => go("/login")}>
            Organizer login
          </button>
          <button className="tk-btn tk-btn--purple" onClick={() => go("/register")}>
            Sell tickets
          </button>
        </nav>

        <button
          className={`tk-burger ${open ? "is-open" : ""}`}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="tk-drawer"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>

      <div id="tk-drawer" className={`tk-drawer ${open ? "is-open" : ""}`}>
        {links.map((l) => (
          <button key={l.label} className="tk-link" onClick={l.onClick}>
            {l.label}
          </button>
        ))}
        <div className="tk-drawer-cta">
          <button className="tk-btn tk-btn--ghost tk-btn--block" onClick={() => go("/login")}>
            Organizer login
          </button>
          <button className="tk-btn tk-btn--purple tk-btn--block" onClick={() => go("/register")}>
            Sell tickets
          </button>
        </div>
      </div>
    </header>
  );
}

/* ── Hero: one big ticket. Paper body + photo stub ───────── */
function Hero({ events = [] }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("any");
  const [index, setIndex] = useState(0);

  /* The stub shows real events first; with none, it shows photos. */
  const slides = useMemo(() => {
    if (events.length) {
      return events.slice(0, 5).map((ev, i) => {
        const d = validDate(ev.date);
        return {
          key: ev._id || i,
          img: ev.banner || PHOTOS[i % PHOTOS.length],
          fit: ev.bannerFit === "contain" ? "contain" : "cover",
          kicker: ev.category || "On Tictify",
          title: ev.title || "Live event",
          date: d ? d.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" }) : "Date to be announced",
          place: eventPlace(ev),
          price: priceLabel(lowestPrice(ev), "From "),
          badge: eventStatus(ev).label,
          to: eventPath(ev),
          cta: "Get tickets",
        };
      });
    }
    return [PHOTOS[2], PHOTOS[3], PHOTOS[1]].map((img, i) => ({
      key: img,
      img,
      fit: "cover",
      kicker: "Tonight could look like this",
      title: "Find your next night out",
      date: "Concerts, comedy, campus & more",
      place: "Across Nigeria",
      price: null,
      badge: "No account needed",
      to: "/events",
      cta: "Browse events",
      i,
    }));
  }, [events]);

  const count = slides.length;
  const slide = slides[Math.min(index, count - 1)] || slides[0];

  useEffect(() => {
    setIndex((i) => Math.min(i, Math.max(count - 1, 0)));
  }, [count]);

  useEffect(() => {
    if (count < 2 || prefersReducedMotion()) return undefined;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % count), 6500);
    return () => window.clearInterval(t);
  }, [count]);

  function searchEvents(e) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (dateFilter !== "any") params.set("date", dateFilter);
    const suffix = params.toString();
    navigate(suffix ? `/events?${suffix}` : "/events");
  }

  return (
    <section className="tk-hero">
      <div className="tk-wrap">
        <div className="tk-ticket">
          <div className="tk-ticket__body">
            <div className="tk-ticket__meta tk-mono" aria-hidden="true">
              <span>Admit one</span>
              <span>No. 000 001</span>
              <span>Lagos · Abuja · Online</span>
            </div>
            <h1 className="tk-display tk-ticket__title">
              Every door.
              <br />
              <em>One scan.</em>
            </h1>
            <p className="tk-ticket__sub">
              Find a show, pay in a minute and walk in with one QR code. No
              account, no app, no printing.
            </p>

            <form className="tk-search" onSubmit={searchEvents} role="search">
              <label>
                <span className="tk-mono">Find an event</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Afrobeats, comedy, Lagos…"
                />
              </label>
              <label>
                <span className="tk-mono">When</span>
                <select value={dateFilter} onChange={(e) => setDateFilter(e.target.value)}>
                  <option value="any">Any date</option>
                  <option value="weekend">This weekend</option>
                  <option value="7days">Next 7 days</option>
                </select>
              </label>
              <button className="tk-btn tk-btn--ink" type="submit">
                Search <Icon name="arrowRight" />
              </button>
            </form>

            <p className="tk-ticket__guest">
              Already bought a ticket?{" "}
              <button type="button" onClick={() => navigate("/my-tickets")}>
                Find it with your email
              </button>
            </p>
          </div>

          <div className="tk-stub" aria-roledescription="carousel" aria-label="Featured events">
            <span className="tk-notch tk-notch--t" aria-hidden="true" />
            <span className="tk-notch tk-notch--b" aria-hidden="true" />
            <img
              key={slide.key}
              src={slide.img}
              alt=""
              style={{ objectFit: slide.fit }}
              width="716"
              height="1080"
              loading="eager"
            />
            <span className="tk-stub__badge tk-mono">{slide.badge}</span>
            <div className="tk-stub__plate" aria-live="polite">
              <p className="tk-stub__kicker tk-mono">{slide.kicker}</p>
              <h2 className="tk-stub__title">{slide.title}</h2>
              <p className="tk-stub__row">
                <span>{slide.date}</span>
                <span>{slide.place}</span>
                {slide.price && <strong>{slide.price}</strong>}
              </p>
              <div className="tk-stub__cta">
                <button className="tk-btn tk-btn--paper" onClick={() => navigate(slide.to)}>
                  {slide.cta} <Icon name="arrowRight" />
                </button>
                {count > 1 && (
                  <div className="tk-stub__nav">
                    <button
                      type="button"
                      aria-label="Previous event"
                      onClick={() => setIndex((i) => (i - 1 + count) % count)}
                    >
                      <Icon name="arrowLeft" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next event"
                      onClick={() => setIndex((i) => (i + 1) % count)}
                    >
                      <Icon name="arrowRight" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="tk-hero__facts tk-mono">
          <span>QR entry</span>
          <span>Tickets by email &amp; WhatsApp</span>
          <span>Secure Paystack checkout</span>
          <span>Free events cost ₦0</span>
        </div>
      </div>
    </section>
  );
}

/* ── Departure board of real events ─────────────────────── */
function Board({ events, loading, onOpen }) {
  if (!loading && !events.length) return null;
  const reduce = prefersReducedMotion();

  return (
    <section className="tk-section" id="events">
      <div className="tk-wrap">
        <div className="tk-sec-head">
          <h2 className="tk-h2 tk-accent">On sale now</h2>
          <button className="tk-textlink" onClick={() => onOpen("/events")}>
            See all events →
          </button>
        </div>

        <div className="tk-board" role="list">
          <div className="tk-brow tk-brow--head tk-mono" aria-hidden="true">
            <span>Date</span>
            <span>Event</span>
            <span className="tk-hide-sm">City</span>
            <span className="tk-hide-sm">From</span>
            <span>Status</span>
          </div>

          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div className="tk-brow" key={i} aria-hidden="true">
                  <div className="tk-skel" style={{ width: 150 }} />
                  <div className="tk-skel" style={{ width: "70%" }} />
                  <div className="tk-skel tk-hide-sm" style={{ width: 90 }} />
                  <div className="tk-skel tk-hide-sm" style={{ width: 80 }} />
                  <div className="tk-skel" style={{ width: 110 }} />
                </div>
              ))
            : events.slice(0, 6).map((ev, row) => {
                const d = validDate(ev.date);
                const flap = d
                  ? `${d.toLocaleString("en-NG", { month: "short" }).toUpperCase()} ${String(d.getDate()).padStart(2, "0")}`
                  : "SOON";
                const status = eventStatus(ev);
                const price = lowestPrice(ev);
                return (
                  <button
                    key={ev._id || row}
                    className="tk-brow"
                    role="listitem"
                    onClick={() => onOpen(eventPath(ev))}
                    aria-label={`${ev.title}, ${d ? d.toDateString() : "date to be announced"}, ${eventPlace(ev)}, ${priceLabel(price, "from ")}, ${status.label}`}
                  >
                    <span className="tk-flaps" aria-hidden="true">
                      {flap.split("").map((c, i) => (
                        <span
                          className="tk-flap"
                          key={i}
                          style={reduce ? undefined : { animationDelay: `${row * 110 + i * 35}ms` }}
                        >
                          {c === " " ? "·" : c}
                        </span>
                      ))}
                    </span>
                    <span className="tk-brow__name" aria-hidden="true">{ev.title}</span>
                    <span className="tk-brow__city tk-hide-sm" aria-hidden="true">{eventPlace(ev)}</span>
                    <span className="tk-brow__price tk-hide-sm" aria-hidden="true">{priceLabel(price)}</span>
                    <span className={`tk-chip tk-chip--${status.kind}`} aria-hidden="true">
                      {status.label}
                    </span>
                  </button>
                );
              })}
        </div>
      </div>
    </section>
  );
}

/* ── Photo wall ──────────────────────────────────────────── */
const WALL = [
  { src: PHOTOS[0], r: "-2.5deg" },
  { src: PHOTOS[4], r: "1.8deg" },
  { src: PHOTOS[5], r: "-1deg" },
  { src: PHOTOS[6], r: "2.6deg" },
  { src: PHOTOS[7], r: "-1.8deg" },
  { src: PHOTOS[8], r: "1.2deg" },
  { src: PHOTOS[9], r: "-2.2deg" },
  { src: PHOTOS[3], r: "2deg" },
  { src: PHOTOS[1], r: "-1.4deg" },
  { src: PHOTOS[2], r: "1.6deg" },
];

function PhotoWall() {
  return (
    <section className="tk-section" aria-labelledby="tk-wall-title">
      <div className="tk-wrap">
        <h2 className="tk-h2" id="tk-wall-title">Where tickets lead</h2>
        <p className="tk-lead" style={{ marginTop: 14 }}>
          Real rooms, real crowds. Every one of these started with a QR code at the door.
        </p>
        <div className="tk-wall">
          {WALL.map((p, i) => (
            <figure className="tk-photo" key={p.src} style={{ "--r": p.r }}>
              <img src={p.src} alt="" loading="lazy" decoding="async" width="716" height="955" />
              <figcaption className="tk-mono" aria-hidden="true">
                Admit · {String(i + 1).padStart(3, "0")}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── How a ticket travels: guests vs organizers ─────────── */
const GUEST_STEPS = [
  { n: "01", t: "Find", p: "Browse events or search by name, city or date. No sign-up, ever.", r: "-6deg" },
  { n: "02", t: "Pay", p: "Card, bank transfer or USSD through Paystack. Just your name, email and phone.", r: "4deg" },
  { n: "03", t: "Get your QR", p: "Your ticket lands in your email straight away. Lost it? Find it any time with your email.", r: "-3deg" },
  { n: "04", t: "Walk in", p: "One scan at the gate and you're in. Each QR works once, so nobody can copy yours.", r: "6deg" },
];
const ORGANIZER_STEPS = [
  { n: "01", t: "Sign up", p: "Create your organizer account with your email and WhatsApp number.", r: "5deg" },
  { n: "02", t: "Create", p: "Add your event, ticket types, limits, private invites and guest questions.", r: "-4deg" },
  { n: "03", t: "Scan", p: "Gate staff scan on any phone. Duplicates are blocked; exits and re-entries are tracked.", r: "3deg" },
  { n: "04", t: "Get paid", p: "Watch sales live and withdraw to your Nigerian bank account whenever you want.", r: "-6deg" },
];

function Journey() {
  return (
    <section className="tk-journey" id="how">
      <div className="tk-wrap">
        <h2 className="tk-h2">How a ticket travels</h2>
        <p className="tk-lead" style={{ marginTop: 14 }}>
          Guests never need an account. Only organizers sign up, to run their events.
        </p>

        <div className="tk-track" id="guests">
          <div className="tk-track__label">
            <h3>For guests</h3>
            <span className="tk-mono">No account needed</span>
          </div>
          <ol className="tk-steps">
            {GUEST_STEPS.map((s) => (
              <li className="tk-step" key={s.n}>
                <span className="tk-stamp" style={{ "--r": s.r }} aria-hidden="true">
                  <small>Step</small>
                  <b>{s.n}</b>
                </span>
                <h4>{s.t}</h4>
                <p>{s.p}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="tk-track" id="organizers">
          <div className="tk-track__label">
            <h3>For organizers</h3>
            <span className="tk-mono">Free to start</span>
          </div>
          <ol className="tk-steps">
            {ORGANIZER_STEPS.map((s) => (
              <li className="tk-step tk-step--purple" key={s.n}>
                <span className="tk-stamp" style={{ "--r": s.r }} aria-hidden="true">
                  <small>Step</small>
                  <b>{s.n}</b>
                </span>
                <h4>{s.t}</h4>
                <p>{s.p}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ── Buy on WhatsApp ─────────────────────────────────────── */
function WhatsAppSection({ events = [] }) {
  const ev = events[0] || {};
  const title = ev.title || "your next event";
  const place = ev.location && ev.city ? `${ev.location}, ${ev.city}` : ev.city || ev.location || "your city";
  const d = validDate(ev.date);
  const date = d ? d.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short" }) : "your event date";
  const price = lowestPrice(ev);
  const priceText = price == null ? "see prices" : price === 0 ? "free" : `from ₦${price.toLocaleString("en-NG")}`;
  const enabled = whatsappBuyEnabled();
  const url = enabled ? `https://wa.me/${botNumber()}?text=${encodeURIComponent("menu")}` : null;

  const lines = [
    "Browse every live event without leaving the chat",
    "Type an event name to jump straight to it",
    "Pay by card, payment link or bank transfer",
    "Your QR ticket arrives right in the conversation",
  ];

  return (
    <section className="tk-section" id="whatsapp">
      <div className="tk-wrap tk-wa">
        <div>
          <p className="tk-mono tk-accent" style={{ fontSize: 13 }}>On WhatsApp</p>
          <h2 className="tk-h2" style={{ marginTop: 12 }}>Buy in the chat</h2>
          <p className="tk-lead" style={{ marginTop: 16 }}>
            No app to install and no account to create. Message the Tictify bot
            and buy in the same chat you use every day.
          </p>
          <ul className="tk-wa__list">
            {lines.map((l) => (
              <li key={l}>
                <Icon name="check" /> {l}
              </li>
            ))}
          </ul>
          {enabled ? (
            <a className="tk-btn tk-btn--lg tk-wa__btn" href={url} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" /> Open the WhatsApp bot
            </a>
          ) : (
            <p className="tk-wa__soon">
              <Icon name="info" /> Coming soon to this number. Every event page
              will carry a “Buy on WhatsApp” link.
            </p>
          )}
        </div>

        <div className="tk-chat" aria-hidden="true">
          <div className="tk-chat__head tk-mono">
            <span>Tictify bot</span>
            <span>Online</span>
          </div>
          <div className="tk-bubble tk-bubble--in">
            <strong>Welcome to Tictify!</strong> Buy event tickets right here.
          </div>
          <div className="tk-bubble tk-bubble--out">{title}</div>
          <div className="tk-bubble tk-bubble--in">
            Found <strong>{title}</strong>: {date} · {place} · {priceText}
          </div>
          <div className="tk-bubble tk-bubble--out">1</div>
          <div className="tk-bubble tk-bubble--in">Paid. Your QR ticket is below. See you there!</div>
        </div>
      </div>
    </section>
  );
}

/* ── Pricing ─────────────────────────────────────────────── */
function Pricing() {
  const navigate = useNavigate();
  const plans = [
    {
      kind: "Free events",
      amount: "₦0",
      per: "per ticket",
      items: ["Unlimited free events", "QR ticketing included", "Guest list & scanning", "Email delivery"],
      cta: "Start free →",
    },
    {
      kind: "Paid events",
      amount: "₦50 + 2%",
      per: "per paid order",
      items: ["Everything in Free", "Secure online payments", "Real-time sales analytics", "Bank payouts on demand"],
      cta: "Start selling →",
    },
  ];
  return (
    <section className="tk-section" id="pricing">
      <div className="tk-wrap">
        <h2 className="tk-h2 tk-accent">Two prices. No surprises.</h2>
        <p className="tk-lead" style={{ marginTop: 14 }}>
          Organizers only pay when they earn. Guests pay the ticket price shown.
        </p>
        <div className="tk-prices">
          {plans.map((p) => (
            <div className="tk-price" key={p.kind}>
              <div className="tk-price__body">
                <p className="tk-mono" style={{ fontSize: 13, color: "var(--tk-on-paper-2)" }}>{p.kind}</p>
                <p className="tk-price__amount">{p.amount}</p>
                <p className="tk-price__per">{p.per}</p>
                <ul className="tk-price__list">
                  {p.items.map((i) => (
                    <li key={i}>
                      <Icon name="check" /> {i}
                    </li>
                  ))}
                </ul>
              </div>
              <button className="tk-price__stub" onClick={() => navigate("/register")}>
                {p.cta}
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Closing CTA ─────────────────────────────────────────── */
function ClosingCTA() {
  const navigate = useNavigate();
  const [alertState, setAlertState] = useState(null); // null | "busy" | {ok,message}

  async function enableAlerts() {
    if (alertState === "busy") return;
    setAlertState("busy");
    try {
      const { subscribeToPush } = await import("../services/pushService.js");
      setAlertState(await subscribeToPush("events"));
    } catch {
      setAlertState({ ok: false, message: "Could not turn on alerts. Try again." });
    }
  }

  return (
    <section className="tk-section">
      <div className="tk-wrap">
        <p className="tk-cta__title">
          Your event.
          <br />
          <span className="tk-accent">Next.</span>
        </p>
        <div className="tk-cta__row">
          <button className="tk-btn tk-btn--purple tk-btn--lg" onClick={() => navigate("/register")}>
            Create an event <Icon name="arrowRight" />
          </button>
          <button
            className="tk-btn tk-btn--ghost tk-btn--lg"
            onClick={enableAlerts}
            disabled={alertState === "busy"}
          >
            {alertState === "busy" ? "Turning on…" : (<><Icon name="bell" /> Get event alerts</>)}
          </button>
        </div>
        {alertState && alertState !== "busy" && (
          <p className={`tk-cta__note ${alertState.ok ? "is-ok" : "is-err"}`} role="status">
            {alertState.message}
          </p>
        )}
      </div>
    </section>
  );
}

/* ── Footer ──────────────────────────────────────────────── */
function Footer() {
  const navigate = useNavigate();
  const scrollTo = (id) =>
    document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });

  return (
    <footer className="tk-footer">
      <div className="tk-wrap">
        <div className="tk-footer__grid">
          <div className="tk-footer__brand">
            <img src={logo} alt="Tictify" className="tk-logo" width="113" height="36" />
            <p>Event ticketing for organizers and guests who want the door to just work.</p>
          </div>
          <div className="tk-footer__col">
            <h4>Guests</h4>
            <button onClick={() => navigate("/events")}>Find an event</button>
            <button onClick={() => navigate("/my-tickets")}>Find my tickets</button>
            <button onClick={() => scrollTo("guests")}>How buying works</button>
            <button onClick={() => navigate("/affiliate")}>Become an affiliate</button>
          </div>
          <div className="tk-footer__col">
            <h4>Organizers</h4>
            <button onClick={() => navigate("/register")}>Create an event</button>
            <button onClick={() => navigate("/login")}>Organizer login</button>
            <button onClick={() => scrollTo("organizers")}>How selling works</button>
            <button onClick={() => navigate("/campusambassadors")}>Become a Campus Partner</button>
          </div>
          <div className="tk-footer__col">
            <h4>Product</h4>
            <button onClick={() => scrollTo("pricing")}>Pricing</button>
            <button onClick={() => navigate("/gate/login")}>Gate staff login</button>
            <a href="/blog" style={{ padding: "8px 0", color: "var(--tk-text)", textDecoration: "none" }}>Blog</a>
          </div>
        </div>

        <div className="tk-footer__legal">
          <button onClick={() => navigate("/terms")}>Terms of Service</button>
          <button onClick={() => navigate("/privacy")}>Privacy Policy</button>
          <button onClick={() => navigate("/refunds")}>Refunds</button>
          <a href="mailto:tictify@gmail.com">tictify@gmail.com</a>
        </div>
        <div className="tk-footer__bottom">
          <p>
            © {new Date().getFullYear()} Tictify. All rights reserved. · Tictify Nigeria Limited (Company Registration No. 9279658)
          </p>
          <p className="tk-mono" style={{ fontSize: 12 }}>Built for events across Nigeria</p>
        </div>
      </div>
    </footer>
  );
}
