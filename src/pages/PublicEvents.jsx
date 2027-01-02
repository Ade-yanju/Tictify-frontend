/* ═══════════════════════════════════════════════════════════
   PublicEvents.jsx — "What's on": the event listing as a rack
   of admit-one tickets. Photo stub · perforation · paper body.
   Data logic (fetch + 30s live poll + filters) is unchanged.
   Styles: styles/public-events.css on top of PublicDS / tk- tokens.
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import { Paged } from "../components/Pagination";
import PublicOrganizerAttribution from "../components/PublicOrganizerAttribution";
import { PubHead, PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import "../styles/public-events.css";

const CATEGORIES = [
  "All",
  "Nightlife",
  "Comedy",
  "Concert",
  "Sports",
  "Workshop",
  "Festival",
  "Campus",
  "Other",
];

/* ── Loading: ticket-shaped placeholders ─────────────────── */
function SkeletonCard() {
  return (
    <div className="pev-card is-skel" aria-hidden="true">
      <div className="pev-card-media"><Skel w="100%" h="100%" r={0} style={{ position: "absolute", inset: 0 }} /></div>
      <div className="pev-perf"><span className="is-l" /><span className="is-r" /></div>
      <div className="pev-card-body">
        <Skel paper w="62%" h={11} />
        <Skel paper w="88%" h={26} style={{ marginTop: 14 }} />
        <Skel paper w="54%" h={26} style={{ marginTop: 6 }} />
        <Skel paper w="70%" h={13} style={{ marginTop: 16 }} />
        <div className="pev-card-foot">
          <Skel paper w={92} h={30} />
          <Skel paper w={64} h={12} />
        </div>
      </div>
    </div>
  );
}

/* ── Event ticket ────────────────────────────────────────── */
function EventCard({ event, onClick, index }) {
  /* Prefer the server's `remaining` (capped by both capacity AND the
     tiers' real quantities). Only fall back to a local estimate for
     older payloads that don't carry it. */
  const sold = (event.ticketTypes || []).reduce((s, t) => s + (t.sold || 0), 0);
  const remaining =
    typeof event.remaining === "number"
      ? event.remaining
      : event.capacity != null
        ? Math.max(event.capacity - sold, 0)
        : null;
  const prices = (event.ticketTypes || [])
    .map((t) => Number(t.price) || 0)
    .filter((p) => p > 0);
  const startingPrice = prices.length
    ? `₦${Math.min(...prices).toLocaleString()}`
    : "Free";

  const now = new Date();
  const start = new Date(event.date);
  const state =
    remaining === 0
      ? { label: "Sold Out", type: "SOLD_OUT" }
      : now < start
        ? { label: "Upcoming", type: "UPCOMING" }
        : { label: "Live Now", type: "ONGOING" };

  const disabled = state.type === "SOLD_OUT";

  const low = remaining != null && remaining > 0 && remaining < 20;
  const hintLow = remaining == null && Boolean(event.lowStock); // counts hidden by the organizer
  const chip = disabled
    ? { kind: "out", text: "Sold out" }
    : low || hintLow
      ? { kind: "low", text: hintLow ? "Almost gone" : `${remaining} left` }
      : state.type === "ONGOING"
        ? { kind: "live", text: "Live now" }
        : startingPrice === "Free"
          ? { kind: "free", text: "Free entry" }
          : { kind: "sale", text: "On sale" };
  const d = new Date(event.date);
  const valid = !Number.isNaN(d.getTime());
  const month = valid ? d.toLocaleString("en-NG", { month: "short" }).toUpperCase() : "TBA";
  const dayNum = valid ? String(d.getDate()).padStart(2, "0") : "--";
  const weekday = valid ? d.toLocaleString("en-NG", { weekday: "short" }).toUpperCase() : "";

  return (
    <article
      className={`pev-card ${disabled ? "is-disabled" : ""}`}
      style={{ animationDelay: `${Math.min(index, 11) * 50}ms` }}
    >
      <div className="pev-card-media">
        {event.bannerFit === "contain" ? (
          <>
            <img src={event.banner} alt="" aria-hidden="true" loading="lazy" className="pev-img-back" />
            <img src={event.banner} alt="" loading="lazy" className="pev-img-front" />
          </>
        ) : (
          <img src={event.banner} alt="" loading="lazy" />
        )}
        <span className="pev-date" aria-hidden="true">
          <small>{month}</small>
          <b>{dayNum}</b>
          {weekday && <small>{weekday}</small>}
        </span>
        <span className={`pev-chip is-${chip.kind} tk-mono`}>{chip.text}</span>
      </div>

      <div className="pev-perf" aria-hidden="true"><span className="is-l" /><span className="is-r" /></div>
      <div className="pev-card-body">
        <p className="pev-card-meta tk-mono">
          <span>{valid ? d.toDateString() : "Date to be announced"}</span>
          {event.city && <span>{event.city}</span>}
        </p>
        <h3 className="pev-card-title tk-display">
          <button
            type="button"
            className="pev-card-link"
            disabled={disabled}
            onClick={() => !disabled && onClick(event.slug || event._id)}
          >
            {event.title}
          </button>
        </h3>
        {event.location && (
          <p className="pev-card-venue">
            <Icon name="pin" size={14} /> <span>{event.location}</span>
          </p>
        )}
        <PublicOrganizerAttribution event={event} compact />

        <div className="pev-card-foot">
          <span className="pev-price">
            <small className="tk-mono">{startingPrice === "Free" ? "Entry" : "From"}</small>
            <b>{startingPrice}</b>
          </span>
          <span className={`pev-left tk-mono ${low ? "is-low" : ""}`}>
            {remaining == null
              ? hintLow ? "Almost gone" : "Tickets available"
              : remaining > 0
                ? `${remaining.toLocaleString()} left`
                : "Sold out"}
          </span>
          <span className="pev-go" aria-hidden="true">
            {disabled ? <Icon name="lock" size={16} /> : <Icon name="arrowRight" size={18} />}
          </span>
        </div>
      </div>
    </article>
  );
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function PublicEvents() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState(() => searchParams.get("search") || "");
  const [dateFilter] = useState(() => searchParams.get("date") || "any");
  const [category, setCategory] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    let active = true;

    async function load(initial) {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/events`);
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (active) {
          setEvents(Array.isArray(data) ? data : []);
          setError("");
        }
      } catch {
        // Only surface an error on the FIRST load — a failed background
        // refresh shouldn't blank out tickets the visitor is looking at.
        if (active && initial) setError("Unable to load events at the moment.");
      } finally {
        if (active && initial) setLoading(false);
      }
    }

    load(true);

    /* Live "tickets left": re-fetch every 30s so counts update without a
       reload. Paused while the tab is hidden to spare the free dyno. */
    const POLL_MS = 30000;
    let timer = null;
    const start = () => {
      if (!timer) timer = setInterval(() => load(false), POLL_MS);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVisible = () => {
      if (document.hidden) stop();
      else {
        load(false); // catch up immediately on return
        start();
      }
    };
    start();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const filteredEvents = useMemo(() => {
    const now = new Date();
    const q = search.toLowerCase().trim();
    return events.filter((e) => {
      if (new Date(e.endDate) <= now) return false;
      if (category !== "All" && (e.category || "Other") !== category)
        return false;
      const eventDate = new Date(e.date);
      if (dateFilter !== "any" && !Number.isNaN(eventDate.getTime())) {
        const today = new Date(now);
        today.setHours(0, 0, 0, 0);
        if (dateFilter === "7days") {
          const nextWeek = new Date(today);
          nextWeek.setDate(nextWeek.getDate() + 7);
          if (eventDate < today || eventDate > nextWeek) return false;
        }
        if (dateFilter === "weekend") {
          const weekendStart = new Date(today);
          weekendStart.setDate(weekendStart.getDate() + ((6 - today.getDay() + 7) % 7));
          const weekendEnd = new Date(weekendStart);
          weekendEnd.setDate(weekendEnd.getDate() + 1);
          weekendEnd.setHours(23, 59, 59, 999);
          if (eventDate < weekendStart || eventDate > weekendEnd) return false;
        }
      }
      return (
        !q ||
        e.title?.toLowerCase().includes(q) ||
        e.location?.toLowerCase().includes(q)
      );
    });
  }, [events, search, category, dateFilter]);

  const clearFilters = () => {
    setSearch("");
    setCategory("All");
  };
  const filtered = search.trim() !== "" || category !== "All";

  return (
    <PubPage className="pev-page">
      <PubHead
        kicker={loading ? "Live events" : `Live events · ${filteredEvents.length} to explore`}
        title="What's on"
        accent="near you"
        lead="Concerts, comedy, campus nights and more. Pick a ticket, pay securely, and get a QR code in your inbox."
      />

      {/* ── Search + categories ── */}
      <section className="pev-tools" aria-label="Search and filter events">
        <label className={`pev-search ${searchFocused ? "is-focus" : ""}`}>
          <span className="tk-sr">Search events</span>
          <Icon name="search" size={20} />
          <input
            type="search"
            placeholder="Search by event or venue"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
          {search && (
            <button type="button" className="pev-clear" aria-label="Clear search" onClick={() => setSearch("")}>
              <Icon name="x" size={16} />
            </button>
          )}
        </label>
        <div className="pev-cats" role="group" aria-label="Filter by category">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              className={`pev-cat tk-mono ${category === c ? "is-active" : ""}`}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </button>
          ))}
        </div>
        <ul className="pev-proof tk-mono" aria-label="Why book on Tictify">
          <li><Icon name="shield" size={14} /> Secure Paystack checkout</li>
          <li><Icon name="ticket" size={14} /> Instant QR ticket</li>
          <li><Icon name="mail" size={14} /> Sent to your email</li>
        </ul>
      </section>

      {/* ── Results ── */}
      <section className="pev-results" aria-label="Events">
        {loading ? (
          <PubLoading label="Loading events…">
            <div className="pev-grid">
              {Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)}
            </div>
          </PubLoading>
        ) : error ? (
          <PubStatus
            tone="bad"
            icon="wifi"
            kicker="Connection"
            title="Couldn't load events"
            actions={
              <button type="button" className="tk-btn tk-btn--ink" onClick={() => window.location.reload()}>
                Try again
              </button>
            }
          >
            {error} Check your connection and try again.
          </PubStatus>
        ) : filteredEvents.length === 0 ? (
          <PubStatus
            icon="ticket"
            kicker="No matches"
            title={filtered ? "Nothing matches that" : "No events yet"}
            actions={
              filtered && (
                <button type="button" className="tk-btn tk-btn--ink" onClick={clearFilters}>
                  Clear filters
                </button>
              )
            }
          >
            {filtered
              ? "Try a different search term or another category."
              : "New events are added every week. Check back soon."}
          </PubStatus>
        ) : (
          <>
            <p className="pev-count tk-mono" aria-live="polite">
              {filteredEvents.length} event{filteredEvents.length !== 1 ? "s" : ""}
              {category !== "All" ? ` · ${category}` : ""}
              {search.trim() ? ` · “${search.trim()}”` : ""}
            </p>
            <Paged items={filteredEvents} perPage={12} perPageOptions={[12, 24, 48]} label="events">{(rows) => (
              <div className="pev-grid">
                {rows.map((ev, i) => (
                  <EventCard
                    key={ev._id}
                    event={ev}
                    index={i}
                    onClick={(id) => navigate(`/events/${id}`)}
                  />
                ))}
              </div>
            )}</Paged>
          </>
        )}
      </section>
    </PubPage>
  );
}
