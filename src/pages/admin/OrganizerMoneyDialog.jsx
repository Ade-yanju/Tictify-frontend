/* ═══════════════════════════════════════════════════════════
   OrganizerMoneyDialog.jsx — one organizer: made, withdrawn, left
   Loads /api/admin/organizers/:id/money and shows the three figures,
   how "made" is built, the check against the live wallet, and every
   record behind it: ticket sales, withdrawals, wallet adjustments.
   Each list exports to CSV.
═══════════════════════════════════════════════════════════ */
import { Fragment, useEffect, useState } from "react";
import Icon from "../../components/Icon";
import { getToken } from "../../services/authService";

const API = import.meta.env.VITE_API_URL || "";
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);
const when = (v) => (v ? new Date(v).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) : "—");
const plural = (n, w) => `${Number(n || 0).toLocaleString("en-NG")} ${w}${Number(n) === 1 ? "" : "s"}`;

const COUNTED_LABEL = { withdrawn: "Withdrawn", processing: "Processing", review: "Needs review", none: "Not counted" };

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

export default function OrganizerMoneyDialog({ organizer, onClose, onChanged }) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [tab, setTab] = useState("withdrawals");
  const [reloadKey, setReloadKey] = useState(0);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let live = true;
    const token = getToken();
    fetch(`${API}/api/admin/organizers/${encodeURIComponent(organizer._id)}/money`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then(async (res) => { const body = await res.json().catch(() => ({})); if (!res.ok) throw new Error(body.message || "Unable to load"); return body; })
      .then((data) => { if (live) setState({ loading: false, error: "", data }); })
      .catch((error) => { if (live) setState({ loading: false, error: error.message, data: null }); });
    return () => { live = false; };
  }, [organizer._id, reloadKey]);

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
    // One row per order; an order can hold several tickets (one QR admits them all)
    { id: "sales", label: "Orders", count: d?.sales.length },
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
          <div className="aom-fig is-made"><span>Total made</span><b>{money(s.made)}</b><small>{plural(organizer.ticketsSold, "ticket")}{d ? ` in ${plural(d.sales.length, "order")}` : " sold"}</small></div>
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
          {Number(s.notCounted) ? <div className="is-review"><dt>Not counted — needs review<small>{plural(s.notCountedCount, "withdrawal")} marked paid, but nothing shows the money left. Settle {s.notCountedCount === 1 ? "it" : "them"} below.</small></dt><dd>{money(s.notCounted)}</dd></div> : null}
          <div className="is-total"><dt>Should be left</dt><dd>{money(s.expectedLeft)}</dd></div>
          <div><dt>Actually in the wallet</dt><dd>{money(s.left)}</dd></div>
        </dl>
        {s.overWithdrawn && (
          <p className="aom-check is-bad"><Icon name="alertTriangle" size={15} /> Paystack-confirmed payouts are larger than what the sales records show they made. Some of their sales are missing from the records — check their events' payments.</p>
        )}
        <p className={`aom-check ${s.addsUp ? "is-ok" : "is-bad"}`}>
          <Icon name={s.addsUp ? "checkCircle" : "alertTriangle"} size={15} />
          {s.addsUp
            ? "Matches the wallet to the kobo."
            : `The wallet is ${money(Math.abs(s.difference))} ${s.difference > 0 ? "more" : "less"} than the records explain. Usually an old manual payout or a wallet edited by hand. Check the withdrawals below.`}
        </p>

        {notice && <p className="ds-alert is-good" role="status"><Icon name="checkCircle" size={16} /><span>{notice}</span></p>}
        {!recording ? (
          <button type="button" className="aom-record-open" onClick={() => { setRecording(true); setNotice(""); }}>
            <Icon name="plusCircle" size={15} /> Record a payout made outside Tictify
          </button>
        ) : (
          <ManualPayoutForm
            organizer={organizer}
            balance={s.left}
            onCancel={() => setRecording(false)}
            onDone={(message) => { setRecording(false); setNotice(message); setTab("withdrawals"); setReloadKey((n) => n + 1); onChanged?.(); }}
          />
        )}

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
                  <thead><tr><th>Date</th><th>Counted as</th><th>How</th><th>Bank</th><th className="is-num">From wallet</th><th className="is-num">To bank</th></tr></thead>
                  <tbody>
                    {d.withdrawals.map((w) => (
                      <Fragment key={w.id}>
                      <tr className={w.counted === "none" ? "is-muted" : w.counted === "review" ? "is-review" : ""}>
                        <td>{when(w.date)}</td>
                        <td>
                          <span className={`aom-counted is-${w.counted}`}>{COUNTED_LABEL[w.counted] || w.counted}</span>
                          <small>{w.reason}</small>
                          {w.note ? <small>{w.note}</small> : null}
                        </td>
                        <td>{w.channel || "—"}{w.paystackReference ? <small><code>{w.paystackReference}</code></small> : null}</td>
                        <td>{w.bank || "—"}{w.accountLast4 ? <small>····{w.accountLast4}</small> : null}</td>
                        <td className="is-num">{money(w.amount)}</td>
                        <td className="is-num">{money(w.toBank)}</td>
                      </tr>
                      {w.canReconcile && (
                        <tr className="aom-settle-row">
                          <td colSpan={6}>
                            <SettleWithdrawal withdrawal={w} balance={s.left}
                              onDone={(message) => { setNotice(message); setReloadKey((n) => n + 1); onChanged?.(); }} />
                          </td>
                        </tr>
                      )}
                      </Fragment>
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
              ) : <p className="aom-muted">No orders yet.</p>)}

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

/* Record a payout made by hand (bank app). The server debits the wallet in
   the same transaction, so it shows on the organizer's account and can't be
   withdrawn again. Two steps: fill in, then confirm. */
function ManualPayoutForm({ organizer, balance, onCancel, onDone }) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const [form, setForm] = useState({ amount: "", paidAt: today, bankName: "", accountLast4: "", note: "" });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const amount = Math.round(Number(form.amount) * 100) / 100;
  const tooMuch = amount > Number(balance || 0);
  const valid = amount > 0 && !tooMuch && form.note.trim().length >= 3 && form.paidAt;
  const set = (key) => (e) => { setForm((f) => ({ ...f, [key]: e.target.value })); setConfirming(false); setError(""); };

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const token = getToken();
      const res = await fetch(`${API}/api/admin/organizers/${encodeURIComponent(organizer._id)}/manual-payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ ...form, amount, paidAt: `${form.paidAt}T12:00:00+01:00` }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || "Could not record the payout");
      onDone(`Recorded ${money(amount)} and deducted it from ${organizer.name || "the organizer"}'s wallet. New balance: ${money(body.balanceAfter)}. They have been notified.`);
    } catch (err) {
      setError(err.message);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="aom-record" onSubmit={(e) => { e.preventDefault(); if (valid) setConfirming(true); }}>
      <p className="aom-record-lead">
        Use this only for money already sent to {organizer.name || "this organizer"} outside Tictify (e.g. from a bank app).
        It is deducted from their wallet ({money(balance)} now) and appears in their withdrawal history.
      </p>
      <div className="aom-record-grid">
        <label><span>Amount paid (₦)</span><input type="number" min="0.01" step="0.01" inputMode="decimal" value={form.amount} onChange={set("amount")} required /></label>
        <label><span>Date paid</span><input type="date" max={today} value={form.paidAt} onChange={set("paidAt")} required /></label>
        <label><span>Bank</span><input type="text" maxLength={80} value={form.bankName} onChange={set("bankName")} placeholder="e.g. Access Bank" /></label>
        <label><span>Account (last 4)</span><input type="text" inputMode="numeric" maxLength={4} value={form.accountLast4} onChange={set("accountLast4")} placeholder="4410" /></label>
        <label className="is-wide"><span>How it was paid (required)</span><input type="text" maxLength={240} value={form.note} onChange={set("note")} placeholder="e.g. Moniepoint app transfer, ref 0123ABC, 12 Mar" required /></label>
      </div>
      {tooMuch && <p className="aom-record-err">That is more than the {money(balance)} in their wallet, so it can't be recorded.</p>}
      {error && <p className="aom-record-err" role="alert">{error}</p>}
      {confirming ? (
        <div className="aom-record-confirm">
          <p><Icon name="alertTriangle" size={15} /> Deduct <b>{money(amount)}</b> from {organizer.name || "this organizer"}'s wallet? Their balance becomes <b>{money(Number(balance || 0) - amount)}</b>. This can't be undone here.</p>
          <div className="aom-record-actions">
            <button type="button" className="ds-btn is-secondary" onClick={() => setConfirming(false)} disabled={busy}>Back</button>
            <button type="button" className="ds-btn is-primary" onClick={submit} disabled={busy}>{busy ? "Recording…" : "Yes, record and deduct"}</button>
          </div>
        </div>
      ) : (
        <div className="aom-record-actions">
          <button type="button" className="ds-btn is-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="ds-btn is-primary" disabled={!valid}>Continue</button>
        </div>
      )}
    </form>
  );
}

/* Settle one unconfirmed withdrawal. "Not paid" closes it with no wallet
   change; "Paid" deducts it from the wallet now (it never was). */
function SettleWithdrawal({ withdrawal, balance, onDone }) {
  const [choice, setChoice] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const amount = Number(withdrawal.amount || 0);
  const canDeduct = amount <= Number(balance || 0);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const token = getToken();
      const res = await fetch(`${API}/api/admin/withdrawals/${encodeURIComponent(withdrawal.id)}/reconcile`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ decision: choice, note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || "Could not settle this withdrawal");
      onDone(choice === "paid"
        ? `Recorded ${money(amount)} as paid and deducted it from the wallet. New balance: ${money(body.balanceAfter)}.`
        : `Closed the ${money(amount)} request as not paid. The wallet was not changed.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!choice) {
    return (
      <div className="aom-settle">
        <span>Check your bank records, then settle this request:</span>
        <button type="button" className="ds-btn is-secondary" onClick={() => setChoice("not_paid")}>It wasn't paid</button>
        <button type="button" className="ds-btn is-secondary" onClick={() => setChoice("paid")} disabled={!canDeduct} title={canDeduct ? "" : "The wallet doesn't hold this amount"}>It was paid — deduct {money(amount)}</button>
      </div>
    );
  }
  return (
    <div className="aom-settle is-open">
      <p>
        {choice === "paid"
          ? <>Deduct <b>{money(amount)}</b> from the wallet ({money(balance)} → <b>{money(Number(balance || 0) - amount)}</b>) and record it as paid?</>
          : <>Close this <b>{money(amount)}</b> request as <b>not paid</b>? The wallet is not changed and it stops showing as a payout.</>}
      </p>
      <input type="text" maxLength={240} value={note} onChange={(e) => setNote(e.target.value)} placeholder="How you checked (e.g. not on Moniepoint statement, Mar–Apr)" aria-label="How you checked" />
      {error && <p className="aom-record-err" role="alert">{error}</p>}
      <div className="aom-record-actions">
        <button type="button" className="ds-btn is-secondary" onClick={() => { setChoice(""); setError(""); }} disabled={busy}>Back</button>
        <button type="button" className="ds-btn is-primary" onClick={submit} disabled={busy || note.trim().length < 3}>{busy ? "Saving…" : "Confirm"}</button>
      </div>
    </div>
  );
}
