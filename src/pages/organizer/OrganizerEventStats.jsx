/* ═══════════════════════════════════════════════════════════
   OrganizerEventStats.jsx — Event performance
   Built on the organizer design system (components/OrganizerDS).
   Frame: header + event picker · portfolio strip (4) ·
   sell-through ranking (8) + door rate (4) · event tickets.
   `?eventId=` (linked from the dashboard) focuses one event.
   Stats + promoter leaderboard loading are unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getToken } from "../../services/authService";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import { PageHead, Stat, Stamp, Panel, Empty, Skeleton } from "../../components/OrganizerDS";
import { num, naira, compactNaira, pct } from "../../utils/organizerFormat";
import "../../styles/organizer-stats.css";

const EMPTY_EVENTS = [];

function fullDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? "Date to be announced"
    : d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export default function OrganizerEventStats() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const focusId = params.get("eventId");

  const [events, setEvents] = useState(EMPTY_EVENTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [promoStats, setPromoStats] = useState({});

  /* ── Load stats ── */
  useEffect(() => {
    async function loadStats() {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/organizer/events/stats`, {
          headers: { Authorization: `Bearer ${getToken()}` },
        });
        if (!res.ok) throw new Error("Failed to load stats");
        const data = await res.json();
        setEvents(Array.isArray(data) ? data : []);
      } catch {
        setError("Unable to load event statistics.");
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, []);

  /* ── Load promoter leaderboards ── */
  useEffect(() => {
    if (!events.length) return undefined;
    let cancelled = false;
    async function loadPromoters() {
      const entries = await Promise.all(
        events.map(async (event) => {
          try {
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/tickets/promoters/${event.eventId}`, {
              headers: { Authorization: `Bearer ${getToken()}` },
            });
            if (!res.ok) return [event.eventId, null];
            return [event.eventId, await res.json()];
          } catch {
            return [event.eventId, null];
          }
        }),
      );
      if (!cancelled) setPromoStats(Object.fromEntries(entries));
    }
    loadPromoters();
    return () => {
      cancelled = true;
    };
  }, [events]);

  const focused = focusId ? events.find((e) => String(e.eventId) === String(focusId)) : null;
  const shown = focused ? [focused] : events;

  const totals = events.reduce(
    (t, e) => ({
      sold: t.sold + Number(e.ticketsSold || 0),
      scanned: t.scanned + Number(e.ticketsScanned || 0),
      revenue: t.revenue + Number(e.revenue || 0),
      capacity: t.capacity + Number(e.totalTickets || Number(e.ticketsSold || 0) + Number(e.ticketsRemaining || 0)),
    }),
    { sold: 0, scanned: 0, revenue: 0, capacity: 0 },
  );

  const pick = (id) => {
    const next = new URLSearchParams(params);
    if (id) next.set("eventId", id);
    else next.delete("eventId");
    setParams(next, { replace: true });
  };

  return (
    <OrganizerChrome active="/organizer/events" legacyPrefix="st">
      {loading ? (
        <>
          <TictifyLoader compact label="Loading event performance…" />
          <Skeleton blocks={[96, [112, 112, 112, 112], [260, 260], 220, 220]} />
        </>
      ) : error ? (
        <div className="ds-page">
          <Empty icon="alert" title="Couldn’t load your stats"
            action={<button type="button" className="ds-btn is-primary" onClick={() => window.location.reload()}>Try again</button>}>
            {error}
          </Empty>
        </div>
      ) : (
        <div className="ds-page st-page">
          <PageHead
            kicker="Event performance"
            title={focused ? focused.title : "Event stats"}
            sub={focused ? fullDate(focused.date) : "Sell-through, door scans and revenue for every event you run."}
          >
            {events.length > 0 && (
              <label className="st-picker">
                <span className="ds-sr">Show event</span>
                <Icon name="calendar" size={16} />
                <select value={focused ? String(focused.eventId) : ""} onChange={(e) => pick(e.target.value)}>
                  <option value="">All events ({num(events.length)})</option>
                  {events.map((e) => <option key={e.eventId} value={String(e.eventId)}>{e.title}</option>)}
                </select>
                <Icon name="chevronDown" size={16} />
              </label>
            )}
          </PageHead>

          {events.length === 0 ? (
            <Empty icon="bars" title="No events to measure yet"
              action={<button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/create-event")}><Icon name="plus" size={16} /> Create event</button>}>
              Once you publish an event, its sales and door scans show up here.
            </Empty>
          ) : (
            <>
              {focused ? (
                <button type="button" className="ds-link st-back" onClick={() => pick("")}>
                  <Icon name="arrowLeft" size={14} /> Show all events
                </button>
              ) : (
                <>
                  <section className="ds-stats st-strip" aria-label="All events">
                    <Stat icon="ticket" label="Tickets sold" value={num(totals.sold)} meta={`${pct(totals.sold, totals.capacity)}% of ${num(totals.capacity)} seats`} />
                    <Stat icon="checkCircle" label="Admitted" value={num(totals.scanned)} meta={`${pct(totals.scanned, totals.sold)}% of tickets scanned`} />
                    <Stat icon="coins" label="Revenue" value={compactNaira(totals.revenue)} title={naira(totals.revenue)} meta="All events, gross" tone="accent" />
                    <Stat icon="calendar" label="Events" value={num(events.length)} meta={`${num(events.filter((e) => e.status === "LIVE").length)} live now`} />
                  </section>
                  <section className="st-insights">
                    <SellThrough events={events} onPick={pick} />
                    <DoorRate scanned={totals.scanned} sold={totals.sold} />
                  </section>
                </>
              )}

              <section className="st-list" aria-label="Events">
                {!focused && (
                  <div className="st-list-head">
                    <span className="ds-label">Every event</span>
                    <h2 className="ds-panel-title">Event by event</h2>
                  </div>
                )}
                {shown.map((event) => (
                  <EventTicket key={event.eventId} event={event} promo={promoStats[event.eventId]} open={Boolean(focused)} />
                ))}
              </section>
            </>
          )}
        </div>
      )}
    </OrganizerChrome>
  );
}

/* Sell-through ranking — one hue, sorted, labelled rows. */
function SellThrough({ events, onPick }) {
  const rows = events
    .map((e) => {
      const sold = Number(e.ticketsSold || 0);
      const cap = Number(e.totalTickets || sold + Number(e.ticketsRemaining || 0));
      return { id: e.eventId, title: e.title, sold, cap, rate: pct(sold, cap) };
    })
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 6);
  return (
    <Panel className="st-sell" label="Sell-through" title="Best-selling events" meta="Share of each event’s tickets already sold">
      <ul className="st-sell-list">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(String(r.id))}>
              <span className="st-sell-row">
                <span className="st-sell-name" title={r.title}>{r.title}</span>
                <span className="st-sell-num">{num(r.sold)}<small>/{num(r.cap)}</small></span>
                <span className="st-sell-pct">{r.rate}%</span>
              </span>
              <span className="ds-meter"><i style={{ width: `${r.rate}%` }} /></span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/* Door rate — one proportion, so a single figure with a ring. */
function DoorRate({ scanned, sold }) {
  const rate = pct(scanned, sold);
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <Panel className="st-door" label="At the door" title="Admission rate" meta={`${num(scanned)} of ${num(sold)} tickets scanned`}>
      <div className="st-ring" role="img" aria-label={`${rate}% of sold tickets scanned at the door`}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={r} className="st-ring-track" />
          <circle cx="60" cy="60" r={r} className="st-ring-fill" strokeDasharray={`${(rate / 100) * c} ${c}`} />
        </svg>
        <span><strong>{rate}%</strong><small>admitted</small></span>
      </div>
    </Panel>
  );
}

function EventTicket({ event, promo, open }) {
  const sold = Number(event.ticketsSold || 0);
  const left = Number(event.ticketsRemaining || 0);
  const cap = Number(event.totalTickets || sold + left);
  const scanned = Number(event.ticketsScanned || 0);
  return (
    <article className="st-ticket">
      <div className="st-ticket-media">
        {event.banner ? <img src={event.banner} alt="" loading="lazy" /> : <span aria-hidden="true"><Icon name="ticket" size={28} /></span>}
      </div>
      <div className="st-ticket-body">
        <header className="st-ticket-head">
          <div>
            <h3 className="st-ticket-title">{event.title}</h3>
            <p className="st-ticket-date">{fullDate(event.date)}</p>
          </div>
          <Stamp status={event.status} />
        </header>
        <div className="st-ticket-meter">
          <span className="ds-meter"><i style={{ width: `${pct(sold, cap)}%` }} /></span>
          <small>{pct(sold, cap)}% sold</small>
        </div>
        <dl className="st-ticket-figs">
          <div><dt>Sold</dt><dd>{num(sold)}</dd></div>
          <div><dt>Remaining</dt><dd>{num(left)}</dd></div>
          <div><dt>Scanned</dt><dd>{num(scanned)}<small>{pct(scanned, sold)}%</small></dd></div>
          <div><dt>Revenue</dt><dd className="is-money" title={naira(event.revenue)}>{compactNaira(event.revenue)}</dd></div>
        </dl>
        <PromoterBoard data={promo} open={open} />
      </div>
    </article>
  );
}

function PromoterBoard({ data, open }) {
  if (!data) return null; // still loading or fetch failed — stay quiet
  const promoters = Array.isArray(data.promoters)
    ? [...data.promoters].sort((a, b) => (b.ticketsSold ?? 0) - (a.ticketsSold ?? 0))
    : [];
  return (
    <details className="st-promo" open={open}>
      <summary>
        <Icon name="trophy" size={15} />
        <span>Promoter leaderboard</span>
        <small>{promoters.length ? `${num(promoters.length)} promoter${promoters.length === 1 ? "" : "s"}` : "No promoter sales yet"}</small>
        <Icon name="chevronDown" size={15} />
      </summary>
      {promoters.length === 0 ? (
        <p className="st-promo-empty">Share promoter links from My Events to start tracking who sells your tickets.</p>
      ) : (
        <>
          <ol className="st-promo-list">
            {promoters.map((p, i) => (
              <li key={p.code}>
                <span className={`st-promo-rank ${i < 3 ? "is-top" : ""}`}>{i + 1}</span>
                <span className="st-promo-code">{p.code}</span>
                <span className="st-promo-sold">{num(p.ticketsSold)} sold</span>
                <span className="st-promo-rev">{naira(p.revenue)}</span>
              </li>
            ))}
          </ol>
          <p className="st-promo-direct">Direct sales (no promoter): <b>{num(data.directSales)}</b> tickets</p>
        </>
      )}
    </details>
  );
}
