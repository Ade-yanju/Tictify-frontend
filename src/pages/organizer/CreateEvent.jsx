/* ═══════════════════════════════════════════════════════════
   CreateEvent.jsx — Create event
   Built on the organizer design system (components/OrganizerDS).
   Frame (≥1180: 8/4 · below: one column, preview after the form)
     head     back link · kicker · title
     form     numbered step panels 01–08
     preview  sticky ticket preview (banner · date stub · tiers)
     bar      sticky ink action bar: Save draft · Publish
   Form state, validation, banner upload and submit are unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import GuestRegistrationSettings, {
  EMPTY_GUEST_SETTINGS,
  guestSettingsPayload,
} from "../../components/GuestRegistrationSettings";
import { getToken } from "../../services/authService";
import "../../styles/organizer-create.css";

const CATEGORIES = [
  "Nightlife",
  "Comedy",
  "Concert",
  "Sports",
  "Workshop",
  "Festival",
  "Campus",
  "Other",
];

const SALES_CLOSE = [
  { id: "end", icon: "flag", name: "When the event ends", desc: "Sell right up to the last minute — lets you sell at the door. Recommended." },
  { id: "start", icon: "clock", name: "When the event starts", desc: "No sales once the party begins." },
  { id: "custom", icon: "calendar", name: "Custom date & time", desc: "Pick your own cut-off." },
];

function Step({ no, title, hint, id, children, aside }) {
  return (
    <section className="ds-panel ce-step" id={id} aria-labelledby={`${id}-title`}>
      <header className="ce-step-head">
        <span className="ce-step-no" aria-hidden="true">{String(no).padStart(2, "0")}</span>
        <div>
          <h2 className="ds-panel-title" id={`${id}-title`}>{title}</h2>
          {hint && <p className="ds-panel-meta">{hint}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Switch({ on, onToggle, children }) {
  return (
    <button type="button" className={`ce-switch ${on ? "is-on" : ""}`} role="switch" aria-checked={on} onClick={onToggle}>
      <span className="ce-switch-knob" aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}

function BannerImg({ src, fit, className = "" }) {
  if (!src) return null;
  return fit === "contain" ? (
    <>
      <img src={src} alt="" aria-hidden="true" className={`ce-bimg-back ${className}`} />
      <img src={src} alt="" className={`ce-bimg-front ${className}`} />
    </>
  ) : (
    <img src={src} alt="" className={`ce-bimg-cover ${className}`} />
  );
}

export default function CreateEvent() {
  const navigate = useNavigate();

  /* "Sat, 22 Aug 2026, 11:59 PM" */
  const formatWhen = (value) => {
    if (!value) return null;
    const d = new Date(value);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const [eventType, setEventType] = useState("PAID");
  const [form, setForm] = useState({
    title: "",
    description: "",
    location: "",
    category: "Other",
    city: "",
    startTime: "",
    endTime: "",
    capacity: "",
    ticketTypes: [{ name: "Regular", price: "", quantity: "" }],
  });

  const [banner, setBanner] = useState(null);
  const [preview, setPreview] = useState(null);
  const [bannerFit, setBannerFit] = useState("cover");
  /* When ticket sales stop: "end" (default — door sales), "start", or
     an explicit "custom" moment. Resolved against the live start/end. */
  const [salesCloseMode, setSalesCloseMode] = useState("end");
  const [salesCloseCustom, setSalesCloseCustom] = useState("");
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null);
  const [affiliatesEnabled, setAffiliatesEnabled] = useState(false);
  const [hideSoldCount, setHideSoldCount] = useState(false);
  const [affiliatePercent, setAffiliatePercent] = useState(15);
  const [installmentsEnabled, setInstallmentsEnabled] = useState(false);
  const [installmentMinimumPercent, setInstallmentMinimumPercent] = useState(30);
  const [installmentDueAt, setInstallmentDueAt] = useState("");
  const [guestSettings, setGuestSettings] = useState(EMPTY_GUEST_SETTINGS);
  const [templates, setTemplates] = useState([]);
  useEffect(() => { fetch(`${import.meta.env.VITE_API_URL}/api/events/templates`).then(r => r.json()).then(data => setTemplates(Array.isArray(data) ? data : [])).catch(() => {}); }, []);

  const affPercentClamped = Math.min(
    50,
    Math.max(1, Number(affiliatePercent) || 15),
  );

  /* The moment sales actually close, tracking the start/end fields as
     the organizer edits them. Same naive-local format the API already
     receives for date/endDate, so "when the event ends" lands EXACTLY
     on endDate server-side rather than drifting by a timezone offset. */
  const salesEndAt =
    salesCloseMode === "start"
      ? form.startTime
      : salesCloseMode === "custom"
        ? salesCloseCustom
        : form.endTime;

  const salesCloseError = (() => {
    if (salesCloseMode !== "custom" || !salesCloseCustom) return "";
    const when = new Date(salesCloseCustom);
    if (isNaN(when.getTime())) return "Enter a valid date and time";
    if (when <= new Date()) return "Ticket sales must close in the future";
    if (form.endTime && when > new Date(form.endTime)) {
      return "Ticket sales must close by the time the event ends";
    }
    return "";
  })();

  /* ================= HELPERS ================= */
  const updateField = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const updateTicket = (index, field, value) => {
    const copy = [...form.ticketTypes];
    copy[index][field] = value;
    setForm({ ...form, ticketTypes: copy });
  };

  const addTicket = () =>
    setForm({
      ...form,
      ticketTypes: [
        ...form.ticketTypes,
        { name: "", price: "", quantity: "", groupSize: "" },
      ],
    });

  /* One tap adds a group bundle: one QR code that admits several friends */
  const addGroupTicket = () =>
    setForm({
      ...form,
      ticketTypes: [
        ...form.ticketTypes,
        { name: "Group of Friends (x4)", price: "", quantity: "", groupSize: "4" },
      ],
    });

  const validate = () => {
    if (!banner) return "Event banner is required";
    if (
      !form.title ||
      !form.location ||
      !form.description.trim() ||
      !form.startTime ||
      !form.endTime ||
      !form.capacity
    ) {
      return "Title, description, location, dates, and capacity are required";
    }

    if (new Date(form.endTime) <= new Date(form.startTime)) {
      return "Event end time must be after start time";
    }

    if (salesCloseMode === "custom" && !salesCloseCustom) {
      return "Choose when ticket sales should close";
    }
    if (salesCloseError) return salesCloseError;

    if (installmentsEnabled && eventType === "PAID") {
      if (!installmentDueAt) return "Choose when installment payments must be completed";
      const deadline = new Date(installmentDueAt);
      if (isNaN(deadline.getTime())) return "Enter a valid installment deadline";
      if (deadline <= new Date()) return "Installment deadline must be in the future";
      if (form.startTime && deadline > new Date(form.startTime)) {
        return "Installment deadline must be before the event starts";
      }
    }

    for (const t of form.ticketTypes) {
      if (!t.name || !t.quantity) {
        return "Ticket name and quantity are required";
      }
      if (eventType === "PAID" && t.price === "") {
        return "Price is required for paid events";
      }
    }

    return null;
  };

  /* ================= SUBMIT ================= */
  const submit = async (status) => {
    const error = validate();
    if (error) return setModal({ type: "error", message: error });

    setLoading(true);

    try {
      const bannerUrl = await uploadBanner();

      const payload = {
        title: form.title,
        description: form.description,
        location: form.location,
        category: form.category,
        city: form.city,
        date: form.startTime,
        endDate: form.endTime,
        salesEndAt,
        banner: bannerUrl,
        bannerFit,
        status,
        capacity: Number(form.capacity),
        affiliatesEnabled,
        ...(affiliatesEnabled ? { affiliatePercent: affPercentClamped } : {}),
        hideSoldCount,
        installmentsEnabled: eventType === "PAID" && installmentsEnabled,
        installmentMinimumPercent: Math.min(90, Math.max(10, Number(installmentMinimumPercent) || 30)),
        ...(eventType === "PAID" && installmentsEnabled && installmentDueAt
          ? { installmentDueAt }
          : {}),
        ...guestSettingsPayload(guestSettings),
        ticketTypes: form.ticketTypes.map((t) => ({
          name: t.name,
          quantity: Number(t.quantity),
          price: eventType === "FREE" ? 0 : Number(t.price),
          groupSize: Math.max(1, Number(t.groupSize) || 1),
          ...(eventType === "PAID" &&
          t.earlyBirdPrice !== "" &&
          t.earlyBirdPrice != null &&
          t.earlyBirdUntil
            ? {
                earlyBirdPrice: Number(t.earlyBirdPrice),
                earlyBirdUntil: t.earlyBirdUntil,
              }
            : {}),
        })),
      };

      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to create event");

      setModal({
        type: "success",
        message:
          status === "LIVE"
            ? "Event published successfully"
            : "Event saved as draft",
      });
    } catch (err) {
      setModal({ type: "error", message: err.message });
    } finally {
      setLoading(false);
    }
  };

  /* ================= IMAGE UPLOAD ================= */
  const uploadBanner = async () => {
    const formData = new FormData();
    formData.append("image", banner);

    const res = await fetch(
      `${import.meta.env.VITE_API_URL}/api/uploads/banner`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      },
    );

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url)
      throw new Error(data.message || "Banner upload failed");
    return data.url;
  };

  const start = form.startTime ? new Date(form.startTime) : null;
  const startOk = start && !isNaN(start.getTime());

  return (
    <OrganizerChrome active="/organizer/create-event" legacyPrefix="builder">
      {loading && (
        <div className="ds-overlay ce-busy" role="status" aria-live="assertive">
          <span className="ce-busy-ring" aria-hidden="true" />
          <strong>Publishing your event…</strong>
          <span>Uploading the banner and saving your tickets.</span>
        </div>
      )}

      {modal && (
        <Modal
          {...modal}
          onClose={() => {
            setModal(null);
            if (modal.type === "success") {
              navigate("/organizer/events");
            }
          }}
        />
      )}

      <div className="ds-page ce-page">
        <header className="ds-head ce-head">
          <div className="ds-head-text">
            <button type="button" className="ce-back" onClick={() => navigate(-1)}>
              <span aria-hidden="true">←</span> Back
            </button>
            <span className="ds-kicker">New event</span>
            <h1 className="ds-title">Create event</h1>
            <p className="ds-sub">Set up the details, tickets and banner, then publish when you&apos;re ready. You can save a draft at any point.</p>
          </div>
        </header>

        <div className="ce-layout">
          <div className="ce-form">
            {/* 01 — TYPE */}
            <Step no={1} id="ce-type" title="Event type" hint="Free events skip pricing and payments.">
              <div className="ce-seg" role="group" aria-label="Event type">
                {[["PAID", "Paid event", "ticket"], ["FREE", "Free event", "badge"]].map(([type, label, icon]) => (
                  <button key={type} type="button" aria-pressed={eventType === type} className={eventType === type ? "is-active" : ""} onClick={() => setEventType(type)}>
                    <Icon name={icon} size={16} />
                    {label}
                  </button>
                ))}
              </div>
              {templates.length > 0 && (
                <label className="ds-field">
                  <span className="ds-field-label">Start from a template <span className="ce-opt">optional</span></span>
                  <select defaultValue="" onChange={e => { const t = templates.find(x => x.id === e.target.value); if (t) setForm(f => ({ ...f, category: t.category, ticketTypes: t.ticketTypes })); }}>
                    <option value="">Choose a template</option>
                    {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
              )}
            </Step>

            {/* 02 — BANNER */}
            <Step no={2} id="ce-banner" title="Banner" hint="16:9 works best — 1200 × 675 or larger.">
              <label className={`ce-drop ${preview ? "has-img" : ""}`}>
                {preview ? (
                  <>
                    <BannerImg src={preview} fit={bannerFit} />
                    <span className="ce-drop-change"><Icon name="image" size={15} />Change image</span>
                  </>
                ) : (
                  <span className="ce-drop-empty">
                    <span className="ce-drop-icon" aria-hidden="true"><Icon name="image" size={24} /></span>
                    <strong>Upload a banner</strong>
                    <small>PNG or JPG · tap to choose a file</small>
                  </span>
                )}
                <input
                  hidden
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
                      e.target.value = "";
                      return setModal({ type: "error", message: "The banner must be a JPG, PNG, WebP or GIF image." });
                    }
                    if (file.size > 5 * 1024 * 1024) {
                      e.target.value = "";
                      return setModal({ type: "error", message: "The banner must be 5MB or smaller." });
                    }
                    setBanner(file);
                    setPreview(URL.createObjectURL(file));
                  }}
                />
              </label>

              {preview && (
                <div className="ce-options is-two" role="group" aria-label="Banner display">
                  {[["cover", "Fill frame", "Cinematic crop — edges may be cut."], ["contain", "Show everything", "Whole flyer visible on a blurred backdrop."]].map(([fit, name, desc]) => (
                    <button key={fit} type="button" aria-pressed={bannerFit === fit} className={`ce-option ${bannerFit === fit ? "is-selected" : ""}`} onClick={() => setBannerFit(fit)}>
                      <span className="ce-option-thumb"><BannerImg src={preview} fit={fit} /></span>
                      <span className="ce-option-name">{name}</span>
                      <span className="ce-option-desc">{desc}</span>
                    </button>
                  ))}
                </div>
              )}
            </Step>

            {/* 03 — DETAILS */}
            <Step no={3} id="ce-details" title="Details" hint="What, where and when.">
              <div className="ce-grid">
                <label className="ds-field ce-span2">
                  <span className="ds-field-label">Event title</span>
                  <input id="cev-title" name="title" placeholder="e.g. Afrobeats Under The Stars" onChange={updateField} />
                </label>
                <label className="ds-field ce-span2">
                  <span className="ds-field-label">Venue</span>
                  <input id="cev-location" name="location" placeholder="Venue name and address" onChange={updateField} />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Category</span>
                  <select id="cev-category" name="category" value={form.category} onChange={updateField}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">City</span>
                  <input id="cev-city" name="city" placeholder="e.g. Lagos" onChange={updateField} />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Starts</span>
                  <input id="cev-start" type="datetime-local" name="startTime" onChange={updateField} />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Ends</span>
                  <input id="cev-end" type="datetime-local" name="endTime" onChange={updateField} />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Capacity</span>
                  <input id="cev-capacity" type="number" min="1" name="capacity" placeholder="Total guests" onChange={updateField} />
                </label>
                <label className="ds-field ce-span2">
                  <span className="ds-field-label">Description</span>
                  <textarea
                    id="cev-desc"
                    rows={5}
                    placeholder="Tell guests what to expect: line-up, dress code, what to bring…"
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                  />
                </label>
              </div>
            </Step>

            {/* 04 — SALES WINDOW */}
            <Step no={4} id="ce-sales" title="When do ticket sales close?" hint="After this moment nobody can buy a ticket — including at the gate.">
              <div className="ce-options is-three" role="radiogroup" aria-label="When do ticket sales close?">
                {SALES_CLOSE.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    role="radio"
                    aria-checked={salesCloseMode === o.id}
                    className={`ce-option ${salesCloseMode === o.id ? "is-selected" : ""}`}
                    onClick={() => setSalesCloseMode(o.id)}
                  >
                    <span className="ce-option-icon" aria-hidden="true"><Icon name={o.icon} size={16} /></span>
                    <span className="ce-option-name">{o.name}</span>
                    <span className="ce-option-desc">{o.desc}</span>
                  </button>
                ))}
              </div>

              {salesCloseMode === "custom" && (
                <label className="ds-field ce-narrow">
                  <span className="ds-field-label">Sales close at</span>
                  <input
                    id="cev-salesend"
                    type="datetime-local"
                    max={form.endTime || undefined}
                    value={salesCloseCustom}
                    aria-invalid={Boolean(salesCloseError)}
                    onChange={(e) => setSalesCloseCustom(e.target.value)}
                  />
                  {salesCloseError && <span className="ce-err">{salesCloseError}</span>}
                </label>
              )}

              {/* Live preview — resolves to the real moment as the
                  organizer edits the start/end times above */}
              {formatWhen(salesEndAt) && !salesCloseError ? (
                <p className="ce-callout is-set">
                  <Icon name="clock" size={16} />
                  <span>Guests can buy tickets until <strong>{formatWhen(salesEndAt)}</strong>.</span>
                </p>
              ) : (
                <p className="ce-callout">
                  <Icon name="info" size={16} />
                  <span>Set the start and end times in step 03 to see exactly when sales close.</span>
                </p>
              )}
            </Step>

            {/* 05 — TICKETS */}
            <Step no={5} id="ce-tickets" title="Tickets" hint={eventType === "PAID" ? "Add a tier for each price. Early-bird pricing is optional." : "Add a tier for each kind of free ticket."}>
              <ol className="ce-tiers">
                {form.ticketTypes.map((t, i) => (
                  <li key={i} className="ce-tier">
                    <span className="ce-tier-tag">Tier {String(i + 1).padStart(2, "0")}</span>
                    <div className={`ce-tier-grid ${eventType === "PAID" ? "is-paid" : ""}`}>
                      <label className="ds-field ce-tier-name">
                        <span className="ds-field-label">Name</span>
                        <input placeholder="e.g. Regular" value={t.name} onChange={(e) => updateTicket(i, "name", e.target.value)} />
                      </label>
                      {eventType === "PAID" && (
                        <label className="ds-field">
                          <span className="ds-field-label">Price ₦</span>
                          <input type="number" min="0" placeholder="0" value={t.price} onChange={(e) => updateTicket(i, "price", e.target.value)} />
                        </label>
                      )}
                      <label className="ds-field">
                        <span className="ds-field-label">Quantity</span>
                        <input type="number" min="1" placeholder="0" value={t.quantity} onChange={(e) => updateTicket(i, "quantity", e.target.value)} />
                      </label>
                      <label className="ds-field" title="How many guests one ticket admits — e.g. 4 for a Group of Friends bundle">
                        <span className="ds-field-label">Admits</span>
                        <input type="number" min="1" placeholder="1" value={t.groupSize ?? ""} onChange={(e) => updateTicket(i, "groupSize", e.target.value)} />
                      </label>
                    </div>
                    {eventType === "PAID" && (
                      <div className="ce-tier-eb">
                        <label className="ds-field">
                          <span className="ds-field-label">Early-bird price ₦ <span className="ce-opt">optional</span></span>
                          <input id={`cev-ebprice-${i}`} type="number" min="0" placeholder="0" value={t.earlyBirdPrice ?? ""} onChange={(e) => updateTicket(i, "earlyBirdPrice", e.target.value)} />
                        </label>
                        <label className="ds-field">
                          <span className="ds-field-label">Early-bird ends</span>
                          <input id={`cev-ebuntil-${i}`} type="datetime-local" value={t.earlyBirdUntil ?? ""} onChange={(e) => updateTicket(i, "earlyBirdUntil", e.target.value)} />
                        </label>
                      </div>
                    )}
                    {(Number(t.groupSize) > 1 || (eventType === "PAID" && t.earlyBirdPrice !== "" && t.earlyBirdPrice != null && t.earlyBirdUntil)) && (
                      <p className="ce-tier-notes">
                        {eventType === "PAID" && t.earlyBirdPrice !== "" && t.earlyBirdPrice != null && t.earlyBirdUntil && (
                          <span>
                            <Icon name="timer" size={14} />
                            Early-bird ₦{Number(t.earlyBirdPrice).toLocaleString()} until{" "}
                            {new Date(t.earlyBirdUntil).toLocaleString("en-NG", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                          </span>
                        )}
                        {Number(t.groupSize) > 1 && (
                          <span><Icon name="users" size={14} />One QR code admits {t.groupSize} guests at the gate</span>
                        )}
                      </p>
                    )}
                  </li>
                ))}
              </ol>

              <div className="ce-add-row">
                <button type="button" className="ce-add" onClick={addTicket}>
                  <Icon name="plusCircle" size={16} />
                  Add ticket tier
                </button>
                <button type="button" className="ce-add" onClick={addGroupTicket}>
                  <Icon name="users" size={16} />
                  Add group bundle
                </button>
              </div>
            </Step>

            {/* 06 — INSTALLMENTS */}
            {eventType === "PAID" && (
              <Step no={6} id="ce-installments" title="Installment payments" hint="Tickets are held on a reservation; the QR ticket is issued once the balance is paid.">
                <Switch on={installmentsEnabled} onToggle={() => setInstallmentsEnabled((value) => !value)}>
                  Allow guests to pay in installments
                </Switch>
                {installmentsEnabled && (
                  <div className="ce-grid">
                    <label className="ds-field">
                      <span className="ds-field-label">Minimum first payment %</span>
                      <input id="cev-installment-percent" type="number" min="10" max="90" value={installmentMinimumPercent} onChange={(e) => setInstallmentMinimumPercent(e.target.value)} />
                      <span className="ds-hint">Between 10% and 90%.</span>
                    </label>
                    <label className="ds-field">
                      <span className="ds-field-label">Complete payment by</span>
                      <input id="cev-installment-due" type="datetime-local" max={form.startTime || undefined} value={installmentDueAt} onChange={(e) => setInstallmentDueAt(e.target.value)} />
                      <span className="ds-hint">Must be before the event starts.</span>
                    </label>
                  </div>
                )}
              </Step>
            )}

            {/* 07 — GUESTS */}
            <Step no={eventType === "PAID" ? 7 : 6} id="ce-guests" title="Guest registration & check-in" hint="Extra questions, ticket email message and gate rules.">
              <div className="ce-rules">
                <GuestRegistrationSettings value={guestSettings} onChange={setGuestSettings} />
              </div>
              <Switch on={hideSoldCount} onToggle={() => setHideSoldCount((v) => !v)}>
                Hide how many tickets have sold on the event page
              </Switch>
              <p className="ds-hint">Guests won't see sold or remaining numbers. "Sold out" and "Almost gone" still show. You can change this later.</p>
            </Step>

            {/* 08 — AFFILIATES */}
            <Step no={eventType === "PAID" ? 8 : 7} id="ce-affiliates" title="Affiliates" hint="Let promoters sell for a commission paid from your revenue.">
              <Switch on={affiliatesEnabled} onToggle={() => setAffiliatesEnabled((v) => !v)}>
                Allow affiliates
              </Switch>
              {affiliatesEnabled && (
                <label className="ds-field ce-narrow">
                  <span className="ds-field-label">Affiliate commission %</span>
                  <input id="cev-aff-percent" type="number" min="1" max="50" placeholder="15" value={affiliatePercent} onChange={(e) => setAffiliatePercent(e.target.value)} />
                  <span className="ds-hint">Affiliates earn <strong>{affPercentClamped}%</strong> of each ticket they sell.</span>
                </label>
              )}
            </Step>
          </div>

          {/* LIVE PREVIEW (presentational only) */}
          <aside className="ce-preview" aria-label="Event preview">
            <span className="ds-label">Live preview</span>
            <article className="ce-pcard">
              <div className="ce-pbanner">
                {preview ? (
                  <BannerImg src={preview} fit={bannerFit} />
                ) : (
                  <span className="ce-pbanner-empty" aria-hidden="true"><Icon name="image" size={28} /></span>
                )}
                <span className={`ce-pchip ${eventType === "FREE" ? "is-free" : ""}`}>{eventType === "FREE" ? "Free" : "Paid"}</span>
              </div>
              <div className="ce-pbody">
                <div className="ce-ptitle-row">
                  <span className="ds-date" aria-hidden="true">
                    <b>{startOk ? start.toLocaleString("en-NG", { month: "short" }) : "TBA"}</b>
                    <span>{startOk ? start.getDate() : "—"}</span>
                  </span>
                  <div>
                    <h3 className="ce-ptitle">{form.title || "Untitled event"}</h3>
                    <p className="ce-pmeta">
                      {startOk
                        ? start.toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
                        : "Date & time TBA"}
                    </p>
                    <p className="ce-pmeta"><Icon name="pin" size={13} />{form.location || "Venue TBA"}{form.city ? `, ${form.city}` : ""}</p>
                  </div>
                </div>
                {form.description && <p className="ce-pdesc">{form.description}</p>}
                <ul className="ce-ptiers">
                  {form.ticketTypes.map((t, i) => (
                    <li key={i}>
                      <span>{t.name || `Ticket ${i + 1}`}{Number(t.groupSize) > 1 ? ` · admits ${t.groupSize}` : ""}</span>
                      <strong>
                        {eventType === "FREE"
                          ? "Free"
                          : t.price !== ""
                            ? `₦${Number(t.price).toLocaleString()}`
                            : "₦ —"}
                      </strong>
                    </li>
                  ))}
                </ul>
                {form.capacity && <p className="ce-pcap">Capacity · {Number(form.capacity).toLocaleString()} guests</p>}
              </div>
            </article>
          </aside>
        </div>

        {/* STICKY ACTION BAR */}
        <div className="ce-bar">
          <span className="ce-bar-note">Publishing makes the event page and tickets live immediately.</span>
          <div className="ce-bar-actions">
            <button type="button" className="ds-btn is-ghost-dark" onClick={() => submit("DRAFT")}>Save draft</button>
            <button type="button" className="ds-btn is-light" onClick={() => submit("LIVE")}>
              <Icon name="live" size={16} />
              Publish event
            </button>
          </div>
        </div>
      </div>
    </OrganizerChrome>
  );
}

/* ================= RESULT ================= */
function Modal({ type, message, onClose }) {
  const bad = type === "error";
  return (
    <div className="ds-overlay" role="alertdialog" aria-modal="true" aria-labelledby="ce-result-title">
      <div className={`ds-modal ce-result ${bad ? "is-bad" : "is-good"}`}>
        <span className="ce-result-icon" aria-hidden="true"><Icon name={bad ? "alertTriangle" : "checkCircle"} size={26} /></span>
        <h3 id="ce-result-title">{bad ? "Check your event" : "Done"}</h3>
        <p>{message}</p>
        <button type="button" className="ds-btn is-primary is-block" onClick={onClose} autoFocus>{bad ? "Fix it" : "Go to my events"}</button>
      </div>
    </div>
  );
}
