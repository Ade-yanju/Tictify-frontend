/* ═══════════════════════════════════════════════════════════
   OrganizerMoneyDialog.jsx — one organizer: made, withdrawn, left
   Loads /api/admin/organizers/:id/money and shows the three figures,
   how "made" is built, the check against the live wallet, and every
   record behind it: ticket sales, withdrawals, wallet adjustments.
   Each list exports to CSV.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import Icon from "../../components/Icon";
import { getToken } from "../../services/authService";

const API = import.meta.env.VITE_API_URL || "";
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);
const when = (v) => (v ? new Date(v).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) : "—");
const plural = (n, w) => `${Number(n || 0).toLocaleString("en-NG")} ${w}${Number(n) === 1 ? "" : "s"}`;

const KIND_LABEL = {
  commissionsEarned: "Commission earned",
  affiliateCuts: "Affiliate commission paid",
  heldForRefunds: "Held for refunds (cancelled event)",
  otherDebits: "Other deduction",
};

function downloadCsv(name, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const cell = (v) => { const t = v == null ? "" : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const blob = new Blob([`\uFEFF${[keys.join(","), ...rows.map((r) => keys.map((k) => cell(r[k])).join(","))].join("\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function OrganizerMoneyDialog({ organizer, onClose }) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [tab, setTab] = useState("withdrawals");

  useEffect(() => {
    let live = true;
    const token = getToken();
    fetch(`${API}/api/admin/organizers/${encodeURIComponent(organizer._id)}/money`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (res) => { const body = await res.json().catch(() => ({})); if (!res.ok) throw new Error(body.message || "Unable to load"); return body; })
      .then((data) => { if (live) setState({ loading: false, error: "", data }); })
      .catch((error) => { if (live) setState({ loading: false, error: error.message, data: null }); });
    return () => { live = false; };
  }, [organizer._id]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  // Show the list figures straight away; the records replace them when loaded.
  const s = state.data?.summary || organizer.money || {};
  const d = state.data;
  const slug = String(organizer.name || "organizer").toLowerCase().replace(/[^a-z0-9]+/g, "-");

  const tabs = [
    { id: "withdrawals", label: "Withdrawals", count: d?.withdrawals.length },
    { id: "sales", label: "Ticket sales", count: d?.sales.length },
    { id: "adjustments", label: "Wallet adjustments", count: d?.adjustments.length },
  ];

  return (
    <div className="ds-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="aom-title">
      <div className="ds-modal adm-dialog is-wide aom" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="adm-dialog-close" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>

        <header className="aom-head">
          <span className="ds-label">Organizer money</span>
          <h3 id="aom-title">{organizer.name || "Unnamed organizer"}</h3>
          <a href={`mailto:${organizer.email}`}>{organizer.email}</a>
        </header>

        <div className="aom-figures">
          <div className="aom-fig is-made"><span>Total made</span><b>{money(s.made)}</b><small>{plural(organizer.ticketsSold, "ticket")} sold</small></div>
          <div className="aom-fig is-out"><span>Withdrawn</span><b>{money(s.withdrawn)}</b><small>{plural(s.withdrawalCount, "payout")}{s.manualWithdrawalCount ? ` · ${s.manualWithdrawalCount} manual` : ""}</small></div>
          <div className="aom-fig is-left"><span>Left</span><b>{money(s.left)}</b><small>{s.hasWallet === false ? "no wallet yet" : "live wallet balance"}</small></div>
        </div>

        <dl className="aom-rows">
          <div><dt>Ticket earnings<small>their share of every successful order, after Tictify's fee</small></dt><dd>{money(s.ticketEarnings)}</dd></div>
          {Number(s.commissionsEarned) ? <div><dt>+ Commissions earned<small>affiliate / ambassador commission</small></dt><dd>+{money(s.commissionsEarned)}</dd></div> : null}
          {Number(s.affiliateCuts) ? <div><dt>− Affiliate commission paid<small>taken from their sales for affiliates</small></dt><dd>−{money(s.affiliateCuts)}</dd></div> : null}
          <div className="is-total"><dt>Total made</dt><dd>{money(s.made)}</dd></div>
          {Number(s.heldForRefunds) ? <div><dt>− Held for refunds<small>cancelled events</small></dt><dd>−{money(s.heldForRefunds)}</dd></div> : null}
          {Number(s.otherDebits) ? <div><dt>− Other deductions</dt><dd>−{money(s.otherDebits)}</dd></div> : null}
          <div><dt>− Withdrawn<small>{money(s.withdrawnToBank)} reached their bank · {money(s.withdrawalFees)} transfer fees</small></dt><dd>−{money(s.withdrawn)}</dd></div>
          {Number(s.processing) ? <div><dt>− Processing<small>{plural(s.processingCount, "withdrawal")} on the way, already taken from the wallet</small></dt><dd>−{money(s.processing)}</dd></div> : null}
          <div className="is-total"><dt>Should be left</dt><dd>{money(s.expectedLeft)}</dd></div>
          <div><dt>Actually in the wallet</dt><dd>{money(s.left)}</dd></div>
        </dl>
        <p className={`aom-check ${s.addsUp ? "is-ok" : "is-bad"}`}>
          <Icon name={s.addsUp ? "checkCircle" : "alertTriangle"} size={15} />
          {s.addsUp
            ? "Matches the wallet to the kobo."
            : `The wallet is ${money(Math.abs(s.difference))} ${s.difference > 0 ? "more" : "less"} than the records explain. Usually an old manual payout or a wallet edited by hand. Check the withdrawals below.`}
        </p>

        {state.loading && <p className="aom-muted">Loading every record…</p>}
        {state.error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{state.error}</span></p>}

        {d && (
          <>
            <div className="aom-tabs" role="tablist">
              {tabs.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "is-on" : ""} onClick={() => setTab(t.id)}>
                  {t.label} <small>{t.count}</small>
                </button>
              ))}
              <button type="button" className="aom-csv" onClick={() => downloadCsv(`${slug}-${tab}.csv`, d[tab])} disabled={!d[tab].length}>
                <Icon name="arrowRight" size={14} /> Export CSV
              </button>
            </div>

            <div className="aom-table-wrap">
              {tab === "withdrawals" && (d.withdrawals.length ? (
                <table className="aom-table">
                  <thead><tr><th>Date</th><th>Status</th><th>How</th><th>Bank</th><th className="is-num">From wallet</th><th className="is-num">To bank</th></tr></thead>
                  <tbody>
                    {d.withdrawals.map((w) => (
                      <tr key={w.id} className={w.counted === "not counted" ? "is-muted" : ""}>
                        <td>{when(w.date)}</td>
                        <td>{w.status}<small>{w.counted === "not counted" ? "not counted (refunded / never sent)" : w.counted}</small></td>
                        <td>{w.channel || "—"}{w.paystackReference ? <small><code>{w.paystackReference}</code></small> : null}</td>
                        <td>{w.bank || "—"}{w.accountLast4 ? <small>····{w.accountLast4}</small> : null}</td>
                        <td className="is-num">{money(w.amount)}</td>
                        <td className="is-num">{money(w.toBank)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="aom-muted">No withdrawals yet.</p>)}

              {tab === "sales" && (d.sales.length ? (
                <table className="aom-table">
                  <thead><tr><th>Date</th><th>Reference</th><th>Event</th><th>Buyer</th><th className="is-num">Guest paid</th><th className="is-num">Organizer earned</th></tr></thead>
                  <tbody>
                    {d.sales.map((p) => (
                      <tr key={p.reference}>
                        <td>{when(p.date)}</td>
                        <td><code>{p.reference}</code><small>{p.kind}</small></td>
                        <td>{p.event || "—"}<small>{p.quantity} × {p.ticketType || "ticket"}</small></td>
                        <td>{p.buyer || "—"}</td>
                        <td className="is-num">{money(p.paidByGuest)}</td>
                        <td className="is-num">{money(p.earned)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot><tr><td colSpan={5}>Total ticket earnings</td><td className="is-num">{money(s.ticketEarnings)}</td></tr></tfoot>
                </table>
              ) : <p className="aom-muted">No ticket sales yet.</p>)}

              {tab === "adjustments" && (d.adjustments.length ? (
                <table className="aom-table">
                  <thead><tr><th>Date</th><th>What</th><th>Reference</th><th className="is-num">Amount</th></tr></thead>
                  <tbody>
                    {d.adjustments.map((a) => (
                      <tr key={a.reference}>
                        <td>{when(a.date)}</td>
                        <td>{KIND_LABEL[a.kind] || a.kind}<small>{a.description}</small></td>
                        <td><code>{a.reference}</code></td>
                        <td className={`is-num ${a.sign < 0 ? "" : "is-in"}`}>{a.sign < 0 ? "−" : "+"}{money(a.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="aom-muted">No commissions, affiliate cuts or refund holds.</p>)}
            </div>
            <p className="aom-muted">Times are Lagos time. Withdrawal references can be searched in the Paystack dashboard.</p>
          </>
        )}
      </div>
    </div>
  );
}
