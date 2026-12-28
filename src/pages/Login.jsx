/* ═══════════════════════════════════════════════════════════
   Login.jsx — Tictify "The Ticket": the gate
   Organizers (and admins, partners, affiliates) check in here.
   Guests never need an account; they're pointed to /my-tickets.
   Styles: styles/tictify-ticket.css (tk- classes).
═══════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { login, verifyEmail, verifyAdminLogin, resendVerification } from "../services/authService";
import "../styles/tictify-ticket.css";
import BrandLogo from "../components/BrandLogo";

const logo = "/logo.png";
const RESEND_COOLDOWN_S = 30;

/* Where a fresh session lands */
function roleHome(role) {
  return role === "admin"
    ? "/admin/dashboard"
    : role === "ambassador"
      ? "/ambassador"
      : role === "affiliate"
        ? "/affiliate/dashboard"
        : "/organizer/dashboard";
}

function reducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const touchStartX = useRef(0);
  const leaveTimer = useRef(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [tried, setTried] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [admitted, setAdmitted] = useState(false);

  /* Email verification step (403 { requiresVerification: true }) */
  /* Also the admin login code step: { mode: "admin", challenge, ... } */
  const [verify, setVerify] = useState(null); // { email, message, mode?, challenge? }
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpNote, setOtpNote] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  /* Resend cooldown countdown */
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  /* Swipe right to go home (mobile) */
  useEffect(() => {
    const start = (e) => (touchStartX.current = e.touches[0].clientX);
    const end = (e) => {
      if (e.changedTouches[0].clientX - touchStartX.current > 80) navigate("/");
    };
    window.addEventListener("touchstart", start);
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [navigate]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const wantsAffiliateDashboard =
    new URLSearchParams(location.search).get("welcome") === "affiliate";
  const loginHome = (user) =>
    wantsAffiliateDashboard && user?.affiliateCode
      ? "/affiliate/dashboard"
      : roleHome(user?.role);

  /* Show the ADMITTED stamp for a beat, then go in. */
  function admitAndGo(path) {
    setAdmitted(true);
    if (reducedMotion()) {
      navigate(path, { replace: true });
      return;
    }
    leaveTimer.current = setTimeout(() => navigate(path, { replace: true }), 650);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading || admitted) return;
    setTried(true);
    setError("");
    if (!emailValid || !password) return;

    setLoading(true);
    try {
      const res = await login({ email: email.trim(), password });
      const { user } = res;
      if (!user?.role) throw new Error();
      admitAndGo(loginHome(user));
    } catch (err) {
      if (err?.requiresAdminCode && err.challenge) {
        // Correct admin password: the server emailed a login code.
        setOtp("");
        setOtpError("");
        setOtpNote("");
        setResendIn(RESEND_COOLDOWN_S);
        setVerify({
          mode: "admin",
          challenge: err.challenge,
          email: email.trim().toLowerCase(),
          message: err.message || "We emailed you a 6-digit admin login code.",
        });
      } else if (err?.requiresVerification) {
        // Correct password, unverified email: the server just emailed a code.
        setOtp("");
        setOtpError("");
        setOtpNote("");
        setResendIn(RESEND_COOLDOWN_S);
        setVerify({
          email: email.trim().toLowerCase(),
          message: err.message || "Verify your email. We just sent you a new code.",
        });
      } else {
        setError(
          err?.status === 401
            ? "That email and password don't match. Check them, or reset your password."
            : err?.message || "We could not reach Tictify. Check your connection and try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    if (verifying) return;
    if (otp.length !== 6) {
      setOtpError("Enter the 6-digit code from your email.");
      return;
    }
    setVerifying(true);
    setOtpError("");
    setOtpNote("");
    try {
      const result =
        verify.mode === "admin"
          ? await verifyAdminLogin({ challenge: verify.challenge, code: otp })
          : await verifyEmail({ email: verify.email, otp });
      admitAndGo(loginHome(result.user));
    } catch (err) {
      if (verify.mode === "admin" && err?.expired) {
        // The code step ran out: back to the password form.
        setVerify(null);
        setError(err.message || "This sign-in has expired. Enter your password again.");
      } else {
        setOtpError(err?.message || "Verification failed. Try again.");
      }
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (resendIn > 0 || resending) return;
    setResending(true);
    setOtpError("");
    try {
      if (verify.mode === "admin") {
        // A new admin code comes from signing in again with the password.
        try {
          await login({ email: verify.email, password });
          setOtpError("Could not send a new code. Go back and sign in again.");
        } catch (err) {
          if (!err?.requiresAdminCode || !err.challenge) throw err;
          setVerify((v) => ({ ...v, challenge: err.challenge }));
          setOtp("");
          setOtpNote("A new code is on its way. Check your inbox.");
        }
      } else {
        await resendVerification(verify.email);
        setOtpNote("A new code is on its way. Check your inbox.");
      }
    } catch (err) {
      setOtpError(err?.message || "Could not resend the code. Try again.");
    } finally {
      setResending(false);
      setResendIn(RESEND_COOLDOWN_S);
    }
  }

  const status = admitted
    ? { text: "Admitted", color: "var(--tk-mint)" }
    : loading || verifying
      ? { text: "Scanning…", color: "var(--tk-lilac)" }
      : error
        ? { text: "Not admitted", color: "var(--tk-err-dark)" }
        : verify
          ? { text: "Code sent", color: "var(--tk-lilac)" }
          : { text: "Waiting", color: "var(--tk-lilac)" };

  const emailErr = tried && !emailValid;
  const pwErr = tried && !password;

  return (
    <div className="tk-page">
      <div className="tk-wrap tk-auth">
        <div className="tk-auth__top">
          <button className="tk-logo-btn" onClick={() => navigate("/")} aria-label="Tictify home">
            <BrandLogo src={logo} alt="Tictify" className="tk-logo" width="113" height="36" />
          </button>
          <button className="tk-textlink" onClick={() => navigate("/")}>
            ← Back to home
          </button>
        </div>

        <div className="tk-auth__grid">
          {/* ── The gate sign ── */}
          <div className="tk-auth__side">
            <p className="tk-mono tk-auth__kicker">Gate 01 · Organizer sign in</p>
            <h1 className="tk-display tk-auth__title">
              Check
              <br />
              <span className="tk-accent">in.</span>
            </h1>
            <p className="tk-auth__lead">
              Organizers, campus partners and affiliates sign in here to run
              their events and see their sales.
            </p>

            <div className="tk-pass-mini" aria-live="polite">
              <div>
                <small>Admit</small>
                <strong>{(verify && verify.email) || email.trim() || "your@email.com"}</strong>
              </div>
              <div>
                <small>Status</small>
                <strong style={{ color: status.color }}>{status.text}</strong>
              </div>
            </div>

            <div className="tk-auth__note">
              <Icon name="ticket" />
              <span>
                <strong>Bought a ticket?</strong> You don&apos;t need an account.{" "}
                <button className="tk-textlink" style={{ padding: 0, fontSize: 16 }} onClick={() => navigate("/my-tickets")}>
                  Find your tickets with your email
                </button>
              </span>
            </div>
            <div className="tk-auth__links">
              <button className="tk-textlink" onClick={() => navigate("/gate/login")}>
                Working a gate? Gate staff login →
              </button>
            </div>

            <div className="tk-auth__photo" aria-hidden="true">
              <img src="/hero/hero4.jpg" alt="" style={{ "--r": "-3deg" }} loading="lazy" />
              <img src="/hero/hero7.jpg" alt="" style={{ "--r": "2deg" }} loading="lazy" />
              <img src="/hero/hero2.jpg" alt="" style={{ "--r": "-1.5deg" }} loading="lazy" />
            </div>
          </div>

          {/* ── The boarding pass (form) ── */}
          <div className="tk-auth__main">
            <div className="tk-form-ticket">
              <div className="tk-form-ticket__head tk-mono">
                <span>{verify ? (verify.mode === "admin" ? "Admin code" : "Verify email") : "Boarding pass"}</span>
                <span>TCT · 000 001</span>
              </div>
              <div className="tk-form-ticket__body">
                {(loading || verifying) && <div className="tk-scanline" aria-hidden="true" />}
                {admitted && <div className="tk-stamp-big tk-stamp-big--ok" aria-hidden="true">Admitted</div>}
                {!admitted && error && <div className="tk-stamp-big tk-stamp-big--err" aria-hidden="true">Not admitted</div>}

                {verify ? (
                  <>
                    <h2>{verify.mode === "admin" ? "Enter your admin code" : "Check your email"}</h2>
                    <p className="tk-form-ticket__sub">{verify.message}</p>
                    <form className="tk-form" onSubmit={handleVerify} noValidate>
                      <label className="tk-field">
                        <span className="tk-field__label">6-digit code</span>
                        <input
                          className={`tk-input tk-otp${otpError ? " is-bad" : ""}`}
                          type="text"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          placeholder="000000"
                          value={otp}
                          onChange={(e) => {
                            setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                            setOtpError("");
                          }}
                          // eslint-disable-next-line jsx-a11y/no-autofocus
                          autoFocus
                          required
                        />
                      </label>
                      {otpError && <p className="tk-alert tk-alert--err" role="alert">{otpError}</p>}
                      {!otpError && otpNote && <p className="tk-alert tk-alert--ok" role="status">{otpNote}</p>}
                      <button
                        type="submit"
                        className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block"
                        disabled={verifying || otp.length !== 6 || admitted}
                      >
                        {verifying ? "Checking…" : "Verify & check in →"}
                      </button>
                    </form>
                    <p className="tk-form-ticket__sub" style={{ marginTop: 18 }}>
                      Didn&apos;t get it?{" "}
                      <button
                        type="button"
                        className="tk-form-link"
                        onClick={handleResend}
                        disabled={resendIn > 0 || resending}
                      >
                        {resendIn > 0 ? `Resend code in ${resendIn}s` : resending ? "Sending…" : "Resend code"}
                      </button>
                    </p>
                    <p className="tk-form-ticket__sub" style={{ fontSize: 14 }}>
                      The code expires in 10 minutes. Check your spam folder too.
                    </p>
                  </>
                ) : (
                  <>
                    <h2>Welcome back</h2>
                    <p className="tk-form-ticket__sub">Sign in to manage your events on Tictify.</p>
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

                      <div className="tk-field">
                        <span className="tk-field__label">
                          <label htmlFor="tk-login-pw">Password</label>
                          <button type="button" className="tk-form-link" onClick={() => navigate("/forgot-password")}>
                            Forgot password?
                          </button>
                        </span>
                        <div className="tk-pw">
                          <input
                            id="tk-login-pw"
                            className={`tk-input${pwErr ? " is-bad" : ""}`}
                            type={showPw ? "text" : "password"}
                            autoComplete="current-password"
                            placeholder="Your password"
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              setError("");
                            }}
                            aria-invalid={pwErr}
                            required
                          />
                          <button
                            type="button"
                            className="tk-pw__toggle"
                            onClick={() => setShowPw((v) => !v)}
                            aria-label={showPw ? "Hide password" : "Show password"}
                            aria-pressed={showPw}
                          >
                            <Icon name={showPw ? "eyeOff" : "eye"} /> {showPw ? "Hide" : "Show"}
                          </button>
                        </div>
                        {pwErr && <span className="tk-hint is-err">Enter your password.</span>}
                      </div>

                      {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

                      <button
                        type="submit"
                        className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block"
                        disabled={loading || admitted}
                      >
                        {loading ? "Checking…" : admitted ? "You're in ✓" : "Check in →"}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>

            <p className="tk-under">
              {verify ? (
                <button className="tk-textlink" onClick={() => setVerify(null)}>
                  ← Use a different email
                </button>
              ) : (
                <>
                  Running an event?{" "}
                  <button className="tk-textlink" onClick={() => navigate("/register")}>
                    Create an organizer account →
                  </button>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
