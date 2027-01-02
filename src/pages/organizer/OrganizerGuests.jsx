/* ═══════════════════════════════════════════════════════════
   OrganizerGuests.jsx — Guests & invites
   Built on the organizer design system (components/OrganizerDS).
   Frame: head → event picker + tabs → tab body
     Guest list      stat strip · answer breakdowns · filter bar · table
     Invitations     allocation strip · invite composer · table
     Registration    public availability · question builder · save bar
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import OrganizerChrome from "../../components/OrganizerChrome";
import Icon from "../../components/Icon";
import Pagination from "../../components/Pagination";
import { Empty, PageHead, Panel, Skeleton, Stat } from "../../components/OrganizerDS";
import GuestRegistrationSettings, {
  guestSettingsFromEvent,
  guestSettingsPayload,
} from "../../components/GuestRegistrationSettings";
import { getToken } from "../../services/authService";
import { num } from "../../utils/organizerFormat";
import { downloadGuestListPdf } from "../../utils/guestListPdf";
import "../../styles/organizer-guests.css";

const API = import.meta.env.VITE_API_URL || "";

const KIND_LABEL = { PAID: "Paid", INVITE: "Invited", COMPLIMENTARY: "Complimentary", PARTNER: "Partner" };
const INVITE_KINDS = [
  ["INVITE", "Invited guest"],
  ["COMPLIMENTARY", "Complimentary"],
  ["PARTNER", "Partner"],
];
const TABS = [
  ["guests", "Guest list", "users"],
  ["invites", "Private invitations", "mail"],
  ["settings", "Registration & tickets", "ticket"],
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

function Alert({ tone = "good", children }) {
  const icon = tone === "bad" ? "alertTriangle" : tone === "warn" ? "info" : "checkCircle";
  return (
    <div className={`ds-alert is-${tone}`} role={tone === "bad" ? "alert" : "status"}>
      <Icon name={icon} size={16} />
      <span>{children}</span>
    </div>
  );
}

function Chip({ tone = "", children }) {
  return <span className={`gs-chip ${tone}`}>{children}</span>;
}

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
    <OrganizerChrome active="/organizer/guests" legacyPrefix="guestbook">
      <div className="ds-page gs-page">
        <PageHead
          kicker="Guests & invites"
          title="Guests"
          sub="Track paid and invited guests, send private invitations and set registration and check-in rules."
        />

        {loadingEvents ? (
          <Skeleton blocks={[64, [110, 110, 110, 110], 320]} />
        ) : eventsError ? (
          <Alert tone="bad">{eventsError}</Alert>
        ) : events.length === 0 ? (
          <Empty icon="users" title="No events yet">Create an event first, then manage its guests here.</Empty>
        ) : (
          <>
            <div className="gs-bar">
              <label className="ds-field gs-pick">
                <span className="ds-field-label">Event</span>
                <select value={eventId} onChange={(e) => setParam("event", e.target.value)}>
                  {events.map((e) => (
                    <option key={e._id} value={e._id}>{e.title} — {e.status.toLowerCase()}</option>
                  ))}
                </select>
              </label>
              <div className="gs-tabs" role="tablist" aria-label="Guest views">
                {TABS.map(([key, label, icon]) => (
                  <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setParam("tab", key)}>
                    <Icon name={icon} size={15} />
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
  const [ticketType, setTicketType] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [exporting, setExporting] = useState(false);
  const [building, setBuilding] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setSearch(query); setPage(1); }, 350); return () => clearTimeout(t); }, [query]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    if (kind) p.set("kind", kind);
    if (status) p.set("status", status);
    if (answer) p.set("answer", answer);
    if (ticketType) p.set("ticketType", ticketType);
    if (search) p.set("q", search);
    return p;
  }, [page, perPage, kind, status, answer, ticketType, search]);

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

  /* The printable guest list: every guest matching the current filters,
     with name, email, phone and ticket, as a PDF. */
  const downloadPdf = async () => {
    setBuilding(true);
    try {
      const p = new URLSearchParams(params);
      p.delete("page");
      p.delete("perPage");
      await downloadGuestListPdf(`${API}/api/tickets/guests/${event._id}/document?${p}`, getToken());
    } catch (e) {
      setError(e.message);
    } finally {
      setBuilding(false);
    }
  };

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
      a.download = `guest-list-${event.slug || event._id}${kind ? `-${kind.toLowerCase()}` : ""}${ticketType ? `-${ticketType.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : ""}.csv`;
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
  const filtered = Boolean(kind || status || answer || ticketType || search);

  return (
    <div className="gs-stack">
      <section className="ds-stats gs-stats" aria-label="Guest summary">
        <Stat icon="ticket" label="Paid guests" value={num(paid.guests || 0)} meta={`${num(paid.admitted || 0)} checked in`} />
        <Stat icon="mail" label="Invited guests" value={num(invited.tickets)} meta={`${num(invited.admitted)} checked in`} tone="accent" />
        <Stat icon="live" label="Inside right now" value={num((paid.inside || 0) + invited.inside)} meta={data?.event?.allowReentry ? "Re-entry is on" : "Re-entry is off"} tone="good" />
        <Stat icon="share" label="Re-entries" value={num((paid.reentries || 0) + invited.reentries)} meta="Guests who left and came back" />
      </section>

      {breakdowns.length > 0 && (
        <section className="gs-breakdowns" aria-label="Registration answers">
          {breakdowns.map((b) => {
            const total = b.counts.reduce((s, c) => s + c.count, 0) || 1;
            return (
              <Panel key={b.key} label="Answers" title={b.label} className="gs-answers">
                <div className="gs-answer-list">
                  {b.counts.map((c) => {
                    const on = answer === `${b.key}:${c.option}`;
                    return (
                      <button key={c.option} type="button" aria-pressed={on} className={`gs-answer ${on ? "is-active" : ""}`} onClick={() => { setAnswer(on ? "" : `${b.key}:${c.option}`); setPage(1); }}>
                        <span className="gs-answer-top">
                          <span>{c.option}</span>
                          <strong>{num(c.count)}</strong>
                        </span>
                        <span className="gs-answer-track"><span style={{ width: `${(c.count / total) * 100}%` }} /></span>
                      </button>
                    );
                  })}
                </div>
                <p className="ds-hint">Tap an answer to filter the list.</p>
              </Panel>
            );
          })}
        </section>
      )}

      <Panel
        label="Guest list"
        title={data?.meta?.total != null ? `${num(data.meta.total)} ${filtered ? "matching" : "guests"}` : "Guests"}
        action={
          <div className="gs-export">
            <button type="button" className="ds-btn is-primary" onClick={downloadPdf} disabled={building} title="A printable PDF with every guest's name, email, phone and ticket">
              <Icon name="book" size={15} />
              {building ? "Preparing…" : "Download guest list (PDF)"}
            </button>
            <button type="button" className="ds-btn is-secondary" onClick={exportCsv} disabled={exporting}>
              <Icon name="share" size={15} />
              {exporting ? "Exporting…" : "Export CSV"}
            </button>
          </div>
        }
      >
        <div className="gs-filters">
          <label className="ds-field gs-grow">
            <span className="ds-field-label">Search</span>
            <span className="gs-search">
              <Icon name="search" size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email, phone or reference" />
            </span>
          </label>
          <label className="ds-field">
            <span className="ds-field-label">Guest type</span>
            <select value={kind} onChange={reset(setKind)}>
              <option value="">All guests</option>
              <option value="PAID">Paid</option>
              <option value="INVITED">All invited</option>
              <option value="INVITE">Invited guests</option>
              <option value="COMPLIMENTARY">Complimentary</option>
              <option value="PARTNER">Partners</option>
            </select>
          </label>
          {(data?.event?.ticketTypes || []).length > 1 && (
            <label className="ds-field">
              <span className="ds-field-label">Ticket</span>
              <select value={ticketType} onChange={reset(setTicketType)}>
                <option value="">All tickets</option>
                {data.event.ticketTypes.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
          )}
          <label className="ds-field">
            <span className="ds-field-label">Check-in</span>
            <select value={status} onChange={reset(setStatus)}>
              <option value="">Any</option>
              <option value="admitted">Checked in</option>
              <option value="not_admitted">Not yet arrived</option>
              <option value="inside">Inside now</option>
              <option value="revoked">Revoked</option>
            </select>
          </label>
          {breakdowns.length > 0 && (
            <label className="ds-field">
              <span className="ds-field-label">Answer</span>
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
        </div>

        {error && <Alert tone="bad">{error}</Alert>}

        {loading && !data ? (
          <Skeleton blocks={[[56], [56], [56], [56]]} />
        ) : !data?.guests?.length ? (
          <Empty icon="users" title={filtered ? "No matches" : "No guests yet"}>
            {filtered ? "No guests match these filters. Try clearing one." : "Guests appear here as soon as tickets are bought or invitations are accepted."}
          </Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table gs-table">
              <thead>
                <tr><th>Guest</th><th>Type</th><th>Contact</th>{questions.map((q) => <th key={q.key}>{q.label}</th>)}<th>Check-in</th></tr>
              </thead>
              <tbody>
                {data.guests.map((g) => (
                  <tr key={g._id} className={g.voided ? "is-void" : ""}>
                    <td data-label="Guest" className="is-primary">
                      {g.guestName || "—"}
                      <span className="ds-cell-sub">{g.ticketType} · <span className="gs-ref">{g.paymentRef}</span></span>
                    </td>
                    <td data-label="Type"><Chip tone={`is-${g.guestKind.toLowerCase()}`}>{KIND_LABEL[g.guestKind]}</Chip></td>
                    <td data-label="Contact">
                      <span className="gs-stack-cell">
                        <span className="gs-email">{g.buyerEmail}</span>
                        <span className="ds-cell-sub">{g.guestPhone || "—"}</span>
                      </span>
                    </td>
                    {questions.map((q) => (
                      <td key={q.key} data-label={q.label}>{(g.registrationAnswers || []).find((a) => a.key === q.key)?.value || "—"}</td>
                    ))}
                    <td data-label="Check-in">
                      <span className="gs-stack-cell">
                        {g.voided ? <span className="ds-stamp is-ended">Revoked</span>
                          : g.admittedCount > 0 ? <span className="ds-stamp is-live">{g.insideCount > 0 ? "Inside" : "Stepped out"}</span>
                            : <span className="ds-stamp is-draft">Not arrived</span>}
                        <span className="ds-cell-sub">{g.admittedCount || 0}/{g.groupSize || 1} admitted{g.reentryCount ? ` · ${g.reentryCount} re-entr${g.reentryCount === 1 ? "y" : "ies"}` : ""}</span>
                        {g.scannedAt && <span className="ds-cell-sub">First scan {fmt(g.scannedAt)}</span>}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination light page={page} perPage={perPage} total={data?.meta?.total || 0} onPage={setPage} onPerPage={(n) => { setPerPage(n); setPage(1); }} perPageOptions={[25, 50, 100]} label="guests" disabled={loading} />
      </Panel>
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
    <div className="gs-stack">
      <section className="ds-stats gs-alloc" aria-label="Allocations">
        {INVITE_KINDS.map(([k, label]) => {
          const s = summary[k] || {};
          const total = s.limit || s.total || 0;
          const pctReg = total ? Math.min(100, ((s.registered || 0) / total) * 100) : 0;
          return (
            <div key={k} className={`ds-stat gs-alloc-tile ${k === "PARTNER" ? "is-good" : ""}`}>
              <span className="ds-stat-label"><span>{label}</span><Icon name={k === "PARTNER" ? "briefcase" : k === "COMPLIMENTARY" ? "badge" : "mail"} size={16} /></span>
              <strong className="ds-stat-value">{num(s.registered || 0)}<small> / {num(s.total || 0)}</small></strong>
              <span className="gs-alloc-track" aria-hidden="true"><span style={{ width: `${pctReg}%` }} /></span>
              <span className="ds-stat-meta">registered of invited{s.limit ? ` · allocation ${num(s.limit)}` : ""}</span>
            </div>
          );
        })}
      </section>

      <form className="ds-panel gs-compose" onSubmit={create}>
        <div className="ds-panel-head">
          <div>
            <span className="ds-label">New invitations</span>
            <h2 className="ds-panel-title">Send private invitations</h2>
            <p className="ds-panel-meta">Each guest gets a single-use registration link and, once registered, their own QR ticket. Invitations never appear on the public page or count against public tickets.</p>
          </div>
          <div className="gs-seg" role="tablist" aria-label="How to add guests">
            <button type="button" role="tab" aria-selected={mode === "single"} className={mode === "single" ? "is-active" : ""} onClick={() => setMode("single")}>One guest</button>
            <button type="button" role="tab" aria-selected={mode === "bulk"} className={mode === "bulk" ? "is-active" : ""} onClick={() => setMode("bulk")}>Paste a list</button>
          </div>
        </div>

        <fieldset className="gs-kinds">
          <legend className="ds-field-label">Allocation</legend>
          {INVITE_KINDS.map(([k, label]) => (
            <label key={k} className={`gs-kind ${kind === k ? "is-active" : ""}`}>
              <input type="radio" name="invite-kind" value={k} checked={kind === k} onChange={(e) => setKind(e.target.value)} />
              <Icon name={k === "PARTNER" ? "briefcase" : k === "COMPLIMENTARY" ? "badge" : "mail"} size={16} />
              {label}
            </label>
          ))}
        </fieldset>

        {mode === "single" ? (
          <div className="gs-grid">
            <label className="ds-field"><span className="ds-field-label">Guest name</span><input value={single.name} onChange={(e) => setSingle({ ...single, name: e.target.value })} placeholder="Full name" /></label>
            <label className="ds-field"><span className="ds-field-label">Email</span><input type="email" value={single.email} onChange={(e) => setSingle({ ...single, email: e.target.value })} placeholder="guest@example.com" /><span className="ds-hint">Locks the link to this email.</span></label>
            <label className="ds-field"><span className="ds-field-label">Phone</span><input type="tel" value={single.phone} onChange={(e) => setSingle({ ...single, phone: e.target.value })} placeholder="+234…" /></label>
            <label className="ds-field"><span className="ds-field-label">Internal note</span><input value={single.note} maxLength={300} onChange={(e) => setSingle({ ...single, note: e.target.value })} placeholder="e.g. Sponsor — Acme Ltd" /><span className="ds-hint">Only you see this.</span></label>
          </div>
        ) : (
          <label className="ds-field">
            <span className="ds-field-label">One guest per line: name, email, phone</span>
            <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"Ada Obi, ada@example.com, +2348030000000\nTunde Bello, tunde@example.com"} />
            <span className="ds-hint"><strong>{bulkGuests.length}</strong> guest{bulkGuests.length === 1 ? "" : "s"} detected · email and phone are optional · up to 500 at a time</span>
          </label>
        )}

        <div className="gs-compose-foot">
          <label className="gs-check">
            <input type="checkbox" checked={sendEmail} onChange={(e) => setSendEmail(e.target.checked)} />
            <span>Email each guest their private link now. For guests without an email, copy the link from the list below.</span>
          </label>
          <button type="submit" className="ds-btn is-primary" disabled={creating}>
            <Icon name="mail" size={15} />
            {creating ? "Creating…" : mode === "bulk" && bulkGuests.length ? `Create ${bulkGuests.length} invitation${bulkGuests.length === 1 ? "" : "s"}` : "Create invitation"}
          </button>
        </div>
      </form>

      {error && <Alert tone="bad">{error}</Alert>}
      {notice && <Alert>{notice}</Alert>}

      <Panel label="Sent" title={data?.meta?.total != null ? `${num(data.meta.total)} invitations` : "Invitations"}>
        <div className="gs-filters">
          <label className="ds-field gs-grow">
            <span className="ds-field-label">Search</span>
            <span className="gs-search">
              <Icon name="search" size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, email, phone or note" />
            </span>
          </label>
          <label className="ds-field">
            <span className="ds-field-label">Allocation</span>
            <select value={filterKind} onChange={(e) => { setFilterKind(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {INVITE_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label className="ds-field">
            <span className="ds-field-label">Status</span>
            <select value={filterStatus} onChange={(e) => { setFilterStatus(e.target.value); setPage(1); }}>
              <option value="">All</option>
              <option value="PENDING">Not registered yet</option>
              <option value="REGISTERED">Registered</option>
              <option value="REVOKED">Revoked</option>
            </select>
          </label>
        </div>

        {loading && !data ? (
          <Skeleton blocks={[[56], [56], [56]]} />
        ) : !data?.invitations?.length ? (
          <Empty icon="mail" title="No invitations yet">Invitations you send appear here with their status.</Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table gs-table">
              <thead><tr><th>Guest</th><th>Allocation</th><th>Status</th><th>Activity</th><th className="is-end">Actions</th></tr></thead>
              <tbody>
                {data.invitations.map((inv) => (
                  <tr key={inv.id} className={inv.status === "REVOKED" ? "is-void" : ""}>
                    <td data-label="Guest" className="is-primary">
                      {inv.name || "—"}
                      <span className="ds-cell-sub">{inv.email || "No email"}{inv.phone ? ` · ${inv.phone}` : ""}</span>
                      {inv.note && <span className="gs-note">{inv.note}</span>}
                    </td>
                    <td data-label="Allocation"><Chip tone={`is-${inv.kind.toLowerCase()}`}>{inv.kindLabel}</Chip></td>
                    <td data-label="Status">
                      <span className={`ds-stamp ${inv.status === "REGISTERED" ? "is-live" : inv.status === "REVOKED" ? "is-ended" : "is-pending"}`}>
                        {inv.status === "PENDING" ? "Not registered" : inv.status === "REGISTERED" ? "Registered" : "Revoked"}
                      </span>
                    </td>
                    <td data-label="Activity">
                      <ol className="gs-trail">
                        <li>Created {fmt(inv.createdAt)}</li>
                        {inv.sentAt && <li>Emailed {fmt(inv.sentAt)}</li>}
                        {inv.openedAt && <li>Opened {fmt(inv.openedAt)}</li>}
                        {inv.registeredAt && <li className="is-done">Registered {fmt(inv.registeredAt)}</li>}
                      </ol>
                    </td>
                    <td data-label="Actions" className="is-end">
                      <div className="gs-row-actions">
                        {inv.status === "PENDING" && inv.link && (
                          <button type="button" className="gs-mini" onClick={() => copy(inv)}>
                            <Icon name={copied === inv.id ? "checkCircle" : "copy"} size={14} />
                            {copied === inv.id ? "Copied" : "Copy link"}
                          </button>
                        )}
                        {inv.status !== "REVOKED" && (inv.email || inv.status === "REGISTERED") && (
                          <button type="button" className="gs-mini" disabled={busyId === inv.id} onClick={() => act(inv, "resend")}>
                            <Icon name="mail" size={14} />
                            {inv.status === "REGISTERED" ? "Resend ticket" : "Resend email"}
                          </button>
                        )}
                        {inv.status !== "REVOKED" && (
                          <button type="button" className="gs-mini is-danger" disabled={busyId === inv.id} onClick={() => act(inv, "revoke")}>
                            <Icon name="x" size={14} />
                            Revoke
                          </button>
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
      </Panel>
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
    <div className="gs-stack">
      {locked && <Alert tone="warn">This event has {event.status.toLowerCase()}, so its settings can no longer be changed.</Alert>}

      <Panel
        label="Public tickets"
        title="Ticket availability"
        meta="Adjust how many public tickets are on sale. You can't go below what's already sold or reserved. Private invitations aren't counted here."
      >
        <div className="gs-tiers">
          {tiers.map((t, i) => {
            const floor = t.sold + t.reserved;
            const qty = Number(t.quantity) || 0;
            return (
              <label className="gs-tier" key={t.name}>
                <span className="gs-tier-head">
                  <strong>{t.name}</strong>
                  <span>{num(t.sold)} sold{t.reserved ? ` · ${num(t.reserved)} reserved` : ""}</span>
                </span>
                <span className="gs-tier-track" aria-hidden="true">
                  <span style={{ width: `${qty ? Math.min(100, (floor / qty) * 100) : 0}%` }} />
                </span>
                <input type="number" min={floor} value={t.quantity} onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} disabled={locked} aria-label={`${t.name} quantity`} />
              </label>
            );
          })}
          <label className="gs-tier is-cap">
            <span className="gs-tier-head">
              <strong>Event capacity</strong>
              <span>Public total</span>
            </span>
            <input type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} disabled={locked} aria-label="Event capacity" />
          </label>
        </div>
      </Panel>

      <div className="gs-rules">
        <GuestRegistrationSettings value={value} onChange={setValue} />
      </div>

      {error && <Alert tone="bad">{error}</Alert>}
      {notice && <Alert>{notice}</Alert>}
      <div className="gs-savebar">
        <span>{locked ? "Read-only" : "Changes apply to new registrations immediately."}</span>
        <button type="button" className="ds-btn is-primary" onClick={save} disabled={saving || locked}>{saving ? "Saving…" : "Save settings"}</button>
      </div>
    </div>
  );
}
