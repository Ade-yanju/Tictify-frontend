/* ═══════════════════════════════════════════════════════════
   PaystackEvidence.jsx — the records behind a figure
   Opens from any revenue figure. Lists every Paystack / database record
   that makes up that number, shows their total next to the figure, says
   whether they match to the kobo, and exports them as CSV.
   Settlements expand into the customer payments Paystack paid out in them.
═══════════════════════════════════════════════════════════ */
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Icon from "../../components/Icon";
import { getToken } from "../../services/authService";

const API = import.meta.env.VITE_API_URL || "";
const LAGOS = "Africa/Lagos";
const PAGE = 50;
const NO_COLUMNS = [];

const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);
const when = (v) => (v ? new Date(v).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: LAGOS }) : "—");
const kobo = (v) => Math.round(Number(v || 0) * 100);

/* Column sets, one per kind of record. `money: true` columns are totalled. */
const COLUMNS = {
  collected: [
    { key: "date", label: "Paid", type: "date" },
    { key: "reference", label: "Paystack reference", type: "code" },
    { key: "customer", label: "Customer" },
    { key: "kind", label: "What it was", sub: "note" },
    { key: "amount", label: "Collected", money: true },
    { key: "paystackFee", label: "Paystack fee", money: true },
    { key: "tictifyFee", label: "Tictify fee", money: true },
    { key: "ticketRevenue", label: "Ticket revenue", money: true },
  ],
  paidToOrganizers: [
    { key: "date", label: "Paid", type: "date" },
    { key: "organizer", label: "Organizer", sub: "organizerEmail" },
    { key: "channel", label: "How" },
    { key: "paystackReference", label: "Paystack reference", type: "code" },
    { key: "bank", label: "Bank", sub: "accountLast4", subPrefix: "····" },
    { key: "storedStatus", label: "Status in database" },
    { key: "amount", label: "Sent to bank", money: true },
    { key: "fee", label: "Fee kept", money: true },
  ],
  autoSettled: [
    { key: "date", label: "Settled", type: "date" },
    { key: "settlementId", label: "Settlement ID", type: "code" },
    { key: "status", label: "Status" },
    { key: "processed", label: "Payments value", money: true },
    { key: "fee", label: "Paystack fee", money: true },
    { key: "deductions", label: "Deductions", money: true },
    { key: "amount", label: "Paid to account", money: true },
  ],
  fromBalance: [
    { key: "date", label: "Sent", type: "date" },
    { key: "reference", label: "Transfer reference", type: "code", sub: "transferCode" },
    { key: "recipient", label: "Recipient", sub: "bank" },
    { key: "accountLast4", label: "Account", prefix: "····" },
    { key: "reason", label: "Reason" },
    { key: "status", label: "Status" },
    { key: "amount", label: "Amount", money: true },
    { key: "fee", label: "Transfer fee", money: true },
  ],
  ledger: [
    { key: "date", label: "When", type: "date" },
    { key: "source", label: "Paystack label" },
    { key: "reason", label: "Reason" },
    { key: "sourceId", label: "Source ID", type: "code" },
    { key: "amount", label: "In / out", money: true, signed: true },
    { key: "balanceAfter", label: "Balance after", money: true, noTotal: true },
  ],
};

async function getJson(path) {
  const token = getToken();
  const response = await fetch(`${API}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Unable to load the records");
  return body;
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadCsv(name, columns, rows) {
  const keys = [...new Set([...columns.map((c) => c.key), ...rows.flatMap((r) => Object.keys(r))])];
  const lines = [keys.join(","), ...rows.map((r) => keys.map((k) => csvCell(r[k])).join(","))];
  const blob = new Blob([`\uFEFF${lines.join("\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * kind      evidence list to load
 * title     heading, e.g. "Total revenue collected"
 * column    the money column that must add up to `expected`
 * expected  the figure shown on the page
 */
export default function PaystackEvidence({ kind, title, column = "amount", expected, from = "", to = "", onClose }) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [onlyCounted, setOnlyCounted] = useState(false);
  const dialog = useRef(null);
  const columns = COLUMNS[kind] || NO_COLUMNS;

  useEffect(() => {
    let live = true;
    const params = new URLSearchParams({ kind });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    getJson(`/api/admin/paystack-activity/revenue/evidence?${params}`)
      .then((data) => { if (live) setState({ loading: false, error: "", data }); })
      .catch((error) => { if (live) setState({ loading: false, error: error.message, data: null }); });
    return () => { live = false; };
  }, [kind, from, to]);

  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose?.(); };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [onClose]);

  const rows = useMemo(() => state.data?.rows || [], [state.data]);
  const hasCounted = rows.some((r) => r.counted === false);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((r) => (!onlyCounted || r.counted !== false)
      && (!needle || Object.values(r).some((v) => v != null && String(v).toLowerCase().includes(needle))));
  }, [rows, query, onlyCounted]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = filtered.slice(current * PAGE, current * PAGE + PAGE);

  const totals = state.data?.totals || {};
  const recordsTotal = totals[column];
  const matches = recordsTotal != null && expected != null && kobo(recordsTotal) === kobo(expected);
  const filteredTotals = useMemo(() => {
    const out = {};
    for (const c of columns) {
      if (!c.money || c.noTotal) continue;
      out[c.key] = filtered.reduce((k, r) => k + (r.counted === false ? 0 : kobo(r[c.key])), 0) / 100;
    }
    return out;
  }, [filtered, columns]);
  const isFiltered = filtered.length !== rows.length;

  return (
    <div className="pse-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <section className="pse" role="dialog" aria-modal="true" aria-label={`Records behind ${title}`} tabIndex={-1} ref={dialog}>
        <header className="pse-head">
          <div>
            <span className="psr-kicker">Records behind the figure</span>
            <h2>{title}</h2>
          </div>
          <button type="button" className="pse-close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        </header>

        {state.loading && <p className="pse-empty">Loading every record from Paystack and the database…</p>}
        {state.error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{state.error}</span></p>}

        {state.data && (
          <>
            <div className="pse-proof">
              <div><span>Figure on the page</span><b>{money(expected)}</b></div>
              <div><span>Total of the {Number(state.data.count || 0).toLocaleString("en-NG")} counted records</span><b>{money(recordsTotal)}</b></div>
              <p className={`psr-check ${matches ? "is-ok" : "is-bad"}`}>
                <Icon name={matches ? "checkCircle" : "alertTriangle"} size={15} />
                {matches
                  ? "They match to the kobo. Every naira in the figure is one of the records below."
                  : "These do not match — the figure may have refreshed since. Close and reopen; report it if it stays."}
              </p>
            </div>

            <div className="pse-tools">
              <input type="search" className="pse-search" placeholder="Search reference, name, email, amount…" value={query}
                onChange={(e) => { setQuery(e.target.value); setPage(0); }} aria-label="Search records" />
              {hasCounted && (
                <label className="pse-only"><input type="checkbox" checked={onlyCounted} onChange={(e) => { setOnlyCounted(e.target.checked); setPage(0); }} /> Hide pending / failed</label>
              )}
              <button type="button" className="ds-btn ds-btn--ghost" onClick={() => downloadCsv(`tictify-${kind}-records.csv`, columns, rows)} disabled={!rows.length}>
                <Icon name="arrowRight" size={15} /> Export CSV ({rows.length.toLocaleString("en-NG")})
              </button>
            </div>

            {!rows.length ? <p className="pse-empty">No records in this period.</p> : (
              <div className="pse-table-wrap">
                <table className="pse-table">
                  <thead>
                    <tr>
                      {kind === "autoSettled" && <th aria-label="Expand" />}
                      {columns.map((c) => <th key={c.key} className={c.money ? "is-num" : ""}>{c.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row, i) => (
                      <EvidenceRow key={`${row.reference || row.settlementId || row.withdrawalId || row.ledgerId || row.transferId || ""}-${current * PAGE + i}`}
                        row={row} columns={columns} expandable={kind === "autoSettled"} />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      {kind === "autoSettled" && <td />}
                      {columns.map((c, i) => (
                        <td key={c.key} className={c.money ? "is-num" : ""}>
                          {i === 0 ? (isFiltered ? `Total of ${filtered.length.toLocaleString("en-NG")} shown` : "Total (counted only)")
                            : c.money && !c.noTotal ? money(isFiltered ? filteredTotals[c.key] : (totals[c.key] ?? filteredTotals[c.key])) : ""}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {pages > 1 && (
              <nav className="pse-pager" aria-label="Pages">
                <button type="button" className="ds-btn ds-btn--ghost" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
                <span>Page {current + 1} of {pages} · {filtered.length.toLocaleString("en-NG")} records</span>
                <button type="button" className="ds-btn ds-btn--ghost" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
              </nav>
            )}
            <p className="pse-foot">Greyed rows are listed for completeness but are not in the figure (pending, failed or reversed). Times are Lagos time. Every reference can be searched in the Paystack dashboard.</p>
          </>
        )}
      </section>
    </div>
  );
}

function Cell({ column, row }) {
  const value = row[column.key];
  if (column.money) {
    const n = Number(value || 0);
    return <td className={`is-num ${column.signed ? (n < 0 ? "is-out" : "is-in") : ""}`}>{column.signed && n > 0 ? "+" : ""}{column.signed && n < 0 ? "−" : ""}{money(column.signed ? Math.abs(n) : n)}</td>;
  }
  const sub = column.sub ? row[column.sub] : "";
  const text = value == null || value === "" ? "—" : `${column.prefix || ""}${value}`;
  return (
    <td>
      {column.type === "date" ? when(value) : column.type === "code" && value ? <code>{text}</code> : text}
      {sub ? <small>{column.subPrefix || ""}{sub}</small> : null}
    </td>
  );
}

function EvidenceRow({ row, columns, expandable }) {
  const [open, setOpen] = useState(false);
  const [inner, setInner] = useState({ loading: false, error: "", data: null });

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !inner.data && !inner.loading) {
      setInner({ loading: true, error: "", data: null });
      getJson(`/api/admin/paystack-activity/settlements/${encodeURIComponent(row.settlementId)}/transactions`)
        .then((data) => setInner({ loading: false, error: "", data }))
        .catch((error) => setInner({ loading: false, error: error.message, data: null }));
    }
  };

  const span = columns.length + (expandable ? 1 : 0);
  const d = inner.data;
  return (
    <Fragment>
      <tr className={row.counted === false ? "is-muted" : ""}>
        {expandable && (
          <td>
            <button type="button" className="pse-expand" onClick={toggle} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} payments in settlement ${row.settlementId}`}>
              <Icon name="chevronDown" size={14} className={open ? "" : "is-closed"} />
            </button>
          </td>
        )}
        {columns.map((c) => <Cell key={c.key} column={c} row={row} />)}
      </tr>
      {open && (
        <tr className="pse-inner">
          <td colSpan={span}>
            {inner.loading && <span>Loading the payments Paystack put in this settlement…</span>}
            {inner.error && <span className="is-bad">{inner.error}</span>}
            {d && (
              <>
                <p>
                  <b>{d.count.toLocaleString("en-NG")} customer payments</b> worth {money(d.totals.amount)}, Paystack fee {money(d.totals.paystackFee)}
                  {" "}→ net {money(d.totals.amount - d.totals.paystackFee)}.
                  {row.amount != null && kobo(d.totals.amount - d.totals.paystackFee) === kobo(row.amount)
                    ? " Equals what was paid to the account."
                    : ` Paid to the account: ${money(row.amount)}${row.deductions ? ` (after ${money(row.deductions)} deductions)` : ""}.`}
                  {d.warning ? ` ${d.warning}` : ""}
                </p>
                <ul className="pse-mini">
                  {d.rows.map((t) => (
                    <li key={t.reference || t.transactionId}><code>{t.reference}</code><span>{when(t.date)} · {t.customer || "no email"}</span><b>{money(t.amount)}</b></li>
                  ))}
                </ul>
              </>
            )}
          </td>
        </tr>
      )}
    </Fragment>
  );
}
