/* ═══════════════════════════════════════════════════════════
   MyEvents.jsx — My events
   Built on the organizer design system (components/OrganizerDS).
   Frame
     head      kicker · title · Create event
     toolbar   status filter (with counts) · search
     grid      event tickets (3 / 2 / 1 columns)
               banner + stamp · date stub · title/venue · sell-through
               meter · tiers · revenue · primary actions + Tools menu
   Fetch / publish / end / delete / duplicate / export logic and the
   edit, promoter and discount modals are unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { getToken } from "../../services/authService";
import { useNavigate } from "react-router-dom";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import OrganizerChrome from "../../components/OrganizerChrome";
import { Empty, PageHead, Skeleton, Stamp } from "../../components/OrganizerDS";
import ShareSheet from "../../components/ShareSheet";
import { buyOnWhatsAppUrl } from "../../utils/whatsapp";
import { naira, num } from "../../utils/organizerFormat";
import { downloadGuestListPdf } from "../../utils/guestListPdf";
import OrganizerCohostModal from "../../components/OrganizerCohostModal";
import GateStaffModal from "../../components/GateStaffModal";
import "../../styles/organizer-myevents.css";

const STATUS_TABS = [
  ["ALL", "All"],
  ["LIVE", "Live"],
  ["DRAFT", "Drafts"],
  ["ENDED", "Ended"],
];

function dateParts(value) {
  const d = value ? new Date(value) : null;
  if (!d || isNaN(d)) return null;
  return {
    month: d.toLocaleString("en-NG", { month: "short" }),
    day: d.getDate(),
    long: d.toLocaleString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }),
  };
}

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

/* datetime → value usable by <input type="datetime-local"> */
function toLocalInput(d) {
  if (!d) return "";
  const dt = new Date(d);
  if (isNaN(dt)) return "";
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

/* ── Tools menu: secondary per-event actions ──────────────── */
function ToolsMenu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div className="ev-tools" ref={ref}>
      <button type="button" className="ev-act is-icon" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span aria-hidden="true">•••</span>
        <span className="ds-sr">More actions</span>
      </button>
      {open && (
        <div className="ev-menu" role="menu">
          {items.filter(Boolean).map((it, i) =>
            it === "sep" ? (
              <hr key={`sep-${i}`} />
            ) : (
              <button
                key={it.label}
                type="button"
                role="menuitem"
                className={it.danger ? "is-danger" : ""}
                disabled={it.disabled}
                onClick={() => { setOpen(false); it.onClick(); }}
              >
                <Icon name={it.icon} size={15} />
                {it.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export default function MyEvents() {
  const navigate = useNavigate();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [shareEvent, setShareEvent] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [promoEvent, setPromoEvent] = useState(null);
  const [cohostEvent, setCohostEvent] = useState(null);
  const [gateStaffEvent, setGateStaffEvent] = useState(null);
  const [exportingId, setExportingId] = useState(null);
  const [pdfId, setPdfId] = useState(null);
  const [errorNotice, setErrorNotice] = useState(null);
  const [editEvent, setEditEvent] = useState(null);
  const [discountEvent, setDiscountEvent] = useState(null);
  const [successNotice, setSuccessNotice] = useState("");
  const [eventQuery, setEventQuery] = useState("");
  const [eventStatus, setEventStatus] = useState("ALL");
  const visibleEvents = events.filter((event) => {
    const query = eventQuery.trim().toLowerCase();
    return (eventStatus === "ALL" || event.status === eventStatus) && (!query || `${event.title || ""} ${event.location || ""} ${event.status || ""}`.toLowerCase().includes(query));
  });


  useEffect(() => {
    if (!successNotice) return;
    const t = setTimeout(() => setSuccessNotice(""), 3000);
    return () => clearTimeout(t);
  }, [successNotice]);

  /* ================= FETCH ================= */
  async function fetchEvents() {
    setLoading(true);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/events/organizer`,
        {
          headers: {
            Authorization: `Bearer ${getToken()}`,
          },
        },
      );
      const data = await res.json();
      setEvents(Array.isArray(data) ? data : []);
    } catch {
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }

  /* ================= ACTIONS ================= */
  async function updateStatus(id, action) {
    if (processingId) return;
    setProcessingId(id);

    try {
      await fetch(
        `${import.meta.env.VITE_API_URL}/api/events/${action}/${id}`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      await fetchEvents();
    } finally {
      setProcessingId(null);
    }
  }

  async function deleteEvent(id) {
    if (processingId) return;
    setProcessingId(id);

    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/events/${id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || "Delete failed");
      }

      await fetchEvents();
    } catch (err) {
      alert(err.message);
    } finally {
      setProcessingId(null);
      setConfirmDelete(null);
    }
  }

  async function duplicateEvent(event) {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/events/duplicate/${event._id}`, { method: "POST", headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error("Could not duplicate event");
      setSuccessNotice("Event duplicated as a draft"); await fetchEvents();
    } catch (err) { alert(err.message); }
  }

  /* ================= GUEST LIST CSV EXPORT ================= */
  async function exportGuestList(event) {
    if (exportingId) return;
    setExportingId(event._id);

    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/tickets/export/${event._id}`,
        {
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );

      if (!res.ok) {
        throw new Error(
          res.status === 403
            ? "You don't have permission to export this guest list."
            : "Could not export the guest list. Please try again.",
        );
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(event.title || "event")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")}-guest-list.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorNotice(err.message || "Export failed. Please try again.");
    } finally {
      setExportingId(null);
    }
  }


  /* The printable guest list (name, email, phone, ticket) as a PDF. */
  async function downloadGuestPdf(event) {
    if (pdfId) return;
    setPdfId(event._id);
    try {
      const data = await downloadGuestListPdf(`${import.meta.env.VITE_API_URL}/api/tickets/guests/${event._id}/document`, getToken());
      setSuccessNotice(`Guest list downloaded: ${num(data.summary?.tickets || 0)} tickets, ${num(data.summary?.admits || 0)} people.`);
    } catch (err) {
      setErrorNotice(err.message || "Could not download the guest list. Please try again.");
    } finally {
      setPdfId(null);
    }
  }

  useEffect(() => {
    fetchEvents();
  }, []);

  const counts = events.reduce((acc, e) => ({ ...acc, [e.status]: (acc[e.status] || 0) + 1 }), { ALL: events.length });
  const filtering = eventStatus !== "ALL" || eventQuery.trim();

  return (
    <OrganizerChrome active="/organizer/events" legacyPrefix="evlist">
      {confirmDelete && (
        <ConfirmModal
          onCancel={() => setConfirmDelete(null)}
          onConfirm={() => deleteEvent(confirmDelete)}
          busy={processingId === confirmDelete}
        />
      )}

      {cohostEvent && (
        <OrganizerCohostModal
          event={cohostEvent}
          onClose={() => setCohostEvent(null)}
        />
      )}

      {gateStaffEvent && (
        <GateStaffModal
          event={gateStaffEvent}
          onClose={() => setGateStaffEvent(null)}
        />
      )}

      {shareEvent && (
        <ShareSheet
          url={`${window.location.origin}/events/${shareEvent.slug || shareEvent._id}`}
          title={shareEvent.title}
          dateText={new Date(shareEvent.date).toDateString()}
          locationText={shareEvent.location}
          waBuyUrl={buyOnWhatsAppUrl(shareEvent)}
          onClose={() => setShareEvent(null)}
        />
      )}

      {errorNotice && (
        <ErrorModal
          message={errorNotice}
          onClose={() => setErrorNotice(null)}
        />
      )}

      {successNotice && (
        <div className="ev-toast" role="status">
          <Icon name="checkCircle" size={16} />
          {successNotice}
        </div>
      )}

      <div className="ds-page ev-page">
        {/* Modals that use the legacy mev-* markup live inside the page
            root so organizer-myevents.css can re-skin them. */}
        {editEvent && (
          <EditEventModal
            event={editEvent}
            onClose={() => setEditEvent(null)}
            onSaved={async (message) => {
              setEditEvent(null);
              setSuccessNotice(message || "Event updated successfully");
              await fetchEvents();
            }}
          />
        )}

        {promoEvent && (
          <PromoterModal
            event={promoEvent}
            onClose={() => setPromoEvent(null)}
          />
        )}

        {discountEvent && (
          <DiscountModal
            event={discountEvent}
            onClose={() => setDiscountEvent(null)}
          />
        )}

        <PageHead kicker="Events" title="My events" sub="Publish, share and run every event from one place.">
          <button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/create-event")}>
            <Icon name="plusCircle" size={16} />
            Create event
          </button>
        </PageHead>

        {!loading && events.length > 0 && (
          <div className="ev-toolbar">
            <div className="ev-tabs" role="tablist" aria-label="Filter by status">
              {STATUS_TABS.map(([value, label]) => (
                <button type="button" role="tab" aria-selected={eventStatus === value} key={value} className={eventStatus === value ? "is-active" : ""} onClick={() => setEventStatus(value)}>
                  {label}
                  <small>{num(counts[value] || 0)}</small>
                </button>
              ))}
            </div>
            <label className="ev-search">
              <Icon name="search" size={16} />
              <input value={eventQuery} onChange={(e) => setEventQuery(e.target.value)} placeholder="Search by title or venue" aria-label="Search events" />
            </label>
          </div>
        )}

        {loading && <Skeleton blocks={[52, [380, 380, 380], [380, 380, 380]]} />}

        {!loading && events.length === 0 && (
          <Empty
            icon="calendar"
            title="No events yet"
            action={
              <button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/create-event")}>
                <Icon name="plusCircle" size={16} />
                Create your first event
              </button>
            }
          >
            Create an event and start selling tickets in minutes.
          </Empty>
        )}

        {!loading && events.length > 0 && visibleEvents.length === 0 && (
          <Empty icon="search" title="Nothing matches">
            {filtering ? "No events match this filter. Try another status or clear the search." : ""}
          </Empty>
        )}

        {!loading && visibleEvents.length > 0 && (
          <Paged items={visibleEvents} perPage={12} label="events" light>{(rows) => (
            <section className="ev-grid" aria-label="Events">
              {rows.map((event) => {
                /* Server-computed availability mirrors the checkout guards
                   exactly, so these numbers are what will actually sell. */
                const avail = event.availability;
                const capacity = Number(avail?.capacity ?? event.capacity) || 0;
                const sold =
                  Number(avail?.totalSold ?? event.sold ?? event.ticketsSold ?? 0) || 0;
                const left =
                  avail?.remaining != null
                    ? avail.remaining
                    : Math.max(0, capacity - sold);
                const tiers = avail?.tiers || [];
                const ownerControls = event.organizerRole !== "CO_HOST";
                const pct =
                  capacity > 0
                    ? Math.min(100, Math.round((sold / capacity) * 100))
                    : 0;
                const d = dateParts(event.date);
                const busy = processingId === event._id;

                return (
                  <article key={event._id} className={`ev-card is-${String(event.status || "").toLowerCase()}`}>
                    <div className="ev-banner">
                      {event.banner ? (
                        <img src={event.banner} alt="" loading="lazy" />
                      ) : (
                        <span className="ev-banner-fallback" aria-hidden="true">
                          {(event.title || "?").charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="ev-stamps">
                        <Stamp status={event.status} />
                        {!ownerControls && <span className="ev-role">Co-host</span>}
                      </span>
                    </div>

                    <div className="ev-body">
                      <div className="ev-title-row">
                        <span className="ds-date" aria-hidden="true"><b>{d ? d.month : "TBA"}</b><span>{d ? d.day : "—"}</span></span>
                        <div className="ev-title-text">
                          <h3 className="ev-title">{event.title}</h3>
                          <p className="ev-meta">
                            {d && <span>{d.long}</span>}
                            {event.location && <span><Icon name="pin" size={13} />{event.location}</span>}
                          </p>
                        </div>
                      </div>

                      {capacity > 0 && (
                        <div className="ev-sell">
                          <div className="ev-sell-top">
                            <span><strong>{num(sold)}</strong> sold</span>
                            <span>{num(left)} left · {pct}%</span>
                          </div>
                          <div className="ds-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${pct}% of capacity sold`}>
                            <i style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      )}

                      {tiers.length > 0 && (
                        <ul className="ev-tiers">
                          {tiers.map((t) => (
                            <li className={t.soldOut ? "is-out" : ""} key={t.name}>
                              <span className="ev-tier-name" title={t.name}>{t.name}</span>
                              <span className="ev-tier-sold">{num(t.sold)}/{t.quantity ?? "—"}</span>
                              <span className="ev-tier-left">{t.soldOut ? "Sold out" : `${num(t.remaining)} left`}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {event.revenue != null && (
                        <p className="ev-revenue">
                          <span>Revenue</span>
                          <strong>{naira(event.revenue)}</strong>
                        </p>
                      )}
                    </div>

                    <div className="ev-actions">
                      {event.status === "DRAFT" && ownerControls && (
                        <button type="button" className="ev-act is-primary" disabled={busy} onClick={() => updateStatus(event._id, "publish")}>
                          <Icon name="live" size={15} />
                          {busy ? "Publishing…" : "Publish"}
                        </button>
                      )}
                      {event.status === "LIVE" && ownerControls && (
                        <button type="button" className="ev-act is-primary" onClick={() => navigate(`/organizer/scan?event=${event._id}`)}>
                          <Icon name="qr" size={15} />
                          Scan
                        </button>
                      )}
                      <button type="button" className="ev-act" onClick={() => setShareEvent(event)} aria-haspopup="dialog">
                        <Icon name="share" size={15} />
                        Share
                      </button>
                      {ownerControls && (
                        <button type="button" className="ev-act" onClick={() => setEditEvent(event)}>
                          <Icon name="book" size={15} />
                          Edit
                        </button>
                      )}
                      {ownerControls && (
                        <ToolsMenu
                          items={[
                            { label: "Guests & invites", icon: "users", onClick: () => navigate(`/organizer/guests?event=${event._id}`) },
                            { label: "Stats", icon: "trend", onClick: () => navigate(`/organizer/stats?eventId=${event._id}`) },
                            { label: pdfId === event._id ? "Preparing…" : "Guest list (PDF)", icon: "book", disabled: pdfId === event._id, onClick: () => downloadGuestPdf(event) },
                            { label: exportingId === event._id ? "Exporting…" : "Guest list (CSV)", icon: "share", disabled: exportingId === event._id, onClick: () => exportGuestList(event) },
                            "sep",
                            { label: "Promoter link", icon: "link", onClick: () => setPromoEvent(event) },
                            { label: "Co-hosts", icon: "user", onClick: () => setCohostEvent(event) },
                            { label: "Gate staff", icon: "shield", onClick: () => setGateStaffEvent(event) },
                            { label: "Discount codes", icon: "percent", onClick: () => setDiscountEvent(event) },
                            { label: "Duplicate", icon: "copy", onClick: () => duplicateEvent(event) },
                            (event.status === "LIVE" || event.status === "ENDED") && "sep",
                            event.status === "LIVE" && { label: busy ? "Ending…" : "End event", icon: "flag", danger: true, disabled: busy, onClick: () => updateStatus(event._id, "end") },
                            event.status === "ENDED" && { label: "Delete", icon: "x", danger: true, disabled: busy, onClick: () => setConfirmDelete(event._id) },
                          ]}
                        />
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          )}</Paged>
        )}
      </div>
    </OrganizerChrome>
  );
}

/* ================= MODALS ================= */

function ConfirmModal({ onCancel, onConfirm, busy }) {
  return (
    <div className="ds-overlay" role="alertdialog" aria-modal="true" aria-labelledby="ev-del-title" onClick={onCancel}>
      <div className="ds-modal ev-confirm" onClick={(e) => e.stopPropagation()}>
        <span className="ev-confirm-icon" aria-hidden="true"><Icon name="alertTriangle" size={24} /></span>
        <h3 id="ev-del-title">Delete event?</h3>
        <p>The event, its page and its ticket setup are removed for good. This can't be undone.</p>
        <div className="ev-confirm-actions">
          <button type="button" className="ds-btn is-secondary" onClick={onCancel}>Cancel</button>
          <button type="button" className="ds-btn ev-btn-danger" onClick={onConfirm} disabled={busy}>{busy ? "Deleting…" : "Delete"}</button>
        </div>
      </div>
    </div>
  );
}

function PromoterModal({ event, onClose }) {
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);


  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const valid = code.length >= 2 && code.length <= 30;
  const link = `${window.location.origin}/events/${event.slug || event._id}?ref=${
    code || "CODE"
  }`;

  function handleChange(e) {
    setCode(
      e.target.value
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "")
        .slice(0, 30),
    );
  }

  function copyLink() {
    if (!valid) return;
    navigator.clipboard.writeText(link);
    setCopied(true);
  }

  return (
    <div className="mev-overlay" onClick={onClose}>
      <div
        className="mev-modal mev-promo-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <h3>Promoter link</h3>
        <p className="mev-promo-explainer">
          Each promoter gets their own link — you&apos;ll see exactly how many
          tickets each one sells.
        </p>

        <label className="mev-promo-label" htmlFor="mev-promo-code">
          Promoter code
        </label>
        <input
          id="mev-promo-code"
          className="mev-promo-input"
          placeholder="e.g. TOBI"
          value={code}
          onChange={handleChange}
          autoFocus
        />

        <p className="mev-promo-preview" aria-live="polite">
          {link}
        </p>

        <div className="mev-modal-actions">
          <button className="mev-btn mev-btn-ghost" onClick={onClose}>
            Close
          </button>
          <button
            className="mev-btn mev-btn-ghost"
            disabled={!valid}
            onClick={() => setSharing(true)}
            aria-haspopup="dialog"
          >
            Share
          </button>
          <button
            className="mev-btn mev-btn-gold"
            disabled={!valid}
            onClick={copyLink}
          >
            {copied ? (
              <>
                Copied <Icon name="check" />
              </>
            ) : (
              "Copy link"
            )}
          </button>
        </div>

        {/* Shares from here carry ?ref=CODE so the promoter gets credited —
            including the WhatsApp deep link, which passes the same code
            through to the bot as "ref CODE". */}
        {sharing && valid && (
          <ShareSheet
            url={link}
            title={event.title}
            dateText={new Date(event.date).toDateString()}
            locationText={event.location}
            waBuyUrl={buyOnWhatsAppUrl(event, code)}
            onClose={() => setSharing(false)}
          />
        )}
      </div>
    </div>
  );
}

function EditEventModal({ event, onClose, onSaved }) {
  const [form, setForm] = useState({
    title: event.title || "",
    description: event.description || "",
    location: event.location || "",
    city: event.city || "",
    category: CATEGORIES.includes(event.category) ? event.category : "Other",
    startTime: toLocalInput(event.date),
    endTime: toLocalInput(event.endDate),
    capacity: event.capacity ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [bannerFit, setBannerFit] = useState(
    event.bannerFit === "contain" ? "contain" : "cover",
  );
  const [affiliatesEnabled, setAffiliatesEnabled] = useState(
    !!event.affiliatesEnabled,
  );
  const [affiliatePercent, setAffiliatePercent] = useState(
    event.affiliatePercent ?? 15,
  );
  const [installmentsEnabled, setInstallmentsEnabled] = useState(
    !!event.installmentsEnabled,
  );
  const [installmentMinimumPercent, setInstallmentMinimumPercent] = useState(
    event.installmentMinimumPercent ?? 30,
  );
  const [installmentDueAt, setInstallmentDueAt] = useState(
    event.installmentDueAt ? toLocalInput(event.installmentDueAt) : "",
  );
  const [hideSoldCount, setHideSoldCount] = useState(!!event.hideSoldCount);
  /* Ticket quantities, editable while the event is live. A tier can go up
     any time, and down to what is already sold or held. */
  const tiers = event.ticketTypes || [];
  const [tierQty, setTierQty] = useState(() =>
    Object.fromEntries(tiers.map((t) => [t.name, t.quantity ?? ""])),
  );
  const takenOf = (t) => (Number(t.sold) || 0) + (Number(t.reserved) || 0);
  const tierQtyTotal = tiers.reduce((s, t) => s + (Number(tierQty[t.name]) || 0), 0);
  const capacityNum = Number(form.capacity) || 0;
  const changedTiers = tiers
    .filter((t) => String(tierQty[t.name]) !== String(t.quantity ?? ""))
    .map((t) => ({ name: t.name, quantity: Number(tierQty[t.name]) }));
  const tierProblem = tiers
    .map((t) => {
      const raw = tierQty[t.name];
      if (String(raw) === String(t.quantity ?? "")) return "";
      const q = Number(raw);
      if (raw === "" || !Number.isInteger(q) || q < 1) return `Enter a whole number of tickets for ${t.name}.`;
      if (q < takenOf(t)) return `${t.name} can't go below ${takenOf(t)} — that many are already sold or held.`;
      return "";
    })
    .find(Boolean);

  const affPercentClamped = Math.min(
    50,
    Math.max(1, Number(affiliatePercent) || 15),
  );

  /* Which preset the saved salesEndAt corresponds to. Unset means the
     default — sales run until the event ends. */
  const [salesCloseMode, setSalesCloseMode] = useState(() => {
    if (!event.salesEndAt) return "end";
    const s = toLocalInput(event.salesEndAt);
    if (s === toLocalInput(event.endDate)) return "end";
    if (s === toLocalInput(event.date)) return "start";
    return "custom";
  });
  const [salesCloseCustom, setSalesCloseCustom] = useState(
    event.salesEndAt ? toLocalInput(event.salesEndAt) : "",
  );

  const salesEndAt =
    salesCloseMode === "start"
      ? form.startTime
      : salesCloseMode === "custom"
        ? salesCloseCustom
        : form.endTime;

  const salesCloseError = (() => {
    if (salesCloseMode !== "custom") return "";
    if (!salesCloseCustom) return "Choose when ticket sales should close";
    const when = new Date(salesCloseCustom);
    if (isNaN(when.getTime())) return "Enter a valid date and time";
    if (when <= new Date()) return "Ticket sales must close in the future";
    if (form.endTime && when > new Date(form.endTime)) {
      return "Ticket sales must close by the time the event ends";
    }
    return "";
  })();

  const installmentPercentClamped = Math.min(
    90,
    Math.max(10, Number(installmentMinimumPercent) || 30),
  );

  const installmentError = (() => {
    if (!installmentsEnabled) return "";
    if (!(event.ticketTypes || []).some((ticket) => Number(ticket.price) > 0)) {
      return "Installments are only available when the event has paid tickets";
    }
    if (!installmentDueAt) return "Choose when installment payments must be completed";
    const deadline = new Date(installmentDueAt);
    if (isNaN(deadline.getTime())) return "Enter a valid installment deadline";
    if (deadline <= new Date()) return "Installment deadline must be in the future";
    if (form.startTime && deadline > new Date(form.startTime)) {
      return "Installment deadline must be before the event starts";
    }
    return "";
  })();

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

  const update = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  async function save() {
    if (saving) return;
    if (salesCloseError || installmentError || tierProblem) {
      return setError(salesCloseError || installmentError || tierProblem);
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/events/${event._id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({
            title: form.title,
            description: form.description,
            location: form.location,
            city: form.city,
            category: form.category,
            bannerFit,
            ...(form.startTime ? { date: form.startTime } : {}),
            ...(form.endTime ? { endDate: form.endTime } : {}),
            ...(salesEndAt ? { salesEndAt } : {}),
            ...(form.capacity !== "" && form.capacity != null
              ? { capacity: Number(form.capacity) }
              : {}),
            affiliatesEnabled,
            ...(affiliatesEnabled
              ? { affiliatePercent: affPercentClamped }
              : {}),
            installmentsEnabled,
            installmentMinimumPercent: installmentPercentClamped,
            installmentDueAt: installmentsEnabled ? installmentDueAt : "",
            hideSoldCount,
            ...(changedTiers.length ? { ticketTypes: changedTiers } : {}),
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to update event");
      onSaved(data.message || "Event updated successfully");
    } catch (err) {
      setError(err.message || "Failed to update event");
      setSaving(false);
    }
  }

  return (
    <div className="mev-overlay" onClick={onClose}>
      <div
        className="mev-modal mev-edit-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <h3>Edit event</h3>

        <div className="mev-form-grid">
          <div className="mev-form-field mev-form-span2">
            <label className="mev-form-label" htmlFor="mev-edit-title">
              Title
            </label>
            <input
              id="mev-edit-title"
              className="mev-form-input"
              name="title"
              value={form.title}
              onChange={update}
            />
          </div>

          <div className="mev-form-field mev-form-span2">
            <label className="mev-form-label" htmlFor="mev-edit-desc">
              Description
            </label>
            <textarea
              id="mev-edit-desc"
              rows={3}
              className="mev-form-input mev-form-textarea"
              name="description"
              value={form.description}
              onChange={update}
            />
          </div>

          <div className="mev-form-field mev-form-span2">
            <label className="mev-form-label" htmlFor="mev-edit-location">
              Location
            </label>
            <input
              id="mev-edit-location"
              className="mev-form-input"
              name="location"
              value={form.location}
              onChange={update}
            />
          </div>

          <div className="mev-form-field">
            <label className="mev-form-label" htmlFor="mev-edit-city">
              City
            </label>
            <input
              id="mev-edit-city"
              className="mev-form-input"
              name="city"
              value={form.city}
              onChange={update}
            />
          </div>

          <div className="mev-form-field">
            <label className="mev-form-label" htmlFor="mev-edit-category">
              Category
            </label>
            <select
              id="mev-edit-category"
              className="mev-form-input mev-form-select"
              name="category"
              value={form.category}
              onChange={update}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="mev-form-field">
            <label className="mev-form-label" htmlFor="mev-edit-start">
              Starts
            </label>
            <input
              id="mev-edit-start"
              type="datetime-local"
              className="mev-form-input"
              name="startTime"
              value={form.startTime}
              onChange={update}
            />
          </div>

          <div className="mev-form-field">
            <label className="mev-form-label" htmlFor="mev-edit-end">
              Ends
            </label>
            <input
              id="mev-edit-end"
              type="datetime-local"
              className="mev-form-input"
              name="endTime"
              value={form.endTime}
              onChange={update}
            />
          </div>

          <div className="mev-form-field mev-form-span2">
            <span className="mev-form-label">Ticket sales close</span>
            <div
              className="mev-bfit-row mev-sw-row"
              role="radiogroup"
              aria-label="When ticket sales close"
            >
              {[
                {
                  id: "end",
                  icon: "flag",
                  name: "When the event ends",
                  desc: "sell right up to the last minute (lets you sell at the door)",
                },
                {
                  id: "start",
                  icon: "clock",
                  name: "When the event starts",
                  desc: "no sales once the party begins",
                },
                {
                  id: "custom",
                  icon: "calendar",
                  name: "Custom date & time",
                  desc: "pick your own cut-off",
                },
              ].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={salesCloseMode === o.id}
                  className={`mev-bfit-pill ${salesCloseMode === o.id ? "is-selected" : ""}`}
                  onClick={() => setSalesCloseMode(o.id)}
                >
                  {o.icon && <Icon name={o.icon} />} {o.name}
                  <span className="mev-bfit-desc">{o.desc}</span>
                </button>
              ))}
            </div>

            {salesCloseMode === "custom" && (
              <input
                type="datetime-local"
                className="mev-form-input mev-sw-input"
                aria-label="Sales close at"
                max={form.endTime || undefined}
                value={salesCloseCustom}
                onChange={(e) => setSalesCloseCustom(e.target.value)}
              />
            )}

            {salesCloseError ? (
              <p className="mev-sw-err">{salesCloseError}</p>
            ) : formatWhen(salesEndAt) ? (
              <p className="mev-sw-preview">
                Guests can buy tickets until{" "}
                <strong>{formatWhen(salesEndAt)}</strong>.
              </p>
            ) : null}
            <p className="mev-sw-help">
              After this time nobody can buy a ticket for this event —
              including at the gate. Setting a future time reopens sales.
            </p>
          </div>

          <div className="mev-form-field">
            <label className="mev-form-label" htmlFor="mev-edit-capacity">
              Capacity
            </label>
            <input
              id="mev-edit-capacity"
              type="number"
              min="1"
              className="mev-form-input"
              name="capacity"
              value={form.capacity}
              onChange={update}
            />
          </div>

          {tiers.length > 0 && (
            <div className="mev-form-field mev-form-span2 mev-tiers">
              <span className="mev-form-label">Ticket quantities</span>
              <p className="mev-sw-help">
                You can change these while the event is live. A ticket can go
                up any time, and down to what is already sold or held.
              </p>
              <ul className="mev-tier-list">
                {tiers.map((t) => (
                  <li key={t.name}>
                    <label htmlFor={`mev-tier-${t.name}`}>
                      <b>{t.name}</b>
                      <small>{num(t.sold || 0)} sold{Number(t.reserved) ? ` · ${num(t.reserved)} held` : ""}</small>
                    </label>
                    <input
                      id={`mev-tier-${t.name}`}
                      type="number"
                      min={Math.max(1, takenOf(t))}
                      step="1"
                      inputMode="numeric"
                      className="mev-form-input"
                      value={tierQty[t.name]}
                      onChange={(e) => setTierQty((q) => ({ ...q, [t.name]: e.target.value }))}
                      aria-label={`${t.name} quantity`}
                    />
                  </li>
                ))}
              </ul>
              {tierProblem && <p className="mev-tier-warn is-bad" role="alert">{tierProblem}</p>}
              {!tierProblem && capacityNum > 0 && tierQtyTotal > capacityNum && (
                <p className="mev-tier-warn" role="status">
                  Your tickets add up to {num(tierQtyTotal)}, but capacity is {num(capacityNum)}. Sales stop at capacity.{" "}
                  <button type="button" className="mev-link" onClick={() => setForm((f) => ({ ...f, capacity: tierQtyTotal }))}>
                    Raise capacity to {num(tierQtyTotal)}
                  </button>
                </p>
              )}
            </div>
          )}

          <div className="mev-form-field mev-form-span2">
            <button
              type="button"
              className={`mev-aff-toggle ${hideSoldCount ? "is-on" : ""}`}
              role="switch"
              aria-checked={hideSoldCount}
              onClick={() => setHideSoldCount((value) => !value)}
            >
              <span className="mev-aff-knob" aria-hidden="true" />
              <span>Hide how many tickets have sold on the event page</span>
            </button>
            <p className="mev-aff-hint">
              Guests won't see sold or remaining numbers. "Sold out" and "Almost gone" still show.
            </p>
          </div>

          <div className="mev-form-field mev-form-span2">
            <button
              type="button"
              className={`mev-aff-toggle ${installmentsEnabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={installmentsEnabled}
              onClick={() => setInstallmentsEnabled((value) => !value)}
            >
              <span className="mev-aff-knob" aria-hidden="true" />
              <span>Allow guests to pay in installments</span>
            </button>
            <p className="mev-aff-hint">
              Tickets remain reserved, but the QR ticket is issued only after
              the balance is complete.
            </p>
          </div>

          {installmentsEnabled && (
            <>
              <div className="mev-form-field">
                <label className="mev-form-label" htmlFor="mev-edit-installment-percent">
                  Minimum first payment (%)
                </label>
                <input
                  id="mev-edit-installment-percent"
                  type="number"
                  min="10"
                  max="90"
                  className="mev-form-input"
                  value={installmentMinimumPercent}
                  onChange={(e) => setInstallmentMinimumPercent(e.target.value)}
                />
              </div>
              <div className="mev-form-field">
                <label className="mev-form-label" htmlFor="mev-edit-installment-due">
                  Balance due by
                </label>
                <input
                  id="mev-edit-installment-due"
                  type="datetime-local"
                  className="mev-form-input"
                  value={installmentDueAt}
                  max={form.startTime || undefined}
                  onChange={(e) => setInstallmentDueAt(e.target.value)}
                />
              </div>
              <p className="mev-aff-hint mev-form-span2">
                Guests receive a secure payment link by email and can make one
                or more balance payments before this deadline.
              </p>
            </>
          )}

          <div className="mev-form-field mev-form-span2">
            <span className="mev-form-label">Banner display</span>
            <div
              className="mev-bfit-row"
              role="group"
              aria-label="Banner display"
            >
              <button
                type="button"
                className={`mev-bfit-pill ${bannerFit === "cover" ? "is-selected" : ""}`}
                aria-pressed={bannerFit === "cover"}
                onClick={() => setBannerFit("cover")}
              >
                Fill frame
                <span className="mev-bfit-desc">
                  cinematic crop — edges may be cut
                </span>
              </button>
              <button
                type="button"
                className={`mev-bfit-pill ${bannerFit === "contain" ? "is-selected" : ""}`}
                aria-pressed={bannerFit === "contain"}
                onClick={() => setBannerFit("contain")}
              >
                Show everything
                <span className="mev-bfit-desc">
                  whole flyer visible, blurred backdrop
                </span>
              </button>
            </div>
          </div>

          <div className="mev-form-field mev-form-span2">
            <button
              type="button"
              className={`mev-aff-toggle ${affiliatesEnabled ? "is-on" : ""}`}
              role="switch"
              aria-checked={affiliatesEnabled}
              onClick={() => setAffiliatesEnabled((v) => !v)}
            >
              <span className="mev-aff-knob" aria-hidden="true" />
              <span>Allow affiliates</span>
            </button>
          </div>

          {affiliatesEnabled && (
            <div className="mev-form-field mev-form-span2">
              <label className="mev-form-label" htmlFor="mev-edit-aff-percent">
                Affiliate commission %
              </label>
              <input
                id="mev-edit-aff-percent"
                type="number"
                min="1"
                max="50"
                placeholder="15"
                className="mev-form-input mev-aff-percent-input"
                value={affiliatePercent}
                onChange={(e) => setAffiliatePercent(e.target.value)}
              />
              <p className="mev-aff-hint">
                Affiliates earn {affPercentClamped}% of each ticket they sell —
                paid from your revenue.
              </p>
            </div>
          )}
        </div>

        {error && <p className="mev-form-err">{error}</p>}

        <div className="mev-modal-actions">
          <button
            className="mev-btn mev-btn-ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
          <button
            className="mev-btn mev-btn-gold"
            onClick={save}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}

function DiscountModal({ event, onClose }) {
  const [codes, setCodes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [newCode, setNewCode] = useState("");
  const [percentOff, setPercentOff] = useState("");
  const [maxUses, setMaxUses] = useState("");

  async function loadCodes() {
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/discounts/event/${event._id}`,
        { headers: { Authorization: `Bearer ${getToken()}` } },
      );
      const data = await res.json().catch(() => []);
      if (!res.ok)
        throw new Error(data.message || "Unable to load discount codes");
      setCodes(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load discount codes");
    } finally {
      setLoading(false);
    }
  }


  useEffect(() => {
    loadCodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createCode() {
    if (creating) return;
    setCreating(true);
    setError("");
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/discounts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({
          eventId: event._id,
          code: newCode.trim(),
          percentOff: Number(percentOff),
          maxUses: Number(maxUses),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to create code");
      setNewCode("");
      setPercentOff("");
      setMaxUses("");
      await loadCodes();
    } catch (err) {
      setError(err.message || "Failed to create code");
    } finally {
      setCreating(false);
    }
  }

  async function toggleCode(id) {
    if (togglingId) return;
    setTogglingId(id);
    setError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/discounts/${id}/toggle`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Failed to update code");
      setCodes((list) =>
        list.map((c) => (c._id === id ? { ...c, active: data.active } : c)),
      );
    } catch (err) {
      setError(err.message || "Failed to update code");
    } finally {
      setTogglingId(null);
    }
  }

  const canCreate =
    newCode.trim().length >= 2 &&
    Number(percentOff) > 0 &&
    Number(percentOff) <= 100 &&
    Number(maxUses) > 0;

  return (
    <div className="mev-overlay" onClick={onClose}>
      <div
        className="mev-modal mev-disc-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <h3>Discount codes</h3>
        <p className="mev-promo-explainer">{event.title}</p>

        {loading ? (
          <p className="mev-disc-loading">Loading codes…</p>
        ) : codes.length === 0 ? (
          <p className="mev-disc-empty">
            No discount codes yet — create one below.
          </p>
        ) : (
          <div className="mev-disc-list">
            {codes.map((c) => (
              <div className="mev-disc-row" key={c._id}>
                <div className="mev-disc-info">
                  <span className="mev-disc-code">{c.code}</span>
                  <span className="mev-disc-meta">
                    {c.percentOff}% off · {c.uses ?? 0}/{c.maxUses} used
                  </span>
                </div>
                <span
                  className={`mev-disc-pill ${c.active ? "is-on" : "is-off"}`}
                >
                  {c.active ? "Active" : "Inactive"}
                </span>
                <button
                  className="mev-abtn mev-abtn-tool mev-disc-toggle"
                  disabled={togglingId === c._id}
                  onClick={() => toggleCode(c._id)}
                >
                  {togglingId === c._id
                    ? "…"
                    : c.active
                      ? "Disable"
                      : "Enable"}
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mev-disc-create">
          <p className="mev-promo-label">New code</p>
          <div className="mev-disc-create-row">
            <input
              className="mev-form-input mev-disc-code-input"
              placeholder="CODE"
              value={newCode}
              onChange={(e) =>
                setNewCode(
                  e.target.value
                    .toUpperCase()
                    .replace(/[^A-Z0-9_-]/g, "")
                    .slice(0, 30),
                )
              }
            />
            <input
              className="mev-form-input mev-disc-num-input"
              type="number"
              min="1"
              max="100"
              placeholder="% off"
              value={percentOff}
              onChange={(e) => setPercentOff(e.target.value)}
            />
            <input
              className="mev-form-input mev-disc-num-input"
              type="number"
              min="1"
              placeholder="Max uses"
              value={maxUses}
              onChange={(e) => setMaxUses(e.target.value)}
            />
            <button
              className="mev-btn mev-btn-gold mev-disc-create-btn"
              disabled={!canCreate || creating}
              onClick={createCode}
            >
              {creating ? "Creating…" : "Create"}
            </button>
          </div>
        </div>

        {error && <p className="mev-form-err">{error}</p>}

        <div className="mev-modal-actions">
          <button className="mev-btn mev-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
function ErrorModal({ message, onClose }) {
  return (
    <div className="ds-overlay" role="alertdialog" aria-modal="true" aria-labelledby="ev-err-title" onClick={onClose}>
      <div className="ds-modal ev-confirm" onClick={(e) => e.stopPropagation()}>
        <span className="ev-confirm-icon" aria-hidden="true"><Icon name="alertTriangle" size={24} /></span>
        <h3 id="ev-err-title">Something went wrong</h3>
        <p>{message}</p>
        <button type="button" className="ds-btn is-primary is-block" onClick={onClose}>OK</button>
      </div>
    </div>
  );
}
