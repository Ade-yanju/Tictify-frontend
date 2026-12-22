/* ═══════════════════════════════════════════════════════════
   InviteRegistration.jsx — a personal invitation, as a ticket.
   Left: the invitation stub (event photo, invite kind, when/where).
   Right: the single-use registration form ticket.
   Load / register logic is unchanged. Styles: styles/invite-registration.css
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import { PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import "../styles/invite-registration.css";

const API = import.meta.env.VITE_API_URL || "";

const fmtDate = (value) =>
  value ? new Date(value).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

function InviteSkeleton() {
  return (
    <PubLoading label="Loading your invitation…" className="ivx-grid">
      <div className="ivx-invite">
        <div className="ivx-photo"><Skel w="100%" h="100%" r={0} style={{ position: "absolute", inset: 0 }} /></div>
        <div className="ivx-invite-body">
          <Skel paper w={120} h={24} r={6} />
          <Skel paper w="90%" h={40} style={{ marginTop: 16 }} />
          <Skel paper w="60%" h={40} style={{ marginTop: 6 }} />
          <Skel paper w="70%" h={14} style={{ marginTop: 18 }} />
        </div>
      </div>
      <div className="tk-form-ticket">
        <div className="tk-form-ticket__head"><Skel w={140} h={12} style={{ opacity: .5 }} /></div>
        <div className="tk-form-ticket__body ivx-form-body">
          {[0, 1, 2].map((i) => (
            <div key={i}><Skel paper w={160} h={14} /><Skel paper w="100%" h={56} r={12} style={{ marginTop: 8 }} /></div>
          ))}
          <Skel paper w="100%" h={58} r={14} />
        </div>
      </div>
    </PubLoading>
  );
}

/* Private, single-use registration page for an invited guest. */
export default function InviteRegistration() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [form, setForm] = useState({ fullName: "", email: "", phone: "" });
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API}/api/invitations/public/${encodeURIComponent(token)}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.message || "This invitation link is not valid");
        if (!active) return;
        setInvite(body);
        setForm({ fullName: body.guest?.name || "", email: body.guest?.email || "", phone: body.guest?.phone || "" });
      } catch (e) {
        if (active) setLoadError(e.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [token]);

  const questions = invite?.event?.questions || [];
  const missing = questions.filter((q) => q.required && !String(answers[q.key] || "").trim());
  const nameOk = form.fullName.trim().split(/\s+/).length >= 2;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const phoneOk = /^\+?\d{7,15}$/.test(form.phone.replace(/[\s-()]/g, ""));
  const canSubmit = nameOk && emailOk && phoneOk && missing.length === 0 && !submitting;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) {
      setError(!nameOk ? "Enter your full name (first and last), as it appears on your ID" : !emailOk ? "Enter a valid email address" : !phoneOk ? "Enter an active phone/WhatsApp number" : `Please answer: ${missing[0].label}`);
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/invitations/public/${encodeURIComponent(token)}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, answers }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || "Registration failed");
      setDone(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PubPage className="ivx-page"><InviteSkeleton /></PubPage>;

  if (loadError) {
    return (
      <PubPage className="ivx-page">
        <div className="ivx-center">
          <PubStatus
            tone="bad"
            kicker="Invitation"
            title="Invitation unavailable"
            actions={<Link className="tk-btn tk-btn--ink" to="/events">Browse public events</Link>}
          >
            {loadError} If you think this is a mistake, contact the event organizer for a new link.
          </PubStatus>
        </div>
      </PubPage>
    );
  }

  if (done || invite.status === "REGISTERED") {
    return (
      <PubPage className="ivx-page">
        <div className="ivx-center">
          <PubStatus
            tone="good"
            icon="checkCircle"
            kicker="Registered"
            title="You're registered"
            actions={
              (done?.reference || invite.reference) && (
                <button type="button" className="tk-btn tk-btn--purple" onClick={() => navigate(`/success/${done?.reference || invite.reference}`)}>
                  View my ticket <Icon name="arrowRight" />
                </button>
              )
            }
          >
            {done?.message || "This invitation has already been used to register. Your QR ticket was sent to your email."}
          </PubStatus>
        </div>
      </PubPage>
    );
  }

  const field = (key) => ({
    className: "tk-input",
    value: form[key],
    onChange: (e) => setForm({ ...form, [key]: e.target.value }),
  });

  return (
    <PubPage className="ivx-page">
      <div className="ivx-grid">
        <article className="ivx-invite">
          <div className="ivx-photo">
            {invite.event.banner ? (
              <img
                src={invite.event.banner}
                alt=""
                style={{ objectFit: invite.event.bannerFit === "contain" ? "contain" : "cover" }}
              />
            ) : (
              <span className="ivx-photo-empty" aria-hidden="true"><Icon name="ticket" size={40} /></span>
            )}
            <span className="ivx-kind tk-mono">{invite.kindLabel}</span>
          </div>
          <div className="ivx-invite-body">
            <p className="tk-mono ivx-overline">You&apos;re invited to</p>
            <h1 className="ivx-title tk-display">{invite.event.title}</h1>
            <dl className="ivx-facts">
              <div>
                <dt className="tk-mono">When</dt>
                <dd>{fmtDate(invite.event.date) || "To be announced"}</dd>
              </div>
              <div>
                <dt className="tk-mono">Where</dt>
                <dd>{invite.event.location || "—"}</dd>
              </div>
            </dl>
            <p className="ivx-private"><Icon name="lock" size={14} /> Personal link · single use</p>
          </div>
        </article>

        <div className="tk-form-ticket ivx-form">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">Claim your spot</span>
            <Icon name="ticket" size={20} />
          </div>
          <div className="tk-form-ticket__body ivx-form-body">
            {invite.event.ended ? (
              <p className="tk-alert tk-alert--err">This event is no longer accepting registrations.</p>
            ) : (
              <form className="ivx-fields" onSubmit={submit} noValidate>
                <p className="tk-alert tk-alert--info">This link is personal to you and can be used once. Your QR ticket will be emailed to you right after you register.</p>

                <div className="tk-field">
                  <label className="tk-field__label" htmlFor="ivx-name">Full name</label>
                  <input id="ivx-name" {...field("fullName")} autoComplete="name" required aria-describedby="ivx-name-hint" />
                  <p className="tk-hint" id="ivx-name-hint">As it appears on a valid government-issued ID.</p>
                </div>
                <div className="tk-field">
                  <label className="tk-field__label" htmlFor="ivx-email">Email address</label>
                  <input
                    id="ivx-email"
                    type="email"
                    {...field("email")}
                    autoComplete="email"
                    readOnly={invite.guest.emailLocked}
                    required
                    aria-describedby={invite.guest.emailLocked ? "ivx-email-hint" : undefined}
                  />
                  {invite.guest.emailLocked && (
                    <p className="tk-hint" id="ivx-email-hint"><Icon name="lock" size={14} /> This invitation is linked to this email.</p>
                  )}
                </div>
                <div className="tk-field">
                  <label className="tk-field__label" htmlFor="ivx-phone">Phone / WhatsApp number</label>
                  <input id="ivx-phone" type="tel" {...field("phone")} autoComplete="tel" placeholder="+234 803 000 0000" required />
                </div>

                {questions.map((q) => (
                  <div className="tk-field" key={q.key}>
                    <span className="tk-field__label" id={`ivx-q-${q.key}`}>
                      <span>{q.label}</span>
                      <span className="ivx-req tk-mono">{q.required ? "Required" : "Optional"}</span>
                    </span>
                    {q.type === "select" ? (
                      <div className="ivx-choices" role="radiogroup" aria-labelledby={`ivx-q-${q.key}`}>
                        {q.options.map((option) => (
                          <button
                            type="button"
                            key={option}
                            role="radio"
                            aria-checked={answers[q.key] === option}
                            className={answers[q.key] === option ? "is-selected" : ""}
                            onClick={() => setAnswers((a) => ({ ...a, [q.key]: option }))}
                          >
                            {option}
                          </button>
                        ))}
                      </div>
                    ) : q.type === "textarea" ? (
                      <textarea className="tk-input ivx-textarea" aria-labelledby={`ivx-q-${q.key}`} rows={3} maxLength={1000} value={answers[q.key] || ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
                    ) : (
                      <input className="tk-input" aria-labelledby={`ivx-q-${q.key}`} maxLength={200} value={answers[q.key] || ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
                    )}
                  </div>
                ))}

                {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}
                <button type="submit" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={submitting}>
                  {submitting ? "Registering…" : <>Complete registration <Icon name="arrowRight" /></>}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </PubPage>
  );
}
