/* ═══════════════════════════════════════════════════════════
   Feedback.jsx — "Help us improve Tictify".
   One form ticket that works on the public ink page (guests) and
   inside the organizer shell. Rating is five star radios; topic is
   a chip group; both feed the same updateField as before.
   Submit logic is unchanged. Styles: styles/info-pages.css (fbx-)
═══════════════════════════════════════════════════════════ */
import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getToken, getUser } from "../services/authService";
import OrganizerShell from "../components/OrganizerShell";
import Icon from "../components/Icon";
import { PubPage } from "../components/PublicDS";
import "../styles/tictify-ticket.css";
import "../styles/info-pages.css";

const CATEGORIES = ["GENERAL", "BUG", "FEATURE", "PAYMENT", "OTHER"];
const CATEGORY_LABEL = { GENERAL: "General", BUG: "Something broke", FEATURE: "Feature idea", PAYMENT: "Payment", OTHER: "Other" };
const RATING_LABEL = ["", "Poor", "Not great", "Okay", "Good", "Excellent"];

function createSubmissionKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function Feedback() {
  const user = getUser();
  const navigate = useNavigate();
  const location = useLocation();
  const submittingRef = useRef(false);
  const [form, setForm] = useState({
    name: user?.name || "",
    email: user?.email || "",
    category: "GENERAL",
    rating: 5,
    message: "",
  });
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [submissionKey, setSubmissionKey] = useState(createSubmissionKey);

  const closeFeedback = () => {
    if (new URLSearchParams(location.search).get("source") === "event-created") {
      navigate("/organizer/events", { replace: true });
      return;
    }
    if (window.history.length > 1) navigate(-1);
    else navigate("/", { replace: true });
  };

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: name === "rating" ? Number(value) : value }));
  };

  async function submit(event) {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSending(true);
    setMessage("");

    try {
      const token = getToken();
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/feedback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...form, submissionKey }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not send feedback.");
      setMessage("Thanks — your feedback was received.");
      setForm((current) => ({ ...current, message: "" }));
      setSubmissionKey(createSubmissionKey());
    } catch (error) {
      setMessage(error.message || "Could not send feedback.");
    } finally {
      submittingRef.current = false;
      setSending(false);
    }
  }

  const ok = message.startsWith("Thanks");

  const body = (
    <div className="fbx-wrap tk-scope">
      <div className="fbx-intro">
        <p className="tk-mono fbx-kicker">Your voice matters</p>
        <h1 className="fbx-title tk-display">Help us improve <span className="tk-accent">Tictify</span></h1>
        <p className="fbx-lead">Tell us what worked, what did not, and what would make your next event or booking better.</p>
        <p className="fbx-optional"><Icon name="info" size={15} /> Feedback is completely optional. You can close this screen at any time.</p>
      </div>

      <div className="tk-form-ticket fbx-form">
        <div className="tk-form-ticket__head">
          <span className="tk-mono">Feedback</span>
          <button className="fbx-close" type="button" onClick={closeFeedback} aria-label="Cancel feedback">
            <Icon name="close" size={16} /> <span>Cancel</span>
          </button>
        </div>
        <div className="tk-form-ticket__body">
          <form className="fbx-fields" onSubmit={submit}>
            <div className="fbx-row">
              <div className="tk-field">
                <label className="tk-field__label" htmlFor="fbx-name">Full name</label>
                <input id="fbx-name" className="tk-input" name="name" required value={form.name} onChange={updateField} placeholder="Your name" autoComplete="name" />
              </div>
              <div className="tk-field">
                <label className="tk-field__label" htmlFor="fbx-email">Email address</label>
                <input id="fbx-email" className="tk-input" name="email" required type="email" value={form.email} onChange={updateField} placeholder="you@example.com" autoComplete="email" />
              </div>
            </div>

            <fieldset className="fbx-group">
              <legend className="tk-field__label">What is this about?</legend>
              <div className="fbx-chips">
                {CATEGORIES.map((category) => (
                  <label key={category} className={`fbx-chip ${form.category === category ? "is-on" : ""}`}>
                    <input type="radio" name="category" value={category} checked={form.category === category} onChange={updateField} className="tk-sr" />
                    {CATEGORY_LABEL[category]}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="fbx-group">
              <legend className="tk-field__label">
                <span>Your rating</span>
                <span className="fbx-rating-text tk-mono">{form.rating}/5 · {RATING_LABEL[form.rating]}</span>
              </legend>
              <div className="fbx-stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className={`fbx-star ${n <= form.rating ? "is-on" : ""}`} title={RATING_LABEL[n]}>
                    <input type="radio" name="rating" value={n} checked={form.rating === n} onChange={updateField} className="tk-sr" />
                    <span className="tk-sr">{n} star{n > 1 ? "s" : ""} — {RATING_LABEL[n]}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="tk-field">
              <label className="tk-field__label" htmlFor="fbx-msg">
                <span>Your feedback</span>
                <span className="fbx-count tk-mono">{form.message.trim().length < 10 ? `${10 - form.message.trim().length} more chars` : "Looks good"}</span>
              </label>
              <textarea id="fbx-msg" className="tk-input fbx-textarea" name="message" required minLength="10" value={form.message} onChange={updateField} placeholder="Write your feedback here…" />
            </div>

            {message && (
              <p className={`tk-alert ${ok ? "tk-alert--ok" : "tk-alert--err"}`} role="status">{message}</p>
            )}

            <div className="fbx-actions">
              <button className="tk-btn tk-btn--purple tk-btn--lg" type="submit" disabled={sending}>
                {sending ? "Sending…" : <>Send feedback <Icon name="arrowRight" /></>}
              </button>
              <button className="tk-btn tk-btn--ghost fbx-ghost-paper" type="button" onClick={closeFeedback}>Not now</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );

  return user?.role === "organizer"
    ? <OrganizerShell active="/feedback"><div className="fbx-org">{body}</div></OrganizerShell>
    : <PubPage className="fbx-page">{body}</PubPage>;
}
