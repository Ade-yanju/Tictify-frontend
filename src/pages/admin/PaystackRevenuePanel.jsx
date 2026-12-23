/* ═══════════════════════════════════════════════════════════
   PaystackRevenuePanel.jsx — live, reconciled money figures
   Five headline figures + settlements to the owner, a breakdown that
   provably adds back up to what Paystack collected, the Paystack fee
   detail, payouts split Paystack vs manual, and settlements.
   Refreshes itself every 30s while the tab is visible.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useRef, useState } from "react";
import Icon from "../../components/Icon";
import { Skeleton } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";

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

export default function PaystackRevenuePanel({ from = "", to = "", refreshSignal = 0 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [showUnmatched, setShowUnmatched] = useState(false);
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
        <div className="psr-skel"><Skeleton blocks={[96, 96, 96, 96, 96, 96]} /></div>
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
  const rangeText = `${day(data.historyFrom)} → ${data.range?.to ? day(data.range.to) : "now"}`;
  const margin = Number(fees.processingFeeMargin || 0);

  const breakdown = [
    { label: "Ticket revenue (owed to organizers)", value: parts.ticketRevenue, note: `${plural(c.ticketOrders, "order")}${c.completedInstallmentPlans ? ` + ${plural(c.completedInstallmentPlans, "completed installment plan")}` : ""}` },
    { label: "Tictify fee", value: parts.tictifyFee, note: "₦50 + 2% per order" },
    { label: "Processing fee charged to guests", value: parts.processingFeesCharged, note: "pays Paystack's fee" },
    { label: "Installment deposits held", value: parts.installmentDepositsHeld, note: c.installmentPlansHeld ? `${plural(c.installmentPlansHeld, "plan")} not finished yet` : "", hideZero: true },
    { label: "Affiliate memberships", value: parts.affiliateMemberships, note: c.affiliateMembershipCount ? plural(c.affiliateMembershipCount, "sign-up") : "", hideZero: true },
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
        <Figure tone="in" label="Total revenue collected" value={h.totalCollected} note={`incl. Paystack & Tictify fees · ${plural(c.payments, "payment")}`} />
        <Figure label="Paystack fee" value={h.paystackFees} note="what Paystack actually deducted" />
        <Figure tone="brand" label="Tictify fee" value={h.tictifyFees} note="platform fee on orders" />
        <Figure label="Ticket revenue" value={h.ticketRevenue} note="face value of tickets sold" />
        <Figure tone="out" label="Paid to organizers" value={h.paidToOrganizers} note={`${plural(w.paidCount, "withdrawal")} · Paystack + manual`} />
        <Figure tone="owner" label={`Settled to ${s.owner || "Nelson"} · ${s.account || "Moniepoint"}`} value={h.settledToOwner} note={`${plural(s.settledCount, "settlement")}${s.pendingCount ? ` · ${money(s.pending)} pending` : ""}`} />
      </div>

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

          {/* ── Settlements ── */}
          <article className="psr-card is-owner">
            <h3>Settlements to {s.owner} · {s.account}</h3>
            <dl className="psr-rows">
              <div><dt>Settled<small>{plural(s.settledCount, "settlement")}</small></dt><dd>{money(s.settled)}</dd></div>
              {s.pendingCount ? <div className="is-muted"><dt>Pending<small>{plural(s.pendingCount, "settlement")}</small></dt><dd>{money(s.pending)}</dd></div> : null}
              {s.failedCount ? <div className="is-warn"><dt>Failed<small>{plural(s.failedCount, "settlement")}, money not sent</small></dt><dd>{money(s.failed)}</dd></div> : null}
              {s.toSubaccountsCount ? <div className="is-muted"><dt>To subaccounts<small>not {s.owner}'s account</small></dt><dd>{money(s.toSubaccounts)}</dd></div> : null}
            </dl>
          </article>
        </div>
      </div>
    </section>
  );
}

function Figure({ label, value, note, tone }) {
  return (
    <article className={`psr-figure ${tone ? `is-${tone}` : ""}`}>
      <span className="psr-figure-label">{label}</span>
      <strong>{money(value)}</strong>
      {note && <span className="psr-figure-note">{note}</span>}
    </article>
  );
}
