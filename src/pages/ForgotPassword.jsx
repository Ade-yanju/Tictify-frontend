/* ═══════════════════════════════════════════════════════════
   ForgotPassword.jsx — Tictify "The Ticket": lost your pass?
   Organizer accounts only; guests are pointed to /my-tickets.
   Styles: styles/tictify-ticket.css (tk- classes).
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import "../styles/tictify-ticket.css";
import BrandLogo from "../components/BrandLogo";

const logo = "/logo.png";

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [sentMessage, setSentMessage] = useState("");
  const [error, setError] = useState("");

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const emailErr = tried && !emailValid;

  async function handleSubmit(e) {
    e.preventDefault();
    setTried(true);
    if (!emailValid || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      setSentMessage(data.message || "If an account exists for that email, a reset link is on its way.");
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="tk-page">
      <div className="tk-wrap tk-auth">
        <div className="tk-auth__top">
          <button className="tk-logo-btn" onClick={() => navigate("/")} aria-label="Tictify home">
            <BrandLogo src={logo} alt="Tictify" className="tk-logo" width="113" height="36" />
          </button>
          <button className="tk-textlink" onClick={() => navigate("/login")}>
            ← Back to sign in
          </button>
        </div>

        <div className="tk-auth__grid">
          <div className="tk-auth__side">
            <p className="tk-mono tk-auth__kicker">Gate 01 · Password help</p>
            <h1 className="tk-display tk-auth__title">
              Lost your
              <br />
              <span className="tk-accent">pass?</span>
            </h1>
            <p className="tk-auth__lead">
              It happens. Enter the email on your organizer account and we&apos;ll
              send you a link to set a new password.
            </p>
            <div className="tk-auth__note">
              <Icon name="ticket" />
              <span>
                <strong>Looking for a ticket you bought?</strong> Guests don&apos;t have passwords.{" "}
                <button className="tk-textlink" style={{ padding: 0, fontSize: 16 }} onClick={() => navigate("/my-tickets")}>
                  Find your tickets with your email
                </button>
              </span>
            </div>
            <div className="tk-auth__photo" aria-hidden="true">
              <img src="/hero/hero6.jpg" alt="" style={{ "--r": "-2deg" }} loading="lazy" />
              <img src="/hero/hero8.jpg" alt="" style={{ "--r": "2.5deg" }} loading="lazy" />
              <img src="/hero/hero10.jpg" alt="" style={{ "--r": "-1deg" }} loading="lazy" />
            </div>
          </div>

          <div className="tk-auth__main">
            <div className="tk-form-ticket">
              <div className="tk-form-ticket__head tk-mono">
                <span>Replacement pass</span>
                <span>TCT · help</span>
              </div>
              <div className="tk-form-ticket__body">
                {sending && <div className="tk-scanline" aria-hidden="true" />}
                {sentMessage && <div className="tk-stamp-big tk-stamp-big--ok" aria-hidden="true">Sent</div>}

                {!sentMessage ? (
                  <>
                    <h2>Forgot your password?</h2>
                    <p className="tk-form-ticket__sub">We&apos;ll email you a reset link.</p>
                    <form className="tk-form" onSubmit={handleSubmit} noValidate>
                      <label className="tk-field">
                        <span className="tk-field__label">Email</span>
                        <input
                          className={`tk-input${emailErr ? " is-bad" : ""}`}
                          type="email"
                          autoComplete="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setError("");
                          }}
                          aria-invalid={emailErr}
                          required
                        />
                        {emailErr && (
                          <span className="tk-hint is-err">
                            {email ? "That email doesn't look right." : "Enter your email."}
                          </span>
                        )}
                      </label>
                      {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}
                      <button type="submit" className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block" disabled={sending}>
                        {sending ? "Sending…" : "Send reset link →"}
                      </button>
                    </form>
                  </>
                ) : (
                  <div role="status">
                    <h2>Check your inbox</h2>
                    <p className="tk-form-ticket__sub" style={{ marginTop: 12 }}>{sentMessage}</p>
                    <p className="tk-alert tk-alert--info" style={{ marginTop: 18 }}>
                      The link may take a minute. Check your spam folder too.
                    </p>
                    <button
                      className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block"
                      style={{ marginTop: 20 }}
                      onClick={() => navigate("/login")}
                    >
                      Back to sign in →
                    </button>
                  </div>
                )}
              </div>
            </div>
            <p className="tk-under">
              Remembered it?{" "}
              <button className="tk-textlink" onClick={() => navigate("/login")}>
                Check in →
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
