/* ═══════════════════════════════════════════════════════════
   AdminEvents.jsx — Events (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head       kicker · title
     stats      events · live · tickets · sell-through (filtered set)
     attention  unattributed sales queue (only when non-empty)
     toolbar    status tabs with counts · search · sort
     table      event · organizer · sales meter · status · actions
     pager
   Load / recount / cancel / relink logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminPage from "../../components/AdminPage";
import Icon from "../../components/Icon";
import Pagination from "../../components/Pagination";
import { Empty, Panel, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { naira, num, pct } from "../../utils/organizerFormat";
import { downloadGuestListPdf } from "../../utils/guestListPdf";
import "../../styles/admin-events.css";

/* Relative "time ago" for the unattributed-sales queue. */
function relativeTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString();
}

const STATUS_TABS = [
  ["ALL", "All"],
  ["LIVE", "Live"],
  ["DRAFT", "Draft"],
  ["ENDED", "Ended"],
  ["CANCELLED", "Cancelled"],
];

export default function AdminEvents() {
  const navigate = useNavigate();
  const [events, setEvents] = useState([]);
  const [filteredEvents, setFilteredEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState("newest");
  const [currentPage, setCurrentPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [notice, setNotice] = useState("");
  /* Recount is per-row and inline: it never replaces the page with an
     error screen, it just annotates the row it belongs to. */
  const [recountBusyId, setRecountBusyId] = useState(null);
  const [recountResult, setRecountResult] = useState({}); // _id → {ok, text}
  const [guestBusyId, setGuestBusyId] = useState(null);
  /* Unattributed sales — SUCCESS payments whose event id no longer resolves.
     This whole block is inline and self-healing: it never replaces the page
     with an error screen and never logs the admin out on failure. */
  const [unattributed, setUnattributed] = useState([]);
  const [relinkChoice, setRelinkChoice] = useState({}); // paymentId → eventId
  const [relinkBusyId, setRelinkBusyId] = useState(null);
  const [relinkResult, setRelinkResult] = useState({}); // paymentId → {ok, text}

  const itemsPerPage = 10;

  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    async function load() {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/events`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) throw new Error("Unauthorized or session expired");

        const data = await res.json();
        setEvents(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err.message || "Unable to load events");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [navigate, reloadKey]);

  /* Fetch the unattributed-sales queue once on mount. It is deliberately NOT
     tied to reloadKey: a relink already removes its own row locally and shows
     an inline note, so we don't want a refetch to wipe that feedback. */
  useEffect(() => {
    const token = getToken();
    if (!token) return;
    let alive = true;
    (async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/admin/unattributed-sales`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (!res.ok) return; // stay silent — this is a secondary panel
        const data = await res.json().catch(() => ({}));
        if (alive) setUnattributed(Array.isArray(data.sales) ? data.sales : []);
      } catch {
        /* network hiccup — leave the panel empty, never break the page */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* Re-link one paid ticket to the correct live event. On success we show an
     inline note, remove the row, and bump reloadKey so the events table's
     sold counts refresh. On failure we annotate the row only. */
  async function relink(sale) {
    if (relinkBusyId) return;
    const eventId =
      relinkChoice[sale.paymentId] ??
      sale.suggestedEvent?._id ??
      sale.candidates?.[0]?._id ??
      "";
    if (!eventId) return;
    setRelinkBusyId(sale.paymentId);
    setRelinkResult((r) => ({ ...r, [sale.paymentId]: null }));
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/unattributed-sales/${sale.paymentId}/relink`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({ eventId }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Unable to link this sale");

      const repaired = data.ticketsRepaired ?? 1;
      setRelinkResult((r) => ({
        ...r,
        [sale.paymentId]: {
          ok: true,
          text: `Linked to ${data.eventTitle || "event"} — ${repaired} ticket${
            repaired === 1 ? "" : "s"
          } repaired`,
        },
      }));
      setReloadKey((k) => k + 1); // refresh the events table's sold counts
      // Let the success note read for a moment, then drop the row.
      setTimeout(() => {
        setUnattributed((prev) =>
          prev.filter((s) => s.paymentId !== sale.paymentId),
        );
      }, 1600);
    } catch (err) {
      setRelinkResult((r) => ({
        ...r,
        [sale.paymentId]: { ok: false, text: err.message || "Unable to link this sale" },
      }));
    } finally {
      setRelinkBusyId(null);
    }
  }

  async function confirmCancel() {
    if (!cancelTarget || cancelBusy) return;
    setCancelBusy(true);
    setCancelError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/events/${cancelTarget._id}/cancel`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify(
            cancelReason.trim() ? { reason: cancelReason.trim() } : {},
          ),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Unable to cancel event");
      setCancelTarget(null);
      setCancelReason("");
      setNotice(data.message || "Event cancelled");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setCancelError(err.message || "Unable to cancel event");
    } finally {
      setCancelBusy(false);
    }
  }

  /* The event's guest list document (name, email, phone, ticket) as a PDF. */
  async function downloadGuests(event) {
    if (guestBusyId) return;
    setGuestBusyId(event._id);
    setRecountResult((r) => ({ ...r, [event._id]: null }));
    try {
      const data = await downloadGuestListPdf(`${import.meta.env.VITE_API_URL}/api/admin/events/${event._id}/guests/document`, getToken());
      setRecountResult((r) => ({ ...r, [event._id]: { ok: true, text: `Guest list downloaded: ${num(data.summary?.tickets || 0)} tickets, ${num(data.summary?.admits || 0)} people.` } }));
    } catch (err) {
      setRecountResult((r) => ({ ...r, [event._id]: { ok: false, text: err.message || "Could not download the guest list" } }));
    } finally {
      setGuestBusyId(null);
    }
  }

  /* Force an immediate Payment-derived recount of one event's tiers.
     On success the row's own numbers are replaced from the response —
     no full reload, so the admin keeps their place in the table. */
  async function recount(event) {
    if (recountBusyId) return;
    setRecountBusyId(event._id);
    setRecountResult((r) => ({ ...r, [event._id]: null }));
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/events/${event._id}/recount`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Recount failed");

      setEvents((prev) =>
        prev.map((e) =>
          e._id === event._id
            ? { ...e, availability: data.availability ?? e.availability }
            : e,
        ),
      );
      setRecountResult((r) => ({
        ...r,
        [event._id]: {
          ok: true,
          text: data.changed
            ? `Corrected ${data.drifts.length} tier${data.drifts.length === 1 ? "" : "s"}`
            : "Already accurate",
        },
      }));
    } catch (err) {
      setRecountResult((r) => ({
        ...r,
        [event._id]: { ok: false, text: err.message || "Recount failed" },
      }));
    } finally {
      setRecountBusyId(null);
    }
  }

  // Filter and sort logic
  useEffect(() => {
    let filtered = events.filter((e) => {
      const matchSearch =
        e.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.organizerName?.toLowerCase().includes(searchTerm.toLowerCase());

      const matchStatus = statusFilter === "ALL" || e.status === statusFilter;

      return matchSearch && matchStatus;
    });

    // Sort
    filtered.sort((a, b) => {
      if (sortBy === "newest") return new Date(b.date) - new Date(a.date);
      if (sortBy === "oldest") return new Date(a.date) - new Date(b.date);
      if (sortBy === "mostTickets") return (b.ticketsSold || 0) - (a.ticketsSold || 0);
      return 0;
    });

    setFilteredEvents(filtered);
    setCurrentPage(1);
  }, [events, searchTerm, statusFilter, sortBy]);

  const paginatedEvents = filteredEvents.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const counts = events.reduce((acc, e) => ({ ...acc, [e.status]: (acc[e.status] || 0) + 1 }), { ALL: events.length });
  const soldOf = (e) => e.availability?.totalSold ?? e.ticketsSold ?? 0;
  const capOf = (e) => e.availability?.capacity ?? e.capacity ?? 0;
  const totalSold = filteredEvents.reduce((sum, e) => sum + soldOf(e), 0);
  const totalCap = filteredEvents.reduce((sum, e) => sum + capOf(e), 0);

  return (
    <AdminPage
      active="/admin/events"
      className="aev-page"
      kicker="Operations"
      title="Events"
      sub="Every event on the platform — check sales, fix counts and stop problem events."
      loading={loading}
      error={error}
    >
      <section className="ds-stats aev-stats" aria-label="Summary">
        <Stat icon="calendar" label="Events" value={num(filteredEvents.length)} meta={statusFilter === "ALL" && !searchTerm ? "On the platform" : "Matching filters"} />
        <Stat icon="live" label="Live now" value={num(filteredEvents.filter((e) => e.status === "LIVE").length)} meta="Selling tickets" tone="good" />
        <Stat icon="ticket" label="Tickets sold" value={num(totalSold)} meta="Successful payments" />
        <Stat icon="percent" label="Sell-through" value={`${pct(totalSold, totalCap)}%`} meta={`of ${num(totalCap)} total capacity`} />
      </section>

      {/* Needs attention: unattributed sales (renders nothing when empty) */}
      {unattributed.length > 0 && (
        <section className="ds-panel aev-attention" aria-label="Unattributed sales needing attention">
          <div className="ds-panel-head">
            <div>
              <span className="ds-label"><Icon name="alertTriangle" size={13} /> Needs attention</span>
              <h2 className="ds-panel-title">
                {unattributed.length} {unattributed.length === 1 ? "sale isn't" : "sales aren't"} linked to an event
              </h2>
              <p className="ds-panel-meta">
                These paid tickets point to an event that no longer matches. Link each to the right event so it counts and the guest&apos;s QR works at the gate.
              </p>
            </div>
          </div>

          <ul className="aev-att-list">
            {unattributed.map((sale) => {
              const options = (() => {
                const list = [...(sale.candidates || [])];
                if (
                  sale.suggestedEvent &&
                  !list.some((c) => c._id === sale.suggestedEvent._id)
                ) {
                  list.unshift(sale.suggestedEvent);
                }
                return list;
              })();
              const hasOptions = options.length > 0;
              const selected =
                relinkChoice[sale.paymentId] ??
                sale.suggestedEvent?._id ??
                options[0]?._id ??
                "";
              const busy = relinkBusyId === sale.paymentId;
              const result = relinkResult[sale.paymentId];
              const selectId = `aev-target-${sale.paymentId}`;

              return (
                <li className="aev-att" key={sale.paymentId}>
                  <div className="aev-att-info">
                    <div className="aev-att-top">
                      <code>{sale.reference?.slice(0, 12) || "—"}</code>
                      <strong>{naira(sale.amount)}</strong>
                    </div>
                    <p className="aev-att-meta">
                      {sale.organizerName || "Unknown organizer"} · {sale.ticketType || "Ticket"} × {sale.quantity || 1} · {relativeTime(sale.createdAt)}
                    </p>
                    {sale.snapshotTitle && <p className="aev-att-was">Was: “{sale.snapshotTitle}”</p>}
                  </div>

                  <div className="aev-att-controls">
                    {hasOptions ? (
                      <>
                        <label className="ds-sr" htmlFor={selectId}>Target event for sale {sale.reference}</label>
                        <select
                          id={selectId}
                          value={selected}
                          disabled={busy}
                          onChange={(e) =>
                            setRelinkChoice((c) => ({
                              ...c,
                              [sale.paymentId]: e.target.value,
                            }))
                          }
                        >
                          {options.map((o) => (
                            <option key={o._id} value={o._id}>
                              {o.title} — {o.status}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <span className="aev-att-none">No matching event found for this organizer</span>
                    )}
                    <button
                      type="button"
                      className="ds-btn is-primary"
                      disabled={busy || !hasOptions || !selected}
                      aria-label={`Link sale ${sale.reference} to the selected event`}
                      onClick={() => relink(sale)}
                    >
                      <Icon name="link" size={15} />
                      {busy ? "Linking…" : "Link"}
                    </button>
                  </div>

                  {result && (
                    <p className={`aev-note ${result.ok ? "is-ok" : "is-err"}`} role="status">{result.text}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="adm-toolbar">
        <div className="adm-tabs" role="tablist" aria-label="Filter by status">
          {STATUS_TABS.map(([value, label]) => (
            <button type="button" role="tab" key={value} aria-selected={statusFilter === value} className={statusFilter === value ? "is-active" : ""} onClick={() => setStatusFilter(value)}>
              {label}
              <small>{num(counts[value] || 0)}</small>
            </button>
          ))}
        </div>
        <div className="adm-toolbar-right">
          <label className="adm-search">
            <Icon name="search" size={16} />
            <input type="text" placeholder="Search events or organizers" aria-label="Search events or organizers" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </label>
          <label className="adm-select">
            <span className="ds-sr">Sort</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="newest">Newest date first</option>
              <option value="oldest">Oldest date first</option>
              <option value="mostTickets">Most tickets</option>
            </select>
          </label>
        </div>
      </div>

      <Panel className="adm-table-panel">
        {paginatedEvents.length === 0 ? (
          <Empty icon="calendar" title="No events found">Try another status or clear the search.</Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table aev-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Organizer</th>
                  <th>Sales</th>
                  <th>Status</th>
                  <th className="is-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paginatedEvents.map((event) => {
                  /* availability mirrors the checkout guards, so
                     sold/remaining here is what the server honours.
                     Falls back to ticketsSold on older payloads. */
                  const av = event.availability;
                  const sold = av?.totalSold ?? event.ticketsSold ?? 0;
                  const cap = av?.capacity ?? event.capacity ?? null;
                  const left = av?.remaining ?? (cap != null ? Math.max(0, cap - sold) : null);
                  const note = recountResult[event._id];
                  return (
                    <tr key={event._id}>
                      <td data-label="Event" className="is-primary">
                        {event.title}
                        <span className="ds-cell-sub">
                          {event.date ? new Date(event.date).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "No date"} · <code className="aev-id">{event._id?.slice(-6)}</code>
                        </span>
                      </td>
                      <td data-label="Organizer">
                        <span className="aev-org">
                          <span>{event.organizerName || "—"}</span>
                          {event.organizerEmail && <span className="ds-cell-sub">{event.organizerEmail}</span>}
                        </span>
                      </td>
                      <td data-label="Sales">
                        <span className="aev-sales">
                          <span className="aev-sales-top">
                            <strong>{num(sold)}</strong>
                            <span>/ {cap != null ? num(cap) : "—"}</span>
                          </span>
                          <span className="ds-meter" aria-hidden="true"><i style={{ width: `${Math.min((sold / (cap || 1)) * 100, 100)}%` }} /></span>
                          {left != null && <span className={`aev-left ${left === 0 ? "is-out" : ""}`}>{left === 0 ? "Sold out" : `${num(left)} left`}</span>}
                        </span>
                      </td>
                      <td data-label="Status"><Stamp status={event.status} /></td>
                      <td data-label="Actions" className="is-end">
                        <div className="adm-row-actions">
                          <button type="button" className="adm-mini" disabled={guestBusyId === event._id} onClick={() => downloadGuests(event)} title="PDF with every guest's name, email, phone and ticket">
                            <Icon name="users" size={14} />
                            {guestBusyId === event._id ? "Preparing…" : "Guest list"}
                          </button>
                          <button type="button" className="adm-mini" disabled={recountBusyId === event._id} onClick={() => recount(event)}>
                            <Icon name="bars" size={14} />
                            {recountBusyId === event._id ? "Recounting…" : "Recount"}
                          </button>
                          {["LIVE", "DRAFT"].includes(event.status) && (
                            <button
                              type="button"
                              className="adm-mini is-danger"
                              onClick={() => {
                                setCancelReason("");
                                setCancelError("");
                                setCancelTarget(event);
                              }}
                            >
                              <Icon name="x" size={14} />
                              Cancel
                            </button>
                          )}
                        </div>
                        {note && <p className={`aev-note ${note.ok ? "is-ok" : "is-err"}`} role="status">{note.text}</p>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination light page={currentPage} perPage={itemsPerPage} total={filteredEvents.length} onPage={setCurrentPage} label="events" />
      </Panel>

      {/* Cancel confirm */}
      {cancelTarget && (
        <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="aev-cancel-title">
          <div className="ds-modal adm-dialog">
            <span className="adm-dialog-icon is-bad" aria-hidden="true"><Icon name="alertTriangle" size={24} /></span>
            <h3 id="aev-cancel-title">Cancel this event?</h3>
            <p className="adm-dialog-target">{cancelTarget.title}</p>
            <p>This blocks sales and gate entry, and holds the event&apos;s revenue from the organizer&apos;s wallet for refunds.</p>
            <label className="ds-field">
              <span className="ds-field-label">Reason <span className="adm-opt">optional</span></span>
              <textarea
                id="aev-cancel-reason"
                rows={3}
                placeholder="e.g. Suspected fraudulent activity"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </label>
            {cancelError && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{cancelError}</span></p>}
            <div className="adm-dialog-actions">
              <button type="button" className="ds-btn is-secondary" disabled={cancelBusy} onClick={() => setCancelTarget(null)}>Keep event</button>
              <button type="button" className="ds-btn adm-btn-danger" disabled={cancelBusy} onClick={confirmCancel}>{cancelBusy ? "Cancelling…" : "Cancel event"}</button>
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="aev-done-title">
          <div className="ds-modal adm-dialog">
            <span className="adm-dialog-icon is-good" aria-hidden="true"><Icon name="checkCircle" size={24} /></span>
            <h3 id="aev-done-title">Event cancelled</h3>
            <p>{notice}</p>
            <button type="button" className="ds-btn is-primary is-block" onClick={() => setNotice("")}>OK</button>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
