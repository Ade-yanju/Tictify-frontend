import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || "";

const fmtDate = (value) =>
  value ? new Date(value).toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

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

  return (
    <main className="ivr">
      <style>{CSS}</style>
      <div className="ivr-card">
        <Link to="/" className="ivr-brand"><img src="/logo.png" alt="Tictify" className="brand-logo" /></Link>

        {loading ? (
          <p className="ivr-muted">Loading your invitation…</p>
        ) : loadError ? (
          <div className="ivr-state">
            <h1>Invitation unavailable</h1>
            <p>{loadError}</p>
            <p className="ivr-muted">If you think this is a mistake, contact the event organizer for a new link.</p>
          </div>
        ) : done || invite.status === "REGISTERED" ? (
          <div className="ivr-state">
            <span className="ivr-tick" aria-hidden="true">✓</span>
            <h1>You're registered</h1>
            <p>{done?.message || "This invitation has already been used to register. Your QR ticket was sent to your email."}</p>
            {(done?.reference || invite.reference) && (
              <button className="ivr-primary" onClick={() => navigate(`/success/${done?.reference || invite.reference}`)}>View my ticket</button>
            )}
          </div>
        ) : (
          <>
            {invite.event.banner && (
              <div className="ivr-banner">
                <img src={invite.event.banner} alt="" style={{ objectFit: invite.event.bannerFit === "contain" ? "contain" : "cover" }} />
              </div>
            )}
            <span className="ivr-badge">{invite.kindLabel}</span>
            <h1>{invite.event.title}</h1>
            <p className="ivr-meta">{fmtDate(invite.event.date)}<br />{invite.event.location}</p>

            {invite.event.ended ? (
              <div className="ivr-alert">This event is no longer accepting registrations.</div>
            ) : (
              <form className="ivr-form" onSubmit={submit} noValidate>
                <p className="ivr-note">This link is personal to you and can be used once. Your QR ticket will be emailed to you right after you register.</p>

                <label className="ivr-field">
                  <span>Full name (as it appears on a valid government-issued ID) *</span>
                  <input value={form.fullName} autoComplete="name" onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
                </label>
                <label className="ivr-field">
                  <span>Email address *</span>
                  <input
                    type="email"
                    value={form.email}
                    autoComplete="email"
                    readOnly={invite.guest.emailLocked}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                  />
                  {invite.guest.emailLocked && <small>This invitation is linked to this email.</small>}
                </label>
                <label className="ivr-field">
                  <span>Active phone / WhatsApp number *</span>
                  <input type="tel" value={form.phone} autoComplete="tel" placeholder="+234 803 000 0000" onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
                </label>

                {questions.map((q) => (
                  <div className="ivr-field" key={q.key}>
                    <span>{q.label}{q.required ? " *" : " (optional)"}</span>
                    {q.type === "select" ? (
                      <div className="ivr-choices" role="radiogroup" aria-label={q.label}>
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
                      <textarea rows={3} maxLength={1000} value={answers[q.key] || ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
                    ) : (
                      <input maxLength={200} value={answers[q.key] || ""} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
                    )}
                  </div>
                ))}

                {error && <div className="ivr-alert" role="alert">{error}</div>}
                <button type="submit" className="ivr-primary" disabled={submitting}>
                  {submitting ? "Registering…" : "Complete registration"}
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </main>
  );
}

const CSS = `
.ivr { min-height:100vh; display:grid; place-items:start center; padding:32px 16px 60px; background:radial-gradient(circle at 50% -20%, rgba(201,178,247,.16), transparent 55%), #0F0A18; color:#F5F1FB; font-family:'Inter Tight', sans-serif; }
.ivr-card { width:min(560px,100%); padding:26px; border:1px solid rgba(255,255,255,.14); border-radius:22px; background:#150F22; box-shadow:0 30px 80px rgba(0,0,0,.45); }
.ivr-brand { display:inline-block; margin-bottom:18px; color:#C9B2F7; font:800 24px 'Inter Tight', sans-serif; text-decoration:none; }
.ivr-brand em { font-style:normal; color:#F5F1FB; }
.ivr-banner { margin:0 -26px 18px; aspect-ratio:16/9; background:#0F0A18; overflow:hidden; }
.ivr-banner img { width:100%; height:100%; display:block; }
.ivr-badge { display:inline-block; padding:4px 12px; border-radius:999px; background:rgba(201,178,247,.16); color:#DCCBFA; font-size:13px; font-weight:800; letter-spacing:.05em; text-transform:uppercase; }
.ivr h1 { margin:10px 0 8px; font:800 clamp(24px,6vw,32px)/1.15 'Inter Tight', sans-serif; color:#F5F1FB; }
.ivr-meta { margin:0 0 18px; color:#DDD5EA; font-size:15px; line-height:1.6; }
.ivr-note { margin:0; padding:12px 14px; border-radius:12px; background:rgba(255,255,255,.05); color:#E6DFF0; font-size:14px; line-height:1.55; }
.ivr-form { display:flex; flex-direction:column; gap:16px; }
.ivr-field { display:flex; flex-direction:column; gap:7px; color:#ECE6F5; font-size:15px; font-weight:700; }
.ivr-field small { color:#D3CAE3; font-weight:500; font-size:13px; }
.ivr-field input, .ivr-field textarea { width:100%; min-height:48px; padding:12px 14px; border:1px solid rgba(255,255,255,.22); border-radius:12px; background:#0F0A18; color:#F5F1FB; font:500 16px 'Inter Tight', sans-serif; }
.ivr-field textarea { resize:vertical; }
.ivr-field input[readonly] { opacity:.85; background:#19122A; }
.ivr-field input:focus, .ivr-field textarea:focus { outline:2px solid #C9B2F7; outline-offset:1px; }
.ivr-choices { display:flex; flex-wrap:wrap; gap:8px; }
.ivr-choices button { min-height:46px; padding:10px 18px; border:1px solid rgba(255,255,255,.25); border-radius:999px; background:transparent; color:#F5F1FB; font:600 15px 'Inter Tight', sans-serif; cursor:pointer; }
.ivr-choices button:hover { border-color:#C9B2F7; }
.ivr-choices button.is-selected { background:#6320AE; border-color:#6320AE; color:#fff; }
.ivr-primary { min-height:52px; padding:14px 22px; border:0; border-radius:14px; background:#6320AE; color:#fff; font:800 16px 'Inter Tight', sans-serif; cursor:pointer; }
.ivr-primary:disabled { opacity:.6; cursor:wait; }
.ivr-alert { padding:12px 14px; border:1px solid rgba(255,120,110,.5); border-radius:12px; background:rgba(224,92,92,.12); color:#ffc2bf; font-size:15px; }
.ivr-state { display:flex; flex-direction:column; gap:12px; text-align:center; align-items:center; padding:10px 0; }
.ivr-state p { margin:0; color:#E6DFF0; font-size:16px; line-height:1.6; }
.ivr-muted { color:#D3CAE3 !important; font-size:14px !important; }
.ivr-tick { display:grid; place-items:center; width:64px; height:64px; border-radius:50%; background:rgba(107,240,160,.16); color:#7df5b0; font-size:32px; font-weight:800; }
@media (max-width:480px) { .ivr-card { padding:20px; } .ivr-banner { margin:0 -20px 16px; } }
`;
