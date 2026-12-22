/* ═══════════════════════════════════════════════════════════
   AdminPaystackActivity.jsx — Paystack activity (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head      kicker · title · refresh
     balance   available balance pass + three all-time stubs
     alerts    summary / list errors and warnings
     console   view tabs · range + filters · page totals · table · pager
   Every fetch, filter and CSV export is unchanged.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import Pagination from "../../components/Pagination";
import { Empty, PageHead, Skeleton, Stamp } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import "../../styles/admin-paystack.css";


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
    <AdminChrome active="/admin/paystack-activity">
      <div className="ds-page adm-page psa-page">
        <PageHead
          kicker="Finance & reports"
          title="Paystack activity"
          sub={<>Every payment and payout, all time. Withdrawals not linked to a Tictify organizer are attributed to <strong className="psa-owner-text">{owner}</strong>.</>}
        >
          <button type="button" className="ds-btn is-primary" onClick={refreshAll} disabled={refreshing || summaryLoading}>
            <span className={`psa-spin ${refreshing ? "is-spinning" : ""}`} aria-hidden="true">↻</span>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </PageHead>

        {/* ── All-time accountability ── */}
        <section className="psa-top" aria-label="All-time Paystack summary">
          <div className="psa-balance-pass">
            <span className="psa-kicker">Available balance</span>
            <strong>{availableBalance == null ? "Unavailable" : money(availableBalance)}</strong>
            <span className="psa-pass-note">Live from Paystack</span>
          </div>
          <Metric
            icon="trend"
            label="All-time collections"
            value={summaryLoading ? "…" : summary?.collections ? money(summary.collections.totalVolume) : "Unavailable"}
            detail={summary?.collections ? `${summary.collections.totalTransactions.toLocaleString("en-NG")} transactions` : ""}
            tone="good"
          />
          <Metric
            icon="bank"
            label="Organizer withdrawals"
            value={summaryLoading ? "…" : organizer ? money(organizer.successAmount) : "—"}
            detail={organizer ? `${organizer.successCount} paid of ${organizer.count} transfers` : ""}
          />
          <Metric
            icon="alertTriangle"
            label={`${owner} · not linked`}
            value={summaryLoading ? "…" : unlinked ? money(unlinked.successAmount) : "—"}
            detail={unlinked ? `${unlinked.successCount} paid of ${unlinked.count} · ${money(unlinked.amount)} attempted` : ""}
            tone="owner"
          />
        </section>

        {summaryError && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>All-time summary: {summaryError}</span></p>}
        {summary?.transfers?.warning && <p className="ds-alert is-warn" role="status"><Icon name="info" size={16} /><span>{summary.transfers.warning}</span></p>}
        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}
        {warning && <p className="ds-alert is-warn" role="status"><Icon name="info" size={16} /><span>{warning}</span></p>}

        <section className="ds-panel adm-table-panel psa-console">
          <div className="psa-console-top">
            <div className="adm-tabs" role="tablist" aria-label="Paystack history views">
              {VIEWS.map((v) => (
                <button type="button" key={v.key} role="tab" aria-selected={view === v.key} className={view === v.key ? "is-active" : ""} onClick={() => switchView(v.key)}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="psa-console-head">
            <div className="psa-console-title">
              <h2 className="ds-panel-title">{currentView?.label}</h2>
              <p className="ds-panel-meta">{currentView?.hint} Leave dates empty to see the full history.</p>
              {historyFrom && !loading && (
                <p className="psa-range">
                  {from || to ? "Filtered" : "All time"} · {total.toLocaleString("en-NG")} records ·{" "}
                  {new Date(historyFrom).toLocaleDateString("en-NG", { dateStyle: "medium" })} →{" "}
                  {to ? new Date(to).toLocaleDateString("en-NG", { dateStyle: "medium" }) : "today"}
                </p>
              )}
            </div>
            <div className="psa-filters">
              <label className="ds-field">
                <span className="ds-field-label">From</span>
                <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
              </label>
              <label className="ds-field">
                <span className="ds-field-label">To</span>
                <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
              </label>
              {view === "transactions" && (
                <label className="ds-field">
                  <span className="ds-field-label">Status</span>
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
                <label className={`psa-owner-toggle ${nelsonOnly ? "is-on" : ""}`}>
                  <input type="checkbox" checked={nelsonOnly} onChange={(e) => setNelsonOnly(e.target.checked)} />
                  Only {owner}
                </label>
              )}
              {(from || to) && <button type="button" className="ds-btn is-secondary" onClick={() => { setFrom(""); setTo(""); setPage(1); }}>All time</button>}
              <button type="button" className="ds-btn is-secondary" onClick={exportCsv} disabled={!visibleEntries.length}>
                <Icon name="arrowRight" size={15} /> Export CSV
              </button>
            </div>
          </div>

          <div className="psa-strip">
            <span>
              This page <strong className="is-in">{money(pageTotals.incoming)}</strong>
              {view === "ledger" && <> in · <strong className="is-out">{money(pageTotals.outgoing)}</strong> out</>}
            </span>
            {view !== "transactions" && nelsonOnPage.length > 0 && (
              <span className="psa-owner-text">{nelsonOnPage.length} {owner} withdrawal{nelsonOnPage.length > 1 ? "s" : ""} on this page · {money(nelsonPageAmount)}</span>
            )}
          </div>

          {loading ? (
            <div className="psa-loading"><Skeleton blocks={[52, 52, 52, 52, 52]} /></div>
          ) : visibleEntries.length === 0 ? (
            <Empty icon="card" title="Nothing to show">No records match this page and filter.</Empty>
          ) : (
            <div className="ds-table-wrap">
              {view === "transactions" ? <TransactionsTable entries={visibleEntries} />
                : view === "transfers" ? <TransfersTable entries={visibleEntries} />
                  : <LedgerTable entries={visibleEntries} />}
            </div>
          )}

          <Pagination
            light
            page={page}
            total={total}
            perPage={perPage}
            perPageOptions={PAGE_SIZE_OPTIONS}
            onPage={setPage}
            onPerPage={(size) => { setPerPage(size); setPage(1); }}
            disabled={loading}
            label="records"
          />
        </section>
      </div>
    </AdminChrome>
  );
}

function OwnerCell({ entry }) {
  const organizer = entry.withdrawal?.organizer;
  return (
    <span className="psa-owner">
      <span className={`psa-origin is-${String(entry.origin || "PAYSTACK_ACTIVITY").toLowerCase()}`}>{entry.originLabel}</span>
      {entry.tag && <span className={`ds-cell-sub ${entry.origin === "NELSON" ? "psa-owner-text" : ""}`}>{entry.tag}</span>}
      {organizer && <span className="ds-cell-sub psa-org">{organizer.name} · {organizer.email}</span>}
      {entry.withdrawal && (
        <span className="ds-cell-sub">{entry.withdrawal.status} · Requested {money(entry.withdrawal.requestedAmount)} · {entry.withdrawal.bankName || "Bank"} ····{entry.withdrawal.accountLast4 || "—"}</span>
      )}
    </span>
  );
}

function LedgerTable({ entries }) {
  return (
    <table className="ds-table psa-table">
      <thead><tr><th>Date</th><th className="is-end">Movement</th><th>Reason / source</th><th>Owner</th><th className="is-end">Balance after</th></tr></thead>
      <tbody>
        {entries.map((entry) => {
          const isIncoming = Number(entry.difference || 0) >= 0;
          return (
            <tr key={entry.id || `${entry.createdAt}-${entry.sourceId}`} className={entry.origin === "NELSON" ? "is-owner" : ""}>
              <td data-label="Date" className="psa-date">{formatDate(entry.createdAt)}</td>
              <td data-label="Movement" className={`is-end psa-move ${isIncoming ? "is-in" : "is-out"}`}>
                {isIncoming ? "+" : "−"}{money(Math.abs(Number(entry.difference || 0)))}
              </td>
              <td data-label="Reason / source" className="is-primary">
                {entry.reason || "No reason supplied"}
                <span className="ds-cell-sub">{entry.source}{entry.recipientName ? ` · to ${entry.recipientName}` : ""}</span>
                {(entry.providerReference || entry.providerTransferCode) && <code className="psa-ref">{entry.providerReference || entry.providerTransferCode}</code>}
              </td>
              <td data-label="Owner"><OwnerCell entry={entry} /></td>
              <td data-label="Balance after" className="is-end psa-bal">{money(entry.balance)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TransfersTable({ entries }) {
  return (
    <table className="ds-table psa-table">
      <thead><tr><th>Date</th><th className="is-end">Amount</th><th>Recipient</th><th>Status</th><th>Owner</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id || entry.reference} className={entry.origin === "NELSON" ? "is-owner" : ""}>
            <td data-label="Date" className="psa-date">{formatDate(entry.createdAt)}</td>
            <td data-label="Amount" className="is-end psa-move is-out">
              −{money(entry.amount)}
              {entry.fee ? <span className="ds-cell-sub">Fee {money(entry.fee)}</span> : null}
            </td>
            <td data-label="Recipient" className="is-primary">
              {entry.recipientName || "Unknown recipient"}
              <span className="ds-cell-sub">{entry.bankName || "Bank"} ····{entry.accountLast4 || "—"}</span>
              {entry.reason && <span className="ds-cell-sub">{entry.reason}</span>}
              {entry.reference && <code className="psa-ref">{entry.reference}</code>}
            </td>
            <td data-label="Status"><Stamp status={String(entry.status || "pending").toUpperCase()}>{entry.status || "—"}</Stamp></td>
            <td data-label="Owner"><OwnerCell entry={entry} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TransactionsTable({ entries }) {
  return (
    <table className="ds-table psa-table">
      <thead><tr><th>Date</th><th className="is-end">Amount</th><th>Customer</th><th>Channel</th><th>Status</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id || entry.reference}>
            <td data-label="Date" className="psa-date">{formatDate(entry.paidAt || entry.createdAt)}</td>
            <td data-label="Amount" className={`is-end psa-move ${entry.status === "success" ? "is-in" : ""}`}>
              {money(entry.amount)}
              {entry.fees ? <span className="ds-cell-sub">Fees {money(entry.fees)}</span> : null}
            </td>
            <td data-label="Customer" className="is-primary">
              {entry.customerName || entry.customerEmail || "—"}
              {entry.customerName && <span className="ds-cell-sub">{entry.customerEmail}</span>}
              <code className="psa-ref">{entry.reference}</code>
            </td>
            <td data-label="Channel">
              <span className="psa-channel">{entry.channel || "—"}</span>
              {(entry.cardType || entry.bank) && <span className="ds-cell-sub">{[entry.cardType, entry.bank, entry.countryCode].filter(Boolean).join(" · ")}</span>}
            </td>
            <td data-label="Status">
              <Stamp status={String(entry.status || "pending").toUpperCase()}>{entry.status || "—"}</Stamp>
              {entry.gatewayResponse && <span className="ds-cell-sub">{entry.gatewayResponse}</span>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Metric({ icon, label, value, detail, tone }) {
  return (
    <article className={`ds-stat psa-metric ${tone ? `is-${tone}` : ""}`}>
      <span className="ds-stat-label"><span>{label}</span>{icon && <Icon name={icon} size={16} />}</span>
      <strong className="ds-stat-value">{value}</strong>
      {detail && <span className="ds-stat-meta">{detail}</span>}
    </article>
  );
}
