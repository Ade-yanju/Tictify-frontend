/* ═══════════════════════════════════════════════════════════
   AdminPaystackActivity.jsx — Paystack activity (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head      kicker · title · refresh
     balance   available balance pass + three since-start stubs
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
import PaystackRevenuePanel from "./PaystackRevenuePanel";
import "../../styles/admin-paystack.css";


const API = import.meta.env.VITE_API_URL || "";
const PAGE_SIZE_OPTIONS = [25, 50, 100];
/* Company history starts 1 Jan 2026 00:00 Lagos; the server sends the exact
   start it used, this is only the fallback before the first response. */
const LAGOS = "Africa/Lagos";
const DEFAULT_START = "2025-12-31T23:00:00.000Z";
const formatDay = (value) => new Date(value).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: LAGOS });
const lagosYmd = (value) => new Date(value).toLocaleDateString("en-CA", { timeZone: LAGOS });
const EXPORT_PAGE = 100;
const LIVE_EVERY_MS = 30_000;

const VIEWS = [
  { key: "ledger", label: "Balance ledger", hint: "Every naira in and out of the Paystack balance." },
  { key: "transactions", label: "Transactions", hint: "Every customer payment Paystack processed, all statuses." },
  { key: "transfers", label: "Withdrawals & transfers", hint: "Every payout sent from Paystack, with who it belongs to." },
  { key: "settlements", label: "Settlements", hint: "Every payout Paystack made to the business settlement account." },
];

/* Paystack amounts arrive as exact naira (kobo / 100). Always print both
   decimals so ₦1,234.50 never shows as ₦1,234.5, in the row's own currency. */
const moneyFormats = new Map();
const money = (value, currency = "NGN") => {
  const code = /^[A-Z]{3}$/.test(String(currency)) ? currency : "NGN";
  if (!moneyFormats.has(code)) {
    moneyFormats.set(code, new Intl.NumberFormat("en-NG", { style: "currency", currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  }
  const n = Number(value);
  return moneyFormats.get(code).format(Number.isFinite(n) ? n : 0);
};
/* Sum naira values through integer kobo so a page total is exact. */
const sumKobo = (values) => values.reduce((kobo, v) => kobo + Math.round(Number(v || 0) * 100), 0) / 100;
const isNgn = (entry) => !entry.currency || entry.currency === "NGN";
const csvAmount = (value) => (Number.isFinite(Number(value)) ? Number(value).toFixed(2) : "");
const formatDate = (value) => value
  ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: LAGOS })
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
    if (!response.ok) throw Object.assign(new Error(body.message || "Request failed"), { body });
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
  const [fetchedAt, setFetchedAt] = useState("");
  const [mountedAt] = useState(() => Date.now());
  const [exporting, setExporting] = useState(null);
  const [historyLimited, setHistoryLimited] = useState(false);
  const [historyLimitDays, setHistoryLimitDays] = useState(1095);

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");

  const loadSummary = useCallback(async (refresh = false, quiet = false) => {
    if (!quiet) setSummaryLoading(true);
    setSummaryError("");
    try {
      const body = await authFetch(`/api/admin/paystack-activity/summary${refresh ? "?refresh=1" : ""}`);
      setSummary(body);
      if (body?.transfers?.unlinked?.owner) setOwner(body.transfers.unlinked.owner);
    } catch (e) {
      setSummaryError(e.message || "Unable to load the summary");
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadActivity = useCallback(async (silent = false, quiet = false) => {
    if (quiet) { /* live refresh: keep the table steady */ }
    else if (silent) setRefreshing(true);
    else setLoading(true);
    if (!quiet) setError("");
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
      setFetchedAt(body.fetchedAt || "");
      setHistoryLimited(Boolean(body.historyLimited));
      if (body.historyLimitDays) setHistoryLimitDays(body.historyLimitDays);
      if (body.unlinkedOwner) setOwner(body.unlinkedOwner);
    } catch (loadError) {
      if (quiet) return; // keep the last good page during a live hiccup
      setEntries([]);
      setMeta({ total: 0 });
      // The live balance is fetched on its own; a list failure must not hide it.
      if (loadError.body && "availableBalance" in loadError.body) setAvailableBalance(loadError.body.availableBalance ?? null);
      setError(loadError.message || "Unable to load Paystack activity");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [view, page, perPage, from, to, status]);

  useEffect(() => { loadActivity(); }, [loadActivity]);
  useEffect(() => { loadSummary(); }, [loadSummary]);

  // Live: balance, list and summary refresh quietly every 30s while visible.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      loadActivity(false, true);
      loadSummary(false, true);
    };
    const id = setInterval(tick, LIVE_EVERY_MS);
    return () => clearInterval(id);
  }, [loadActivity, loadSummary]);

  const [refreshSignal, setRefreshSignal] = useState(0);
  const switchView = (key) => { setView(key); setPage(1); setNelsonOnly(false); setStatus(""); };
  const refreshAll = () => { loadActivity(true); loadSummary(true); setRefreshSignal((n) => n + 1); };

  const visibleEntries = useMemo(
    () => (nelsonOnly ? entries.filter((entry) => entry.origin === "NELSON") : entries),
    [entries, nelsonOnly],
  );

  /* Page totals only count money that actually moved: ledger rows are real
     balance movements; transactions count only successful payments and
     transfers only successful payouts (failed/abandoned ones moved nothing). */
  const pageTotals = useMemo(() => {
    const ngn = entries.filter(isNgn);
    if (view === "ledger") {
      return {
        incoming: sumKobo(ngn.filter((e) => Number(e.difference) >= 0).map((e) => e.difference)),
        outgoing: sumKobo(ngn.filter((e) => Number(e.difference) < 0).map((e) => Math.abs(Number(e.difference)))),
      };
    }
    const done = ngn.filter((e) => String(e.status).toLowerCase() === "success");
    const total = sumKobo(done.map((e) => e.amount));
    return {
      incoming: view === "transactions" ? total : 0,
      outgoing: view === "transfers" || view === "settlements" ? total : 0,
      fees: sumKobo(done.map((e) => (view === "transactions" ? e.fees : e.fee))),
      done: done.length,
      notDone: ngn.length - done.length,
    };
  }, [entries, view]);

  const nelsonOnPage = entries.filter((e) => e.origin === "NELSON");
  const nelsonPageAmount = sumKobo(nelsonOnPage
    .filter((e) => view === "ledger" || String(e.status).toLowerCase() === "success")
    .map((e) => Math.abs(Number(e.amount ?? e.difference ?? 0))));

  const total = Number(meta.total || 0);
  const organizer = summary?.transfers?.organizerWithdrawals;
  const currentView = VIEWS.find((v) => v.key === view);
  const startIso = historyFrom || summary?.historyFrom || DEFAULT_START;
  const sinceLabel = formatDay(startIso);
  const apiEarliest = lagosYmd(mountedAt - (historyLimitDays - 1) * 864e5);
  const startYmd = lagosYmd(startIso);
  // Any date Paystack still serves (the last 3 years), not only since the
  // default start, so older payouts can be checked too.
  const earliestDate = apiEarliest;
  const today = lagosYmd(mountedAt);

  const downloadCsv = (list, filename) => {
    const rows = list.map((e) => view === "transactions"
      ? [formatDate(e.paidAt || e.createdAt), e.reference, e.status, e.currency || "NGN", csvAmount(e.amount), csvAmount(e.fees), e.channel, e.customerEmail]
      : view === "settlements"
        ? [formatDate(e.settlementDate || e.createdAt), e.id, e.status, e.currency || "NGN", csvAmount(e.amount), csvAmount(e.processed), csvAmount(e.fees), csvAmount(e.deductions), e.originLabel, e.tag]
      : view === "transfers"
        ? [formatDate(e.createdAt), e.reference, e.status, e.currency || "NGN", csvAmount(e.amount), csvAmount(e.fee), e.recipientName, e.bankName, e.accountLast4, e.originLabel, e.tag]
        : [formatDate(e.createdAt), e.currency || "NGN", csvAmount(e.difference), csvAmount(e.balance), e.reason, e.source, e.providerReference, e.originLabel, e.tag || ""]);
    const head = view === "transactions"
      ? ["Date", "Reference", "Status", "Currency", "Amount", "Fees", "Channel", "Customer"]
      : view === "settlements"
        ? ["Settlement date", "Settlement ID", "Status", "Currency", "Paid to bank", "Processed", "Fees", "Deductions", "Owner", "Tag"]
      : view === "transfers"
        ? ["Date", "Reference", "Status", "Currency", "Amount", "Fee", "Recipient", "Bank", "Acct last4", "Owner", "Tag"]
        : ["Date", "Currency", "Movement", "Balance after", "Reason", "Source", "Reference", "Owner", "Tag"];
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => downloadCsv(visibleEntries, `paystack-${view}-page${page}.csv`);

  /* Whole history for the current tab and filters (1 Jan 2026 → now unless
     dates are picked): walks every page, 100 at a time, into one CSV. */
  const exportAll = async () => {
    const seen = new Set();
    const all = [];
    setExporting({ done: 0, total });
    try {
      for (let p = 1; p <= 10_000; p += 1) {
        const params = new URLSearchParams({ view, page: String(p), perPage: String(EXPORT_PAGE) });
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        if (status && view === "transactions") params.set("status", status);
        const body = await authFetch(`/api/admin/paystack-activity?${params}`);
        const rows = Array.isArray(body.entries) ? body.entries : [];
        for (const row of rows) {
          // New activity arriving mid-export shifts pages; never list a row twice.
          const key = `${row.id ?? ""}|${row.reference ?? ""}|${row.createdAt ?? ""}`;
          if (!seen.has(key)) { seen.add(key); all.push(row); }
        }
        const grand = Number(body.meta?.total || 0);
        const pageCount = Number(body.meta?.pageCount || 0);
        setExporting({ done: all.length, total: Math.max(grand, all.length) });
        if (rows.length < EXPORT_PAGE || (pageCount && p >= pageCount)) break;
      }
      const list = nelsonOnly ? all.filter((e) => e.origin === "NELSON") : all;
      const range = `${from || startYmd}_to_${to || today}`;
      downloadCsv(list, `paystack-${view}-${range}.csv`);
    } catch (exportError) {
      setError(`Export stopped: ${exportError.message || "request failed"}. Nothing was downloaded — try again.`);
    } finally {
      setExporting(null);
    }
  };


  return (
    <AdminChrome active="/admin/paystack-activity">
      <div className="ds-page adm-page psa-page">
        <PageHead
          kicker="Finance & reports"
          title="Paystack activity"
          sub={<>Every payment and payout since {sinceLabel}, up to now. Withdrawals not linked to a Tictify organizer are attributed to <strong className="psa-owner-text">{owner}</strong>.</>}
        >
          <button type="button" className="ds-btn is-primary" onClick={refreshAll} disabled={refreshing || summaryLoading}>
            <span className={`psa-spin ${refreshing ? "is-spinning" : ""}`} aria-hidden="true">↻</span>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </PageHead>

        {/* ── Accountability since the history start ── */}
        <section className="psa-top" aria-label={`Paystack summary since ${sinceLabel}`}>
          <div className="psa-balance-pass">
            <span className="psa-kicker">Available balance</span>
            <strong>{availableBalance == null ? (loading ? "…" : "Unavailable") : money(availableBalance)}</strong>
            <span className="psa-pass-note">
              {availableBalance == null && !loading
                ? "Paystack didn't return a balance — refresh to retry"
                : <>Live from Paystack{fetchedAt ? <> · <time dateTime={fetchedAt}>{formatDate(fetchedAt)}</time></> : null}</>}
            </span>
          </div>
          <Metric
            icon="bank"
            label="Organizer payouts via Paystack"
            value={summaryLoading ? "…" : organizer ? money(organizer.successAmount) : "—"}
            detail={organizer ? <PayoutSplit bucket={organizer} /> : ""}
          />
        </section>

        {summaryError && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>Summary: {summaryError}</span></p>}
        {summary?.transfers?.warning && <p className="ds-alert is-warn" role="status"><Icon name="info" size={16} /><span>{summary.transfers.warning}</span></p>}
        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}
        {warning && <p className="ds-alert is-warn" role="status"><Icon name="info" size={16} /><span>{warning}</span></p>}

        <PaystackRevenuePanel from={from} to={to} refreshSignal={refreshSignal} onShowAll={from !== apiEarliest || to ? () => { setFrom(apiEarliest); setTo(""); setPage(1); } : undefined} />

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
              <p className="ds-panel-meta">{currentView?.hint} Leave dates empty to see everything since {sinceLabel}.</p>
              {historyFrom && !loading && (
                <p className="psa-range">
                  {from || to ? "Filtered" : "Full history"} · {total.toLocaleString("en-NG")} records ·{" "}
                  {formatDay(historyFrom)} →{" "}
                  {to ? formatDay(`${to}T12:00:00+01:00`) : "now"}
                </p>
              )}
              {historyLimited && !loading && (
                <p className="ds-panel-meta">Paystack's API only returns the last {Math.round(historyLimitDays / 365)} years ({historyLimitDays.toLocaleString("en-NG")} days), so older records aren't listed here.</p>
              )}
            </div>
            <div className="psa-filters">
              <label className="ds-field">
                <span className="ds-field-label">From</span>
                <input type="date" value={from} min={earliestDate} max={to || today} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
              </label>
              <label className="ds-field">
                <span className="ds-field-label">To</span>
                <input type="date" value={to} min={from || earliestDate} max={today} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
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
              {(view === "ledger" || view === "transfers") && (
                <label className={`psa-owner-toggle ${nelsonOnly ? "is-on" : ""}`}>
                  <input type="checkbox" checked={nelsonOnly} onChange={(e) => setNelsonOnly(e.target.checked)} />
                  Only {owner}
                </label>
              )}
              {(from || to) && <button type="button" className="ds-btn is-secondary" onClick={() => { setFrom(""); setTo(""); setPage(1); }}>Since {sinceLabel}</button>}
              {from !== apiEarliest && (
                <button type="button" className="ds-btn is-secondary" onClick={() => { setFrom(apiEarliest); setTo(""); setPage(1); }} title={`From ${formatDay(apiEarliest)}, the oldest date Paystack's API returns`}>
                  Everything Paystack keeps
                </button>
              )}
              <button type="button" className="ds-btn is-secondary" onClick={exportCsv} disabled={!visibleEntries.length || Boolean(exporting)}>
                <Icon name="arrowRight" size={15} /> This page (CSV)
              </button>
              <button type="button" className="ds-btn is-primary" onClick={exportAll} disabled={!total || Boolean(exporting) || loading} aria-live="polite">
                <Icon name="arrowRight" size={15} />
                {exporting
                  ? `Exporting ${exporting.done.toLocaleString("en-NG")} of ${exporting.total.toLocaleString("en-NG")}…`
                  : `Export full history (${total.toLocaleString("en-NG")})`}
              </button>
            </div>
          </div>

          <div className="psa-strip">
            <span>
              {view === "ledger" && <>This page <strong className="is-in">+{money(pageTotals.incoming)}</strong> in · <strong className="is-out">−{money(pageTotals.outgoing)}</strong> out</>}
              {view === "transactions" && <>This page collected <strong className="is-in">{money(pageTotals.incoming)}</strong> from {pageTotals.done} successful payment{pageTotals.done === 1 ? "" : "s"}{pageTotals.fees ? <> · fees {money(pageTotals.fees)}</> : null}{pageTotals.notDone ? <> · {pageTotals.notDone} not completed (not counted)</> : null}</>}
              {view === "settlements" && <>This page settled <strong className="is-out">−{money(pageTotals.outgoing)}</strong> to the settlement account in {pageTotals.done} successful settlement{pageTotals.done === 1 ? "" : "s"}{pageTotals.notDone ? <> · {pageTotals.notDone} pending or failed (not counted)</> : null}</>}
              {view === "transfers" && <>This page paid out <strong className="is-out">−{money(pageTotals.outgoing)}</strong> in {pageTotals.done} successful transfer{pageTotals.done === 1 ? "" : "s"}{pageTotals.fees ? <> · fees {money(pageTotals.fees)}</> : null}{pageTotals.notDone ? <> · {pageTotals.notDone} failed or pending (not counted)</> : null}</>}
            </span>
            {view !== "transactions" && nelsonOnPage.length > 0 && (
              <span className="psa-owner-text">{nelsonOnPage.length} {owner} transfer{nelsonOnPage.length > 1 ? "s" : ""} on this page · {money(nelsonPageAmount)} {view === "ledger" ? "out" : "paid"}</span>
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
                  : view === "settlements" ? <SettlementsTable entries={visibleEntries} />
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
        <span className="ds-cell-sub">{entry.withdrawal.status}{entry.withdrawal.payoutChannel === "MANUAL" && <span className="psa-manual">Manual</span>} · Requested {money(entry.withdrawal.requestedAmount)} · {entry.withdrawal.bankName || "Bank"} ····{entry.withdrawal.accountLast4 || "—"}</span>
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
                {isIncoming ? "+" : "−"}{money(Math.abs(Number(entry.difference || 0)), entry.currency)}
              </td>
              <td data-label="Reason / source" className="is-primary">
                {entry.reason || "No reason supplied"}
                <span className="ds-cell-sub">{entry.source}{entry.recipientName ? ` · to ${entry.recipientName}` : ""}</span>
                {(entry.providerReference || entry.providerTransferCode) && <code className="psa-ref">{entry.providerReference || entry.providerTransferCode}</code>}
              </td>
              <td data-label="Owner"><OwnerCell entry={entry} /></td>
              <td data-label="Balance after" className="is-end psa-bal">{money(entry.balance, entry.currency)}</td>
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
              −{money(entry.amount, entry.currency)}
              {entry.fee ? <span className="ds-cell-sub">Fee {money(entry.fee, entry.currency)}</span> : null}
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

function SettlementsTable({ entries }) {
  return (
    <table className="ds-table psa-table">
      <thead><tr><th>Settlement date</th><th className="is-end">Paid to bank</th><th>Breakdown</th><th>Status</th><th>Owner</th></tr></thead>
      <tbody>
        {entries.map((entry) => (
          <tr key={entry.id} className={entry.origin === "SETTLEMENT" ? "is-owner" : ""}>
            <td data-label="Settlement date" className="psa-date">{formatDate(entry.settlementDate || entry.createdAt)}</td>
            <td data-label="Paid to bank" className="is-end psa-move is-out">−{money(entry.amount, entry.currency)}</td>
            <td data-label="Breakdown" className="is-primary">
              Processed {money(entry.processed, entry.currency)}
              <span className="ds-cell-sub">Fees {money(entry.fees, entry.currency)}{Number(entry.deductions) ? <> · deductions {money(entry.deductions, entry.currency)}</> : null}</span>
              <code className="psa-ref">#{entry.id}</code>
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
              {money(entry.amount, entry.currency)}
              {entry.fees ? <span className="ds-cell-sub">Fees {money(entry.fees, entry.currency)}</span> : null}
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

function PayoutSplit({ bucket }) {
  return (
    <span className="psa-split">
      <span><b>{bucket.successCount}</b> paid{bucket.fees ? <> · fees {money(bucket.fees)}</> : null}</span>
      {bucket.pendingCount ? <span><b>{bucket.pendingCount}</b> pending · {money(bucket.pendingAmount)}</span> : null}
      {bucket.failedCount ? <span><b>{bucket.failedCount}</b> failed/reversed · {money(bucket.failedAmount)} (not paid)</span> : null}
    </span>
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
