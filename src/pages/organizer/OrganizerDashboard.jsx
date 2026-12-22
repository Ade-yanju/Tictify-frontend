/* ═══════════════════════════════════════════════════════════
   OrganizerDashboard.jsx — Organizer overview
   Built on the organizer design system (styles/organizer-ds.css).
   Frame, top to bottom:
     1 Header       kicker · greeting · Scan / Create actions
     2 WhatsApp     gate banner (until a number is on file)
     3 Hero         wallet boarding pass (7) · 2×2 ticket stats (5)
     4 Insights     daily sales (8) · ticket mix (4)
     5 Work         your events (8) · capacity + shortcuts (4)
   Data, 15s polling and auth handling are unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { fetchOrganizerDashboard } from "../../services/dashboardService";
import { getToken, getUser, logout, updateProfile } from "../../services/authService";
import { normalizeWhatsApp, formatWhatsApp } from "../../utils/phone";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import "../../styles/organizer-dashboard.css";

/* ── Formatting ──────────────────────────────────────────────── */
function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
const num = (n) => Number(n || 0).toLocaleString("en-NG");
const naira = (n) => `₦${num(Math.round(Number(n) || 0))}`;
function compactNaira(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1_000_000) return `₦${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 10_000) return `₦${(v / 1_000).toFixed(1)}K`;
  return naira(v);
}
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
function statusTone(status) {
  if (status === "LIVE") return "is-live";
  if (status === "ENDED") return "is-ended";
  if (status === "DRAFT") return "is-draft";
  return "is-pending";
}
function dateParts(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return {
    month: d.toLocaleDateString("en-GB", { month: "short" }),
    day: d.getDate(),
    full: d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  };
}

/* ── Safe defaults ───────────────────────────────────────────── */
const EMPTY = {
  organizer: { name: "", email: "", avatar: null },
  stats: { walletBalance: 0, totalEarnings: 0, events: 0, ticketsSold: 0, revenue: 0, upcoming: 0, live: 0 },
  events: [],
  salesTrend: [],
  ticketMix: [],
  capacity: {},
};

function normalizeStats(raw) {
  const s = raw ?? {};
  return {
    walletBalance: Number(s.walletBalance) || 0,
    totalEarnings: Number(s.totalEarnings) || 0,
    events: Number(s.events) || 0,
    ticketsSold: Number(s.ticketsSold) || 0,
    revenue: Number(s.revenue) || 0,
    upcoming: Number(s.upcoming) || 0,
    live: Number(s.live) || 0,
  };
}

/* ══════════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════════ */
export default function OrganizerDashboard() {
  const navigate = useNavigate();
  const pollingRef = useRef(null);
  const lastBalanceRef = useRef(null);
  const flashTimerRef = useRef(null);

  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [syncedAt, setSyncedAt] = useState(null);
  const [flash, setFlash] = useState(null);
  const [modal, setModal] = useState({ open: false, message: "", isAuth: false });

  /* Seeded from the stored session so the banner decides on first
     paint; `?? null` keeps "absent" distinct from an older session
     saved before the field existed. */
  const [whatsapp, setWhatsapp] = useState(() => getUser()?.whatsapp ?? null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetchOrganizerDashboard();
      const nextStats = normalizeStats(res?.stats);
      // Flash the balance green/red when a poll brings a new value.
      const before = lastBalanceRef.current;
      if (before !== null && nextStats.walletBalance !== before) {
        setFlash(nextStats.walletBalance > before ? "up" : "down");
        clearTimeout(flashTimerRef.current);
        flashTimerRef.current = setTimeout(() => setFlash(null), 900);
      }
      lastBalanceRef.current = nextStats.walletBalance;
      setData(() => {
        return {
          organizer: {
            name: res?.organizer?.name ?? "",
            email: res?.organizer?.email ?? "",
            avatar: res?.organizer?.avatar ?? null,
          },
          stats: nextStats,
          events: Array.isArray(res?.events) ? res.events : [],
          salesTrend: Array.isArray(res?.salesTrend) ? res.salesTrend : [],
          ticketMix: Array.isArray(res?.ticketMix) ? res.ticketMix : [],
          capacity: res?.capacity || {},
        };
      });
      setSyncedAt(new Date());
      /* The server is the authority on the WhatsApp number; `undefined`
         means an older backend that doesn't send it yet. */
      if (res?.organizer?.whatsapp !== undefined) setWhatsapp(res.organizer.whatsapp);
    } catch (err) {
      // Auth errors stop polling; network blips retry on the next tick.
      if (err?.type === "AUTH") {
        clearInterval(pollingRef.current);
        setModal({ open: true, isAuth: true, message: err.message || "Your session has expired. Please login again." });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    pollingRef.current = setInterval(loadDashboard, 15_000);
    return () => {
      clearInterval(pollingRef.current);
      clearTimeout(flashTimerRef.current);
    };
  }, [loadDashboard]);

  function handleLogout() {
    clearInterval(pollingRef.current);
    logout();
    navigate("/login", { replace: true });
  }

  async function enableSaleAlerts() {
    const [{ subscribeToPush }] = await Promise.all([import("../../services/pushService.js")]);
    const result = await subscribeToPush("sales", getToken());
    setModal({ open: true, isAuth: false, message: result.message });
  }

  const { organizer, stats, events, salesTrend, ticketMix, capacity } = data;
  const firstName = (organizer.name || "").trim().split(/\s+/)[0] || "organizer";

  return (
    <OrganizerChrome active="/organizer/dashboard" legacyPrefix="db" onLogout={getToken() ? handleLogout : undefined}>
      {modal.open && (
        <Modal
          message={modal.message}
          isAuth={modal.isAuth}
          onConfirm={modal.isAuth ? handleLogout : () => setModal({ open: false, message: "", isAuth: false })}
        />
      )}

      {loading ? (
        <DashSkeleton />
      ) : (
        <div className="ds-page db-page">
          {/* 1 ── Header */}
          <header className="ds-head">
            <div className="ds-head-text">
              <span className="ds-kicker">Organizer overview</span>
              <h1 className="ds-title">
                {getGreeting()}, <em>{firstName}</em>
              </h1>
              <p className="ds-sub">
                {stats.live > 0
                  ? `${num(stats.live)} event${stats.live === 1 ? " is" : "s are"} selling right now.`
                  : stats.upcoming > 0
                    ? `${num(stats.upcoming)} upcoming event${stats.upcoming === 1 ? "" : "s"} on your calendar.`
                    : "Create an event and start selling in minutes."}
              </p>
            </div>
            <div className="ds-head-actions">
              <button type="button" className="ds-btn is-secondary" onClick={() => navigate("/organizer/scan/select")}>
                <Icon name="qr" size={17} /> Scan tickets
              </button>
              <button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/create-event")}>
                <Icon name="plus" size={17} /> Create event
              </button>
            </div>
          </header>

          {/* 2 ── WhatsApp gate */}
          {!whatsapp && <WhatsAppBanner onSaved={(user) => setWhatsapp(user?.whatsapp || null)} />}

          {/* 3 ── Hero */}
          <section className="db-hero" aria-label="Wallet and key figures">
            <WalletPass
              balance={stats.walletBalance}
              flash={flash}
              earnings={stats.totalEarnings}
              syncedAt={syncedAt}
              onWithdraw={() => navigate("/organizer/withdraw")}
              onHistory={() => navigate("/organizer/transactions")}
            />
            <div className="db-stats">
              <Stat icon="coins" label="Revenue" value={compactNaira(stats.revenue)} title={naira(stats.revenue)} meta="Gross ticket sales" />
              <Stat icon="ticket" label="Tickets sold" value={num(stats.ticketsSold)} meta={`Across ${num(stats.events)} event${stats.events === 1 ? "" : "s"}`} />
              <Stat icon="live" label="Live now" value={num(stats.live)} meta={stats.live ? "On sale today" : "Nothing on sale"} />
              <Stat icon="calendar" label="Upcoming" value={num(stats.upcoming)} meta="Scheduled events" />
            </div>
          </section>

          {/* 4 ── Insights */}
          <section className="db-insights" aria-label="Sales insights">
            <SalesTrend trend={salesTrend} />
            <TicketMix mix={ticketMix} total={stats.ticketsSold} />
          </section>

          {/* 5 ── Work */}
          <section className="db-work">
            <EventsPanel
              events={events}
              onOpen={(id) => navigate(`/organizer/stats?eventId=${id}`)}
              onAll={() => navigate("/organizer/events")}
              onCreate={() => navigate("/organizer/create-event")}
            />
            <div className="db-side">
              <CapacityPanel capacity={capacity} sold={stats.ticketsSold} />
              <Shortcuts
                items={[
                  ["bars", "Ticket sales", "Revenue by event", () => navigate("/organizer/sales")],
                  ["trend", "Event stats", "Attendance and scans", () => navigate("/organizer/stats")],
                  ["users", "Guests & invites", "Lists and invitations", () => navigate("/organizer/guests")],
                  ["ticket", "Transactions", "Full account ledger", () => navigate("/organizer/transactions")],
                  ["bell", "Sale alerts", "A push alert per ticket sold", enableSaleAlerts],
                ]}
              />
            </div>
          </section>
        </div>
      )}
    </OrganizerChrome>
  );
}

/* ══════════════════════════════════════════════════════════════
   COMPONENTS
══════════════════════════════════════════════════════════════ */

/* Wallet as a boarding pass: balance on the pass, earnings + actions on the stub. */
function WalletPass({ balance, flash, earnings, syncedAt, onWithdraw, onHistory }) {
  const [visible, setVisible] = useState(true);

  return (
    <article className="db-pass">
      <div className="db-pass-main">
        <div className="db-pass-top">
          <span className="db-pass-label">Wallet balance</span>
          <span className="db-pass-live"><i /> Live</span>
        </div>
        <div className="db-pass-figure">
          <strong className={`db-pass-value ${flash ? `is-${flash}` : ""}`} aria-live="polite">
            {visible ? naira(balance) : "₦ ••••••"}
          </strong>
          <button type="button" className="db-pass-eye" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide balance" : "Show balance"}>
            <Icon name={visible ? "eye" : "eyeOff"} size={18} />
          </button>
        </div>
        <p className="db-pass-note">
          Available to withdraw · updates every 15s
          {syncedAt ? ` · synced ${syncedAt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}` : ""}
        </p>
      </div>
      <div className="db-pass-stub">
        <span className="db-pass-label">Total earnings</span>
        <strong className="db-pass-stub-value" title={naira(earnings)}>{visible ? compactNaira(earnings) : "••••"}</strong>
        <div className="db-pass-actions">
          <button type="button" className="ds-btn is-light" onClick={onWithdraw}><Icon name="wallet" size={16} /> Withdraw</button>
          <button type="button" className="ds-btn is-ghost-dark" onClick={onHistory}>History</button>
        </div>
      </div>
    </article>
  );
}

function Stat({ icon, label, value, meta, title }) {
  return (
    <div className="ds-stat">
      <span className="ds-stat-label"><span>{label}</span><Icon name={icon} size={16} /></span>
      <strong className="ds-stat-value" title={title}>{value}</strong>
      {meta && <span className="ds-stat-meta">{meta}</span>}
    </div>
  );
}

/* Daily sales — single series, so one hue, no legend; peak and today
   labelled directly; every bar has a hover/focus tooltip; a table view
   carries every value. */
function SalesTrend({ trend }) {
  const [view, setView] = useState("chart");
  const [tip, setTip] = useState(null);
  const days = trend.length ? trend : Array.from({ length: 7 }, (_, i) => ({ label: "—", date: String(i), sold: 0 }));
  const values = days.map((d) => Number(d.sold || 0));
  const total = values.reduce((a, b) => a + b, 0);
  const max = Math.max(...values, 0);
  const peakIndex = max > 0 ? values.indexOf(max) : -1;
  const lastIndex = days.length - 1;
  const top = niceMax(max);
  const ticks = [top, top / 2, 0];

  return (
    <article className="ds-panel db-trend">
      <div className="ds-panel-head">
        <div>
          <span className="ds-label">Ticket sales · last 7 days</span>
          <h2 className="ds-panel-title">{num(total)} ticket{total === 1 ? "" : "s"} this week</h2>
          <p className="ds-panel-meta">{peakIndex >= 0 ? `Best day: ${days[peakIndex].label} with ${num(max)}` : "No sales recorded this week yet"}</p>
        </div>
        <div className="db-seg" role="group" aria-label="Display as">
          <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>Chart</button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>Table</button>
        </div>
      </div>

      {view === "chart" ? (
        <div className="db-bars" onPointerLeave={() => setTip(null)}>
          <div className="db-bars-grid" aria-hidden="true">
            {ticks.map((t, i) => <span key={i} style={{ bottom: `${(t / top) * 100}%` }}><em>{num(t)}</em></span>)}
          </div>
          <div className="db-bars-plot">
            {days.map((d, i) => {
              const v = values[i];
              const h = top ? (v / top) * 100 : 0;
              const labelled = v > 0 && (i === peakIndex || i === lastIndex);
              const show = () => setTip({ i, left: ((i + 0.5) / days.length) * 100, bottom: h });
              return (
                <button
                  type="button"
                  key={d.date ?? i}
                  className={`db-bar ${tip?.i === i ? "is-hover" : ""}`}
                  onPointerEnter={show}
                  onFocus={show}
                  onBlur={() => setTip(null)}
                  aria-label={`${d.label}: ${num(v)} tickets`}
                >
                  <span className="db-bar-col">
                    {labelled && <b className="db-bar-val">{num(v)}</b>}
                    <i style={{ height: `${Math.max(h, v > 0 ? 2 : 0)}%` }} />
                  </span>
                  <small className={i === lastIndex ? "is-today" : ""}>{i === lastIndex ? "Today" : d.label}</small>
                </button>
              );
            })}
            {tip && (
              <span className="ds-tip" style={{ left: `${tip.left}%`, bottom: `calc(28px + (100% - 28px) * ${tip.bottom / 100} + 30px)`, transform: "translateX(-50%)" }}>
                <b>{tip.i === lastIndex ? "Today" : days[tip.i].label}</b>
                {num(values[tip.i])} ticket{values[tip.i] === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </div>
      ) : (
        <table className="db-table">
          <thead><tr><th scope="col">Day</th><th scope="col">Tickets sold</th></tr></thead>
          <tbody>
            {days.map((d, i) => (
              <tr key={d.date ?? i}><td>{i === lastIndex ? "Today" : d.label}</td><td>{num(values[i])}</td></tr>
            ))}
            <tr className="is-total"><td>Total</td><td>{num(total)}</td></tr>
          </tbody>
        </table>
      )}
    </article>
  );
}

/* Round an axis maximum up to a clean number (4, 10, 15, 20, 250, 3K…). */
function niceMax(v) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const m = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => s * pow >= v);
  return m * pow;
}

/* Ticket mix — a ranking, so one hue and labelled rows (no donut). */
function TicketMix({ mix, total }) {
  const rows = [...mix].map((m) => ({ name: String(m.name || "Other"), sold: Number(m.sold || 0) })).sort((a, b) => b.sold - a.sold);
  const shown = rows.slice(0, 5);
  const rest = rows.slice(5).reduce((s, r) => s + r.sold, 0);
  if (rest > 0) shown.push({ name: "Other types", sold: rest });
  const sum = rows.reduce((s, r) => s + r.sold, 0) || total || 0;
  const lead = shown[0]?.sold || 0;

  return (
    <article className="ds-panel db-mix">
      <div className="ds-panel-head">
        <div>
          <span className="ds-label">Ticket mix</span>
          <h2 className="ds-panel-title">Sales by ticket type</h2>
          <p className="ds-panel-meta">{sum ? `${num(sum)} tickets across ${rows.length} type${rows.length === 1 ? "" : "s"}` : "No tickets sold yet"}</p>
        </div>
      </div>
      {shown.length ? (
        <ul className="db-mix-list">
          {shown.map((r) => (
            <li key={r.name}>
              <div className="db-mix-row">
                <span className="db-mix-name" title={r.name}>{r.name}</span>
                <span className="db-mix-num">{num(r.sold)}</span>
                <span className="db-mix-pct">{pct(r.sold, sum)}%</span>
              </div>
              <div className="ds-meter"><i style={{ width: `${lead ? (r.sold / lead) * 100 : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="db-muted">Your best-selling ticket types will rank here.</p>
      )}
    </article>
  );
}

function EventsPanel({ events, onOpen, onAll, onCreate }) {
  const list = events.slice(0, 6);
  return (
    <article className="ds-panel db-events">
      <div className="ds-panel-head">
        <div>
          <span className="ds-label">Your events</span>
          <h2 className="ds-panel-title">{events.length ? `${num(events.length)} event${events.length === 1 ? "" : "s"}` : "No events yet"}</h2>
        </div>
        {events.length > 0 && (
          <button type="button" className="ds-link" onClick={onAll}>View all <Icon name="arrowRight" size={14} /></button>
        )}
      </div>

      {list.length ? (
        <ul className="db-ev-list">
          {list.map((e) => {
            const d = dateParts(e.date);
            const sold = Number(e.sold ?? e.ticketsSold ?? 0);
            const cap = Number(e.capacity || 0);
            const p = pct(sold, cap);
            return (
              <li key={e._id}>
                <button type="button" className="db-ev" onClick={() => onOpen(e._id)}>
                  <span className="ds-date" aria-hidden="true"><b>{d ? d.month : "TBA"}</b><span>{d ? d.day : "—"}</span></span>
                  <span className="db-ev-main">
                    <strong className="db-ev-title">{e.title || "Untitled event"}</strong>
                    <span className="db-ev-meta">{d ? d.full : "Date to be announced"}</span>
                  </span>
                  <span className="db-ev-progress">
                    <span className="db-ev-count">{num(sold)}<small>/{cap ? num(cap) : "∞"}</small></span>
                    <span className="ds-meter" title={`${p}% sold`}><i style={{ width: `${p}%` }} /></span>
                  </span>
                  <span className="db-ev-rev">{compactNaira(e.revenue)}</span>
                  <span className={`ds-stamp ${statusTone(e.status)}`}>{(e.status || "DRAFT").toLowerCase()}</span>
                  <Icon name="arrowRight" size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="ds-empty">
          <span className="ds-empty-icon"><Icon name="calendar" size={22} /></span>
          <strong>Your first event starts here</strong>
          <span>Set up tickets, pricing and a page your guests will love.</span>
          <button type="button" className="ds-btn is-primary" onClick={onCreate}><Icon name="plus" size={16} /> Create event</button>
        </div>
      )}
    </article>
  );
}

/* Capacity — three states of one whole: sold, reserved, available. */
function CapacityPanel({ capacity, sold }) {
  const total = Number(capacity.total || 0);
  const s = Number(capacity.sold ?? sold ?? 0);
  const r = Number(capacity.reserved || 0);
  const a = Number(capacity.available ?? Math.max(0, total - s - r));
  const parts = [
    ["sold", "Sold", s],
    ["reserved", "Reserved", r],
    ["available", "Available", a],
  ];
  return (
    <article className="ds-panel db-cap">
      <div className="ds-panel-head">
        <div>
          <span className="ds-label">Capacity · all events</span>
          <h2 className="ds-panel-title">{total ? `${pct(s, total)}% of seats sold` : "No capacity set"}</h2>
        </div>
      </div>
      {total ? (
        <>
          <div className="db-cap-bar" role="img" aria-label={`${num(s)} sold, ${num(r)} reserved, ${num(a)} available of ${num(total)}`}>
            {parts.map(([k, label, v]) => v > 0 && <i key={k} className={`is-${k}`} style={{ flexGrow: v }} title={`${label}: ${num(v)}`} />)}
          </div>
          <dl className="db-cap-legend">
            {parts.map(([k, label, v]) => (
              <div key={k}>
                <dt><i className={`is-${k}`} />{label}</dt>
                <dd>{num(v)}<small>{pct(v, total)}%</small></dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p className="db-muted">Add a capacity to your events to track seats here.</p>
      )}
    </article>
  );
}

function Shortcuts({ items }) {
  return (
    <nav className="ds-panel db-short" aria-label="Shortcuts">
      <span className="ds-label">Shortcuts</span>
      <ul>
        {items.map(([icon, title, desc, onClick]) => (
          <li key={title}>
            <button type="button" onClick={onClick}>
              <span className="db-short-ic"><Icon name={icon} size={17} /></span>
              <span className="db-short-text"><strong>{title}</strong><small>{desc}</small></span>
              <Icon name="arrowRight" size={15} />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function DashSkeleton() {
  return (
    <div className="ds-page db-page" aria-busy="true">
      <TictifyLoader compact label="Loading your dashboard…" />
      <div className="ds-skel" style={{ height: 96, maxWidth: 520 }} />
      <div className="db-hero">
        <div className="ds-skel" style={{ height: 232 }} />
        <div className="db-stats">{[0, 1, 2, 3].map((i) => <div className="ds-skel" style={{ height: 112 }} key={i} />)}</div>
      </div>
      <div className="db-insights">
        <div className="ds-skel" style={{ height: 300 }} />
        <div className="ds-skel" style={{ height: 300 }} />
      </div>
    </div>
  );
}

function Modal({ message, onConfirm, isAuth }) {
  return (
    <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="db-modal-title">
      <div className="ds-modal">
        <h3 id="db-modal-title">{isAuth ? "Session expired" : "Heads up"}</h3>
        <p>{message}</p>
        <button type="button" className="ds-btn is-primary is-block" onClick={onConfirm}>
          {isAuth ? "Log in again" : "Got it"}
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════
   WHATSAPP BACKFILL BANNER
   Organizers created before WhatsApp became mandatory get 403
   WHATSAPP_REQUIRED on POST /events and /withdrawals/request.
   Deliberately not dismissible; it disappears once a number saves.
   Validation mirrors backend utils/phone.js.
══════════════════════════════════════════════════════════════ */
function WhatsAppBanner({ onSaved }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const normalized = normalizeWhatsApp(value);
  const valid = Boolean(normalized);

  async function handleSave(e) {
    e.preventDefault();
    if (saving || !valid) return;
    setSaving(true);
    setError("");
    try {
      const res = await updateProfile({ whatsapp: normalized });
      onSaved(res.user);
    } catch (err) {
      setError(err?.message || "Could not save that number. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="db-wa" aria-labelledby="db-wa-title">
      <span className="db-wa-ic" aria-hidden="true"><Icon name="chat" size={20} /></span>
      <div className="db-wa-body">
        <span className="ds-label">Action needed</span>
        <h2 className="ds-panel-title" id="db-wa-title">Add your WhatsApp number</h2>
        <p className="db-wa-copy">
          You&apos;ll need it to create events and withdraw. It links your events to the WhatsApp bot and alerts you the moment a ticket sells.
        </p>
        <form className="db-wa-form" onSubmit={handleSave}>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className={`db-wa-input${value && !valid ? " is-invalid" : ""}`}
            placeholder="0801 234 5678"
            value={value}
            onChange={(ev) => { setValue(ev.target.value); setError(""); }}
            aria-label="Your WhatsApp number"
            aria-invalid={Boolean(value && !valid)}
          />
          <button type="submit" className="ds-btn is-primary" disabled={!valid || saving}>
            {saving ? "Saving…" : "Save number"}
          </button>
        </form>
        {error ? (
          <p className="db-wa-hint is-err" role="alert">{error}</p>
        ) : value && !valid ? (
          <p className="db-wa-hint is-err">That doesn&apos;t look like a valid number yet.</p>
        ) : valid ? (
          <p className="db-wa-hint is-ok"><Icon name="check" size={14} /> We&apos;ll save it as {formatWhatsApp(value)}</p>
        ) : null}
      </div>
    </section>
  );
}
