/* ═══════════════════════════════════════════════════════════
   ResetPassword.jsx — Tictify "The Ticket": set a new password
   Reached from the emailed link /reset-password/:token.
   Styles: styles/tictify-ticket.css (tk- classes).
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import "../styles/tictify-ticket.css";
import BrandLogo from "../components/BrandLogo";

const logo = "/logo.png";

/* 0 none · 1 too short · 2 good · 3 strong (server minimum is 8) */
function strength(pw) {
  if (!pw) return { score: 0, label: "At least 8 characters.", color: "" };
  if (pw.length < 8) return { score: 1, label: "Too short. Keep going.", color: "#C2410C" };
  if (pw.length < 11 || !/\d/.test(pw)) return { score: 2, label: "Good. 11+ characters with a number is stronger.", color: "#6320AE" };
  return { score: 3, label: "Strong password.", color: "#0E6B47" };
}

export default function ResetPassword() {
  const navigate = useNavigate();
  const { token } = useParams();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [tried, setTried] = useState(false);
  const [sending, setSending] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);

  const pw = strength(password);
  const longEnough = password.length >= 8;
  const passwordsMatch = Boolean(password) && password === confirm;
  const pwErr = tried && !longEnough ? "Use at least 8 characters." : "";
  const confirmErr = tried && !passwordsMatch ? "Passwords don't match." : "";

  async function handleSubmit(e) {
    e.preventDefault();
    setTried(true);
    if (!longEnough || !passwordsMatch || sending) return;
    setSending(true);
    setError("");
    setFailed(false);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSuccessMsg(data.message || "Your password has been reset. You can now sign in.");
      } else {
        setError(data.message || "This reset link is invalid or has expired.");
        setFailed(true);
      }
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
            <p className="tk-mono tk-auth__kicker">Gate 01 · New password</p>
            <h1 className="tk-display tk-auth__title">
              New
              <br />
              <span className="tk-accent">key.</span>
            </h1>
            <p className="tk-auth__lead">
              Choose a new password for your organizer account. Use at least 8
              characters; a number makes it stronger.
            </p>
            <div className="tk-auth__photo" aria-hidden="true">
              <img src="/hero/hero1.jpg" alt="" style={{ "--r": "2deg" }} loading="lazy" />
              <img src="/hero/hero4.jpg" alt="" style={{ "--r": "-2.5deg" }} loading="lazy" />
              <img src="/hero/hero9.jpg" alt="" style={{ "--r": "1deg" }} loading="lazy" />
            </div>
          </div>

          <div className="tk-auth__main">
            <div className="tk-form-ticket">
              <div className="tk-form-ticket__head tk-mono">
                <span>Password reset</span>
                <span>TCT · secure</span>
              </div>
              <div className="tk-form-ticket__body">
                {sending && <div className="tk-scanline" aria-hidden="true" />}
                {successMsg && <div className="tk-stamp-big tk-stamp-big--ok" aria-hidden="true">Updated</div>}
                {!successMsg && failed && <div className="tk-stamp-big tk-stamp-big--err" aria-hidden="true">Expired</div>}

                {!successMsg ? (
                  <>
                    <h2>Set a new password</h2>
                    <p className="tk-form-ticket__sub">You&apos;ll use it the next time you check in.</p>
                    <form className="tk-form" onSubmit={handleSubmit} noValidate>
                      <div className="tk-field">
                        <label className="tk-field__label" htmlFor="tk-reset-pw">New password</label>
                        <div className="tk-pw">
                          <input
                            id="tk-reset-pw"
                            className={`tk-input${pwErr ? " is-bad" : ""}`}
                            type={showPw ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="At least 8 characters"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            aria-invalid={Boolean(pwErr)}
                            aria-describedby="tk-reset-pw-hint"
                            required
                          />
                          <button
                            type="button"
                            className="tk-pw__toggle"
                            onClick={() => setShowPw((v) => !v)}
                            aria-label={showPw ? "Hide passwords" : "Show passwords"}
                            aria-pressed={showPw}
                          >
                            <Icon name={showPw ? "eyeOff" : "eye"} /> {showPw ? "Hide" : "Show"}
                          </button>
                        </div>
                        <div className="tk-strength" aria-hidden="true">
                          {[1, 2, 3].map((n) => (
                            <span key={n} className={pw.score >= n ? "is-on" : ""} style={{ "--c": pw.color }} />
                          ))}
                        </div>
                        <span
                          id="tk-reset-pw-hint"
                          className={`tk-hint${pwErr ? " is-err" : ""}`}
                          style={!pwErr && pw.color ? { color: pw.color } : undefined}
                        >
                          {pwErr || pw.label}
                        </span>
                      </div>

                      <label className="tk-field">
                        <span className="tk-field__label">Confirm new password</span>
                        <input
                          className={`tk-input${confirmErr ? " is-bad" : ""}`}
                          type={showPw ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="Type it again"
                          value={confirm}
                          onChange={(e) => setConfirm(e.target.value)}
                          aria-invalid={Boolean(confirmErr)}
                          required
                        />
                        {confirmErr ? (
                          <span className="tk-hint is-err">{confirmErr}</span>
                        ) : confirm && passwordsMatch ? (
                          <span className="tk-hint is-ok"><Icon name="check" /> Passwords match</span>
                        ) : null}
                      </label>

                      {error && (
                        <p className="tk-alert tk-alert--err" role="alert">
                          {error}
                          {failed && (
                            <>
                              {" "}
                              <button
                                type="button"
                                className="tk-form-link"
                                style={{ color: "#7A1A12" }}
                                onClick={() => navigate("/forgot-password")}
                              >
                                Request a new link
                              </button>
                            </>
                          )}
                        </p>
                      )}

                      <button type="submit" className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block" disabled={sending}>
                        {sending ? "Saving…" : "Set new password →"}
                      </button>
                    </form>
                  </>
                ) : (
                  <div role="status">
                    <h2>Password updated</h2>
                    <p className="tk-form-ticket__sub" style={{ marginTop: 12 }}>{successMsg}</p>
                    <button
                      className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block"
                      style={{ marginTop: 22 }}
                      onClick={() => navigate("/login")}
                    >
                      Check in →
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
