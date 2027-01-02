/* ═══════════════════════════════════════════════════════════
   EventDetails.jsx — the event page, in the homepage's ticket
   language (components/PublicDS + styles/event-details.css).
   Frame
     back        mono text link
     ticket      paper body (meta · title · date/doors/venue · share)
                 + photo stub (sales badge)
     grid        about (host · description) | box office (paper form
                 ticket: tiers · email · CTA · WhatsApp)
     ctabar      fixed bottom bar under 768px
   Loading shows the same ticket + box office as skeletons.
   Load, polling, ref capture and checkout hand-off are unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import ShareSheet from "../components/ShareSheet";
import Icon from "../components/Icon";
import PublicOrganizerAttribution from "../components/PublicOrganizerAttribution";
import { PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import { buyOnWhatsAppUrl } from "../utils/whatsapp";
import "../styles/event-details.css";

/* ── Early-bird helpers: earlyBirdUntil in future + earlyBirdPrice set ── */
function isEarlyBird(t) {
  return !!(
    t &&
    t.earlyBirdPrice != null &&
    t.earlyBirdUntil &&
    new Date(t.earlyBirdUntil) > new Date()
  );
}
function effectivePrice(t) {
  return isEarlyBird(t) ? Number(t.earlyBirdPrice) : t?.price;
}

/* ── Availability wording ────────────────────────────────
   `avail` comes straight from the server's availability.tiers, which
   mirrors the checkout guards — so what we print here is exactly what
   the payment endpoint will honour. Missing tier → render nothing
   rather than guess. */
const LOW_STOCK_AT = 10;

function TicketStock({ avail }) {
  if (!avail) return null;
  if (avail.soldOut) {
    return (
      <span className="evd-stock is-out" role="status">
        Sold out
      </span>
    );
  }
  /* The organizer hides counts: a hint, never a number. */
  if (avail.remaining == null) {
    return avail.lowStock ? <span className="evd-stock is-low" role="status">Almost gone</span> : null;
  }
  if (avail.remaining <= LOW_STOCK_AT) {
    return (
      <span className="evd-stock is-low" role="status">
        Only {avail.remaining} left
      </span>
    );
  }
  return <span className="evd-stock">{avail.remaining} left</span>;
}


/* ── Ticket-type option (a row on the box-office stub) ─────── */
function TicketOption({ ticket, selected, onSelect, avail }) {
  const eb = isEarlyBird(ticket) && ticket.price > 0;
  const soldOut = Boolean(avail?.soldOut);
  return (
    <label className={`evd-tier ${selected ? "is-selected" : ""} ${soldOut ? "is-soldout" : ""}`}>
      <input
        type="radio"
        name="evd-tier"
        className="tk-sr"
        checked={selected}
        disabled={soldOut}
        onChange={() => !soldOut && onSelect(ticket)}
      />
      <span className="evd-tier-radio" aria-hidden="true" />
      <span className="evd-tier-info">
        <span className="evd-tier-name">{ticket.name}</span>
        <TicketStock avail={avail} />
        {(ticket.groupSize || 1) > 1 && (
          <span className="evd-tier-desc">
            <Icon name="ticket" size={13} /> One QR code admits {ticket.groupSize} guests
          </span>
        )}
        {ticket.description && <span className="evd-tier-desc">{ticket.description}</span>}
        {eb && (
          <span className="evd-tier-eb tk-mono">
            Early bird until{" "}
            {new Date(ticket.earlyBirdUntil).toLocaleDateString("en-NG", { day: "numeric", month: "short" })}
          </span>
        )}
      </span>
      <span className="evd-tier-price">
        {eb && <s>₦{ticket.price.toLocaleString()}</s>}
        <b>{ticket.price > 0 ? `₦${Number(effectivePrice(ticket)).toLocaleString()}` : "Free"}</b>
      </span>
    </label>
  );
}

/* ── Loading: the same ticket + box office, as skeletons ──── */
function EventSkeleton() {
  return (
    <PubLoading label="Loading event…" className="evd-skel">
      <Skel w={150} h={14} />
      <div className="evd-ticket">
        <div className="evd-body">
          <Skel paper w="62%" h={12} />
          <Skel paper w="92%" h={64} r={10} style={{ marginTop: 26 }} />
          <Skel paper w="70%" h={64} r={10} style={{ marginTop: 10 }} />
          <div className="evd-facts">
            {[0, 1, 2].map((i) => (
              <div key={i} className={i === 2 ? "is-venue" : undefined}><Skel paper w={60} h={10} /><Skel paper w="80%" h={18} style={{ marginTop: 8 }} /></div>
            ))}
          </div>
        </div>
        <div className="evd-stub"><Skel w="100%" h="100%" r={0} style={{ position: "absolute", inset: 0 }} /></div>
      </div>
      <div className="evd-grid">
        <div className="evd-about">
          <Skel w={220} h={44} r={8} />
          {[100, 96, 88, 72].map((w, i) => <Skel key={i} w={`${w}%`} h={14} style={{ marginTop: i ? 10 : 20 }} />)}
        </div>
        <div className="evd-box">
          <div className="evd-box-head"><Skel w={120} h={12} style={{ opacity: .5 }} /></div>
          <div className="evd-box-body">
            {[0, 1, 2].map((i) => <Skel key={i} paper w="100%" h={64} r={14} />)}
            <Skel paper w="100%" h={56} r={12} />
            <Skel paper w="100%" h={56} r={12} />
          </div>
        </div>
      </div>
    </PubLoading>
  );
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function EventDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [event, setEvent] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [email, setEmail] = useState("");
  const [emailFocused, setEmailFocused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);

  /* ── Promoter ref capture (?ref=CODE → sessionStorage) ── */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    const host = params.get("host");
    if (ref && /^[A-Za-z0-9_-]{2,30}/.test(ref)) {
      sessionStorage.setItem("tictify_ref", ref.toUpperCase());
    }
    if (host && /^[A-Za-z0-9_-]{20,100}/.test(host)) {
      sessionStorage.setItem("tictify_host", host);
    } else {
      sessionStorage.removeItem("tictify_host");
    }
  }, []);

  useEffect(() => {
    if (!id) {
      setError("Invalid event link.");
      setLoading(false);
      return;
    }
    let active = true;

    async function load(initial) {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/events/view/${id}`,
        );
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (active) setEvent(data);
      } catch {
        // don't wipe the page a buyer is reading on a failed refresh
        if (active && initial) setError("Unable to load this event.");
      } finally {
        if (active && initial) setLoading(false);
      }
    }

    load(true);

    /* Keep tickets-left live while the buyer decides — refresh every 25s,
       paused when the tab is hidden. */
    const POLL_MS = 25000;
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
        load(false);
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
  }, [id]);

  const emailValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    [email],
  );

  /* Server-computed availability, indexed BY TIER NAME (the same key the
     checkout guard matches on). A tier absent from the payload simply
     yields undefined and renders no stock line. */
  const stockByTier = useMemo(() => {
    const map = new Map();
    for (const t of event?.availability?.tiers || []) {
      if (t?.name) map.set(t.name, t);
    }
    return map;
  }, [event]);

  /* A tier can sell out between page load and a refetch — never leave a
     sold-out tier selected, or the CTA would walk into a refusal. */
  useEffect(() => {
    if (selectedTicket && stockByTier.get(selectedTicket.name)?.soldOut) {
      setSelectedTicket(null);
    }
  }, [selectedTicket, stockByTier]);
  /* Server refuses sales past salesEndAt — never offer a buy button
     that's guaranteed to bounce */
  const salesClosed = Boolean(event?.salesClosed);
  const canProceed = emailValid && selectedTicket && !salesClosed;


  /* ── LOADING ── */
  if (loading) {
    return (
      <PubPage className="evd-page">
        <EventSkeleton />
      </PubPage>
    );
  }

  /* ── ERROR ── */
  if (error) {
    return (
      <PubPage className="evd-page">
        <PubStatus
          tone="bad"
          icon="alertTriangle"
          title="This event won't open"
          actions={
            <>
              <button type="button" className="tk-btn tk-btn--ink" onClick={() => navigate(-1)}>
                <Icon name="arrowLeft" /> Go back
              </button>
              <button type="button" className="tk-btn tk-btn--ghost evd-ghost-paper" onClick={() => navigate("/events")}>
                Browse events
              </button>
            </>
          }
        >
          <p>{error} The link may be wrong, or the event may have been taken down.</p>
        </PubStatus>
      </PubPage>
    );
  }

  const eventDate = new Date(event.date);
  /* Share the pretty slug when the server sent one; `id` (whatever
     the visitor arrived with) is the fallback for pre-slug events. */
  const eventKey = event.slug || event._id || id;
  const shareUrl = `${window.location.origin}/events/${eventKey}`;

  /* Buy-on-WhatsApp deep link. Carries the promoter code captured
     above so a guest who switches to chat still credits the affiliate
     who sent them. Null when no bot number is configured — every
     consumer below hides the option rather than linking to a dead
     chat. Read from sessionStorage (not state) because the ref may
     have been captured on an earlier page in this same visit. */
  const waBuyUrl = buyOnWhatsAppUrl(
    { slug: event.slug, _id: event._id },
    typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem("tictify_ref")
      : null,
    typeof sessionStorage !== "undefined"
      ? sessionStorage.getItem("tictify_host")
      : null,
  );
  /* The arrow rides only on the branch that actually advances — the
     three blocked states are statements, not invitations. */
  const ctaLabel = salesClosed
    ? "Ticket sales have closed"
    : !selectedTicket
      ? "Select a ticket type"
      : !emailValid
        ? "Enter your email"
        : (
          <>
            Proceed to Payment <Icon name="arrowRight" />
          </>
        );
  const goToCheckout = () =>
    navigate(`/checkout/${eventKey}`, {
      state: { ticket: selectedTicket, email },
    });

  // The organizer can hide sold / remaining numbers from guests.
  const countsHidden = Boolean(event.hideSoldCount || event.availability?.hidden);
  const sold = event.availability?.totalSold ??
    (event.ticketTypes || []).reduce((s, t) => s + (t.sold || 0), 0);
  const allSoldOut = (event.ticketTypes || []).length > 0 &&
    (event.ticketTypes || []).every((t) => stockByTier.get(t.name)?.soldOut);
  const badge = salesClosed ? "Sales closed" : allSoldOut ? "Sold out" : "On sale";
  const city = String(event.location || "").split(",").pop().trim();

  return (
    <PubPage className="evd-page">
      <button type="button" className="pub-back" onClick={() => navigate(-1)}>
        <Icon name="arrowLeft" /> Back to events
      </button>

      {/* ── The ticket ── */}
      <article className="evd-ticket">
        <div className="evd-body">
          <div className="evd-meta tk-mono">
            <span>Admit one</span>
            <span>{eventDate.toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" })}</span>
            {city && <span>{city}</span>}
          </div>

          <h1 className="evd-title tk-display">{event.title}</h1>

          <dl className="evd-facts">
            <div>
              <dt className="tk-mono">Date</dt>
              <dd>{eventDate.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "long" })}</dd>
            </div>
            <div>
              <dt className="tk-mono">Doors</dt>
              <dd>{event.time || "See details"}</dd>
            </div>
            <div className="is-venue">
              <dt className="tk-mono">Venue</dt>
              <dd>{event.location}</dd>
            </div>
          </dl>

          <div className="evd-actions">
            <button type="button" className="tk-btn tk-btn--ink evd-share" onClick={() => setShareOpen(true)} aria-haspopup="dialog">
              <Icon name="share" /> Share
            </button>
            {!countsHidden && (
              <span className="evd-sold tk-mono">
                {sold} sold
                {event.availability?.capacity != null && <> · {event.availability.remaining} left</>}
              </span>
            )}
          </div>
        </div>

        <div className="evd-stub">
          {event.bannerFit === "contain" ? (
            <>
              <img src={event.banner} alt="" aria-hidden="true" className="evd-img-back" />
              <img src={event.banner} alt={event.title} className="evd-img-front" />
            </>
          ) : (
            <img src={event.banner} alt={event.title} />
          )}
          <span className={`evd-badge tk-mono ${salesClosed || allSoldOut ? "is-off" : ""}`}>{badge}</span>
          <span className="tk-notch tk-notch--t" aria-hidden="true" />
          <span className="tk-notch tk-notch--b" aria-hidden="true" />
        </div>
      </article>

      <div className="evd-grid">
        {/* ── About ── */}
        <section className="evd-about">
          <PublicOrganizerAttribution event={event} />
          <h2 className="pub-h2">About this event</h2>
          <p className="evd-desc">{event.description}</p>
          <ul className="evd-trust tk-mono">
            <li><Icon name="lock" size={14} /> Secure Paystack checkout</li>
            <li><Icon name="qr" size={14} /> Instant QR ticket</li>
            <li><Icon name="mail" size={14} /> Sent to your email</li>
          </ul>
        </section>

        {/* ── Box office ── */}
        <aside className="evd-box" aria-labelledby="evd-box-title">
          <div className="evd-box-head tk-mono">
            <span id="evd-box-title">Box office</span>
            {!countsHidden && <span>{sold} sold</span>}
          </div>
          <div className="evd-box-body">
            <fieldset className="evd-tiers">
              <legend className="tk-sr">Choose a ticket type</legend>
              {(event.ticketTypes || []).map((ticket) => (
                <TicketOption
                  key={ticket.name}
                  ticket={ticket}
                  selected={selectedTicket?.name === ticket.name}
                  onSelect={setSelectedTicket}
                  avail={stockByTier.get(ticket.name)}
                />
              ))}
            </fieldset>

            {salesClosed ? (
              <div className="tk-alert tk-alert--err evd-closed" role="status">
                <strong><Icon name="alert" size={16} /> Ticket sales have closed</strong>
                <p>
                  {event.salesEndAt
                    ? `Sales ended ${new Date(event.salesEndAt).toLocaleString(undefined, {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}.`
                    : "Sales for this event have ended."}{" "}
                  No more tickets are available — including at the gate.
                </p>
              </div>
            ) : (
              <>
                <label className="tk-field">
                  <span className="tk-field__label">Your email</span>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => setEmailFocused(false)}
                    className={`tk-input ${email && !emailValid ? "is-bad" : ""} ${emailFocused ? "is-focus" : ""}`}
                    aria-invalid={email && !emailValid ? "true" : undefined}
                  />
                  {email && !emailValid ? (
                    <span className="tk-hint is-err"><Icon name="alert" /> Please enter a valid email address</span>
                  ) : (
                    <span className="tk-hint">Your QR ticket is sent here.</span>
                  )}
                </label>

                <button type="button" disabled={!canProceed} onClick={goToCheckout} className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block evd-cta">
                  {ctaLabel}
                </button>

                {waBuyUrl && (
                  <>
                    <div className="evd-or tk-mono"><span>or</span></div>
                    <a className="tk-btn tk-btn--block evd-wa" href={waBuyUrl} target="_blank" rel="noopener noreferrer">
                      <Icon name="whatsapp" /> Buy on WhatsApp
                    </a>
                    <p className="evd-wa-note">Opens a chat with this event ready — pay and get your QR ticket without leaving WhatsApp.</p>
                  </>
                )}

                <p className="evd-secure"><Icon name="lock" size={14} /> Secure checkout · No account needed</p>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* ── Fixed bottom CTA bar (<768px) ── */}
      {!salesClosed && (
        <div className="evd-ctabar tk-scope">
          <div className="evd-ctabar-info">
            <span className="tk-mono">{selectedTicket ? selectedTicket.name : "No ticket selected"}</span>
            <b>
              {selectedTicket
                ? selectedTicket.price > 0
                  ? `₦${Number(effectivePrice(selectedTicket)).toLocaleString()}`
                  : "Free"
                : "—"}
            </b>
          </div>
          <button type="button" disabled={!canProceed} onClick={goToCheckout} className="tk-btn tk-btn--purple">
            {ctaLabel}
          </button>
        </div>
      )}

      {shareOpen && (
        <ShareSheet
          url={shareUrl}
          title={event.title}
          dateText={eventDate.toDateString()}
          locationText={event.location}
          waBuyUrl={waBuyUrl}
          onClose={() => setShareOpen(false)}
        />
      )}
    </PubPage>
  );
}
