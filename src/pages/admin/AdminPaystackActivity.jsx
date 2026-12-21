import { useCallback, useEffect, useMemo, useState } from "react";
import AdminShell from "../../components/AdminShell";
import Pagination from "../../components/Pagination";
import { getToken, logout } from "../../services/authService";

const API = import.meta.env.VITE_API_URL || "";
const PAGE_SIZE_OPTIONS = [25, 50, 100];

const VIEWS = [
  { key: "ledger", label: "Balance ledger", hint: "Every naira in and out of the Paystack balance, all time." },
  { key: "transactions", label: "Transactions", hint: "Every customer payment Paystack has ever processed, all statuses." },
  { key: "transfers", label: "Withdrawals & transfers", hint: "Every payout ever sent from Paystack, with who it belongs to." },
];

const money = (value) => `₦${Number(value || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const formatDate = (value) => value
  ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" })
  : "—";

function authFetch(path) {
  const token = getToken();
  if (!token) {
    logout();
    window.location.assign("/login");
    return Promise.reject(new Error("Signed out"));
  }
  return fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || "Request failed");
    return body;
  });
}

export default function AdminPaystackActivity() {
  const [view, setView] = useState("ledger");
  const [entries, setEntries] = useState([]);
  const [meta, setMeta] = useState({ total: 0 });
  const [availableBalance, setAvailableBalance] = useState(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");
  const [nelsonOnly, setNelsonOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [owner, setOwner] = useState("Nelson");
  const [historyFrom, setHistoryFrom] = useState("");

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");

  const loadSummary = useCallback(async (refresh = false) => {
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const body = await authFetch(`/api/admin/paystack-activity/summary${refresh ? "?refresh=1" : ""}`);
      setSummary(body);
      if (body?.transfers?.unlinked?.owner) setOwner(body.transfers.unlinked.owner);
    } catch (e) {
      setSummaryError(e.message || "Unable to load all-time summary");
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadActivity = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");
    const params = new URLSearchParams({ view, page: String(page), perPage: String(perPage) });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (status && view === "transactions") params.set("status", status);
    try {
      const body = await authFetch(`/api/admin/paystack-activity?${params}`);
      setEntries(Array.isArray(body.entries) ? body.entries : []);
      setMeta(body.meta || { total: 0 });
      setAvailableBalance(body.availableBalance ?? null);
      setWarning(body.warning || "");
      setHistoryFrom(body.historyFrom || "");
      if (body.unlinkedOwner) setOwner(body.unlinkedOwner);
    } catch (loadError) {
      setEntries([]);
      setError(loadError.message || "Unable to load Paystack activity");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [view, page, perPage, from, to, status]);

  useEffect(() => { loadActivity(); }, [loadActivity]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  const switchView = (key) => { setView(key); setPage(1); setNelsonOnly(false); setStatus(""); };
  const refreshAll = () => { loadActivity(true); loadSummary(true); };

  const visibleEntries = useMemo(
    () => (nelsonOnly ? entries.filter((entry) => entry.origin === "NELSON") : entries),
    [entries, nelsonOnly],
  );

  const pageTotals = useMemo(() => {
    if (view === "ledger") {
      const incoming = entries.filter((e) => Number(e.difference) >= 0).reduce((s, e) => s + Number(e.difference || 0), 0);
      const outgoing = entries.filter((e) => Number(e.difference) < 0).reduce((s, e) => s + Math.abs(Number(e.difference || 0)), 0);
      return { incoming, outgoing };
    }
    return { incoming: entries.reduce((s, e) => s + Number(e.amount || 0), 0), outgoing: 0 };
  }, [entries, view]);

  const nelsonOnPage = entries.filter((e) => e.origin === "NELSON");
  const nelsonPageAmount = nelsonOnPage.reduce((s, e) => s + Math.abs(Number(e.amount ?? e.difference ?? 0)), 0);

  const total = Number(meta.total || 0);
  const unlinked = summary?.transfers?.unlinked;
  const organizer = summary?.transfers?.organizerWithdrawals;
  const currentView = VIEWS.find((v) => v.key === view);

  const exportCsv = () => {
    const rows = visibleEntries.map((e) => view === "transactions"
      ? [formatDate(e.paidAt || e.createdAt), e.reference, e.status, e.amount, e.fees, e.channel, e.customerEmail]
      : view === "transfers"
        ? [formatDate(e.createdAt), e.reference, e.status, e.amount, e.recipientName, e.bankName, e.accountLast4, e.originLabel, e.tag]
        : [formatDate(e.createdAt), e.difference, e.balance, e.reason, e.source, e.providerReference, e.originLabel, e.tag || ""]);
    const head = view === "transactions"
      ? ["Date", "Reference", "Status", "Amount", "Fees", "Channel", "Customer"]
      : view === "transfers"
        ? ["Date", "Reference", "Status", "Amount", "Recipient", "Bank", "Acct last4", "Owner", "Tag"]
        : ["Date", "Movement", "Balance after", "Reason", "Source", "Reference", "Owner", "Tag"];
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `paystack-${view}-page${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell active="/admin/paystack-activity">
      <style>{CSS}</style>
      <div className="psa-page">
        <header className="psa-head">
          <div>
            <p className="psa-eyebrow">PAYSTACK CONTROL ROOM</p>
            <h1>Account activity</h1>
            <p className="psa-subtitle">
              Complete, all-time history of every payment and payout. Any withdrawal that is not linked to a Tictify
              organizer account is attributed to <strong className="psa-nelson-text">{owner}</strong>.
            </p>
          </div>
          <button className="psa-refresh" onClick={refreshAll} disabled={refreshing || summaryLoading}>
            <span className={refreshing ? "is-spinning" : ""} aria-hidden="true">↻</span>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </header>

        {/* ── All-time accountability ── */}
        <section className="psa-kpis" aria-label="All-time Paystack summary">
          <Metric label="Available balance" value={availableBalance == null ? "Unavailable" : money(availableBalance)} tone="gold" />
          <Metric
            label="All-time collections"
            value={summaryLoading ? "…" : summary?.collections ? money(summary.collections.totalVolume) : "Unavailable"}
            detail={summary?.collections ? `${summary.collections.totalTransactions.toLocaleString("en-NG")} transactions` : ""}
            tone="live"
          />
          <Metric
            label="Organizer withdrawals (all time)"
            value={summaryLoading ? "…" : organizer ? money(organizer.successAmount) : "—"}
            detail={organizer ? `${organizer.successCount} paid of ${organizer.count} transfers` : ""}
          />
          <Metric
            label={`${owner} · not linked to Tictify`}
            value={summaryLoading ? "…" : unlinked ? money(unlinked.successAmount) : "—"}
            detail={unlinked ? `${unlinked.successCount} paid of ${unlinked.count} transfers · ${money(unlinked.amount)} attempted` : ""}
            tone="nelson"
          />
        </section>
        {summaryError && <div className="psa-alert is-error" role="alert">All-time summary: {summaryError}</div>}
        {summary?.transfers?.warning && <div className="psa-alert" role="status">{summary.transfers.warning}</div>}

        {error && <div className="psa-alert is-error" role="alert">{error}</div>}
        {warning && <div className="psa-alert" role="status">{warning}</div>}

        <section className="psa-card">
          <div className="psa-tabs" role="tablist" aria-label="Paystack history views">
            {VIEWS.map((v) => (
              <button key={v.key} role="tab" aria-selected={view === v.key} className={view === v.key ? "is-active" : ""} onClick={() => switchView(v.key)}>
                {v.label}
              </button>
            ))}
          </div>

          <div className="psa-card-head">
            <div>
              <h2>{currentView?.label}</h2>
              <p>{currentView?.hint} Leave dates empty to see the full history.</p>
              {historyFrom && !loading && (
                <p className="psa-range">
                  {from || to ? "Filtered" : "All time"}: {total.toLocaleString("en-NG")} records from{" "}
                  {new Date(historyFrom).toLocaleDateString("en-NG", { dateStyle: "medium" })} to{" "}
                  {to ? new Date(to).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "today"}
                </p>
              )}
            </div>
            <div className="psa-filters">
              <label>From<input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></label>
              <label>To<input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></label>
              {view === "transactions" && (
                <label>Status
                  <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                    <option value="">All</option>
                    <option value="success">Success</option>
                    <option value="failed">Failed</option>
                    <option value="abandoned">Abandoned</option>
                    <option value="reversed">Reversed</option>
                  </select>
                </label>
              )}
              {view !== "transactions" && (
                <label className="psa-check">
                  <input type="checkbox" checked={nelsonOnly} onChange={(e) => setNelsonOnly(e.target.checked)} />
                  Only {owner}
                </label>
              )}
              {(from || to) && <button className="psa-ghost" onClick={() => { setFrom(""); setTo(""); setPage(1); }}>All time</button>}
              <button className="psa-ghost" onClick={exportCsv} disabled={!visibleEntries.length}>Export CSV</button>
            </div>
          </div>

          <div className="psa-page-strip">
            <span>This page: <strong className="is-in">{money(pageTotals.incoming)}</strong>{view === "ledger" && <> in · <strong className="is-out">{money(pageTotals.outgoing)}</strong> out</>}</span>
            {view !== "transactions" && nelsonOnPage.length > 0 && (
              <span className="psa-nelson-text">{nelsonOnPage.length} {owner} withdrawal{nelsonOnPage.length > 1 ? "s" : ""} on this page · {money(nelsonPageAmount)}</span>
            )}
          </div>

          {loading ? (
            <div className="psa-loading"><span className="psa-spinner" /> Loading Paystack history…</div>
          ) : visibleEntries.length === 0 ? (
            <div className="psa-empty"><strong>Nothing to show</strong><span>No records match this page and filter.</span></div>
          ) : (
            <div className="psa-table-wrap">
              {view === "transactions" ? <TransactionsTable entries={visibleEntries} />
                : view === "transfers" ? <TransfersTable entries={visibleEntries} />
                  : <LedgerTable entries={visibleEntries} />}
            </div>
          )}

          <div className="psa-pager">
            <Pagination
              page={page}
              total={total}
              perPage={perPage}
              perPageOptions={PAGE_SIZE_OPTIONS}
              onPage={setPage}
              onPerPage={(size) => { setPerPage(size); setPage(1); }}
              disabled={loading}
              label="records"
            />
          </div>
        </section>
      </div>
    </AdminShell>
  );
}

function OwnerCell({ entry }) {
  const organizer = entry.withdrawal?.organizer;
  return (
    <div>
      <span className={`psa-origin is-${String(entry.origin || "PAYSTACK_ACTIVITY").toLowerCase()}`}>{entry.originLabel}</span>
      {entry.tag && <small className={entry.origin === "NELSON" ? "psa-nelson-text" : ""}>{entry.tag}</small>}
      {organizer && <small className="psa-organizer">{organizer.name} · {organizer.email}</small>}
      {entry.withdrawal && (
        <small>{entry.withdrawal.status} · Requested {money(entry.withdrawal.requestedAmount)} · {entry.withdrawal.bankName || "Bank"} ····{entry.withdrawal.accountLast4 || "—"}</small>
      )}
    </div>
  );
}

function LedgerTable({ entries }) {
  return (
    <table className="psa-table">
      <thead><tr><th>Date</th><th>Movement</th><th>Reason / source</th><th>Owner</th><th>Balance after</th></tr></thead>
      <tbody>
        {entries.map((entry) => {
          const isIncoming = Number(entry.difference || 0) >= 0;
          return (
            <tr key={entry.id || `${entry.createdAt}-${entry.sourceId}`} className={entry.origin === "NELSON" ? "is-nelson" : ""}>
              <td data-label="Date" className="psa-date">{formatDate(entry.createdAt)}</td>
              <td data-label="Movement" className={`psa-movement ${isIncoming ? "is-in" : "is-out"}`}>
                {isIncoming ? "+" : "−"}{money(Math.abs(Number(entry.difference || 0)))}
              </td>
              <td data-label="Reason / source">
                <div>
                  <strong className="psa-reason">{entry.reason || "No reason supplied"}</strong>
                  <small>{entry.source}{entry.recipientName ? ` · to ${entry.recipientName}` : ""}</small>
                  {(entry.providerReference || entry.providerTransferCode) && <small className="psa-reference">{entry.providerReference || entry.providerTransferCode}</small>}
                </div>
              </td>
              <td data-label="Owner"><OwnerCell entry={entry} /></td>
              <td data-label="Balance after" className="psa-balance">{money(entry.balance)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TransfersTable({ entries }) {
  return (
    <table className="psa-table">
      <thead><tr><th>Date</th><th>Amount</th><th>Recipient</th><th>Status</th><th>Owner</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id || entry.reference} className={entry.origin === "NELSON" ? "is-nelson" : ""}>
            <td data-label="Date" className="psa-date">{formatDate(entry.createdAt)}</td>
            <td data-label="Amount" className="psa-movement is-out">
              <div>−{money(entry.amount)}{entry.fee ? <small>Fee {money(entry.fee)}</small> : null}</div>
            </td>
            <td data-label="Recipient">
              <div>
                <strong className="psa-reason">{entry.recipientName || "Unknown recipient"}</strong>
                <small>{entry.bankName || "Bank"} ····{entry.accountLast4 || "—"}</small>
                {entry.reason && <small>{entry.reason}</small>}
                {entry.reference && <small className="psa-reference">{entry.reference}</small>}
              </div>
            </td>
            <td data-label="Status"><div><span className={`psa-status is-${entry.status}`}>{entry.status || "—"}</span></div></td>
            <td data-label="Owner"><OwnerCell entry={entry} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TransactionsTable({ entries }) {
  return (
    <table className="psa-table">
      <thead><tr><th>Date</th><th>Amount</th><th>Customer</th><th>Channel</th><th>Status</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id || entry.reference}>
            <td data-label="Date" className="psa-date">{formatDate(entry.paidAt || entry.createdAt)}</td>
            <td data-label="Amount" className={`psa-movement ${entry.status === "success" ? "is-in" : ""}`}>
              <div>{money(entry.amount)}{entry.fees ? <small>Fees {money(entry.fees)}</small> : null}</div>
            </td>
            <td data-label="Customer">
              <div>
                <strong className="psa-reason">{entry.customerName || entry.customerEmail || "—"}</strong>
                {entry.customerName && <small>{entry.customerEmail}</small>}
                <small className="psa-reference">{entry.reference}</small>
              </div>
            </td>
            <td data-label="Channel">
              <div>
                {entry.channel || "—"}
                {(entry.cardType || entry.bank) && <small>{[entry.cardType, entry.bank, entry.countryCode].filter(Boolean).join(" · ")}</small>}
              </div>
            </td>
            <td data-label="Status">
              <div>
                <span className={`psa-status is-${entry.status}`}>{entry.status || "—"}</span>
                {entry.gatewayResponse && <small>{entry.gatewayResponse}</small>}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Metric({ label, value, detail, tone = "neutral" }) {
  return (
    <article className={`psa-metric is-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

const CSS = `
.psa-range { margin-top:6px; font:700 12px "JetBrains Mono",ui-monospace,monospace; letter-spacing:.08em; text-transform:uppercase; color:#C9B2F7; }
  .psa-page { max-width:1280px; margin:0 auto; color:#F5F1FB; }
  .psa-head { display:flex; align-items:flex-end; justify-content:space-between; gap:20px; flex-wrap:wrap; margin-bottom:24px; }
  .psa-eyebrow { color:#C9B2F7; font-size:13px; font-weight:800; letter-spacing:.14em; margin:0 0 10px; }
  .psa-head h1 { margin:0; color:#F5F1FB; font:800 clamp(28px,4.8vw,48px)/1.08 'Inter Tight',sans-serif; letter-spacing:-.03em; }
  .psa-subtitle { max-width:720px; margin:10px 0 0; color:#DDD5EA; font-size:16px; line-height:1.6; }
  .psa-nelson-text { color:#ffc785 !important; font-weight:800; }
  .psa-refresh { display:inline-flex; align-items:center; gap:8px; min-height:46px; border:1px solid #6320AE; border-radius:999px; padding:12px 20px; background:#6320AE; color:#fff; font:800 15px 'Inter Tight',sans-serif; cursor:pointer; }
  .psa-refresh span { font-size:18px; line-height:1; } .psa-refresh span.is-spinning { animation:psa-spin .8s linear infinite; } @keyframes psa-spin { to { transform:rotate(360deg); } }
  .psa-refresh:disabled { opacity:.7; cursor:wait; }
  .psa-kpis { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr)); gap:14px; margin-bottom:18px; }
  .psa-metric { padding:18px; border:1px solid rgba(255,255,255,.14); border-radius:16px; background:#150F22; min-width:0; }
  .psa-metric span, .psa-metric small { display:block; color:#DDD5EA; font-size:14px; line-height:1.45; }
  .psa-metric strong { display:block; margin:10px 0 6px; color:#F5F1FB; font:800 clamp(22px,2.6vw,30px)/1.15 'Inter Tight',sans-serif; overflow-wrap:anywhere; }
  .psa-metric.is-gold { border-color:rgba(201,178,247,.45); } .psa-metric.is-gold strong { color:#DCCBFA; }
  .psa-metric.is-live { border-color:rgba(107,240,160,.4); } .psa-metric.is-live strong { color:#7df5b0; }
  .psa-metric.is-nelson { border-color:rgba(255,170,80,.55); background:#17120b; } .psa-metric.is-nelson strong, .psa-metric.is-nelson span { color:#ffc785; }
  .psa-alert { margin-bottom:14px; padding:13px 16px; border:1px solid rgba(201,178,247,.45); border-radius:12px; background:rgba(201,178,247,.1); color:#DCCBFA; font-size:15px; }
  .psa-alert.is-error { border-color:rgba(255,120,110,.5); background:rgba(224,92,92,.12); color:#ffc2bf; }
  .psa-card { border:1px solid rgba(255,255,255,.14); border-radius:18px; background:#150F22; min-width:0; overflow:hidden; }
  .psa-tabs { display:flex; gap:6px; padding:10px; border-bottom:1px solid rgba(255,255,255,.1); overflow-x:auto; }
  .psa-tabs button { flex:0 0 auto; min-height:44px; padding:10px 16px; border:1px solid transparent; border-radius:10px; background:transparent; color:#DDD5EA; font:700 15px 'Inter Tight',sans-serif; cursor:pointer; white-space:nowrap; }
  .psa-tabs button.is-active { background:rgba(201,178,247,.14); border-color:rgba(201,178,247,.5); color:#DCCBFA; }
  .psa-card-head { display:flex; align-items:flex-start; justify-content:space-between; gap:18px; flex-wrap:wrap; padding:20px; border-bottom:1px solid rgba(255,255,255,.1); }
  .psa-card-head h2 { margin:0; color:#F5F1FB; font:700 20px 'Inter Tight',sans-serif; }
  .psa-card-head p { margin:6px 0 0; color:#DDD5EA; font-size:14px; line-height:1.5; max-width:520px; }
  .psa-filters { display:flex; align-items:flex-end; gap:10px; flex-wrap:wrap; }
  .psa-filters label { display:flex; flex-direction:column; gap:5px; color:#DDD5EA; font-size:13px; font-weight:700; }
  .psa-filters input[type=date], .psa-filters select { min-height:44px; border:1px solid rgba(255,255,255,.22); border-radius:10px; padding:8px 10px; color:#F5F1FB; background:#0F0A18; color-scheme:dark; }
  .psa-filters .psa-check { flex-direction:row; align-items:center; min-height:44px; gap:8px; color:#ffc785; }
  .psa-filters .psa-check input { width:20px; height:20px; min-height:0; accent-color:#ffaa50; }
  .psa-ghost { min-height:44px; padding:9px 14px; border:1px solid rgba(255,255,255,.22); border-radius:10px; background:transparent; color:#F5F1FB; font:700 14px 'Inter Tight',sans-serif; cursor:pointer; }
  .psa-ghost:hover:not(:disabled) { border-color:#C9B2F7; color:#DCCBFA; } .psa-ghost:disabled { opacity:.5; cursor:not-allowed; }
  .psa-page-strip { display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; padding:12px 20px; border-bottom:1px solid rgba(255,255,255,.08); color:#DDD5EA; font-size:14px; }
  .psa-page-strip .is-in { color:#7df5b0; } .psa-page-strip .is-out { color:#ffb3b0; }
  .psa-table-wrap { overflow-x:auto; -webkit-overflow-scrolling:touch; }
  .psa-table { width:100%; border-collapse:collapse; font-size:15px; }
  .psa-table th { padding:14px 18px; color:#DDD5EA; font-size:13px; text-align:left; text-transform:uppercase; letter-spacing:.06em; white-space:nowrap; background:#0a0c13; }
  .psa-table td { padding:15px 18px; border-top:1px solid rgba(255,255,255,.08); color:#F5F1FB; vertical-align:top; }
  .psa-table tbody tr:hover { background:rgba(255,255,255,.03); }
  .psa-table tr.is-nelson { background:rgba(255,170,80,.07); box-shadow:inset 4px 0 0 #ffaa50; }
  .psa-table td small { display:block; margin-top:5px; color:#D3CAE3; font-size:13px; line-height:1.45; }
  .psa-date { color:#ECE6F5 !important; white-space:nowrap; }
  .psa-movement { font:800 16px 'Inter Tight',sans-serif; white-space:nowrap; } .psa-movement.is-in { color:#7df5b0; } .psa-movement.is-out { color:#ffb3b0; }
  .psa-movement small { font-family:'Inter Tight',sans-serif; font-weight:500; }
  .psa-reason { display:block; max-width:280px; overflow-wrap:anywhere; }
  .psa-reference { color:#d9b8ff !important; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; overflow-wrap:anywhere; }
  .psa-origin { display:inline-block; max-width:260px; padding:5px 11px; border:1px solid rgba(255,255,255,.22); border-radius:999px; color:#ECE6F5; font-size:13px; font-weight:800; line-height:1.3; }
  .psa-origin.is-organizer_withdrawal { border-color:rgba(107,240,160,.5); color:#7df5b0; background:rgba(107,240,160,.1); }
  .psa-origin.is-nelson { border-color:#ffaa50; color:#1a1206; background:#ffc785; }
  .psa-organizer { color:#d9b8ff !important; }
  .psa-status { display:inline-block; padding:4px 10px; border-radius:999px; font-size:13px; font-weight:800; text-transform:capitalize; background:rgba(255,255,255,.1); color:#F5F1FB; }
  .psa-status.is-success { background:rgba(107,240,160,.16); color:#7df5b0; }
  .psa-status.is-failed, .psa-status.is-reversed { background:rgba(255,120,110,.16); color:#ffb3b0; }
  .psa-status.is-abandoned, .psa-status.is-pending, .psa-status.is-otp { background:rgba(201,178,247,.16); color:#DCCBFA; }
  .psa-balance { color:#ECE6F5 !important; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .psa-loading { display:grid; place-items:center; min-height:260px; gap:12px; color:#DDD5EA; }
  .psa-spinner { width:26px; height:26px; border:3px solid rgba(255,255,255,.2); border-top-color:#C9B2F7; border-radius:50%; animation:psa-spin .8s linear infinite; }
  .psa-empty { display:grid; place-items:center; min-height:220px; gap:8px; color:#DDD5EA; text-align:center; padding:20px; }
  .psa-empty strong { color:#F5F1FB; font:700 18px 'Inter Tight',sans-serif; }
  .psa-pager { padding:4px 16px; border-top:1px solid rgba(255,255,255,.1); }

  /* Phones & small tablets: each row becomes a readable card. */
  @media (max-width:760px) {
    .psa-card-head { padding:16px; } .psa-filters { width:100%; } .psa-filters label { flex:1 1 140px; }
    .psa-table thead { display:none; }
    .psa-table, .psa-table tbody, .psa-table tr, .psa-table td { display:block; width:100%; }
    .psa-table tr { padding:12px 16px; border-top:1px solid rgba(255,255,255,.1); }
    .psa-table td { display:grid; grid-template-columns:104px minmax(0,1fr); gap:10px; padding:7px 0; border:0; white-space:normal; }
    .psa-table td::before { content:attr(data-label); color:#D3CAE3; font:800 12px/1.4 'Inter Tight',sans-serif; text-transform:uppercase; letter-spacing:.05em; padding-top:3px; }
  }
  @media (prefers-reduced-motion:reduce) { .psa-spinner, .psa-refresh span.is-spinning { animation:none; } }
`;
