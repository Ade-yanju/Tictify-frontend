/* ═══════════════════════════════════════════════════════════
   AdminBillboard.jsx — paid top-of-page billboard bookings.
   Separate from Ads (pop-ups). Paid bookings wait here for
   review; approving starts the run (or schedules it), rejecting
   can refund through Paystack. Live runs can be paused (paused
   time is given back) and their wording changed.
   Styles: styles/admin-billboard.css (abb-)
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useState } from "react";
import AdminChrome from "../../components/AdminChrome";
import BillboardPreview from "../../components/BillboardPreview";
import Icon from "../../components/Icon";
import Pagination from "../../components/Pagination";
import { downloadAdvertReceipt, hasReceipt } from "../../utils/billboardReceipt";
import { Empty, PageHead, Skeleton, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import "../../styles/admin-billboard.css";

const API = import.meta.env.VITE_API_URL || "";
const TABS = [
  ["review", "To review"],
  ["live", "Live"],
  ["scheduled", "Scheduled / paused"],
  ["ended", "Finished"],
  ["rejected", "Rejected"],
  ["unpaid", "Not paid"],
];
const CTA = ["Get tickets", "Learn more", "Shop now", "Book now", "Visit website", "Chat on WhatsApp"];
const STAMP = { Live: "LIVE", Paused: "DRAFT", Scheduled: "PENDING", Finished: "ENDED", "Not approved": "REJECTED", "Paid, in review": "PENDING", "Waiting for payment": "DRAFT", "Payment incomplete": "FAILED" };

const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
const when = (d) => (d ? new Date(d).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—");
const toInput = (d) => {
  const x = d ? new Date(d) : new Date();
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

async function api(path, options = {}) {
  const token = getToken();
  if (!token) { logout(); window.location.assign("/login"); throw new Error("Signed out"); }
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.body ? { "Content-Type": "application/json" } : {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || "Request failed");
  return body;
}

export default function AdminBillboard() {
  const [tab, setTab] = useState("review");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
  const [revenue, setRevenue] = useState({ total: 0, count: 0 });
  const [meta, setMeta] = useState({ total: 0 });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState(null); // { id, kind: approve|reject|edit, ... }
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const body = await api(`/api/admin/billboard?status=${tab}&page=${page}&perPage=${perPage}`);
      setRows(body.bookings || []);
      setCounts(body.counts || {});
      setRevenue(body.revenue || { total: 0, count: 0 });
      setMeta(body.meta || { total: 0 });
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, page, perPage]);

  useEffect(() => {
    const timer = setTimeout(load, 0); // load after paint
    return () => clearTimeout(timer);
  }, [load]);

  const run = async (id, fn, done) => {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      const body = await fn();
      setNotice(body?.message || done);
      setAction(null);
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const approve = (b) => run(b._id, () => api(`/api/admin/billboard/${b._id}/approve`, { method: "POST", body: JSON.stringify({ startsAt: action?.startsAt ? new Date(action.startsAt).toISOString() : null }) }), `Approved. ${b.contact.company} has been emailed.`);
  const reject = (b) => run(b._id, () => api(`/api/admin/billboard/${b._id}/reject`, { method: "POST", body: JSON.stringify({ reason: action?.reason || "", refund: Boolean(action?.refund) }) }).then((r) => ({ message: `Rejected. Refund: ${r.refund?.status || "none"}${r.refund?.message ? ` (${r.refund.message})` : ""}.` })), "Rejected.");
  const togglePause = (b) => run(b._id, () => api(`/api/admin/billboard/${b._id}`, { method: "PATCH", body: JSON.stringify({ paused: !b.paused }) }), b.paused ? "Resumed. The paused time was added to the end date." : "Paused.");
  const saveEdit = (b) => run(b._id, () => api(`/api/admin/billboard/${b._id}`, { method: "PATCH", body: JSON.stringify({ headline: action.headline, message: action.message, ctaLabel: action.ctaLabel, linkUrl: action.linkUrl, countChange: action.countChange }) }), "Billboard updated.");
  const recheck = (b) => run(b._id, () => api(`/api/admin/billboard/${b._id}/recheck`, { method: "POST" }), "Checked with Paystack.");

  return (
    <AdminChrome active="/admin/billboard">
      <div className="ds-page adm-page abb-page">
        <PageHead
          kicker="Marketing"
          title="Billboard bookings"
          sub="Paid adverts in the bar at the top of every public page. Nothing goes live until you approve it. The pop-up ad is managed separately."
        >
          <a className="ds-btn is-secondary" href="/advertise" target="_blank" rel="noreferrer"><Icon name="link" size={16} /> Advertise page</a>
        </PageHead>

        <div className="ds-stats">
          <Stat icon="alertTriangle" label="To review" value={(counts.review || 0).toLocaleString("en-NG")} tone={counts.review ? "warn" : undefined} />
          <Stat icon="live" label="Live now" value={(counts.live || 0).toLocaleString("en-NG")} meta="Sharing the rotation" />
          <Stat icon="clock" label="Scheduled / paused" value={(counts.scheduled || 0).toLocaleString("en-NG")} />
          <Stat icon="coins" label="Paid bookings" value={naira(revenue.total)} meta={`${revenue.count} booking${revenue.count === 1 ? "" : "s"}, excluding rejected`} />
        </div>

        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}
        {notice && <p className="ds-alert is-good" role="status"><Icon name="checkCircle" size={16} /><span>{notice}</span></p>}

        <div className="adm-tabs" role="tablist" aria-label="Bookings">
          {TABS.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => { if (key !== tab) { setLoading(true); setTab(key); setPage(1); setAction(null); } }}>
              {label} <small>{(counts[key] || 0).toLocaleString("en-NG")}</small>
            </button>
          ))}
        </div>

        {loading ? (
          <Skeleton blocks={[220, 220]} />
        ) : rows.length === 0 ? (
          <Empty icon="image" title="Nothing here">{tab === "review" ? "New paid bookings will appear here for review." : "No bookings in this list."}</Empty>
        ) : (
          <div className="abb-list">
            {rows.map((b) => {
              const open = action?.id === b._id ? action : null;
              const rate = b.impressions ? ((b.clicks / b.impressions) * 100).toFixed(1) : "0.0";
              return (
                <article key={b._id} className="ds-panel abb-card">
                  <header className="abb-card-head">
                    <div>
                      <span className="ds-label">{b.audience === "organizer" ? "Event organizer" : "Business / brand"} · {b.plan.name} · {b.plan.days} days</span>
                      <h2 className="ds-panel-title">{b.contact.company}</h2>
                      <span className="abb-ref">{b.reference}</span>
                    </div>
                    <div className="abb-head-right">
                      <Stamp status={STAMP[b.statusLabel] || b.status}>{b.statusLabel.toLowerCase()}</Stamp>
                      <strong className="abb-amount">{naira(b.amount)}</strong>
                    </div>
                  </header>

                  <BillboardPreview headline={b.creative.headline} message={b.creative.message} ctaLabel={b.creative.ctaLabel} imageUrl={b.creative.imageUrl} brand={b.contact.company} />
                  <a className="abb-link" href={b.creative.linkUrl} target="_blank" rel="noopener noreferrer"><Icon name="link" size={13} /> {b.creative.linkUrl}</a>

                  <dl className="abb-grid">
                    <div><dt>Contact</dt><dd>{b.contact.name}<br /><a href={`mailto:${b.contact.email}`}>{b.contact.email}</a><br /><a href={`tel:${b.contact.phone}`}>{b.contact.phone}</a></dd></div>
                    {(b.contact.industry || b.contact.website || b.contact.rcNumber || b.contact.address) && (
                      <div><dt>Company</dt><dd>
                        {b.contact.industry && <>{b.contact.industry}<br /></>}
                        {b.contact.website && <><a href={b.contact.website} target="_blank" rel="noopener noreferrer">{b.contact.website}</a><br /></>}
                        {b.contact.rcNumber && <>CAC {b.contact.rcNumber}<br /></>}
                        {b.contact.address}
                      </dd></div>
                    )}
                    {b.audience === "organizer" && (
                      <div><dt>Event</dt><dd>{b.eventDetails?.name || "—"}<br />{b.eventDetails?.date ? new Date(b.eventDetails.date).toLocaleDateString("en-NG", { dateStyle: "medium" }) : ""}{b.eventDetails?.venue ? ` · ${b.eventDetails.venue}` : ""}</dd></div>
                    )}
                    <div><dt>Payment</dt><dd>{b.paidAt ? `${when(b.paidAt)}` : "Not paid"}{b.payment?.amountKobo ? <><br />{naira(b.payment.amountKobo / 100)} via {b.payment.channel || "Paystack"}</> : null}</dd></div>
                    <div><dt>Run</dt><dd>{b.startsAt ? `${when(b.startsAt)} → ${when(b.endsAt)}` : b.preferredStart ? `Wants to start ${when(b.preferredStart)}` : "As soon as approved"}</dd></div>
                    <div><dt>Results</dt><dd>{(b.impressions || 0).toLocaleString("en-NG")} shown · {(b.clicks || 0).toLocaleString("en-NG")} clicks · {rate}%</dd></div>
                    <div><dt>Changes</dt><dd>{b.changesUsed || 0} of {b.plan.changesAllowed || 0} free changes used</dd></div>
                  </dl>
                  {b.notes && <p className="abb-notes"><b>Notes:</b> {b.notes}</p>}
                  {b.status === "REJECTED" && <p className="abb-notes"><b>Reason:</b> {b.rejectedReason} · <b>Refund:</b> {b.refund?.status || "—"} {b.refund?.message ? `(${b.refund.message})` : ""}</p>}

                  {open?.kind === "approve" && (
                    <div className="abb-form">
                      <label className="ds-field">
                        <span className="ds-field-label">Start</span>
                        <input type="datetime-local" value={open.startsAt} onChange={(e) => setAction({ ...open, startsAt: e.target.value })} />
                        <span className="ds-hint">Runs {b.plan.days} days from this time. A time in the past starts it now.</span>
                      </label>
                      <div className="abb-form-actions">
                        <button type="button" className="ds-btn is-secondary" onClick={() => setAction(null)}>Cancel</button>
                        <button type="button" className="ds-btn is-primary" disabled={busy === b._id} onClick={() => approve(b)}>{busy === b._id ? "Approving…" : "Approve and email"}</button>
                      </div>
                    </div>
                  )}
                  {open?.kind === "reject" && (
                    <div className="abb-form">
                      <label className="ds-field">
                        <span className="ds-field-label">Reason (the advertiser sees this)</span>
                        <textarea rows={3} maxLength={400} value={open.reason} onChange={(e) => setAction({ ...open, reason: e.target.value })} placeholder="e.g. The image uses another brand's logo." />
                      </label>
                      <label className="abb-check">
                        <input type="checkbox" checked={open.refund} onChange={(e) => setAction({ ...open, refund: e.target.checked })} />
                        <span>Refund {naira(b.amount)} through Paystack now</span>
                      </label>
                      <div className="abb-form-actions">
                        <button type="button" className="ds-btn is-secondary" onClick={() => setAction(null)}>Cancel</button>
                        <button type="button" className="ds-btn is-danger" disabled={busy === b._id || (open.reason || "").trim().length < 5} onClick={() => reject(b)}>{busy === b._id ? "Rejecting…" : "Reject and email"}</button>
                      </div>
                    </div>
                  )}
                  {open?.kind === "edit" && (
                    <div className="abb-form">
                      <label className="ds-field"><span className="ds-field-label">Headline</span><input maxLength={60} value={open.headline} onChange={(e) => setAction({ ...open, headline: e.target.value })} /></label>
                      <label className="ds-field"><span className="ds-field-label">Message</span><input maxLength={110} value={open.message} onChange={(e) => setAction({ ...open, message: e.target.value })} /></label>
                      <div className="abb-row">
                        <label className="ds-field"><span className="ds-field-label">Link</span><input value={open.linkUrl} onChange={(e) => setAction({ ...open, linkUrl: e.target.value })} /></label>
                        <label className="ds-field"><span className="ds-field-label">Button</span>
                          <select value={open.ctaLabel} onChange={(e) => setAction({ ...open, ctaLabel: e.target.value })}>{CTA.map((c) => <option key={c}>{c}</option>)}</select>
                        </label>
                      </div>
                      <label className="abb-check">
                        <input type="checkbox" checked={open.countChange} onChange={(e) => setAction({ ...open, countChange: e.target.checked })} />
                        <span>Count this as one of the advertiser&apos;s free changes</span>
                      </label>
                      <div className="abb-form-actions">
                        <button type="button" className="ds-btn is-secondary" onClick={() => setAction(null)}>Cancel</button>
                        <button type="button" className="ds-btn is-primary" disabled={busy === b._id} onClick={() => saveEdit(b)}>{busy === b._id ? "Saving…" : "Save"}</button>
                      </div>
                    </div>
                  )}

                  {!open && (
                    <div className="abb-actions">
                      {b.status === "PAID" && <button type="button" className="ds-btn is-primary" onClick={() => setAction({ id: b._id, kind: "approve", startsAt: toInput(b.preferredStart && new Date(b.preferredStart) > new Date() ? b.preferredStart : null) })}><Icon name="check" size={16} /> Approve</button>}
                      {["PAID", "UNDERPAID"].includes(b.status) || (b.status === "APPROVED" && b.startsAt && new Date(b.startsAt) > new Date())
                        ? <button type="button" className="adm-mini is-danger" onClick={() => setAction({ id: b._id, kind: "reject", reason: "", refund: b.status !== "UNDERPAID" })}>Reject</button>
                        : null}
                      {b.status === "APPROVED" && <button type="button" className="adm-mini" disabled={busy === b._id} onClick={() => togglePause(b)}>{b.paused ? "Resume" : "Pause"}</button>}
                      {["PAID", "APPROVED"].includes(b.status) && <button type="button" className="adm-mini" onClick={() => setAction({ id: b._id, kind: "edit", headline: b.creative.headline, message: b.creative.message, linkUrl: b.creative.linkUrl, ctaLabel: b.creative.ctaLabel, countChange: true })}>Edit wording</button>}
                      {["PENDING_PAYMENT", "UNDERPAID"].includes(b.status) && <button type="button" className="adm-mini" disabled={busy === b._id} onClick={() => recheck(b)}>{busy === b._id ? "Checking…" : "Check Paystack"}</button>}
                      {hasReceipt(b) && <button type="button" className="adm-mini" onClick={() => downloadAdvertReceipt(b)}>Receipt (PDF)</button>}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <Pagination light page={page} total={meta.total || 0} perPage={perPage} perPageOptions={[10, 20, 50]} onPage={(n) => { setLoading(true); setPage(n); }} onPerPage={(n) => { setLoading(true); setPerPage(n); setPage(1); }} disabled={loading} label="bookings" />
      </div>
    </AdminChrome>
  );
}
