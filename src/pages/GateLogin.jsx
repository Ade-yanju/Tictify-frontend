/* ═══════════════════════════════════════════════════════════
   GateLogin.jsx — scanner login for door staff.
   A single form ticket naming the event this login unlocks.
   Login logic is unchanged. Styles: styles/gate-login.css
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import {
  getGateEvent,
  loginGateStaff,
} from "../services/gateStaffService";
import { PubPage, Skel } from "../components/PublicDS";
import "../styles/gate-login.css";

export default function GateLogin() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const eventId = params.get("event") || "";
  const [event, setEvent] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!eventId) return;
    getGateEvent(eventId).then((data) => setEvent(data.event)).catch((err) => setError(err.message));
  }, [eventId]);

  async function submit(e) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await loginGateStaff({ eventId, email, password });
      navigate(`/gate/scan?event=${encodeURIComponent(result.event.id)}`, { replace: true });
    } catch (err) {
      setError(err.message || "Scanner login failed.");
    } finally {
      setLoading(false);
    }
  }

  const eventLoading = Boolean(eventId) && !event && !error;

  return (
    <PubPage className="glx-page" footer={false}>
      <div className="glx-wrap">
        <div className="glx-intro">
          <p className="pub-kicker tk-mono">Tictify gate</p>
          <h1 className="glx-title tk-display">Scanner<br /><span className="tk-accent">login</span></h1>
          <p className="pub-lead">Use the scanner credentials provided by the event organiser.</p>
        </div>

        <div className="tk-form-ticket glx-form">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">Door access</span>
            <Icon name="qr" size={20} />
          </div>
          <div className="tk-form-ticket__body">
            <div className="glx-event" aria-live="polite" aria-busy={eventLoading}>
              <span className="tk-mono">Event</span>
              {event ? (
                <strong>{event.title}</strong>
              ) : eventLoading ? (
                <><span className="tk-sr">Loading event…</span><Skel paper w="80%" h={22} /></>
              ) : (
                <strong className="is-muted">{eventId ? "Event unavailable" : "No event in this link"}</strong>
              )}
            </div>
            <form className="tk-form" onSubmit={submit}>
              <div className="tk-field">
                <label className="tk-field__label" htmlFor="glx-email">Email</label>
                <input id="glx-email" className="tk-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
              </div>
              <div className="tk-field">
                <label className="tk-field__label" htmlFor="glx-pass">Password</label>
                <input id="glx-pass" className="tk-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
              </div>
              {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}
              {!eventId && (
                <p className="tk-hint"><Icon name="info" size={14} /> Open the scanner link your organiser shared — it names the event.</p>
              )}
              <button type="submit" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={loading || !eventId}>
                {loading ? "Signing in…" : <>Open scanner <Icon name="arrowRight" /></>}
              </button>
            </form>
            <p className="glx-note"><Icon name="shield" size={14} /> This account can validate tickets for this event only. It cannot access sales, transactions or withdrawals.</p>
          </div>
        </div>
      </div>
    </PubPage>
  );
}
