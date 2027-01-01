/* ═══════════════════════════════════════════════════════════
   PaystackRevenuePanel.jsx — live, reconciled money figures
   Five headline figures + settlements to the owner, a breakdown that
   provably adds back up to what Paystack collected, the Paystack fee
   detail, payouts split Paystack vs manual, and settlements.
   Refreshes itself every 30s while the tab is visible.
═══════════════════════════════════════════════════════════ */
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Icon from "../../components/Icon";
import { Skeleton } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import PaystackEvidence from "./PaystackEvidence";
import PaystackMoneyOutAudit from "./PaystackMoneyOutAudit";
import PaystackSettlementTimeline from "./PaystackSettlementTimeline";

const API = import.meta.env.VITE_API_URL || "";
const LIVE_EVERY_MS = 30_000;
const LAGOS = "Africa/Lagos";

const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);
const count = (v) => Number(v || 0).toLocaleString("en-NG");
const day = (v) => (v ? new Date(v).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: LAGOS }) : "—");
const clock = (v) => (v ? new Date(v).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: LAGOS }) : "");
const plural = (n, word) => `${count(n)} ${word}${Number(n) === 1 ? "" : "s"}`;

async function fetchRevenue({ from, to, refresh }) {
  const token = getToken();
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (refresh) params.set("refresh", "1");
  const response = await fetch(`${API}/api/admin/paystack-activity/revenue?${params}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Unable to load revenue figures");
  return body;
}

export default function PaystackRevenuePanel({ from = "", to = "", refreshSignal = 0, onShowAll }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showUnmatched, setShowUnmatched] = useState(false);
  const [showRecipients, setShowRecipients] = useState(false);
  const [evidence, setEvidence] = useState(null);
  const busy = useRef(false);

  const load = useCallback(async ({ refresh = false, quiet = false } = {}) => {
    if (busy.current) return;
    busy.current = true;
    if (quiet) setUpdating(true);
    else setLoading(true);
    try {
      const body = await fetchRevenue({ from, to, refresh });
      setData(body);
      setError("");
    } catch (loadError) {
      // Keep the last good figures on screen during a live refresh hiccup.
      setError(loadError.message || "Unable to load revenue figures");
    } finally {
      busy.current = false;
      setLoading(false);
      setUpdating(false);
    }
  }, [from, to]);

  // First load and whenever the range changes.
  useEffect(() => {
    const id = setTimeout(() => load(), 0);
    return () => clearTimeout(id);
  }, [load]);

  // The page's Refresh button forces fresh provider figures.
  useEffect(() => {
    if (!refreshSignal) return undefined;
    const id = setTimeout(() => load({ refresh: true, quiet: true }), 0);
    return () => clearTimeout(id);
  }, [refreshSignal, load]);

  // Live: poll while the tab is visible, and catch up when it comes back.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") load({ quiet: true }); };
    const id = setInterval(tick, LIVE_EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  if (loading && !data) {
    return (
      <section className="ds-panel psr" aria-busy="true" aria-label="Revenue figures">
        <div className="psr-head"><span className="psr-kicker">Money in and out</span></div>
        <div className="psr-skel"><Skeleton blocks={[96, 96, 96, 96, 96, 140]} /></div>
      </section>
    );
  }

  if (!data) {
    return (
      <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>Revenue figures: {error}</span></p>
    );
  }

  const h = data.headline || {};
  const c = data.collected || {};
  const parts = c.parts || {};
  const fees = data.paystackFees || {};
  const w = data.withdrawals || {};
  const s = data.settlements || {};
  const o = data.owner || {};
  const auto = o.autoSettled || {};
  const bal = o.fromBalance || {};
  const ownerName = o.name || s.owner || "Nelson";
  const rangeText = `${day(data.historyFrom)} → ${data.range?.to ? day(data.range.to) : "now"}`;
  const margin = Number(fees.processingFeeMargin || 0);
  const ledger = data.ledger || null;
  const prove = (kind, title, column, expected) => () => setEvidence({ kind, title, column, expected });

  const breakdown = [
    { label: "Ticket revenue (owed to organizers)", value: parts.ticketRevenue, note: `${plural(c.ticketOrders, "order")}${c.completedInstallmentPlans ? ` + ${plural(c.completedInstallmentPlans, "completed installment plan")}` : ""}` },
    { label: "Tictify fee", value: parts.tictifyFee, note: "₦50 + 2% per order" },
    { label: "Processing fee charged to guests", value: parts.processingFeesCharged, note: "pays Paystack's fee" },
    { label: "Installment deposits held", value: parts.installmentDepositsHeld, note: c.installmentPlansHeld ? `${plural(c.installmentPlansHeld, "plan")} not finished yet` : "", hideZero: true },
    { label: "Affiliate memberships", value: parts.affiliateMemberships, note: c.affiliateMembershipCount ? plural(c.affiliateMembershipCount, "sign-up") : "", hideZero: true },
    { label: "Billboard adverts", value: parts.advertBookings, note: c.advertBookingCount ? plural(c.advertBookingCount, "booking") : "", hideZero: true },
    { label: "Not matched to a Tictify record", value: parts.unmatched, note: c.unmatchedCount ? plural(c.unmatchedCount, "payment") : "", hideZero: true, warn: true },
    { label: "Difference vs Tictify records", value: parts.differenceVsRecords, note: "Paystack amount ≠ order record", hideZero: true, warn: true },
  ].filter((row) => !(row.hideZero && !Number(row.value)));

  return (
    <section className="ds-panel psr" aria-label="Revenue figures">
      <div className="psr-head">
        <div>
          <span className="psr-kicker">Money in and out</span>
          <h2 className="psr-title">{rangeText}</h2>
        </div>
        <span className={`psr-live ${error ? "is-stale" : ""}`} role="status" aria-live="polite">
          <span className="psr-dot" aria-hidden="true" />
          {error
            ? <>Live update failed — showing {clock(data.generatedAt)}</>
            : updating ? "Updating…" : <>Live · updated {clock(data.generatedAt)}</>}
        </span>
      </div>

      {(data.warnings || []).map((warning) => (
        <p key={warning} className="ds-alert is-warn" role="status"><Icon name="info" size={16} /><span>{warning}</span></p>
      ))}

      {/* ── The five figures, plus settlements ── */}
      <div className="psr-figures">
        <Figure tone="in" label="Total revenue collected" value={h.totalCollected} note={`incl. Paystack & Tictify fees · ${plural(c.payments, "payment")}`}
          onProve={prove("collected", "Total revenue collected", "amount", h.totalCollected)} proveText={`See the ${count(c.payments)} payments`} />
        <Figure label="Paystack fee" value={h.paystackFees} note="what Paystack actually deducted"
          onProve={prove("collected", "Paystack fee", "paystackFee", h.paystackFees)} proveText="See the fee on each payment" />
        <Figure tone="brand" label="Tictify fee" value={h.tictifyFees} note="platform fee on orders"
          onProve={prove("collected", "Tictify fee", "tictifyFee", h.tictifyFees)} proveText="See the fee on each order" />
        <Figure label="Ticket revenue" value={h.ticketRevenue} note="face value of tickets sold"
          onProve={prove("collected", "Ticket revenue", "ticketRevenue", h.ticketRevenue)} proveText="See each order" />
        <Figure tone="out" label="Paid to organizers" value={h.paidToOrganizers} note={`${plural(w.paidCount, "withdrawal")} · Paystack + manual`}
          onProve={prove("paidToOrganizers", "Paid to organizers", "amount", h.paidToOrganizers)} proveText={`See the ${count(w.paidCount)} withdrawals`} />
      </div>

      {/* ── Money linked to the owner: two kinds, kept apart ── */}
      <section className="psr-owner" aria-label={`Money linked to ${ownerName}`}>
        <div className="psr-owner-head">
          <h3>Linked to {ownerName}</h3>
          <p>Two different ways settled money reached {ownerName}, kept separate.</p>
        </div>
        <div className="psr-owner-grid">
          <article className="psr-owner-kind">
            <span className="psr-figure-label">1 · Auto-settled to {auto.account || s.account || "Moniepoint"}</span>
            <strong>{money(auto.amount)}</strong>
            <p>Paystack paid this straight to the settlement account linked to {ownerName}. No transfer was started.</p>
            <dl className="psr-rows">
              <div><dt>Settlements paid</dt><dd>{count(auto.count)}</dd></div>
              {auto.pendingCount ? <div className="is-muted"><dt>Pending settlement<small>{plural(auto.pendingCount, "settlement")}, not counted yet</small></dt><dd>{money(auto.pending)}</dd></div> : null}
              {s.failedCount ? <div className="is-warn"><dt>Failed settlement<small>money not sent</small></dt><dd>{money(s.failed)}</dd></div> : null}
              {auto.intoBalanceCount ? <div className="is-muted"><dt>Settled into the Paystack balance<small>{plural(auto.intoBalanceCount, "settlement")}: Paystack's ledger shows it stayed in Paystack, so it isn't counted here</small></dt><dd>{money(auto.intoBalance)}</dd></div> : null}
            </dl>
            <button type="button" className="psr-prove" onClick={prove("autoSettled", `Auto-settled to ${auto.account || s.account || "Moniepoint"}`, "amount", auto.amount)}>
              See the {count(auto.count)} settlements and the payments inside each <Icon name="arrowRight" size={13} />
            </button>
          </article>
          <article className="psr-owner-kind">
            <span className="psr-figure-label">2 · Transferred from the Paystack balance</span>
            <strong>{money(bal.amount)}</strong>
            <p>Settled into the Paystack balance first, then sent out by a transfer someone started. Organizer withdrawals are not included.</p>
            <dl className="psr-rows">
              <div><dt>Transfers paid<small>{bal.fees ? `Paystack transfer fees ${money(bal.fees)}` : ""}</small></dt><dd>{count(bal.count)}</dd></div>
              {bal.pendingCount ? <div className="is-muted"><dt>Pending transfers<small>{plural(bal.pendingCount, "transfer")}, not counted yet</small></dt><dd>{money(bal.pending)}</dd></div> : null}
              {bal.failedCount ? <div className="is-warn"><dt>Failed or reversed<small>money did not leave</small></dt><dd>{money(bal.failed)}</dd></div> : null}
            </dl>
            <button type="button" className="psr-prove" onClick={prove("fromBalance", "Transferred from the Paystack balance", "amount", bal.amount)}>
              See the {count(bal.count)} transfers <Icon name="arrowRight" size={13} />
            </button>
            {(bal.recipients || []).length ? (
              <>
                <button type="button" className="psr-toggle" onClick={() => setShowRecipients((v) => !v)} aria-expanded={showRecipients}>
                  {showRecipients ? "Hide" : "Show"} who received it ({count(bal.recipients.length)})
                </button>
                {showRecipients && (
                  <ul className="psr-list">
                    {bal.recipients.map((r) => (
                      <li key={r.recipient}><span><b className="psr-org">{r.recipient}</b></span><span>{plural(r.count, "transfer")}</span><b>{money(r.amount)}</b></li>
                    ))}
                  </ul>
                )}
              </>
            ) : null}
          </article>
        </div>
        <dl className="psr-rows psr-owner-total">
          <div className="is-total"><dt>Total linked to {ownerName}<small>1 + 2, paid only</small></dt><dd>{money(o.total)}</dd></div>
          {o.stillInBalance != null ? <div className="is-muted"><dt>Still in the Paystack balance<small>settled, waiting for a transfer — live</small></dt><dd>{money(o.stillInBalance)}</dd></div> : null}
        </dl>
      </section>

      <PaystackSettlementTimeline timeline={data.settlementTimeline} rangeLabel={rangeText} onShowAll={onShowAll} />

      <PaystackMoneyOutAudit audit={data.moneyOut} rangeLabel={rangeText} />

      <div className="psr-grid">
        {/* ── Breakdown that adds up ── */}
        <article className="psr-card">
          <h3>How the {money(c.total)} collected breaks down</h3>
          <dl className="psr-rows">
            {breakdown.map((row) => (
              <div key={row.label} className={row.warn ? "is-warn" : ""}>
                <dt>{row.label}{row.note && <small>{row.note}</small>}</dt>
                <dd>{money(row.value)}</dd>
              </div>
            ))}
            <div className="is-total">
              <dt>Total collected by Paystack</dt>
              <dd>{money(c.total)}</dd>
            </div>
          </dl>
          <p className={`psr-check ${c.partsAddUp ? "is-ok" : "is-bad"}`}>
            <Icon name={c.partsAddUp ? "checkCircle" : "alertTriangle"} size={15} />
            {c.partsAddUp ? "Adds up exactly, to the kobo." : "These parts do not add up — refresh, and report this if it stays."}
          </p>
          {c.recoveredOrders ? (
            <p className="psr-note">{plural(c.recoveredOrders, "order")} had no checkout record and was rebuilt from Paystack; the whole payment is booked as ticket revenue with no fee split.</p>
          ) : null}
          {c.unmatchedCount ? (
            <>
              <button type="button" className="psr-toggle" onClick={() => setShowUnmatched((v) => !v)} aria-expanded={showUnmatched}>
                {showUnmatched ? "Hide" : "Show"} unmatched payments ({count(c.unmatchedCount)})
              </button>
              {showUnmatched && (
                <ul className="psr-list">
                  {(c.unmatchedPayments || []).map((p) => (
                    <li key={p.reference}><code>{p.reference}</code><span>{day(p.paidAt)} · {p.customerEmail || "no email"}</span><b>{money(p.amount)}</b></li>
                  ))}
                </ul>
              )}
            </>
          ) : null}
        </article>

        <div className="psr-stack">
          {/* ── Paystack fee ── */}
          <article className="psr-card">
            <h3>Paystack fee</h3>
            <dl className="psr-rows">
              <div><dt>Total Paystack fee<small>all successful payments</small></dt><dd>{money(fees.total)}</dd></div>
              <div><dt>On ticket payments</dt><dd>{money(fees.onTicketPayments)}</dd></div>
              <div className={margin < 0 ? "is-warn" : ""}>
                <dt>Processing fee {margin < 0 ? "shortfall" : "margin"}<small>charged to guests − Paystack's fee</small></dt>
                <dd>{margin < 0 ? "−" : ""}{money(Math.abs(margin))}</dd>
              </div>
            </dl>
          </article>

          {/* ── Paid to organizers ── */}
          <article className="psr-card">
            <h3>Paid to organizers</h3>
            <dl className="psr-rows">
              <div><dt>Through Paystack<small>{plural(w.viaPaystack?.count, "transfer")}</small></dt><dd>{money(w.viaPaystack?.amountToBank)}</dd></div>
              <div><dt>Paid manually<small>{plural(w.manual?.count, "payout")} outside Paystack</small></dt><dd>{money(w.manual?.amountToBank)}</dd></div>
              <div className="is-total"><dt>Total paid to banks</dt><dd>{money(w.paidToBank)}</dd></div>
              {w.unconfirmed?.count ? <div className="is-warn"><dt>Not counted — needs review<small>{plural(w.unconfirmed.count, "withdrawal")} marked paid with no sign the money left · settle in Organizers</small></dt><dd>{money(w.unconfirmed.amountToBank)}</dd></div> : null}
              {w.inFlight?.count ? <div className="is-muted"><dt>Still processing<small>{plural(w.inFlight.count, "withdrawal")}, not counted yet</small></dt><dd>{money(w.inFlight.amountToBank)}</dd></div> : null}
              {(Number(w.viaPaystack?.fees) + Number(w.manual?.fees)) > 0 ? <div className="is-muted"><dt>Withdrawal fees kept<small>₦100 per payout</small></dt><dd>{money(Number(w.viaPaystack?.fees || 0) + Number(w.manual?.fees || 0))}</dd></div> : null}
            </dl>
            {w.manual?.count ? (
              <>
                <button type="button" className="psr-toggle" onClick={() => setShowManual((v) => !v)} aria-expanded={showManual}>
                  {showManual ? "Hide" : "Show"} manual payouts ({count(w.manual.count)})
                </button>
                {showManual && (
                  <ul className="psr-list">
                    {(w.manual.items || []).map((m) => (
                      <li key={m.id}>
                        <span><b className="psr-org">{m.organizer}</b>{m.bankName ? ` · ${m.bankName}` : ""}{m.accountLast4 ? ` ····${m.accountLast4}` : ""}</span>
                        <span>{day(m.paidAt)} · stored as {m.storedStatus}</span>
                        <b>{money(m.amountToBank)}</b>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : null}
          </article>

        </div>
      </div>

      {ledger && ledger.entries ? (
        <article className="psr-card psr-ledger">
          <h3>Where the Paystack balance money came from and went</h3>
          <p className="psr-note">Straight from Paystack's own balance ledger: every naira that entered or left the balance, grouped by Paystack's own label. No Tictify numbers are used here, so this is the independent check on everything above.</p>
          <dl className="psr-rows">
            <div><dt>Balance at the start<small>{day(ledger.firstAt)}</small></dt><dd>{money(ledger.opening)}</dd></div>
            {(ledger.categories || []).map((g) => (
              <Fragment key={g.label}>
                {g.inCount ? <div><dt>+ {g.label}<small>{count(g.inCount)} {g.inCount === 1 ? "entry" : "entries"} in</small></dt><dd className="psr-in">+{money(g.in)}</dd></div> : null}
                {g.outCount ? <div><dt>− {g.label}<small>{count(g.outCount)} {g.outCount === 1 ? "entry" : "entries"} out</small></dt><dd className="psr-out">−{money(g.out)}</dd></div> : null}
              </Fragment>
            ))}
            <div className="is-total"><dt>Balance at the end<small>{day(ledger.lastAt)}</small></dt><dd>{money(ledger.closing)}</dd></div>
            {ledger.liveBalance != null ? <div className="is-muted"><dt>Live balance right now<small>from Paystack's balance endpoint</small></dt><dd>{money(ledger.liveBalance)}</dd></div> : null}
          </dl>
          <p className={`psr-check ${ledger.addsUp && !ledger.chainBreaks ? "is-ok" : "is-bad"}`}>
            <Icon name={ledger.addsUp && !ledger.chainBreaks ? "checkCircle" : "alertTriangle"} size={15} />
            {ledger.addsUp && !ledger.chainBreaks
              ? `Start + everything in − everything out = end, to the kobo, across all ${count(ledger.entries)} entries.`
              : `${ledger.chainBreaks ? `${plural(ledger.chainBreaks, "gap")} in Paystack's running balance. ` : ""}The ledger does not chain — some entries may be missing; refresh.`}
          </p>
          <button type="button" className="psr-prove" onClick={prove("ledger", "Paystack balance ledger", "amount", Math.round((Number(ledger.totalIn) - Number(ledger.totalOut)) * 100) / 100)}>
            See all {count(ledger.entries)} ledger entries <Icon name="arrowRight" size={13} />
          </button>
        </article>
      ) : null}

      {evidence && <PaystackEvidence {...evidence} from={from} to={to} onClose={() => setEvidence(null)} />}
    </section>
  );
}

function Figure({ label, value, note, tone, onProve, proveText }) {
  return (
    <article className={`psr-figure ${tone ? `is-${tone}` : ""}`}>
      <span className="psr-figure-label">{label}</span>
      <strong>{money(value)}</strong>
      {note && <span className="psr-figure-note">{note}</span>}
      {onProve && <button type="button" className="psr-prove" onClick={onProve}>{proveText || "See the records"} <Icon name="arrowRight" size={13} /></button>}
    </article>
  );
}
