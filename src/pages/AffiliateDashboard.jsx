/* ═══════════════════════════════════════════════════════════
   AffiliateDashboard.jsx — Tictify Affiliate hub.
   Promo-code ticket with a balance stub · four stat tiles ·
   promotable events as ticket cards · earnings history.
   Loading is the same layout, sketched. Data logic is unchanged.
   Shared parts: components/PartnerDash.jsx (styles/partner-dash.css)
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { Paged } from "../components/Pagination";
import PagedHistory from "../components/PagedHistory";
import { EARNINGS_COLUMNS, EARNINGS_COLS } from "../components/historyColumns";
import { getToken, logout } from "../services/authService";
import { PubHead, PubStatus } from "../components/PublicDS";
import { CodeTicket, DashSkeleton, DashStat, EventCardSkeleton, PartnerFrame } from "../components/PartnerDash";

function fmtNaira(n) {
  const v = Number(n);
  return `₦${(isNaN(v) ? 0 : v).toLocaleString()}`;
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AffiliateDashboard() {
  const navigate = useNavigate();
  const location = useLocation();

  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedWaLink, setCopiedWaLink] = useState(false);
  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [copiedEventId, setCopiedEventId] = useState(null);

  useEffect(() => {
    const token = new URLSearchParams(location.search).get("affiliate_token");
    if (token) {
      localStorage.setItem("token", token);
      window.history.replaceState({}, document.title, "/affiliate/dashboard");
    }
  }, [location.search]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const token = getToken();
      if (!token) {
        navigate("/login", { replace: true });
        return;
      }
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/affiliates/me`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          navigate("/login", { replace: true });
          return;
        }
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (cancelled) return;
        setMe(data);
        setLoading(false);

        // Load promotable events after the profile resolves
        try {
          const evRes = await fetch(
            `${import.meta.env.VITE_API_URL}/api/affiliates/events`,
            { headers: { Authorization: `Bearer ${token}` } },
          );
          if (evRes.ok) {
            const evData = await evRes.json();
            if (!cancelled) setEvents(Array.isArray(evData) ? evData : []);
          }
        } catch {
          /* events section falls back to empty state */
        } finally {
          if (!cancelled) setEventsLoading(false);
        }
      } catch {
        if (!cancelled) {
          setError("Unable to load your dashboard. Please try again.");
          setLoading(false);
          setEventsLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  }

  async function copyCode() {
    await copyText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  function eventLink(id) {
    return `${window.location.origin}/events/${id}?ref=${code}`;
  }

  /* Takes the whole event: the LINK uses the pretty slug, but the
     "Copied" flag still keys off _id so the feedback lands on the
     right card even for a pre-slug event. */
  async function copyEventLink(ev) {
    await copyText(eventLink(ev.slug || ev._id));
    setCopiedEventId(ev._id);
    setTimeout(() => setCopiedEventId(null), 2000);
  }

  function shareWhatsApp(ev) {
    const text = `🎟 ${ev.title} — grab your ticket here: ${eventLink(ev.slug || ev._id)}`;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  const firstName = me?.name?.trim().split(/\s+/)[0] || "Affiliate";
  const code = me?.affiliateCode || "";
  const balance = Number(me?.balance) || 0;

  /* WhatsApp bot deep link — buyers who open it land in the Tictify
     bot with this affiliate's code pre-attributed ("ref CODE").
     Hidden entirely unless the bot number is configured. */
  const waBotNumber = import.meta.env.VITE_WHATSAPP_NUMBER;
  const waBotLink = waBotNumber
    ? `https://wa.me/${waBotNumber}?text=${encodeURIComponent(
        `Hi! I want tickets ref ${code}`,
      )}`
    : "";

  async function copyWaBotLink() {
    await copyText(waBotLink);
    setCopiedWaLink(true);
    setTimeout(() => setCopiedWaLink(false), 2000);
  }

  return (
    <PartnerFrame className="afx-page" onLogout={() => logout()}>
      {loading ? (
        <DashSkeleton cards={3} />
      ) : error ? (
        <div className="pdx-center">
          <PubStatus
            tone="bad"
            kicker="Affiliate hub"
            title="Something went wrong"
            actions={
              <button type="button" className="tk-btn tk-btn--ink" onClick={() => window.location.reload()}>
                Try again
              </button>
            }
          >
            {error}
          </PubStatus>
        </div>
      ) : (
        <>
          <PubHead
            kicker="Affiliate hub"
            title={`Welcome, ${firstName}`}
            lead="Share your links, sell tickets, get paid."
            className="pdx-head"
          />

          <CodeTicket
            label="Your promo code"
            code={code}
            actions={
              <>
                <button type="button" className="tk-btn tk-btn--purple" onClick={copyCode} disabled={!code}>
                  <Icon name={copiedCode ? "check" : "copy"} />
                  <span aria-live="polite">{copiedCode ? "Copied!" : "Copy code"}</span>
                </button>
                {waBotNumber && (
                  <button type="button" className="tk-btn tk-btn--ghost pdx-ghost-paper" onClick={copyWaBotLink} disabled={!code}>
                    <Icon name={copiedWaLink ? "check" : "whatsapp"} />
                    <span aria-live="polite">{copiedWaLink ? "Copied!" : "Share on WhatsApp"}</span>
                  </button>
                )}
              </>
            }
            note="Every event link you copy below carries this code — sales through it are yours."
            stubLabel="Balance"
            stubValue={fmtNaira(me?.balance)}
            stubAction={
              balance >= 500 ? (
                <button type="button" className="tk-btn tk-btn--paper pdx-stub-btn" onClick={() => navigate("/organizer/withdraw")}>
                  Withdraw earnings <Icon name="arrowRight" />
                </button>
              ) : (
                <p className="pdx-stub-meta"><Icon name="lock" size={13} /> Withdrawals unlock at ₦500</p>
              )
            }
          />

          <section className="pdx-stats" aria-label="Your numbers">
            <DashStat icon="wallet" label="Balance" value={fmtNaira(me?.balance)} />
            <DashStat icon="coins" label="Total earned" value={fmtNaira(me?.totalEarned)} />
            <DashStat icon="ticket" label="Tickets sold" value={(Number(me?.ticketsSold) || 0).toLocaleString()} />
            <DashStat icon="bars" label="Sales volume" value={fmtNaira(me?.salesVolume)} />
          </section>

          <section className="pdx-section" aria-labelledby="afx-events">
            <div className="pdx-section-head">
              <h2 className="pub-h2" id="afx-events">Events you can promote</h2>
              {!eventsLoading && events.length > 0 && (
                <span className="tk-mono pdx-count">{events.length} open to affiliates</span>
              )}
            </div>

            {eventsLoading ? (
              <div className="pdx-events-grid" aria-busy="true">
                <span className="tk-sr">Finding events…</span>
                {[0, 1, 2].map((i) => <EventCardSkeleton key={i} />)}
              </div>
            ) : events.length === 0 ? (
              <PubStatus icon="calendar" kicker="Nothing yet" title="No events open yet">
                No events are open to affiliates yet — check back soon.
              </PubStatus>
            ) : (
              <Paged items={events} perPage={6} perPageOptions={[6, 12, 24]} label="events">
                {(pageEvents) => (
                  <div className="pdx-events-grid">
                    {pageEvents.map((ev) => (
                      <article className="pdx-event" key={ev._id}>
                        <div className="pdx-event-media">
                          {ev.banner ? (
                            ev.bannerFit === "contain" ? (
                              <>
                                <img src={ev.banner} alt="" aria-hidden="true" loading="lazy" className="pdx-img-back" />
                                <img src={ev.banner} alt="" loading="lazy" className="pdx-img-front" />
                              </>
                            ) : (
                              <img src={ev.banner} alt="" loading="lazy" />
                            )
                          ) : (
                            <span className="pdx-event-fallback tk-display" aria-hidden="true">
                              {(ev.title || "?").charAt(0).toUpperCase()}
                            </span>
                          )}
                          <span className="pdx-rate tk-mono">{ev.affiliatePercent}% per ticket</span>
                        </div>
                        <div className="pdx-event-body">
                          <h3 className="pdx-event-title tk-display">{ev.title}</h3>
                          <p className="pdx-event-meta tk-mono">
                            <span>
                              {ev.date
                                ? new Date(ev.date).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })
                                : "Date TBA"}
                              {ev.city ? ` · ${ev.city}` : ""}
                            </span>
                            {ev.fromPrice != null && <span>From {fmtNaira(ev.fromPrice)}</span>}
                          </p>
                          <div className="pdx-event-actions">
                            <button type="button" className="tk-btn tk-btn--purple" onClick={() => copyEventLink(ev)} disabled={!code}>
                              <Icon name={copiedEventId === ev._id ? "check" : "copy"} />
                              <span aria-live="polite">{copiedEventId === ev._id ? "Copied" : "Copy my link"}</span>
                            </button>
                            <button type="button" className="tk-btn pdx-wa" onClick={() => shareWhatsApp(ev)} disabled={!code}>
                              <Icon name="whatsapp" /> WhatsApp
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </Paged>
            )}
          </section>

          <div className="pdx-history">
            <PagedHistory
              title="Earnings history"
              path="/api/affiliates/earnings"
              columns={EARNINGS_COLUMNS}
              cols={EARNINGS_COLS}
              label="entries"
              emptyText="No commissions yet. Share an event link above — every ticket sold through it shows up here."
            />
          </div>
        </>
      )}
    </PartnerFrame>
  );
}
