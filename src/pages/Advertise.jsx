/* ═══════════════════════════════════════════════════════════
   Advertise.jsx — book the top-of-page billboard.
   Who it's for (organizers / businesses) → plan → details →
   Paystack. Plans and benefits come from the server
   (/api/billboard/plans) so prices live in one place.
   Styles: styles/advertise.css (adv-)
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import Icon from "../components/Icon";
import BillboardPreview from "../components/BillboardPreview";
import { PubHead, PubPage, Skel } from "../components/PublicDS";
import { bookingTokenKey, naira } from "../utils/billboard";
import "../styles/advertise.css";

const API = import.meta.env.VITE_API_URL || "";

const STEPS = [
  ["card", "Pick a plan and send your details", "Your headline, link, image and, for events, the date and venue."],
  ["lock", "Pay securely with Paystack", "Card, bank transfer or USSD. You get a receipt and a private advert page."],
  ["shield", "We check it", "Usually within one working day. If we can't run it, we refund you."],
  ["trend", "It goes live and you watch the results", "Your days start when it goes live. Times shown and clicks update as they happen."],
];

const EMPTY = {
  name: "", email: "", phone: "", company: "",
  website: "", industry: "", rcNumber: "", address: "",
  eventName: "", eventDate: "", eventVenue: "",
  headline: "", message: "", ctaLabel: "", linkUrl: "",
  preferredStart: "", notes: "", agree: false,
};

const todayInput = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export default function Advertise() {
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState("");
  // /advertise?for=business opens on the businesses & brands plans
  const [audience, setAudience] = useState(() => (new URLSearchParams(window.location.search).get("for") === "business" ? "business" : "organizer"));
  const [planKey, setPlanKey] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/api/billboard/plans`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
      .then((body) => { if (!cancelled) setCatalog(body); })
      .catch(() => { if (!cancelled) setLoadError("We couldn't load the plans. Refresh the page to try again."); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => { if (imagePreview) URL.revokeObjectURL(imagePreview); }, [imagePreview]);

  const group = catalog?.audiences?.[audience];
  const plans = useMemo(() => group?.plans || [], [group]);
  const plan = plans.find((p) => p.key === planKey) || null;
  const ctaLabels = catalog?.ctaLabels || [];
  const industries = catalog?.industries || [];
  const cta = form.ctaLabel || (audience === "organizer" ? "Get tickets" : "Learn more");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const switchAudience = (next) => {
    setAudience(next);
    setPlanKey("");
    setForm((f) => ({ ...f, ctaLabel: "" }));
  };

  const choose = (key) => {
    setPlanKey(key);
    setError("");
    requestAnimationFrame(() => document.getElementById("adv-form")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const pickImage = (file) => {
    setError("");
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) { setError("The image must be a PNG, JPG, WebP or GIF."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("The image must be 5MB or smaller."); return; }
    setImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  async function submit(e) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    if (!plan) { setError("Choose a plan first."); document.getElementById("adv-plans")?.scrollIntoView({ behavior: "smooth" }); return; }
    if (audience === "business" && industries.length && !form.industry) { setError("Choose your industry."); document.getElementById("adv-industry")?.focus(); return; }
    if (!form.agree) { setError("Please accept the advertising terms."); return; }

    const data = new FormData();
    data.append("audience", audience);
    data.append("plan", plan.key);
    for (const [k, v] of Object.entries({ ...form, ctaLabel: cta })) {
      if (audience !== "organizer" && k.startsWith("event")) continue;
      data.append(k, typeof v === "boolean" ? String(v) : v);
    }
    if (image) data.append("image", image);

    setSubmitting(true);
    try {
      const res = await fetch(`${API}/api/billboard/bookings`, { method: "POST", body: data });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.paymentUrl) throw new Error(body.message || "We couldn't start your booking. Please try again.");
      try { localStorage.setItem(bookingTokenKey(body.reference), body.token); } catch { /* private mode */ }
      window.location.assign(body.paymentUrl);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <PubPage className="adv-page">
      <PubHead
        kicker="Advertise on Tictify"
        title="Put your event or brand"
        accent="in front of ticket buyers."
        lead="Your advert runs as a large billboard, with your image, across the top of every public Tictify page: the homepage, event listings, event pages and ticket pages, on phones and computers. The more you pay, the more airtime you get."
      />

      <div className="adv-hero-preview">
        <span className="tk-mono">How it looks</span>
        <BillboardPreview headline="THE WRAP ’26: tickets on sale" message="Eko Hotel, Lagos · 27 December" ctaLabel="Get tickets" brand="Wrap Events" />
      </div>

      <section id="adv-plans" className="adv-section" aria-labelledby="adv-plans-title">
        <div className="adv-section-head">
          <h2 id="adv-plans-title" className="tk-display">Choose a plan</h2>
          <div className="adv-switch" role="tablist" aria-label="Who is advertising">
            {[["organizer", "Event organizers"], ["business", "Businesses & brands"]].map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={audience === key} className={audience === key ? "is-on" : ""} onClick={() => switchAudience(key)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {loadError && <p className="tk-alert tk-alert--err" role="alert">{loadError}</p>}
        {!catalog && !loadError && (
          <div className="adv-plans" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="adv-plan"><Skel w="40%" h={18} /><Skel w="70%" h={44} /><Skel w="100%" h={120} /></div>)}
          </div>
        )}

        {plans.length > 0 && (
          <div className="adv-plans">
            {plans.map((p) => (
              <article key={p.key} className={`adv-plan ${p.leads ? "is-top" : ""} ${planKey === p.key ? "is-chosen" : ""}`}>
                {p.leads && <span className="adv-plan-flag tk-mono">Most airtime</span>}
                <h3 className="adv-plan-name">{p.name}</h3>
                <p className="adv-plan-price"><b className="tk-display">{naira(p.price)}</b><span>{p.days} days</span></p>
                <ul className="adv-plan-list">
                  {p.highlights.map((h) => <li key={h}><Icon name="check" size={16} />{h}</li>)}
                </ul>
                <button type="button" className={`tk-btn ${planKey === p.key ? "tk-btn--purple" : "tk-btn--ghost"} tk-btn--block`} onClick={() => choose(p.key)} aria-pressed={planKey === p.key}>
                  {planKey === p.key ? <>Chosen <Icon name="check" /></> : <>Choose {p.name}</>}
                </button>
              </article>
            ))}
          </div>
        )}

        {group?.shared?.length > 0 && (
          <div className="adv-shared">
            <h3>Every plan includes</h3>
            <ul>{group.shared.map((s) => <li key={s}><Icon name="checkCircle" size={18} />{s}</li>)}</ul>
          </div>
        )}
      </section>

      <section className="adv-section" aria-labelledby="adv-how-title">
        <h2 id="adv-how-title" className="tk-display">How it works</h2>
        <ol className="adv-steps">
          {STEPS.map(([icon, title, text], i) => (
            <li key={title}>
              <span className="adv-step-n tk-mono">{String(i + 1).padStart(2, "0")}</span>
              <Icon name={icon} size={22} />
              <b>{title}</b>
              <small>{text}</small>
            </li>
          ))}
        </ol>
      </section>

      <section id="adv-form" className="adv-section adv-book" aria-labelledby="adv-form-title">
        <div className="tk-form-ticket adv-form">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">{plan ? `${plan.name} · ${plan.days} days` : "Book your billboard"}</span>
            <span className="tk-mono">{plan ? naira(plan.price) : "Choose a plan"}</span>
          </div>
          <div className="tk-form-ticket__body">
            <h2 id="adv-form-title">Your advert</h2>
            <p className="tk-form-ticket__sub">
              {audience === "organizer" ? "Tell us about your event and how the billboard should read." : "Tell us about your business and how the billboard should read."}
            </p>

            <form className="tk-form" onSubmit={submit} noValidate>
              {!plan && plans.length > 0 && (
                <div className="adv-mini-plans" role="group" aria-label="Plan">
                  {plans.map((p) => (
                    <button key={p.key} type="button" onClick={() => setPlanKey(p.key)}>{p.name} · {naira(p.price)}</button>
                  ))}
                </div>
              )}

              <fieldset className="adv-fieldset">
                <legend>Contact</legend>
                <div className="adv-row">
                  <Field id="adv-name" label="Your name"><input id="adv-name" className="tk-input" value={form.name} onChange={set("name")} autoComplete="name" required maxLength={80} /></Field>
                  <Field id="adv-company" label={audience === "organizer" ? "Organizer or brand name" : "Business or brand name"}><input id="adv-company" className="tk-input" value={form.company} onChange={set("company")} required maxLength={80} /></Field>
                </div>
                <div className="adv-row">
                  <Field id="adv-email" label="Email"><input id="adv-email" className="tk-input" type="email" value={form.email} onChange={set("email")} autoComplete="email" required maxLength={120} /></Field>
                  <Field id="adv-phone" label="Phone or WhatsApp"><input id="adv-phone" className="tk-input" type="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" required maxLength={20} placeholder="0810 000 0000" /></Field>
                </div>
              </fieldset>

              <fieldset className="adv-fieldset">
                <legend>Company details</legend>
                <p className="adv-hint adv-legend-hint">These go on your payment receipt, for your accounts team.</p>
                <div className="adv-row">
                  <Field id="adv-industry" label="Industry" optional={audience === "organizer"}>
                    <select id="adv-industry" className="tk-input" value={form.industry} onChange={set("industry")} required={audience === "business"}>
                      <option value="">Choose…</option>
                      {industries.map((i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                  </Field>
                  <Field id="adv-website" label="Company website" optional><input id="adv-website" className="tk-input" value={form.website} onChange={set("website")} inputMode="url" maxLength={300} placeholder="mybrand.ng" /></Field>
                </div>
                <div className="adv-row">
                  <Field id="adv-rc" label="CAC number" optional hint="RC, BN or IT number, if registered"><input id="adv-rc" className="tk-input" value={form.rcNumber} onChange={set("rcNumber")} maxLength={20} placeholder="RC 1234567" /></Field>
                  <Field id="adv-address" label="Billing address" optional><input id="adv-address" className="tk-input" value={form.address} onChange={set("address")} autoComplete="street-address" maxLength={200} placeholder="12 Allen Avenue, Ikeja, Lagos" /></Field>
                </div>
              </fieldset>

              {audience === "organizer" && (
                <fieldset className="adv-fieldset">
                  <legend>Event</legend>
                  <Field id="adv-ev-name" label="Event name"><input id="adv-ev-name" className="tk-input" value={form.eventName} onChange={set("eventName")} required maxLength={120} /></Field>
                  <div className="adv-row">
                    <Field id="adv-ev-date" label="Event date" optional><input id="adv-ev-date" className="tk-input" type="date" value={form.eventDate} onChange={set("eventDate")} /></Field>
                    <Field id="adv-ev-venue" label="Venue" optional><input id="adv-ev-venue" className="tk-input" value={form.eventVenue} onChange={set("eventVenue")} maxLength={160} /></Field>
                  </div>
                </fieldset>
              )}

              <fieldset className="adv-fieldset">
                <legend>Billboard</legend>
                <Field id="adv-headline" label="Headline" count={`${form.headline.length}/60`}>
                  <input id="adv-headline" className="tk-input" value={form.headline} onChange={set("headline")} required maxLength={60} placeholder={audience === "organizer" ? "THE WRAP ’26: tickets on sale" : "20% off this weekend only"} />
                </Field>
                <Field id="adv-message" label="Short message" optional count={`${form.message.length}/110`}>
                  <input id="adv-message" className="tk-input" value={form.message} onChange={set("message")} maxLength={110} placeholder={audience === "organizer" ? "Eko Hotel, Lagos · 27 December" : "Free delivery across Lagos"} />
                </Field>
                <div className="adv-row">
                  <Field id="adv-link" label={audience === "organizer" ? "Event link" : "Link"} hint={audience === "organizer" ? "Your Tictify event page works best" : "Website, shop, Instagram or WhatsApp link"}>
                    <input id="adv-link" className="tk-input" value={form.linkUrl} onChange={set("linkUrl")} required inputMode="url" placeholder={audience === "organizer" ? "https://www.tictify.ng/events/…" : "https://…"} />
                  </Field>
                  <Field id="adv-cta" label="Button">
                    <select id="adv-cta" className="tk-input" value={cta} onChange={set("ctaLabel")}>
                      {ctaLabels.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </Field>
                </div>
                <div className="adv-row">
                  <Field id="adv-image" label="Image or logo" optional hint="Shown large and never cropped · landscape (16:9) or square works best · PNG, JPG or WebP · up to 5MB">
                    <label className="adv-file">
                      <Icon name="image" size={18} />
                      <span>{image ? image.name : "Choose an image"}</span>
                      <input id="adv-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => pickImage(e.target.files?.[0])} />
                    </label>
                  </Field>
                  <Field id="adv-start" label="Preferred start date" optional hint="Leave empty to start as soon as it's approved">
                    <input id="adv-start" className="tk-input" type="date" min={todayInput()} value={form.preferredStart} onChange={set("preferredStart")} />
                  </Field>
                </div>
                <div className="adv-preview-box">
                  <span className="tk-mono">Preview</span>
                  <BillboardPreview headline={form.headline} message={form.message} ctaLabel={cta} imageUrl={imagePreview} brand={form.company} />
                </div>
                <Field id="adv-notes" label="Anything else we should know" optional>
                  <textarea id="adv-notes" className="tk-input adv-textarea" value={form.notes} onChange={set("notes")} maxLength={600} rows={3} />
                </Field>
              </fieldset>

              <div className="adv-terms">
                <p>
                  We don&apos;t run adverts that are misleading, illegal, sexual, hateful, or that use another brand&apos;s name or logo without permission.
                  If we can&apos;t approve yours, we refund the full amount to the card or account you paid with.
                  Your {plan ? `${plan.days} ` : ""}days start when the advert goes live, and we may pause it if it breaks these rules.
                </p>
                <label className="adv-check">
                  <input type="checkbox" checked={form.agree} onChange={set("agree")} />
                  <span>I agree to these advertising terms and Tictify&apos;s <a href="/terms" target="_blank" rel="noreferrer">Terms of Service</a>.</span>
                </label>
              </div>

              {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

              <button type="submit" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={submitting || !catalog}>
                {submitting ? "Starting secure payment…" : plan ? <>Pay {naira(plan.price)} with Paystack <Icon name="arrowRight" /></> : "Choose a plan to continue"}
              </button>
              <p className="adv-note"><Icon name="lock" size={14} /> Paid securely through Paystack. Questions first? Email <a href="mailto:tictify@gmail.com">tictify@gmail.com</a>.</p>
            </form>
          </div>
        </div>
      </section>
    </PubPage>
  );
}

function Field({ id, label, optional, hint, count, children }) {
  return (
    <div className="tk-field">
      <label className="tk-field__label" htmlFor={id}>
        <span>{label}{optional && <small className="adv-opt"> optional</small>}</span>
        {count && <small className="adv-count">{count}</small>}
      </label>
      {children}
      {hint && <p className="adv-hint">{hint}</p>}
    </div>
  );
}
