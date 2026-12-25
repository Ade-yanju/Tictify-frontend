/* ═══════════════════════════════════════════════════════════
   Register.jsx — Tictify "The Ticket": issue an organizer pass
   Only organizers create accounts. Guests buy without one, so
   this page says so and points them to events / My Tickets.
   Styles: styles/tictify-ticket.css (tk- classes).
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { register, verifyEmail, resendVerification } from "../services/authService";
import { normalizeWhatsApp, formatWhatsApp } from "../utils/phone";
import "../styles/tictify-ticket.css";
import BrandLogo from "../components/BrandLogo";

const logo = "/logo.png";
const RESEND_COOLDOWN_S = 30;

/* Where a fresh session lands (mirrors Login.jsx) */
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

/* Password strength: 0 none · 1 weak · 2 good · 3 strong */
function strength(pw) {
  if (!pw) return { score: 0, label: "At least 8 characters.", color: "" };
  if (pw.length < 8) return { score: 1, label: "Too short. Keep going.", color: "#C2410C" };
  if (pw.length < 11 || !/\d/.test(pw)) return { score: 2, label: "Good. 11+ characters with a number is stronger.", color: "#6320AE" };
  return { score: 3, label: "Strong password.", color: "#0E6B47" };
}

/* A decorative 11×11 code that's stable for the same name + email. */
function passCode(seedText) {
  let h = 7;
  const seed = seedText || "tictify";
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const finder = (r, c) =>
    (r < 3 && c < 3) || (r < 3 && c > 7) || (r > 7 && c < 3);
  let x = h || 1;
  const cells = [];
  for (let r = 0; r < 11; r++) {
    for (let c = 0; c < 11; c++) {
      x = (x * 1103515245 + 12345) >>> 0;
      const on = finder(r, c) ? !(r % 9 === 1 && c % 9 === 1) : ((x >>> 16) & 1) === 1;
      cells.push(on);
    }
  }
  return { number: `TCT-${String(h % 100000).padStart(5, "0")}`, cells };
}

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  const touchStartX = useRef(0);
  const leaveTimer = useRef(null);

  const [form, setForm] = useState({ name: "", email: "", whatsapp: "", password: "", confirmPassword: "" });
  const [showPw, setShowPw] = useState(false);
  const [tried, setTried] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false); // account made, sign-in needed
  const [issued, setIssued] = useState(false); // signed in, leaving
  const [inviteCode, setInviteCode] = useState("");

  /* Email verification step (after { requiresVerification: true }) */
  const [verify, setVerify] = useState(null); // { email, message }
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpNote, setOtpNote] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [resending, setResending] = useState(false);

  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    const invite = new URLSearchParams(location.search).get("invite");
    if (invite && /^[A-Za-z0-9_-]{2,30}$/.test(invite)) setInviteCode(invite);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const whatsappNormalized = normalizeWhatsApp(form.whatsapp);
  const whatsappValid = Boolean(whatsappNormalized);
  const passwordsMatch = form.password && form.password === form.confirmPassword;
  const pw = strength(form.password);

  const errs = {
    name: tried && !form.name.trim() ? "Add your name. It goes on your pass." : "",
    email: tried && !emailValid ? (form.email ? "That email doesn't look right." : "Enter your email.") : "",
    whatsapp: tried && !whatsappValid ? "Enter a valid WhatsApp number, e.g. 0801 234 5678." : "",
    password: tried && form.password.length < 8 ? "Use at least 8 characters." : "",
    confirm: tried && !passwordsMatch ? "Passwords don't match." : "",
  };

  const code = useMemo(
    () => passCode((form.name.trim() + form.email.trim()).toLowerCase()),
    [form.name, form.email],
  );

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setError("");
  };

  function issueAndGo(path) {
    setIssued(true);
    if (reducedMotion()) {
      navigate(path, { replace: true });
      return;
    }
    leaveTimer.current = setTimeout(() => navigate(path, { replace: true }), 1300);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setTried(true);
    setError("");
    if (!form.name.trim() || !emailValid || !whatsappValid || form.password.length < 8 || !passwordsMatch) return;

    setLoading(true);
    try {
      const result = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        /* Send the canonical form: the server normalises again, but this
           keeps what we validated and what we send identical. */
        whatsapp: whatsappNormalized,
        password: form.password,
        role: "organizer",
        ...(inviteCode ? { referredBy: inviteCode } : {}),
      });

      if (result?.requiresVerification) {
        const email = form.email.trim().toLowerCase();
        setOtp("");
        setOtpError("");
        setOtpNote("");
        setResendIn(RESEND_COOLDOWN_S);
        setVerify({ email, message: result.message || `We sent a 6-digit code to ${email}` });
      } else if (result?.token) {
        // Email outage fail-open: the session is already saved by authService
        issueAndGo(roleHome(result.user?.role));
      } else {
        setDone(true);
      }
    } catch (err) {
      setError(err?.message || "We couldn't create your account. This email may already be in use.");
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
      const result = await verifyEmail({ email: verify.email, otp });
      issueAndGo(roleHome(result.user?.role));
    } catch (err) {
      setOtpError(err?.message || "Verification failed. Try again.");
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    if (resendIn > 0 || resending) return;
    setResending(true);
    setOtpError("");
    try {
      await resendVerification(verify.email);
      setOtpNote("A new code is on its way. Check your inbox.");
    } catch (err) {
      setOtpError(err?.message || "Could not resend the code. Try again.");
    } finally {
      setResending(false);
      setResendIn(RESEND_COOLDOWN_S);
    }
  }

  const printed = issued || done;
  const passStatus = issued
    ? { title: "Issued", note: "Your dashboard is ready. Taking you in…" }
    : done
      ? { title: "Issued", note: "Your account is ready. Sign in to start." }
      : verify
        ? { title: "Almost there", note: "Enter the code we emailed you to print your pass." }
        : loading
          ? { title: "Printing…", note: "Creating your organizer account." }
          : { title: "Being made", note: "Your pass prints when your account is created." };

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

        <div className="tk-auth__grid" style={{ alignItems: "flex-start" }}>
          {/* ── Form ── */}
          <div className="tk-auth__main" style={{ maxWidth: 580 }}>
            <p className="tk-mono tk-auth__kicker">Box office · Organizers only</p>
            <h1 className="tk-display tk-auth__title" style={{ fontSize: "clamp(70px, 9vw, 128px)" }}>
              Get your
              <br />
              <span className="tk-accent">pass.</span>
            </h1>
            <p className="tk-auth__lead">
              Create an organizer account to sell tickets, scan guests in and get paid.
            </p>
            {inviteCode && <span className="tk-invite">Invited by a Campus Partner ({inviteCode})</span>}

            <div className="tk-auth__note">
              <Icon name="ticket" />
              <span>
                <strong>Just buying a ticket?</strong> You don&apos;t need an account.{" "}
                <button className="tk-textlink" style={{ padding: 0, fontSize: 16 }} onClick={() => navigate("/events")}>
                  Browse events
                </button>{" "}
                or{" "}
                <button className="tk-textlink" style={{ padding: 0, fontSize: 16 }} onClick={() => navigate("/my-tickets")}>
                  find your tickets
                </button>
                .
              </span>
            </div>

            <div className="tk-form-ticket" style={{ marginTop: 30 }}>
              <div className="tk-form-ticket__head tk-mono">
                <span>{verify ? "Verify email" : "Organizer application"}</span>
                <span>Free</span>
              </div>
              <div className="tk-form-ticket__body">
                {(loading || verifying) && <div className="tk-scanline" aria-hidden="true" />}

                {done ? (
                  <>
                    <h2>You&apos;re in the system</h2>
                    <p className="tk-form-ticket__sub">Your organizer account is ready. Sign in to create your first event.</p>
                    <button
                      className="tk-btn tk-btn--ink tk-btn--lg tk-btn--block"
                      style={{ marginTop: 22 }}
                      onClick={() => navigate("/login", { replace: true })}
                    >
                      Sign in →
                    </button>
                  </>
                ) : verify ? (
                  <>
                    <h2>Check your email</h2>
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
                        disabled={verifying || otp.length !== 6 || issued}
                      >
                        {verifying ? "Checking…" : issued ? "Pass issued ✓" : "Verify & print my pass →"}
                      </button>
                    </form>
                    <p className="tk-form-ticket__sub" style={{ marginTop: 18 }}>
                      Didn&apos;t get it?{" "}
                      <button type="button" className="tk-form-link" onClick={handleResend} disabled={resendIn > 0 || resending}>
                        {resendIn > 0 ? `Resend code in ${resendIn}s` : resending ? "Sending…" : "Resend code"}
                      </button>
                    </p>
                    <p className="tk-form-ticket__sub" style={{ fontSize: 14 }}>
                      The code expires in 10 minutes. Check your spam folder too.
                    </p>
                  </>
                ) : (
                  <form className="tk-form" style={{ marginTop: 0 }} onSubmit={handleSubmit} noValidate>
                    <label className="tk-field">
                      <span className="tk-field__label">Full name</span>
                      <input
                        className={`tk-input${errs.name ? " is-bad" : ""}`}
                        type="text"
                        autoComplete="name"
                        placeholder="As it should appear on your pass"
                        value={form.name}
                        onChange={set("name")}
                        aria-invalid={Boolean(errs.name)}
                        required
                      />
                      {errs.name && <span className="tk-hint is-err">{errs.name}</span>}
                    </label>

                    <label className="tk-field">
                      <span className="tk-field__label">Email</span>
                      <input
                        className={`tk-input${errs.email ? " is-bad" : ""}`}
                        type="email"
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={form.email}
                        onChange={set("email")}
                        aria-invalid={Boolean(errs.email)}
                        required
                      />
                      {errs.email ? (
                        <span className="tk-hint is-err">{errs.email}</span>
                      ) : form.email && emailValid ? (
                        <span className="tk-hint is-ok"><Icon name="check" /> Looks good</span>
                      ) : null}
                    </label>

                    <label className="tk-field">
                      <span className="tk-field__label">WhatsApp number</span>
                      <input
                        className={`tk-input${errs.whatsapp ? " is-bad" : ""}`}
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="0801 234 5678"
                        value={form.whatsapp}
                        onChange={set("whatsapp")}
                        aria-invalid={Boolean(errs.whatsapp)}
                        required
                      />
                      {errs.whatsapp ? (
                        <span className="tk-hint is-err">{errs.whatsapp}</span>
                      ) : form.whatsapp && whatsappValid ? (
                        <span className="tk-hint is-ok"><Icon name="check" /> {formatWhatsApp(form.whatsapp)}</span>
                      ) : (
                        <span className="tk-hint">We use this to send sales alerts and let you manage events on WhatsApp.</span>
                      )}
                    </label>

                    <div className="tk-field">
                      <label className="tk-field__label" htmlFor="tk-reg-pw">Password</label>
                      <div className="tk-pw">
                        <input
                          id="tk-reg-pw"
                          className={`tk-input${errs.password ? " is-bad" : ""}`}
                          type={showPw ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="At least 8 characters"
                          value={form.password}
                          onChange={set("password")}
                          aria-invalid={Boolean(errs.password)}
                          aria-describedby="tk-reg-pw-hint"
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
                      <span id="tk-reg-pw-hint" className={`tk-hint${errs.password ? " is-err" : ""}`} style={!errs.password && pw.color ? { color: pw.color } : undefined}>
                        {errs.password || pw.label}
                      </span>
                    </div>

                    <label className="tk-field">
                      <span className="tk-field__label">Confirm password</span>
                      <input
                        className={`tk-input${errs.confirm ? " is-bad" : ""}`}
                        type={showPw ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Type it again"
                        value={form.confirmPassword}
                        onChange={set("confirmPassword")}
                        aria-invalid={Boolean(errs.confirm)}
                        required
                      />
                      {errs.confirm ? (
                        <span className="tk-hint is-err">{errs.confirm}</span>
                      ) : form.confirmPassword && passwordsMatch ? (
                        <span className="tk-hint is-ok"><Icon name="check" /> Passwords match</span>
                      ) : null}
                    </label>

                    {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

                    <button type="submit" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={loading}>
                      {loading ? "Printing your pass…" : "Create organizer account →"}
                    </button>
                    <p className="tk-form-ticket__sub" style={{ fontSize: 14 }}>
                      By creating an account you agree to Tictify&apos;s{" "}
                      <button type="button" className="tk-form-link" style={{ fontSize: 14 }} onClick={() => navigate("/terms")}>Terms</button>{" "}
                      and{" "}
                      <button type="button" className="tk-form-link" style={{ fontSize: 14 }} onClick={() => navigate("/privacy")}>Privacy Policy</button>.
                    </p>
                  </form>
                )}
              </div>
            </div>

            <p className="tk-under" style={{ textAlign: "left" }}>
              Already have an organizer account?{" "}
              <button className="tk-textlink" onClick={() => navigate("/login")}>
                Check in →
              </button>
            </p>
          </div>

          {/* ── The live pass ── */}
          <div className="tk-auth__side" style={{ paddingTop: "clamp(0px, 8vw, 120px)" }}>
            <div className="tk-pass" aria-hidden="true">
              <div className="tk-pass__top">
                <img className="tk-pass__bg" src="/hero/hero3.jpg" alt="" />
                <div className="tk-pass__row tk-mono">
                  <span>Tictify</span>
                  <span>Organizer pass</span>
                </div>
                <p className="tk-pass__label">Name</p>
                <p className="tk-pass__name">{form.name.trim() || "Your name"}</p>
                <div className="tk-pass__grid">
                  <div>
                    <p className="tk-pass__label tk-pass__label--flush">WhatsApp</p>
                    <strong>{whatsappValid ? formatWhatsApp(form.whatsapp) : "—"}</strong>
                  </div>
                  <div>
                    <p className="tk-pass__label tk-pass__label--flush">Pass no.</p>
                    <strong className="tk-mono" style={{ letterSpacing: ".04em" }}>{code.number}</strong>
                  </div>
                </div>
              </div>
              <div className="tk-pass__bottom">
                {printed ? (
                  <div className="tk-qr is-printing" aria-hidden="true">
                    {code.cells.map((on, i) => (
                      <span key={i} className={on ? "on" : ""} />
                    ))}
                  </div>
                ) : (
                  <div className="tk-qr tk-qr--empty" aria-hidden="true">QR prints here</div>
                )}
                <div className="tk-pass__status">
                  <small>Status</small>
                  <b>{passStatus.title}</b>
                  <p>{passStatus.note}</p>
                </div>
                {printed && (
                  <div className="tk-stamp-big tk-stamp-big--ok" style={{ top: -34, right: 14, transform: "rotate(10deg)" }} aria-hidden="true">
                    Issued
                  </div>
                )}
              </div>
            </div>

            <div className="tk-auth__photo" aria-hidden="true" style={{ marginTop: 40 }}>
              <img src="/hero/hero5.jpg" alt="" style={{ "--r": "-2deg" }} loading="lazy" />
              <img src="/hero/hero9.jpg" alt="" style={{ "--r": "2.5deg" }} loading="lazy" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
