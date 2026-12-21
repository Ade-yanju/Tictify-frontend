import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import Pagination from "../../components/Pagination";
import GuestRegistrationSettings, {
  guestSettingsFromEvent,
  guestSettingsPayload,
} from "../../components/GuestRegistrationSettings";
import { getToken } from "../../services/authService";

const API = import.meta.env.VITE_API_URL || "";

const KIND_LABEL = { PAID: "Paid", INVITE: "Invited", COMPLIMENTARY: "Complimentary", PARTNER: "Partner" };
const INVITE_KINDS = [
  ["INVITE", "Invited guest"],
  ["COMPLIMENTARY", "Complimentary"],
  ["PARTNER", "Partner"],
];

async function api(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${getToken()}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.message || "Request failed");
    error.body = body;
    throw error;
  }
  return body;
}

const fmt = (value) => (value ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—");

export default function OrganizerGuests() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState("");
  const tab = searchParams.get("tab") || "guests";
  const eventId = searchParams.get("event") || "";

  useEffect(() => {
    api("/api/events/organizer")
      .then((list) => {
        const owned = (Array.isArray(list) ? list : []).filter((e) => e.organizerRole !== "CO_HOST");
        setEvents(owned);
        if (!searchParams.get("event") && owned.length) {
          const upcoming = owned.find((e) => ["LIVE", "DRAFT"].includes(e.status)) || owned[0];
          setSearchParams((p) => { const n = new URLSearchParams(p); n.set("event", upcoming._id); return n; }, { replace: true });
        }
      })
      .catch((e) => setEventsError(e.message))
      .finally(() => setLoadingEvents(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const event = events.find((e) => e._id === eventId);
  const setParam = (key, value) =>
    setSearchParams((p) => { const n = new URLSearchParams(p); n.set(key, value); return n; });

  const onEventSaved = (updated) =>
    setEvents((list) => list.map((e) => (e._id === updated._id ? { ...e, ...updated } : e)));

  return (
    <OrganizerChrome
      active="/organizer/guests"
      title="Guests & invites"
      subtitle="Track paid and invited guests, send private invitations, and set registration and check-in rules."
    >
      <style>{CSS}</style>
      <div className="ogs">
        {loadingEvents ? (
          <div className="ogs-card ogs-center"><TictifyLoader compact label="Loading your events…" /></div>
        ) : eventsError ? (
          <div className="ogs-alert is-error" role="alert">{eventsError}</div>
        ) : events.length === 0 ? (
          <div className="ogs-card ogs-center"><p>Create an event first, then manage its guests here.</p></div>
        ) : (
          <>
            <div className="ogs-top">
              <label className="ogs-field ogs-event-pick">
                <span>Event</span>
                <select value={eventId} onChange={(e) => setParam("event", e.target.value)}>
                  {events.map((e) => (
                    <option key={e._id} value={e._id}>{e.title} — {e.status.toLowerCase()}</option>
                  ))}
                </select>
              </label>
              <div className="ogs-tabs" role="tablist">
                {[["guests", "Guest list"], ["invites", "Private invitations"], ["settings", "Registration & tickets"]].map(([key, label]) => (
                  <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setParam("tab", key)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {event && tab === "guests" && <GuestList event={event} />}
            {event && tab === "invites" && <Invitations event={event} />}
            {event && tab === "settings" && <Settings event={event} onSaved={onEventSaved} />}
          </>
        )}
      </div>
    </OrganizerChrome>
  );
}

/* ───────────────────────── GUEST LIST ───────────────────────── */
function GuestList({ event }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [answer, setAnswer] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setSearch(query); setPage(1); }, 350); return () => clearTimeout(t); }, [query]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    if (kind) p.set("kind", kind);
    if (status) p.set("status", status);
    if (answer) p.set("answer", answer);
    if (search) p.set("q", search);
    return p;
  }, [page, perPage, kind, status, answer, search]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await api(`/api/tickets/guests/${event._id}?${params}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [event._id, params]);

  useEffect(() => { load(); }, [load]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      const p = new URLSearchParams(params);
      p.delete("page");
      p.delete("perPage");
      const res = await fetch(`${API}/api/tickets/export/${event._id}?${p}`, { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) throw new Error("Export failed");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `guest-list-${event.slug || event._id}${kind ? `-${kind.toLowerCase()}` : ""}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting(false);
    }
  };

  const byKind = data?.summary?.byKind || {};
  const paid = byKind.PAID || {};
  const invited = ["INVITE", "COMPLIMENTARY", "PARTNER"].reduce(
    (acc, k) => ({
      tickets: acc.tickets + (byKind[k]?.tickets || 0),
      admitted: acc.admitted + (byKind[k]?.admitted || 0),
      inside: acc.inside + (byKind[k]?.inside || 0),
      reentries: acc.reentries + (byKind[k]?.reentries || 0),
    }),
    { tickets: 0, admitted: 0, inside: 0, reentries: 0 },
  );
  const breakdowns = data?.summary?.breakdowns || [];
  const questions = data?.event?.questions || [];
  const reset = (fn) => (e) => { fn(e.target.value); setPage(1); };

  return (
    <div className="ogs-stack">
      <section className="ogs-kpis">
        <Kpi label="Paid guests" value={paid.guests || 0} detail={`${paid.admitted || 0} checked in`} />
        <Kpi label="Invited guests" value={invited.tickets} detail={`${invited.admitted} checked in`} tone="violet" />
        <Kpi label="Inside right now" value={(paid.inside || 0) + invited.inside} detail={data?.event?.allowReentry ? "Re-entry on" : "Re-entry off"} tone="green" />
        <Kpi label="Re-entries" value={(paid.reentries || 0) + invited.reentries} detail="Guests who left and came back" />
      </section>

      {breakdowns.length > 0 && (
        <section className="ogs-breakdowns">
          {breakdowns.map((b) => {
            const total = b.counts.reduce((s, c) => s + c.count, 0) || 1;
            return (
              <article key={b.key} className="ogs-card">
                <h3>{b.label}</h3>
                {b.counts.map((c) => (
                  <button key={c.option} type="button" className={`ogs-bar ${answer === `${b.key}:${c.option}` ? "is-active" : ""}`} onClick={() => { setAnswer(answer === `${b.key}:${c.option}` ? "" : `${b.key}:${c.option}`); setPage(1); }}>
                    <span className="ogs-bar-label">{c.option}</span>
                    <span className="ogs-bar-track"><span style={{ width: `${(c.count / total) * 100}%` }} /></span>
                    <strong>{c.count}</strong>
                  </button>
                ))}
              </article>
            );
          })}
        </section>
      )}

      <section className="ogs-card">
        <div className="ogs-filters">
          <label className="ogs-field ogs-grow"><span>Search</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email, phone or reference" /></label>
          <label className="ogs-field"><span>Guest type</span>
            <select value={kind} onChange={reset(setKind)}>
              <option value="">All guests</option>
              <option value="PAID">Paid</option>
              <option value="INVITED">All invited</option>
              <option value="INVITE">Invited guests</option>
              <option value="COMPLIMENTARY">Complimentary</option>
              <option value="PARTNER">Partners</option>
            </select>
          </label>
          <label className="ogs-field"><span>Check-in</span>
            <select value={status} onChange={reset(setStatus)}>
              <option value="">Any</option>
              <option value="admitted">Checked in</option>
              <option value="not_admitted">Not yet arrived</option>
              <option value="inside">Inside now</option>
              <option value="revoked">Revoked</option>
            </select>
          </label>
          {breakdowns.length > 0 && (
            <label className="ogs-field"><span>Answer</span>
              <select value={answer} onChange={reset(setAnswer)}>
                <option value="">Any answer</option>
                {breakdowns.map((b) => (
                  <optgroup key={b.key} label={b.label}>
                    {b.counts.map((c) => <option key={c.option} value={`${b.key}:${c.option}`}>{c.option}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
          )}
          <button className="ogs-btn" onClick={exportCsv} disabled={exporting}>{exporting ? "Exporting…" : "Export CSV"}</button>
        </div>

        {error && <div className="ogs-alert is-error" role="alert">{error}</div>}

        {loading && !data ? (
          <div className="ogs-center"><TictifyLoader compact label="Loading guests…" /></div>
        ) : !data?.guests?.length ? (
          <p className="ogs-empty">No guests match these filters yet.</p>
        ) : (
          <div className="ogs-table-wrap">
            <table className="ogs-table">
              <thead>
                <tr><th>Guest</th><th>Type</th><th>Contact</th>{questions.map((q) => <th key={q.key}>{q.label}</th>)}<th>Check-in</th></tr>
              </thead>
              <tbody>
                {data.guests.map((g) => (
                  <tr key={g._id} className={g.voided ? "is-void" : ""}>
                    <td data-label="Guest">
                      <strong>{g.guestName || "—"}</strong>
                      <small>{g.ticketType} · {g.paymentRef}</small>
                    </td>
                    <td data-label="Type"><span className={`ogs-kind is-${g.guestKind.toLowerCase()}`}>{KIND_LABEL[g.guestKind]}</span></td>
                    <td data-label="Contact"><span>{g.buyerEmail}</span><small>{g.guestPhone || "—"}</small></td>
                    {questions.map((q) => (
                      <td key={q.key} data-label={q.label}>{(g.registrationAnswers || []).find((a) => a.key === q.key)?.value || "—"}</td>
                    ))}
                    <td data-label="Check-in">
                      {g.voided ? <span className="ogs-status is-void">Revoked</span>
                        : g.admittedCount > 0 ? <span className="ogs-status is-in">{g.insideCount > 0 ? "Inside" : "Checked in · stepped out"}</span>
                          : <span className="ogs-status">Not arrived</span>}
                      <small>{g.admittedCount || 0}/{g.groupSize || 1} admitted{g.reentryCount ? ` · ${g.reentryCount} re-entr${g.reentryCount === 1 ? "y" : "ies"}` : ""}</small>
                      {g.scannedAt && <small>First scan {fmt(g.scannedAt)}</small>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination light page={page} perPage={perPage} total={data?.meta?.total || 0} onPage={setPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} perPageOptions={[25, 50, 100]} label="guests" disabled={loading} />
      </section>
    </div>
  );
}

/* ───────────────────────── INVITATIONS ───────────────────────── */
function parseGuestLines(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/[,\t;]/).map((p) => p.trim());
      const email = parts.find((p) => /@/.test(p)) || "";
      const phone = parts.find((p) => /^\+?[\d\s()-]{7,}$/.test(p)) || "";
      const name = parts.find((p) => p && p !== email && p !== phone) || "";
      return { name, email, phone };
    });
}

function Invitations({ event }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [filterKind, setFilterKind] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");

  const [mode, setMode] = useState("single");
  const [kind, setKind] = useState("INVITE");
  const [single, setSingle] = useState({ name: "", email: "", phone: "", note: "" });
  const [bulk, setBulk] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => { const t = setTimeout(() => { setSearch(query); setPage(1); }, 350); return () => clearTimeout(t); }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const p = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    if (filterKind) p.set("kind", filterKind);
    if (filterStatus) p.set("status", filterStatus);
    if (search) p.set("q", search);
    try {
      setData(await api(`/api/invitations/event/${event._id}?${p}`));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [event._id, page, perPage, filterKind, filterStatus, search]);

  useEffect(() => { load(); }, [load]);

  const bulkGuests = useMemo(() => parseGuestLines(bulk), [bulk]);

  const create = async (e) => {
    e.preventDefault();
    const guests = mode === "single" ? [single] : bulkGuests;
    if (!guests.length || (mode === "single" && !single.name.trim() && !single.email.trim())) {
      setError("Add at least a name or an email");
      return;
    }
    setCreating(true);
    setError("");
    setNotice("");
    try {
      const body = await api(`/api/invitations/event/${event._id}`, {
        method: "POST",
        body: JSON.stringify({ kind, guests, sendEmail }),
      });
      const extra = body.problems?.length ? ` Skipped: ${body.problems.join("; ")}` : "";
      setNotice(`${body.message}.${extra}`);
      setSingle({ name: "", email: "", phone: "", note: "" });
      setBulk("");
      setPage(1);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const act = async (invite, action) => {
    if (action === "revoke" && !window.confirm(`Revoke ${invite.name || invite.email}'s invitation?${invite.status === "REGISTERED" ? " Their ticket will stop working at the gate." : ""}`)) return;
    setBusyId(invite.id);
    setError("");
    try {
      const body = await api(`/api/invitations/${invite.id}/${action}`, { method: "POST" });
      setNotice(body.message);
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  };

  const copy = async (invite) => {
    try {
      await navigator.clipboard.writeText(invite.link);
      setCopied(invite.id);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      window.prompt("Copy this private link:", invite.link);
    }
  };

  const summary = data?.summary || {};

  return (
    <div className="ogs-stack">
      <section className="ogs-kpis">
        {INVITE_KINDS.map(([k, label]) => {
          const s = summary[k] || {};
          return (
            <Kpi
              key={k}
              label={label}
              value={`${s.registered || 0} / ${s.total || 0}`}
              detail={`registered of invited${s.limit ? ` · allocation ${s.limit}` : ""}`}
              tone={k === "PARTNER" ? "green" : "violet"}
            />
          );
        })}
      </section>

      <form className="ogs-card ogs-invite-form" onSubmit={create}>
        <div className="ogs-card-head">
          <div>
            <h3>Send private invitations</h3>
            <p>Each guest gets their own single-use registration link and, after registering, their own QR ticket. These never appear on the public ticket page or count against public tickets.</p>
          </div>
          <div className="ogs-seg" role="tablist">
            <button type="button" className={mode === "single" ? "is-active" : ""} onClick={() => setMode("single")}>One guest</button>
            <button type="button" className={mode === "bulk" ? "is-active" : ""} onClick={() => setMode("bulk")}>Paste a list</button>
          </div>
        </div>

        <div className="ogs-filters">
          <label className="ogs-field"><span>Allocation</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {INVITE_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
        </div>

        {mode === "single" ? (
          <div className="ogs-filters">
            <label className="ogs-field ogs-grow"><span>Guest name</span><input value={single.name} onChange={(e) => setSingle({ ...single, name: e.target.value })} placeholder="Full name" /></label>
            <label className="ogs-field ogs-grow"><span>Email (locks the link to this email)</span><input type="email" value={single.email} onChange={(e) => setSingle({ ...single, email: e.target.value })} placeholder="guest@example.com" /></label>
            <label className="ogs-field"><span>Phone</span><input type="tel" value={single.phone} onChange={(e) => setSingle({ ...single, phone: e.target.value })} /></label>
            <label className="ogs-field ogs-grow"><span>Internal note</span><input value={single.note} maxLength={300} onChange={(e) => setSingle({ ...single, note: e.target.value })} placeholder="e.g. Sponsor — Acme Ltd" /></label>
          </div>
        ) : (
          <label className="ogs-field">
            <span>One guest per line: Name, email, phone (email and phone optional)</span>
            <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"Ada Obi, ada@example.com, +2348030000000\nTunde Bello, tunde@example.com"} />
            <small>{bulkGuests.length} guest{bulkGuests.length === 1 ? "" : "s"} detected (up to 500 at a time)</small>
          </label>
        )}

        <label className="ogs-check">
          <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
          Email each guest their private link now (guests without an email: copy the link from the list below)
        </label>
        <button type="submit" className="ogs-btn" disabled={creating}>{creating ? "Creating…" : "Create invitations"}</button>
      </form>

      {error && <div className="ogs-alert is-error" role="alert">{error}</div>}
      {notice && <div className="ogs-alert" role="status">{notice}</div>}

      <section className="ogs-card">
        <div className="ogs-filters">
          <label className="ogs-field ogs-grow"><span>Search</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email, phone or note" /></label>
          <label className="ogs-field"><span>Allocation</span>
            <select value={filterKind} onChange={(e) => { setFilterKind(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {INVITE_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label className="ogs-field"><span>Status</span>
            <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}>
              <option value="">All</option>
              <option value="PENDING">Not registered yet</option>
              <option value="REGISTERED">Registered</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </label>
        </div>

        {loading && !data ? (
          <div className="ogs-center"><TictifyLoader compact label="Loading invitations…" /></div>
        ) : !data?.invitations?.length ? (
          <p className="ogs-empty">No invitations yet.</p>
        ) : (
          <div className="ogs-table-wrap">
            <table className="ogs-table">
              <thead><tr><th>Guest</th><th>Allocation</th><th>Status</th><th>Activity</th><th>Actions</th></tr></thead>
              <tbody>
                {data.invitations.map((inv) => (
                  <tr key={inv.id} className={inv.status === "REVOKED" ? "is-void" : ""}>
                    <td data-label="Guest">
                      <strong>{inv.name || "—"}</strong>
                      <small>{inv.email || "No email"}{inv.phone ? ` · ${inv.phone}` : ""}</small>
                      {inv.note && <small className="ogs-note">{inv.note}</small>}
                    </td>
                    <td data-label="Allocation"><span className={`ogs-kind is-${inv.kind.toLowerCase()}`}>{inv.kindLabel}</span></td>
                    <td data-label="Status">
                      <span className={`ogs-status ${inv.status === "REGISTERED" ? "is-in" : inv.status === "REVOKED" ? "is-void" : ""}`}>
                        {inv.status === "PENDING" ? "Not registered" : inv.status === "REGISTERED" ? "Registered" : "Revoked"}
                      </span>
                    </td>
                    <td data-label="Activity">
                      <small>Created {fmt(inv.createdAt)}</small>
                      {inv.sentAt && <small>Emailed {fmt(inv.sentAt)}</small>}
                      {inv.openedAt && <small>Opened {fmt(inv.openedAt)}</small>}
                      {inv.registeredAt && <small>Registered {fmt(inv.registeredAt)}</small>}
                    </td>
                    <td data-label="Actions">
                      <div className="ogs-row-actions">
                        {inv.status === "PENDING" && inv.link && (
                          <button type="button" className="ogs-btn-sm" onClick={() => copy(inv)}>{copied === inv.id ? "Copied ✓" : "Copy link"}</button>
                        )}
                        {inv.status !== "REVOKED" && (inv.email || inv.status === "REGISTERED") && (
                          <button type="button" className="ogs-btn-sm" disabled={busyId === inv.id} onClick={() => act(inv, "resend")}>
                            {inv.status === "REGISTERED" ? "Resend ticket" : "Resend email"}
                          </button>
                        )}
                        {inv.status !== "REVOKED" && (
                          <button type="button" className="ogs-btn-sm is-danger" disabled={busyId === inv.id} onClick={() => act(inv, "revoke")}>Revoke</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination light page={page} perPage={perPage} total={data?.meta?.total || 0} onPage={setPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} perPageOptions={[25, 50, 100]} label="invitations" disabled={loading} />
      </section>
    </div>
  );
}

/* ───────────────────────── SETTINGS ───────────────────────── */
function Settings({ event, onSaved }) {
  const [value, setValue] = useState(() => guestSettingsFromEvent(event));
  const [tiers, setTiers] = useState(() => (event.ticketTypes || []).map((t) => ({ name: t.name, quantity: t.quantity, sold: t.sold || 0, reserved: t.reserved || 0 })));
  const [capacity, setCapacity] = useState(event.capacity);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = ["ENDED", "CANCELLED"].includes(event.status);

  useEffect(() => {
    setValue(guestSettingsFromEvent(event));
    setTiers((event.ticketTypes || []).map((t) => ({ name: t.name, quantity: t.quantity, sold: t.sold || 0, reserved: t.reserved || 0 })));
    setCapacity(event.capacity);
  }, [event._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const body = await api(`/api/events/${event._id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...guestSettingsPayload(value),
          capacity: Number(capacity),
          ticketTypes: tiers.map((t) => ({ name: t.name, quantity: Number(t.quantity) })),
        }),
      });
      onSaved(body.event);
      setNotice("Saved. New registrations use these settings straight away.");
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ogs-stack">
      {locked && <div className="ogs-alert">This event has {event.status.toLowerCase()} — settings can no longer be changed.</div>}

      <section className="ogs-card">
        <h3>Public ticket availability</h3>
        <p className="ogs-sub">Adjust how many public tickets are on sale. You can't go below what's already sold or reserved. Private invitations are not counted here.</p>
        <div className="ogs-filters">
          {tiers.map((t, i) => (
            <label className="ogs-field" key={t.name}>
              <span>{t.name} <em className="ogs-muted">({t.sold} sold{t.reserved ? `, ${t.reserved} reserved` : ""})</em></span>
              <input type="number" min={t.sold + t.reserved} value={t.quantity} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} disabled={locked} />
            </label>
          ))}
          <label className="ogs-field">
            <span>Event capacity (public)</span>
            <input type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} disabled={locked} />
          </label>
        </div>
      </section>

      <GuestRegistrationSettings value={value} onChange={setValue} />

      {error && <div className="ogs-alert is-error" role="alert">{error}</div>}
      {notice && <div className="ogs-alert" role="status">{notice}</div>}
      <div><button className="ogs-btn" onClick={save} disabled={saving || locked}>{saving ? "Saving…" : "Save settings"}</button></div>
    </div>
  );
}

function Kpi({ label, value, detail, tone = "" }) {
  return (
    <article className={`ogs-kpi ${tone ? `is-${tone}` : ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

const CSS = `
.ogs { width:min(100%,1180px); margin:0 auto; color:#1d1428; }
.ogs-stack { display:flex; flex-direction:column; gap:16px; }
.ogs-top { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:14px; margin-bottom:16px; }
.ogs-event-pick { flex:1 1 280px; max-width:460px; }
.ogs-tabs, .ogs-seg { display:flex; gap:6px; padding:5px; border:1px solid #e6dff0; border-radius:12px; background:#fff; overflow-x:auto; }
.ogs-tabs button, .ogs-seg button { flex:0 0 auto; min-height:42px; padding:9px 16px; border:0; border-radius:9px; background:transparent; color:#4a3d5a; font:700 14px 'Inter Tight', sans-serif; cursor:pointer; white-space:nowrap; }
.ogs-tabs button.is-active, .ogs-seg button.is-active { background:#f0e7ff; color:#561C9B; }
.ogs-card { padding:18px; border:1px solid #e6dff0; border-radius:16px; background:#fff; box-shadow:0 8px 24px rgba(67,39,101,.04); min-width:0; }
.ogs-card h3 { margin:0 0 6px; color:#1d1428; font:700 17px 'Inter Tight', sans-serif; }
.ogs-card p, .ogs-sub { margin:0 0 12px; color:#4a3d5a; font-size:14px; line-height:1.55; }
.ogs-card-head { display:flex; justify-content:space-between; gap:14px; flex-wrap:wrap; align-items:flex-start; }
.ogs-card-head > div:first-child { flex:1 1 320px; }
.ogs-center { display:grid; place-items:center; min-height:200px; text-align:center; }
.ogs-empty { padding:30px 10px; text-align:center; color:#5c4e6c !important; }
.ogs-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr)); gap:12px; }
.ogs-kpi { padding:16px; border:1px solid #e6dff0; border-radius:14px; background:#fff; }
.ogs-kpi span, .ogs-kpi small { display:block; color:#4a3d5a; font-size:14px; }
.ogs-kpi strong { display:block; margin:6px 0 4px; color:#1d1428; font:800 26px/1.1 'Inter Tight', sans-serif; }
.ogs-kpi.is-violet strong { color:#561C9B; } .ogs-kpi.is-green strong { color:#157a52; }
.ogs-breakdowns { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr)); gap:12px; }
.ogs-bar { display:grid; grid-template-columns:minmax(80px,auto) 1fr auto; align-items:center; gap:10px; width:100%; min-height:40px; padding:6px 8px; border:1px solid transparent; border-radius:10px; background:transparent; color:#2b203a; font:600 14px 'Inter Tight', sans-serif; cursor:pointer; text-align:left; }
.ogs-bar:hover, .ogs-bar.is-active { border-color:#d8c4fb; background:#f8f3ff; }
.ogs-bar-track { height:10px; border-radius:999px; background:#f0ebf5; overflow:hidden; }
.ogs-bar-track span { display:block; height:100%; border-radius:999px; background:#6320AE; }
.ogs-filters { display:flex; flex-wrap:wrap; gap:12px; align-items:flex-end; margin-bottom:14px; }
.ogs-field { display:flex; flex-direction:column; gap:6px; flex:1 1 160px; min-width:150px; color:#2b203a; font-size:14px; font-weight:700; }
.ogs-grow { flex:2 1 240px; }
.ogs-field small { color:#5c4e6c; font-weight:500; }
.ogs-field input, .ogs-field select, .ogs-field textarea { width:100%; min-height:44px; padding:10px 12px; border:1px solid #d9cfe6; border-radius:10px; background:#fff; color:#1d1428; font:500 15px 'Inter Tight', sans-serif; }
.ogs-field textarea { resize:vertical; }
.ogs-field input:focus, .ogs-field select:focus, .ogs-field textarea:focus { outline:2px solid #6320AE; outline-offset:1px; }
.ogs-muted { color:#5c4e6c; font-style:normal; font-weight:500; }
.ogs-check { display:flex; align-items:flex-start; gap:10px; margin:6px 0 14px; color:#2b203a; font-size:14px; line-height:1.5; }
.ogs-check input { width:20px; height:20px; accent-color:#6320AE; flex:0 0 auto; }
.ogs-btn { min-height:44px; padding:10px 18px; border:1px solid #6320AE; border-radius:10px; background:#6320AE; color:#fff; font:700 14px 'Inter Tight', sans-serif; cursor:pointer; }
.ogs-btn:disabled { opacity:.55; cursor:not-allowed; }
.ogs-btn-sm { min-height:38px; padding:7px 12px; border:1px solid #d9cfe6; border-radius:9px; background:#fff; color:#2b203a; font:700 13px 'Inter Tight', sans-serif; cursor:pointer; white-space:nowrap; }
.ogs-btn-sm:hover:not(:disabled) { border-color:#6320AE; color:#561C9B; }
.ogs-btn-sm.is-danger { color:#b3455d; border-color:#efccd5; }
.ogs-btn-sm:disabled { opacity:.5; }
.ogs-row-actions { display:flex; flex-wrap:wrap; gap:6px; }
.ogs-alert { padding:12px 14px; border:1px solid #cdebdc; border-radius:12px; background:#f1fbf6; color:#14603f; font-size:14px; line-height:1.5; }
.ogs-alert.is-error { border-color:#f1cbd4; background:#fff7f8; color:#a3364c; }
.ogs-table-wrap { overflow-x:auto; -webkit-overflow-scrolling:touch; border:1px solid #efe9f5; border-radius:12px; }
.ogs-table { width:100%; border-collapse:collapse; font-size:14px; }
.ogs-table th { padding:12px 14px; background:#faf7fd; color:#4a3d5a; font-size:12px; font-weight:800; letter-spacing:.05em; text-align:left; text-transform:uppercase; white-space:nowrap; }
.ogs-table td { padding:12px 14px; border-top:1px solid #f0ebf5; color:#1d1428; vertical-align:top; }
.ogs-table td strong { display:block; }
.ogs-table td small { display:block; margin-top:3px; color:#5c4e6c; font-size:13px; }
.ogs-table tr.is-void td { opacity:.6; }
.ogs-note { color:#561C9B !important; }
.ogs-kind, .ogs-status { display:inline-block; padding:3px 10px; border-radius:999px; font-size:13px; font-weight:800; background:#f1edf6; color:#3d3050; white-space:nowrap; }
.ogs-kind.is-paid { background:#eef6ff; color:#1f5aa6; }
.ogs-kind.is-invite { background:#f0e7ff; color:#561C9B; }
.ogs-kind.is-complimentary { background:#fff4e0; color:#8a5300; }
.ogs-kind.is-partner { background:#e8f8f0; color:#157a52; }
.ogs-status.is-in { background:#e8f8f0; color:#157a52; }
.ogs-status.is-void { background:#fdecef; color:#a3364c; }
@media (max-width:760px) {
  .ogs-card { padding:14px; }
  .ogs-table thead { display:none; }
  .ogs-table, .ogs-table tbody, .ogs-table tr, .ogs-table td { display:block; width:100%; }
  .ogs-table tr { padding:10px 12px; border-top:1px solid #efe9f5; }
  .ogs-table td { display:grid; grid-template-columns:110px minmax(0,1fr); gap:10px; padding:5px 0; border:0; }
  .ogs-table td::before { content:attr(data-label); color:#5c4e6c; font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:.04em; }
  .ogs-table td > * { grid-column:2; }
}
`;
