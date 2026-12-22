/* ═══════════════════════════════════════════════════════════
   BecomeAffiliate.jsx — Tictify Affiliates signup.
   Left: the pitch (display headline, "up to 50%" commission stub,
   three steps). Right: the join form ticket, sticky on desktop.
   Signup logic is unchanged. Copy now states the one-time ₦1,000
   membership consistently (it previously also said "no fees").
   Styles: styles/partner-pages.css (bafx-)
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { PubHead, PubPage } from "../components/PublicDS";
import "../styles/partner-pages.css";

const STEPS = [
  {
    icon: "user",
    title: "Create your account",
    text: "Sign up in under a minute — one-time ₦1,000 membership, no approval wait.",
  },
  {
    icon: "link",
    title: "Pick an event & copy your link",
    text: "Browse events open to affiliates and grab your unique link.",
  },
  {
    icon: "coins",
    title: "Earn ₦ on every ticket sold through it",
    text: "Your commission lands in your balance the moment a sale clears.",
  },
];

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function BecomeAffiliate() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [affiliateCode, setAffiliateCode] = useState("");

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");

    if (!name.trim()) return setError("Please enter your full name.");
    if (!emailValid) return setError("Please enter a valid email address.");
    if (password.length < 8)
      return setError("Password must be at least 8 characters.");

    setSubmitting(true);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/affiliates/join`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email,
            password,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.paymentUrl) {
        throw new Error(data.message || "Could not start signup. Please try again.");
      }
      // ₦1,000 membership fee → Paystack; on success they're
      // redirected to login and their dashboard shows the code
      window.location.href = data.paymentUrl;
      return;
    } catch (err) {
      setError(err.message || "Registration failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const pwShort = password && password.length < 8;

  return (
    <PubPage className="bafx-page">
      <div className="bafx-grid">
        <div className="bafx-pitch">
          <PubHead
            kicker="Tictify affiliates"
            title="Promote events."
            accent="Earn on every ticket."
            lead="Organizers set a commission — up to 50% of the ticket price — on events that allow affiliates. Grab your link, share it anywhere, get paid per sale."
          />

          <div className="bafx-rate" aria-label="Commission of up to 50 percent of the ticket price">
            <div className="bafx-rate-main">
              <span className="tk-mono">Commission</span>
              <b className="tk-display">Up to 50%</b>
              <span>of the ticket price, set by the organizer</span>
            </div>
            <div className="bafx-rate-stub" aria-hidden="true">
              <Icon name="coins" size={30} />
              <span className="tk-mono">Per sale</span>
            </div>
          </div>

          <ol className="bafx-steps">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="bafx-step-n tk-mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                <span className="bafx-step-ic" aria-hidden="true"><Icon name={s.icon} size={20} /></span>
                <span className="bafx-step-text">
                  <b>{s.title}</b>
                  <small>{s.text}</small>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="tk-form-ticket bafx-form">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">{affiliateCode ? "Welcome aboard" : "Join the programme"}</span>
            <span className="tk-mono bafx-fee">₦1,000 once</span>
          </div>
          <div className="tk-form-ticket__body">
            {!affiliateCode ? (
              <>
                <h2>Create your affiliate account</h2>
                <p className="tk-form-ticket__sub">One-time ₦1,000 membership — then start earning today.</p>

                <form className="tk-form" onSubmit={handleSubmit} noValidate>
                  <div className="tk-field">
                    <label className="tk-field__label" htmlFor="baf-name">Full name</label>
                    <input
                      id="baf-name"
                      className="tk-input"
                      type="text"
                      placeholder="Ada Obi"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      autoComplete="name"
                    />
                  </div>

                  <div className="tk-field">
                    <label className="tk-field__label" htmlFor="baf-email">Email</label>
                    <input
                      id="baf-email"
                      className="tk-input"
                      type="email"
                      placeholder="ada@tictify.ng"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                    />
                  </div>

                  <div className="tk-field">
                    <label className="tk-field__label" htmlFor="baf-password">Password</label>
                    <div className="tk-pw">
                      <input
                        id="baf-password"
                        className="tk-input"
                        type={showPw ? "text" : "password"}
                        placeholder="Min. 8 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        minLength={8}
                        aria-describedby={pwShort ? "baf-pw-hint" : undefined}
                      />
                      <button
                        type="button"
                        className="tk-pw__toggle"
                        aria-label={showPw ? "Hide password" : "Show password"}
                        onClick={() => setShowPw((v) => !v)}
                      >
                        <Icon name={showPw ? "eyeOff" : "eye"} size={18} />
                      </button>
                    </div>
                    {pwShort && (
                      <p className="tk-hint" id="baf-pw-hint">
                        {8 - password.length} more character
                        {8 - password.length === 1 ? "" : "s"} to go
                      </p>
                    )}
                  </div>

                  {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

                  <button type="submit" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={submitting}>
                    {submitting ? "Starting secure payment…" : <>Pay ₦1,000 &amp; join <Icon name="arrowRight" /></>}
                  </button>
                  <p className="bafx-note"><Icon name="lock" size={14} /> One-time ₦1,000 membership fee · paid securely via Paystack · your account activates the moment payment succeeds</p>
                </form>

                <p className="bafx-login">
                  Already an affiliate?{" "}
                  <button type="button" onClick={() => navigate("/login")}>Log in</button>
                </p>
              </>
            ) : (
              <div className="bafx-success" role="status">
                <h2>You&rsquo;re in!</h2>
                <p className="tk-mono bafx-code-label">Your promo code</p>
                <div className="bafx-code tk-mono">{affiliateCode}</div>
                <p className="tk-form-ticket__sub">
                  Log in to grab event links, track your sales and withdraw
                  your earnings.
                </p>
                <button type="button" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" onClick={() => navigate("/login")}>
                  Log in to your dashboard
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </PubPage>
  );
}
