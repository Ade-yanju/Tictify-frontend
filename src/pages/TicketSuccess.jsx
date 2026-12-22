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
import jsPDF from "jspdf";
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
  const { reference } = useParams();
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

  /* ── load ticket ── */
  useEffect(() => {
    if (!reference) {
      setStatus("ERROR");
      setMessage("Invalid ticket reference");
      return;
    }

    let attempts = 0;
    const MAX_ATTEMPTS = 15;
    let emailRecheck;

    // The auto-email fires right after the ticket is minted. If it still
    // hasn't landed a few seconds after the ticket is READY, every email
    // provider is likely down/over quota — nudge the guest to download.
    const verifyAutoEmail = () => {
      emailRecheck = setTimeout(async () => {
        try {
          const res = await fetch(
            `${import.meta.env.VITE_API_URL}/api/tickets/by-reference/${reference}`,
          );
          const result = await res.json();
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

    const interval = setInterval(async () => {
      attempts++;
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/tickets/by-reference/${reference}`,
        );
        const result = await res.json();

        if (result?.status === "READY") {
          clearInterval(interval);
          setData(result);
          setStatus("READY");
          if (result.ticket?.emailed) {
            setEmailStatus((prev) => (prev !== null ? prev : "sent"));
          } else {
            verifyAutoEmail();
          }
        }
        if (attempts >= MAX_ATTEMPTS) {
          clearInterval(interval);
          setStatus("ERROR");
          setMessage("Ticket taking longer than expected. Please refresh.");
        }
      } catch {
        clearInterval(interval);
        setStatus("ERROR");
        setMessage("Unable to load ticket data.");
      }
    }, 1200);

    return () => {
      clearInterval(interval);
      clearTimeout(emailRecheck);
    };
  }, [reference]);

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
  async function loadImageAsBase64(url) {
    const res = await fetch(url);
    const blob = await res.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  }

  /* ── PDF generation — image fills full width, correct aspect ratio ── */
  async function downloadPDF() {
    if (downloading || !data) return;
    setDownloading(true);

    try {
      const { event, ticket } = data;
      const bannerBase64 = await loadImageAsBase64(event.banner);
      const qrBase64 = await loadImageAsBase64(ticket.qrImage);

      const doc = new jsPDF({
        orientation: "portrait",
        unit: "pt",
        format: "a4",
      });
      const PW = doc.internal.pageSize.getWidth(); // 595.28
      const PH = doc.internal.pageSize.getHeight(); // 841.89

      /* ── background ── */
      doc.setFillColor(10, 10, 16);
      doc.rect(0, 0, PW, PH, "F");

      /* ── banner: full-width, 16:5 aspect, no side margins ── */
      const bannerH = Math.round(PW * (5 / 16)); // ≈ 186pt
      doc.addImage(bannerBase64, "JPEG", 0, 0, PW, bannerH, undefined, "FAST");

      /* ── dark gradient overlay on banner bottom ── */
      doc.setFillColor(10, 10, 16);
      doc.setGState && doc.setGState(new doc.GState({ opacity: 0.55 }));
      doc.rect(0, bannerH - 40, PW, 40, "F");
      doc.setGState && doc.setGState(new doc.GState({ opacity: 1 }));

      /* ── event title ── */
      const titleY = bannerH + 36;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.setTextColor("#EEEAE0");
      doc.text(event.title, PW / 2, titleY, {
        align: "center",
        maxWidth: PW - 80,
      });

      /* ── date + location ── */
      doc.setFont("helvetica", "normal");
      doc.setFontSize(12);
      doc.setTextColor("#9C9790");
      doc.text(
        `${new Date(event.date).toDateString()}  ·  ${event.location}`,
        PW / 2,
        titleY + 24,
        {
          align: "center",
          maxWidth: PW - 80,
        },
      );

      /* ── ticket info box ── */
      const boxX = 40,
        boxY = titleY + 52,
        boxW = PW - 80,
        boxH = 104;
      doc.setFillColor(22, 24, 32);
      doc.roundedRect(boxX, boxY, boxW, boxH, 10, 10, "F");
      doc.setDrawColor(50, 54, 70);
      doc.roundedRect(boxX, boxY, boxW, boxH, 10, 10, "S");

      doc.setFontSize(11);
      doc.setTextColor("#6E6A62");
      doc.text("TICKET TYPE", boxX + 20, boxY + 26);
      doc.text("GUEST EMAIL", boxX + 20, boxY + 54);
      doc.text("REFERENCE", boxX + 20, boxY + 82);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.setTextColor("#EEE9E0");
      doc.text(ticket.ticketType, boxX + 148, boxY + 26);
      doc.text(ticket.buyerEmail || "—", boxX + 148, boxY + 54);
      doc.text(reference, boxX + 148, boxY + 82);

      /* ── divider dashes ── */
      doc.setLineDash([4, 4]);
      doc.setDrawColor(40, 44, 58);
      doc.line(40, boxY + boxH + 24, PW - 40, boxY + boxH + 24);
      doc.setLineDash([]);

      /* ── QR code — centred, white background, 180×180 ── */
      const qrSize = 180;
      const qrX = (PW - qrSize) / 2;
      const qrY = boxY + boxH + 44;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(
        qrX - 12,
        qrY - 12,
        qrSize + 24,
        qrSize + 24,
        10,
        10,
        "F",
      );
      doc.addImage(qrBase64, "PNG", qrX, qrY, qrSize, qrSize);

      /* ── scan hint ── */
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.setTextColor("#6E6A62");
      doc.text("Scan this QR code at the entrance", PW / 2, qrY + qrSize + 36, {
        align: "center",
      });

      /* ── footer ── */
      doc.setFontSize(9);
      doc.setTextColor("#3C3A34");
      doc.text("Powered by Tictify  ·  tictify.ng", PW / 2, PH - 24, {
        align: "center",
      });

      doc.save(`tictify-ticket-${reference}.pdf`);
    } catch (err) {
      alert(
        "PDF generation failed. You can still use the QR code shown on screen.",
      );
    } finally {
      setDownloading(false);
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
            <button type="button" className="tk-btn tk-btn--paper tk-btn--lg" onClick={() => setShowEmailModal(true)}>
              <Icon name="mail" /> {emailStatus === "unavailable" ? "Try email again" : "Send to my email"}
            </button>
          </div>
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
