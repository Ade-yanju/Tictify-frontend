/* ═══════════════════════════════════════════════════════════
   MyTickets.jsx — "Find my tickets".
   Left: what happens, in three stubs. Right: a paper form ticket
   that turns into a "sent" stub once the inbox lookup is queued.
   Submit logic is unchanged. Styles: styles/my-tickets.css
═══════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { PubHead, PubPage } from "../components/PublicDS";
import "../styles/my-tickets.css";

const STEPS = [
  { icon: "mail", title: "Enter your email", text: "Use the address you bought with." },
  { icon: "search", title: "We find every ticket", text: "Across every event you've booked on Tictify." },
  { icon: "qr", title: "QR codes land in your inbox", text: "Show them at the door — no account needed." },
];

/* ══════════════════════════════════════════════════════════
   PAGE — Ticket Wallet
══════════════════════════════════════════════════════════ */
export default function MyTickets() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const emailValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    [email],
  );

  async function handleSubmit(e) {
    e.preventDefault();
    if (!emailValid || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/tickets/my-tickets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setMessage(
          data.message ||
            "If any tickets match this email, they're on their way to your inbox.",
        );
        setSent(true);
      } else if (res.status === 429) {
        setError(
          data.message || "Too many requests — please try again in a moment.",
        );
      } else {
        setError(data.message || "Something went wrong. Please try again.");
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  function resetForm() {
    setSent(false);
    setMessage("");
    setError("");
    setEmail("");
  }

  const bad = Boolean(email && !emailValid);

  return (
    <PubPage className="mtx-page">
      <div className="mtx-grid">
        <div className="mtx-intro">
          <PubHead
            kicker="Ticket wallet"
            title="Find my"
            accent="tickets"
            lead="Lost the email? Every ticket you've bought, sent back to your inbox in one tap."
          />
          <ol className="mtx-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="mtx-step-n tk-mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <span className="mtx-step-ic" aria-hidden="true"><Icon name={s.icon} size={20} /></span>
                <span className="mtx-step-text">
                  <b>{s.title}</b>
                  <small>{s.text}</small>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className={`tk-form-ticket mtx-form ${sent ? "is-sent" : ""}`}>
          <div className="tk-form-ticket__head">
            <span className="tk-mono">{sent ? "On its way" : "Resend my tickets"}</span>
            <Icon name={sent ? "checkCircle" : "ticket"} size={20} />
          </div>
          <div className="tk-form-ticket__body">
            {!sent ? (
              <>
                <h2>Where should we send them?</h2>
                <p className="tk-form-ticket__sub">We&apos;ll email every ticket linked to this address.</p>
                <form className="tk-form" onSubmit={handleSubmit} noValidate>
                  <div className="tk-field">
                    <label className="tk-field__label" htmlFor="mtw-email">Email address</label>
                    <input
                      id="mtw-email"
                      className={`tk-input ${bad ? "is-bad" : ""} ${focused ? "is-focus" : ""}`}
                      type="email"
                      placeholder="gabriel@tictify.ng"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                      autoComplete="email"
                      aria-invalid={bad || undefined}
                      aria-describedby={bad ? "mtw-email-err" : undefined}
                    />
                    {bad && (
                      <p className="tk-hint is-err" id="mtw-email-err">
                        <Icon name="alert" size={14} /> Please enter a valid email address
                      </p>
                    )}
                  </div>

                  {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

                  <button
                    type="submit"
                    className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block"
                    disabled={!emailValid || sending}
                  >
                    {sending ? (
                      <><span className="tk-spinner mtx-spin" aria-hidden="true" /> Sending…</>
                    ) : (
                      <>Email me my tickets <Icon name="arrowRight" /></>
                    )}
                  </button>
                </form>
                <p className="mtx-trust">
                  <Icon name="lock" size={14} /> Private &amp; secure — we only email the address you enter
                </p>
              </>
            ) : (
              <div className="mtx-sent" role="status">
                <span className="mtx-sent-ic" aria-hidden="true"><Icon name="mail" size={28} /></span>
                <h2>Check your inbox</h2>
                <p className="tk-form-ticket__sub">{message}</p>
                <p className="mtx-sent-to tk-mono">Sent to · {email}</p>
                <div className="mtx-sent-actions">
                  <button type="button" className="tk-btn tk-btn--purple tk-btn--block" onClick={() => navigate("/events")}>
                    Browse events <Icon name="arrowRight" />
                  </button>
                  <button type="button" className="tk-btn tk-btn--ghost tk-btn--block mtx-ghost-paper" onClick={resetForm}>
                    Use a different email
                  </button>
                </div>
                <p className="mtx-trust">Nothing after a few minutes? Check spam, or try the email you paid with.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </PubPage>
  );
}
