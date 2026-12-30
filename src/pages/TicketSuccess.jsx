/* ═══════════════════════════════════════════════════════════
   TicketSuccess.jsx — "You're in."
   The issued ticket itself: paper body with the event facts and a
   live countdown, a QR stub for the gate (first on phones), then
   the ways to keep it (PDF / email) and a group-invite nudge.
   Loading is the same ticket, sketched, while it's minted.
   Ticket polling, email and PDF logic are unchanged.
   Styles: styles/ticket-success.css on top of PublicDS / tk- tokens.
═══════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import {
  buildTicketPdf,
  chromeIntentUrl,
  deliverPdf,
  isAndroid,
  isInAppBrowser,
  normalizeTicketReference,
  qrImageDownloadUrl,
} from "../utils/ticketFile";
import { PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import "../styles/ticket-success.css";

/* ── Live countdown to event start ── */
function Countdown({ date }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const target = new Date(date).getTime();
  if (!Number.isFinite(target)) return null;

  const diff = target - now;
  if (diff <= 0) {
    return (
      <section className="tsx-count is-now">
        <span className="tsx-live" aria-hidden="true" />
        <p className="tk-mono">Happening now</p>
      </section>
    );
  }

  const pad = (n) => String(n).padStart(2, "0");
  const segs = [
    [Math.floor(diff / 86400000), "days"],
    [Math.floor((diff % 86400000) / 3600000), "hrs"],
    [Math.floor((diff % 3600000) / 60000), "min"],
    [Math.floor((diff % 60000) / 1000), "sec"],
  ];

  return (
    <section className="tsx-count" aria-label="Time until the event starts">
      <p className="tk-mono tsx-count-label">Doors in</p>
      <div className="tsx-count-grid">
        {segs.map(([value, unit]) => (
          <div className="tsx-count-seg" key={unit}>
            <b>{pad(value)}</b>
            <span className="tk-mono">{unit}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Loading: the ticket, being minted ── */
function LoadingScreen({ message }) {
  return (
    <PubPage className="tsx-page">
      <PubLoading label={`Generating your ticket… ${message}`}>
        <div className="tsx-hero">
          <span className="tsx-stamp is-wait tk-mono" aria-hidden="true"><span className="tk-spinner tsx-mini-spin" /> Minting</span>
          <h1 className="tsx-title tk-display">Generating<br /><span className="tk-accent">your ticket</span></h1>
          <p className="tsx-lead">{message}</p>
        </div>
        <div className="tsx-ticket" aria-hidden="true">
          <div className="tsx-body">
            <Skel paper w="40%" h={12} />
            <Skel paper w="82%" h={44} style={{ marginTop: 18 }} />
            <Skel paper w="56%" h={44} style={{ marginTop: 8 }} />
            <div className="tsx-facts">
              {[0, 1, 2, 3].map((i) => (
                <div key={i}><Skel paper w={56} h={10} /><Skel paper w="80%" h={18} style={{ marginTop: 8 }} /></div>
              ))}
            </div>
          </div>
          <div className="tsx-stub">
            <div className="tsx-qr is-skel"><Skel paper w="100%" h="100%" r={8} /></div>
            <Skel w={150} h={12} style={{ margin: "16px auto 0" }} />
          </div>
        </div>
      </PubLoading>
    </PubPage>
  );
}

export default function TicketSuccess() {
  const { reference: rawReference } = useParams();
  /* Accept references typed with spaces or in any case */
  const reference = normalizeTicketReference(rawReference);
  const navigate = useNavigate();
  const touchStartX = useRef(0);

  const [status, setStatus] = useState("LOADING");
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("Preparing your ticket...");

  const [downloading, setDownloading] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  // null | "sent" | "unavailable" | "error"
  const [emailStatus, setEmailStatus] = useState(null);
  const [showFeedback, setShowFeedback] = useState(true);
  // Bumped by "Try again" to restart the ticket check without a reload
  const [loadRound, setLoadRound] = useState(0);
  // null | "saved" | "opened" | "failed": what happened to the last PDF
  const [pdfResult, setPdfResult] = useState(null);
  const inApp = isInAppBrowser();

  /* ── load ticket ── */
  useEffect(() => {
    if (!reference) {
      setStatus("ERROR");
      setMessage("Invalid ticket reference");
      return;
    }

    /* Keep checking through a slow or busy server instead of giving up on
       the first hiccup: quick checks first, then slower ones, for about 3
       minutes. Network errors and busy replies (429/5xx) just mean "try
       again". The ticket itself is already saved; this only fetches it. */
    const API_BASE = import.meta.env.VITE_API_URL;
    const GIVE_UP_AFTER_MS = 3 * 60 * 1000;
    const started = Date.now();
    let attempts = 0;
    let stopped = false;
    let pollTimer;
    let emailRecheck;

    const fetchTicket = async () => {
      const res = await fetch(
        `${API_BASE}/api/tickets/by-reference/${encodeURIComponent(reference)}`,
      );
      if (!res.ok) return null; // busy or failing: try again later
      return res.json().catch(() => null);
    };

    // The auto-email fires right after the ticket is minted. If it still
    // hasn't landed a few seconds after the ticket is READY, every email
    // provider is likely down/over quota — nudge the guest to download.
    const verifyAutoEmail = () => {
      emailRecheck = setTimeout(async () => {
        try {
          const result = await fetchTicket();
          if (result?.status === "READY") {
            setEmailStatus((prev) =>
              prev !== null ? prev : result.ticket?.emailed ? "sent" : "unavailable",
            );
          }
        } catch {
          /* network blip — say nothing rather than false-alarm */
        }
      }, 6000);
    };

    const check = async () => {
      if (stopped) return;
      attempts += 1;
      let result = null;
      try {
        result = await fetchTicket();
      } catch {
        result = null; // offline for a moment
      }
      if (stopped) return;

      if (result?.status === "READY") {
        setData(result);
        setStatus("READY");
        if (result.ticket?.emailed) {
          setEmailStatus((prev) => (prev !== null ? prev : "sent"));
        } else {
          verifyAutoEmail();
        }
        return;
      }

      const waited = Date.now() - started;
      if (waited >= GIVE_UP_AFTER_MS) {
        setStatus("SLOW");
        return;
      }
      if (waited > 20000) setMessage("This is taking a little longer than usual. Hold on — your ticket is safe.");
      pollTimer = setTimeout(check, attempts < 12 ? 1500 : 4000);
    };

    check();

    return () => {
      stopped = true;
      clearTimeout(pollTimer);
      clearTimeout(emailRecheck);
    };
  }, [reference, loadRound]);

  /* ── email (with graceful download fallback) ── */
  async function handleSendEmail() {
    if (!emailInput || !emailInput.includes("@"))
      return alert("Please enter a valid email address.");
    setSendingEmail(true);
    setEmailStatus(null);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/tickets/send-email`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: emailInput, reference }),
        },
      );
      if (res.ok) {
        setEmailStatus("sent");
        setShowEmailModal(false);
      } else {
        // Provider chain exhausted (quota/outage) → push the download path
        const body = await res.json().catch(() => ({}));
        setEmailStatus(body.emailUnavailable || res.status === 502 ? "unavailable" : "error");
        setShowEmailModal(false);
      }
    } catch {
      setEmailStatus("error");
      setShowEmailModal(false);
    } finally {
      setSendingEmail(false);
    }
  }

  /* ── image loader ── */
  /* ── PDF ticket — see utils/ticketFile.js ── */
  async function downloadPDF() {
    if (downloading || !data) return;
    setDownloading(true);
    setPdfResult(null);
    try {
      const doc = await buildTicketPdf({ event: data.event, ticket: data.ticket, reference });
      setPdfResult(deliverPdf(doc, `tictify-ticket-${reference}.pdf`));
    } catch (err) {
      console.error("PDF ticket failed:", err);
      setPdfResult("failed");
    } finally {
      setDownloading(false);
    }
  }

  async function copyTicketLink() {
    const link = `${window.location.origin}/success/${reference}`;
    try {
      await navigator.clipboard.writeText(link);
      alert("Ticket link copied. Paste it in Chrome or Safari, or save it somewhere safe.");
    } catch {
      window.prompt("Copy your ticket link:", link);
    }
  }

  /* ── swipe home ── */
  useEffect(() => {
    const start = (e) => (touchStartX.current = e.touches[0].clientX);
    const end = (e) => {
      if (e.changedTouches[0].clientX - touchStartX.current > 100)
        navigate("/");
    };
    window.addEventListener("touchstart", start);
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [navigate]);

  /* ── LOADING ── */
  if (status === "LOADING") return <LoadingScreen message={message} />;

  /* ── SLOW: couldn't load in time; the ticket itself is safe ── */
  if (status === "SLOW") {
    return (
      <PubPage className="tsx-page">
        <div className="tsx-center">
          <PubStatus
            tone="warn"
            kicker="Your ticket"
            title="We couldn't load your ticket yet"
            actions={
              <>
                <button type="button" className="tk-btn tk-btn--ink" onClick={() => {
                  setStatus("LOADING");
                  setMessage("Preparing your ticket...");
                  setLoadRound((n) => n + 1);
                }}>
                  Try again
                </button>
                <button type="button" className="tk-btn tk-btn--ghost tsx-ghost-paper" onClick={() => navigate("/my-tickets")}>
                  Find my ticket
                </button>
              </>
            }
          >
            Tictify is very busy right now. Your registration is saved, so keep this
            reference and try again in a minute:{" "}
            <strong className="tsx-ref">{reference}</strong>. You can also open your
            ticket later from <a href="/my-tickets">My tickets</a> using this reference.
          </PubStatus>
        </div>
      </PubPage>
    );
  }

  /* ── ERROR ── */
  if (status === "ERROR") {
    return (
      <PubPage className="tsx-page">
        <div className="tsx-center">
          <PubStatus
            tone="bad"
            kicker="Your ticket"
            title="Something went wrong"
            actions={
              <>
                <button type="button" className="tk-btn tk-btn--ink" onClick={() => window.location.reload()}>
                  Refresh
                </button>
                <button type="button" className="tk-btn tk-btn--ghost tsx-ghost-paper" onClick={() => navigate("/")}>
                  Return home
                </button>
              </>
            }
          >
            {message} If you were charged, your ticket is safe — it&apos;s also in{" "}
            <a href="/my-tickets">My tickets</a>.
          </PubStatus>
        </div>
      </PubPage>
    );
  }

  const { event, ticket } = data;

  const shareGroupInvite = () => {
    const groupMsg = `I got us ${ticket.groupSize} tickets to ${event.title}! One QR covers us all — see you there 🎟️`;
    const eventId = event.slug || event._id || event.id;
    const text = eventId
      ? `${groupMsg} ${window.location.origin}/events/${eventId}`
      : groupMsg;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener,noreferrer",
    );
  };

  const when = new Date(event.date);
  const whenOk = !Number.isNaN(when.getTime());
  const admits = ticket.groupSize || 1;
  const emailTrouble = emailStatus === "unavailable" || emailStatus === "error";

  return (
    <PubPage className="tsx-page">
      <div className="tsx-hero">
        <span className="tsx-stamp tk-mono"><Icon name="check" size={16} /> Payment confirmed</span>
        <h1 className="tsx-title tk-display">You&rsquo;re in.</h1>
        <p className="tsx-lead">Your official entry ticket is ready. Show the QR code at the door.</p>
      </div>

      <article className="tsx-ticket" aria-label={`Ticket for ${event.title}`}>
        <div className="tsx-body">
          <p className="tsx-meta tk-mono">
            <span>Admit {admits}</span>
            <span>{ticket.ticketType}</span>
          </p>
          <h2 className="tsx-event tk-display">{event.title}</h2>
          <dl className="tsx-facts">
            <div>
              <dt className="tk-mono">Date</dt>
              <dd>{whenOk ? when.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "long", year: "numeric" }) : "To be announced"}</dd>
            </div>
            <div>
              <dt className="tk-mono">Time</dt>
              <dd>{event.time || (whenOk ? when.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" }) : "—")}</dd>
            </div>
            <div className="is-wide">
              <dt className="tk-mono">Venue</dt>
              <dd>{event.location || "—"}</dd>
            </div>
            <div className="is-wide">
              <dt className="tk-mono">Reference</dt>
              <dd className="tsx-ref">{reference}</dd>
            </div>
          </dl>
          <Countdown date={event.date} />
        </div>

        <div className="tsx-stub">
          <span className="tk-notch tk-notch--t" aria-hidden="true" />
          <span className="tk-notch tk-notch--b" aria-hidden="true" />
          <div className="tsx-qr">
            <img src={ticket.qrImage} alt={`Entry QR code for ${event.title}, reference ${reference}`} />
          </div>
          <p className="tsx-scan tk-mono"><Icon name="qr" size={14} /> Scan at the entrance</p>
        </div>
      </article>

      <div className="tsx-grid">
        <section className="tsx-keep" aria-labelledby="tsx-keep-title">
          <h2 className="pub-h2" id="tsx-keep-title">Keep it safe</h2>

          {/* ── email delivery status ── */}
          {emailStatus === "sent" && (
            <p className="tsx-note is-ok" role="status">
              <Icon name="checkCircle" size={18} />
              <span>
                <strong>Ticket sent!</strong> Check your inbox — and your spam
                folder, just in case.
              </span>
            </p>
          )}
          {emailStatus === "unavailable" && (
            <p className="tsx-note is-warn" role="alert">
              <Icon name="mail" size={18} />
              <span>
                <strong>Email delivery is a little unstable right now.</strong>{" "}
                Don&rsquo;t worry — download your PDF ticket below instead. It
                works exactly the same at the gate.
              </span>
            </p>
          )}
          {emailStatus === "error" && (
            <p className="tsx-note is-warn" role="alert">
              <Icon name="wifi" size={18} />
              <span>
                <strong>Couldn&rsquo;t reach the email service.</strong> Please
                download your PDF ticket below — it&rsquo;s the safest copy.
              </span>
            </p>
          )}

          <div className="tsx-actions">
            <button
              type="button"
              className={`tk-btn tk-btn--purple tk-btn--lg ${emailTrouble ? "tsx-pulse" : ""}`}
              disabled={downloading}
              onClick={downloadPDF}
            >
              {downloading ? <><span className="tk-spinner tsx-mini-spin" aria-hidden="true" /> Generating PDF…</> : <><Icon name="ticket" /> Download PDF ticket</>}
            </button>
            <a
              className="tk-btn tk-btn--paper tk-btn--lg"
              href={qrImageDownloadUrl(reference)}
              download={`tictify-ticket-${reference}.png`}
            >
              <Icon name="qr" /> Save QR image
            </a>
            <button type="button" className="tk-btn tk-btn--paper tk-btn--lg" onClick={() => setShowEmailModal(true)}>
              <Icon name="mail" /> {emailStatus === "unavailable" ? "Try email again" : "Send to my email"}
            </button>
          </div>

          {(inApp || pdfResult === "opened" || pdfResult === "failed") && (
            <div className="tsx-note is-warn tsx-help" role={pdfResult === "failed" ? "alert" : "status"}>
              <Icon name="alert" size={18} />
              <div>
                <strong>
                  {pdfResult === "failed"
                    ? "The PDF couldn't be made on this phone."
                    : "Downloads may be blocked in this app's browser."}
                </strong>{" "}
                Your ticket still works — any of these will get you in:
                <ul>
                  <li><b>Take a screenshot</b> of the QR code above. It scans the same at the gate.</li>
                  <li>Tap <b>Save QR image</b>, or press and hold the QR code and choose <b>Save image</b>.</li>
                  <li>Open this page in your phone's browser and download the PDF there.</li>
                </ul>
                <div className="tsx-help-actions">
                  {isAndroid() && chromeIntentUrl(window.location.href) && (
                    <a className="tk-btn tk-btn--paper" href={chromeIntentUrl(window.location.href)}>
                      Open in Chrome
                    </a>
                  )}
                  <button type="button" className="tk-btn tk-btn--paper" onClick={copyTicketLink}>
                    Copy ticket link
                  </button>
                </div>
              </div>
            </div>
          )}
          {pdfResult === "saved" && (
            <p className="tsx-note is-ok" role="status">
              <Icon name="checkCircle" size={18} />
              <span><strong>PDF saved.</strong> Check your Downloads folder.</span>
            </p>
          )}
          <button type="button" className="pub-back tsx-more" onClick={() => navigate("/")}>
            Browse more events <Icon name="arrowRight" />
          </button>
        </section>

        <div className="tsx-side">
          {/* ── group invite nudge ── */}
          {admits > 1 && (
            <section className="tsx-card is-group">
              <p className="tk-mono tsx-card-kicker">Group ticket</p>
              <h3 className="tk-display">{ticket.groupSize} spots on this ticket</h3>
              <p>Invite your friends — one QR code covers everyone.</p>
              <button type="button" className="tk-btn tsx-wa" onClick={shareGroupInvite}>
                <Icon name="whatsapp" /> Invite your friends
              </button>
            </section>
          )}

          {showFeedback && (
            <section className="tsx-card" aria-label="Feedback invitation">
              <button
                type="button"
                className="tsx-dismiss"
                onClick={() => setShowFeedback(false)}
                aria-label="Dismiss feedback invitation"
                title="Dismiss"
              >
                <Icon name="close" size={16} />
              </button>
              <p className="tk-mono tsx-card-kicker">Optional · 1 minute</p>
              <h3 className="tk-display">How was booking?</h3>
              <p>Your feedback helps us improve. It only takes a minute and is optional.</p>
              <button type="button" className="tk-btn tk-btn--ghost" onClick={() => navigate("/feedback")}>
                Share feedback
              </button>
            </section>
          )}
        </div>
      </div>

      {/* ── email modal ── */}
      {showEmailModal && (
        <div
          className="tk-overlay tk-scope"
          onClick={(e) =>
            e.target === e.currentTarget && setShowEmailModal(false)
          }
        >
          <div className="tk-modal tsx-modal" role="dialog" aria-modal="true" aria-labelledby="tsx-mail-title">
            <div className="tk-modal__icon tsx-modal-ic" aria-hidden="true">
              <Icon name="mail" />
            </div>
            <h3 id="tsx-mail-title">Email ticket</h3>
            <p>Where should we send your ticket?</p>
            <label className="tk-sr" htmlFor="tsx-mail">Email address</label>
            <input
              id="tsx-mail"
              className="tk-input"
              type="email"
              placeholder="e.g. hello@tictify.ng"
              value={emailInput}
              autoFocus
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSendEmail()}
            />
            <div className="tsx-modal-actions">
              <button type="button" className="tk-btn tk-btn--ghost tsx-ghost-paper" onClick={() => setShowEmailModal(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="tk-btn tk-btn--purple"
                onClick={handleSendEmail}
                disabled={sendingEmail}
              >
                {sendingEmail ? "Sending…" : "Confirm & send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </PubPage>
  );
}
