/* ═══════════════════════════════════════════════════════════
   AcceptCohostInvite.jsx — Co-host invitation
   Built on the organizer design system (components/OrganizerDS).
   Frame: one centred "admit one" pass
     main   kicker · title · inviter · event block · CTA
     stub   role stamp · perforation
   After accepting, the pass turns into the co-host's sales link.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import OrganizerChrome from "../../components/OrganizerChrome";
import Icon from "../../components/Icon";
import { Skeleton } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import "../../styles/organizer-cohost.css";

const when = (value) =>
  value ? new Date(value).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

export default function AcceptCohostInvite() {
  const { token } = useParams();
  const [invite, setInvite] = useState(null);
  const [salesUrl, setSalesUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.VITE_API_URL}/api/events/cohosts/invite/${token}`)
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "Invitation unavailable");
        if (active) setInvite(data);
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]);

  async function accept() {
    setAccepting(true);
    setError("");
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/events/cohosts/invite/${token}/accept`, {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not accept invitation");
      setSalesUrl(data.salesUrl || "");
    } catch (err) {
      setError(err.message);
    } finally {
      setAccepting(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(salesUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Could not copy the link automatically.");
    }
  }

  const ev = invite?.event;
  const done = Boolean(salesUrl);
  const missing = !loading && !invite && !done;

  return (
    <OrganizerChrome active="/organizer/events" legacyPrefix="cohost">
      <div className="ds-page ch-page">
        {loading ? (
          <div className="ch-wrap"><Skeleton blocks={[360]} /></div>
        ) : (
          <article className={`ch-pass ${done ? "is-done" : ""} ${missing ? "is-missing" : ""}`} aria-live="polite">
            <div className="ch-main">
              <span className="ds-kicker">{done ? "You're in" : "Co-host invitation"}</span>

              {missing && (
                <>
                  <h1 className="ch-title">This invitation is unavailable</h1>
                  <p className="ch-lede">It may have expired, already been used or been withdrawn by the event owner. Ask them to send a fresh one.</p>
                  <Link to="/organizer/events" className="ds-btn is-secondary">Back to my events</Link>
                </>
              )}

              {!missing && !done && ev && (
                <>
                  <h1 className="ch-title">Co-host <em>{ev.title}</em></h1>
                  <p className="ch-lede"><strong>{invite.invitedBy?.name || "The event owner"}</strong> invited you to sell tickets for this event. Sales through your link are paid into your organizer wallet.</p>
                  <dl className="ch-event">
                    <div><dt><Icon name="calendar" size={15} />When</dt><dd>{when(ev.date) || "Date to be announced"}</dd></div>
                    <div><dt><Icon name="pin" size={15} />Where</dt><dd>{ev.location || "Venue to be announced"}</dd></div>
                  </dl>
                  <button type="button" className="ds-btn is-primary ch-cta" onClick={accept} disabled={accepting}>
                    <Icon name="checkCircle" size={16} />
                    {accepting ? "Accepting…" : "Accept invitation"}
                  </button>
                </>
              )}

              {done && (
                <>
                  <h1 className="ch-title">You&apos;re officially a <em>co-host</em></h1>
                  <p className="ch-lede">Share this sales link. Every ticket bought through it is credited to your organizer wallet.</p>
                  <div className="ch-link">
                    <Icon name="link" size={16} />
                    <code>{salesUrl}</code>
                    <button type="button" className="ds-btn is-primary" onClick={copy}>
                      <Icon name={copied ? "checkCircle" : "copy"} size={15} />
                      {copied ? "Copied" : "Copy link"}
                    </button>
                  </div>
                  <p className="ds-alert is-warn"><Icon name="lock" size={16} /><span>Keep this link private. If it's shared publicly, every purchase through it is still attributed to you.</span></p>
                  <Link to="/organizer/events" className="ds-link">Go to my events →</Link>
                </>
              )}

              {error && !missing && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}
            </div>

            <aside className="ch-stub" aria-hidden="true">
              <span className="ch-stub-label">Admit</span>
              <strong>{done ? "Co-host" : missing ? "Void" : "One"}</strong>
              <span className="ch-stub-code">{String(token || "").slice(0, 8).toUpperCase() || "TICTIFY"}</span>
            </aside>
          </article>
        )}
      </div>
    </OrganizerChrome>
  );
}
