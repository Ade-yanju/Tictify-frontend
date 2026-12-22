/* ═══════════════════════════════════════════════════════════
   CampusAmbassadors.jsx — Tictify Campus Partners.
   Display hero · six benefit tiles · who-can-apply chips · the
   application as a form ticket beside a "what happens next" stub.
   Application logic is unchanged. Styles: styles/partner-pages.css (cax-)
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import Icon from "../components/Icon";
import { PubHead, PubPage } from "../components/PublicDS";
import "../styles/partner-pages.css";

const BENEFITS = [
  { icon: "coins", title: "Earn commissions", text: "Get paid for every event organizer you onboard to Tictify." },
  { icon: "book", title: "Exclusive training", text: "Hands-on training in sales, marketing and event management." },
  { icon: "trophy", title: "Bonuses & rewards", text: "Bonuses, rewards and recognition for top-performing partners." },
  { icon: "users", title: "Build your network", text: "Grow your network and gain real-world professional experience." },
  { icon: "badge", title: "Certificate & merch", text: "Official Tictify certificate and branded merch for partners." },
  { icon: "briefcase", title: "Career opportunities", text: "Chances at internships and paid opportunities with Tictify." },
];

const CHIPS = [
  "Students",
  "Leaders",
  "Event Enthusiasts",
  "Influencers & Content Creators",
];

const NEXT = [
  "We review your application.",
  "We may reach out on WhatsApp for a quick chat.",
  "If accepted, you get an email with your account & invite code.",
  "You get trained — then start earning.",
];

const LEVELS = ["100L", "200L", "300L", "400L", "500L", "600L", "Postgrad"];

/* ── Application form ────────────────────────────────────── */
const EMPTY_FORM = {
  fullName: "",
  email: "",
  university: "",
  department: "",
  level: "",
  whatsapp: "",
  socials: "",
  motivation: "",
  organizersKnown: "",
  organizationsCount: "",
};

function NextSteps() {
  return (
    <ol className="cax-next">
      {NEXT.map((t, i) => (
        <li key={t}>
          <span className="tk-mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
          <p>{t}</p>
        </li>
      ))}
    </ol>
  );
}

function ApplicationForm() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email);
  const motivationOk = form.motivation.trim().length >= 20;
  const canSubmit =
    form.fullName.trim() &&
    emailValid &&
    form.university.trim() &&
    form.whatsapp.trim() &&
    motivationOk &&
    !sending;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    if (!canSubmit) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/ambassadors/apply`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: form.fullName.trim(),
            email: form.email.trim(),
            university: form.university.trim(),
            department: form.department.trim(),
            level: form.level,
            whatsapp: form.whatsapp.trim(),
            socials: form.socials.trim(),
            motivation: form.motivation.trim(),
            organizersKnown: Number(form.organizersKnown) || 0,
            organizationsCount: Number(form.organizationsCount) || 0,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 201) {
        setSuccessMsg(
          data.message ||
            "Application received! We'll review it and get back to you by email.",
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

  const emailBad = Boolean(form.email && !emailValid);

  if (successMsg) {
    return (
      <div className="tk-form-ticket cax-form is-done" id="apply">
        <div className="tk-form-ticket__head">
          <span className="tk-mono">Application received</span>
          <Icon name="checkCircle" size={20} />
        </div>
        <div className="tk-form-ticket__body" role="status">
          <h2>Application received!</h2>
          <p className="tk-form-ticket__sub">{successMsg}</p>
          <p className="tk-mono cax-next-title">What happens next</p>
          <NextSteps />
        </div>
      </div>
    );
  }

  return (
    <div className="tk-form-ticket cax-form" id="apply">
      <div className="tk-form-ticket__head">
        <span className="tk-mono">Campus partner application</span>
        <span className="tk-mono">~2 min</span>
      </div>
      <div className="tk-form-ticket__body">
        <h2>Apply to become a Campus Partner</h2>
        <p className="tk-form-ticket__sub">Takes about 2 minutes. We review every application.</p>

        <form className="tk-form cax-fields" onSubmit={handleSubmit}>
          <p className="cax-section tk-mono">About you</p>
          <div className="tk-field">
            <label className="tk-field__label" htmlFor="ca-fullName">Full name <span className="cax-req tk-mono">Required</span></label>
            <input id="ca-fullName" className="tk-input" type="text" placeholder="Gabriel Ogunfunminiyi" value={form.fullName} onChange={set("fullName")} autoComplete="name" required />
          </div>

          <div className="tk-field">
            <label className="tk-field__label" htmlFor="ca-email">Email <span className="cax-req tk-mono">Required</span></label>
            <input
              id="ca-email"
              className={`tk-input ${emailBad ? "is-bad" : ""}`}
              type="email"
              placeholder="gabriel@tictify.ng"
              value={form.email}
              onChange={set("email")}
              autoComplete="email"
              required
              aria-invalid={emailBad || undefined}
              aria-describedby={emailBad ? "ca-email-err" : undefined}
            />
            {emailBad && <p className="tk-hint is-err" id="ca-email-err"><Icon name="alert" size={14} /> Please enter a valid email address</p>}
          </div>

          <div className="tk-field">
            <label className="tk-field__label" htmlFor="ca-whatsapp">WhatsApp number <span className="cax-req tk-mono">Required</span></label>
            <input id="ca-whatsapp" className="tk-input" type="tel" placeholder="e.g. 0803 123 4567" value={form.whatsapp} onChange={set("whatsapp")} autoComplete="tel" required />
          </div>

          <p className="cax-section tk-mono">Your campus</p>
          <div className="tk-field">
            <label className="tk-field__label" htmlFor="ca-university">University <span className="cax-req tk-mono">Required</span></label>
            <input id="ca-university" className="tk-input" type="text" placeholder="e.g. University of Lagos" value={form.university} onChange={set("university")} required />
          </div>

          <div className="cax-row">
            <div className="tk-field">
              <label className="tk-field__label" htmlFor="ca-department">Department</label>
              <input id="ca-department" className="tk-input" type="text" placeholder="e.g. Computer Science" value={form.department} onChange={set("department")} />
            </div>
            <div className="tk-field">
              <label className="tk-field__label" htmlFor="ca-level">Level</label>
              <select id="ca-level" className="tk-input cax-select" value={form.level} onChange={set("level")}>
                <option value="">Select level</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="cax-row">
            <div className="tk-field">
              <label className="tk-field__label" htmlFor="ca-organizersKnown">Event organizers you know</label>
              <input id="ca-organizersKnown" className="tk-input" type="number" inputMode="numeric" min="0" placeholder="0" value={form.organizersKnown} onChange={set("organizersKnown")} />
            </div>
            <div className="tk-field">
              <label className="tk-field__label" htmlFor="ca-organizationsCount">Campus organizations you belong to</label>
              <input id="ca-organizationsCount" className="tk-input" type="number" inputMode="numeric" min="0" placeholder="0" value={form.organizationsCount} onChange={set("organizationsCount")} />
            </div>
          </div>

          <p className="cax-section tk-mono">Your pitch</p>
          <div className="tk-field">
            <label className="tk-field__label" htmlFor="ca-socials">Social media links</label>
            <textarea id="ca-socials" className="tk-input cax-textarea" rows={3} placeholder="Instagram, TikTok, X — one per line" value={form.socials} onChange={set("socials")} />
          </div>

          <div className="tk-field">
            <label className="tk-field__label" htmlFor="ca-motivation">
              <span>Why do you want to join? <span className="cax-req tk-mono">Required</span></span>
              <span className={`cax-counter tk-mono ${motivationOk ? "is-ok" : ""}`} aria-live="polite">
                {form.motivation.trim().length}/20 min
              </span>
            </label>
            <textarea id="ca-motivation" className="tk-input cax-textarea" rows={4} placeholder="Tell us why you'd make a great Campus Partner…" value={form.motivation} onChange={set("motivation")} required />
          </div>

          {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

          <button type="submit" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={!canSubmit}>
            {sending ? "Submitting…" : <>Apply now <Icon name="arrowRight" /></>}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function CampusAmbassadors() {
  return (
    <PubPage className="cax-page">
      <PubHead
        kicker="Tictify campus partners"
        title="Be the face of Tictify"
        accent="on your campus"
        lead="A network of student leaders across Nigeria helping organizers create, promote and sell out events — while earning commissions and building real-world experience."
      >
        <a href="#apply" className="tk-btn tk-btn--purple tk-btn--lg">
          Apply now <Icon name="arrowRight" />
        </a>
      </PubHead>

      <section className="cax-benefits" aria-labelledby="cax-benefits">
        <h2 className="pub-h2" id="cax-benefits">As a Campus Partner you will</h2>
        <ul className="cax-grid">
          {BENEFITS.map((b, i) => (
            <li key={b.title}>
              <span className="cax-tile-n tk-mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <span className="cax-tile-ic" aria-hidden="true"><Icon name={b.icon} size={22} /></span>
              <strong>{b.title}</strong>
              <p>{b.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="cax-who" aria-labelledby="cax-who">
        <h2 className="pub-h2" id="cax-who">Who can apply?</h2>
        <ul className="cax-chips">
          {CHIPS.map((c) => (
            <li key={c} className="tk-mono">{c}</li>
          ))}
        </ul>
      </section>

      <section className="cax-apply" aria-label="Application">
        <aside className="cax-aside">
          <p className="tk-mono cax-next-title">What happens next</p>
          <NextSteps />
          <p className="cax-aside-note"><Icon name="mail" size={15} /> Every application gets a reply by email.</p>
        </aside>
        <ApplicationForm />
      </section>
    </PubPage>
  );
}
