/* ═══════════════════════════════════════════════════════════
   PaystackSettlementTimeline.jsx — when Paystack paid money straight
   to the settlement account (Nelson's Moniepoint), when that stopped
   and money stayed in the Paystack balance, and what left in each
   period. Each settlement's destination is proved by Paystack's
   balance ledger; each payment is matched to the first settlement
   after it.
   Data: revenue endpoint → settlementTimeline
   (services/settlementTimeline.service.js)
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import Icon from "../../components/Icon";

const LAGOS = "Africa/Lagos";
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);
const count = (v) => Number(v || 0).toLocaleString("en-NG");
const when = (v) => (v ? new Date(v).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: LAGOS }) : "—");
const day = (v) => (v ? new Date(v).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: LAGOS }) : "—");
const plural = (n, word) => `${count(n)} ${word}${Number(n) === 1 ? "" : "s"}`;
const DAY = 24 * 60 * 60 * 1000;

function csv(rows, columns, name) {
  const cell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const text = [columns.map(([, label]) => cell(label)).join(","), ...rows.map((r) => columns.map(([key]) => cell(typeof key === "function" ? key(r) : r[key])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Period({ p, account, owner, ongoing }) {
  const bank = p.kind === "bank";
  return (
    <li className={`pst-period is-${p.kind}`}>
      <div className="pst-period-head">
        <span className="pst-dot" aria-hidden="true" />
        <div>
          <b>{bank ? `Paystack paid out to ${account}` : "Money stayed in the Paystack balance"}</b>
          <small>
            {day(p.from)} → {ongoing ? "now" : day(p.to)}
            {" · "}{plural(p.payments, "payment")} collected
            {bank && p.lastSettlementAt ? ` · last settlement ${when(p.lastSettlementAt)}` : ""}
          </small>
        </div>
        <span className="pst-owner"><small>{owner}'s</small><b>{money(p.ownerTotal)}</b></span>
      </div>
      <dl className="pst-figures">
        <div><dt>Collected</dt><dd>{money(p.collected)}</dd></div>
        <div className={Number(p.settledToBank) ? "is-owner" : ""}><dt>Settled to {account}</dt><dd>{money(p.settledToBank)}<small>{plural(p.settledToBankCount, "settlement")}</small></dd></div>
        {Number(p.settledToBalanceCount) > 0 && <div><dt>Settled into the balance</dt><dd>{money(p.settledToBalance)}<small>{plural(p.settledToBalanceCount, "settlement")}, stayed in Paystack</small></dd></div>}
        <div><dt>Paid to organizers</dt><dd>{money(p.toOrganizers)}<small>{plural(p.toOrganizersCount, "transfer")}</small></dd></div>
        <div className={Number(p.toOwner) ? "is-owner" : ""}><dt>Transfers with no withdrawal ({owner})</dt><dd>{money(p.toOwner)}<small>{plural(p.toOwnerCount, "transfer")}</small></dd></div>
      </dl>
    </li>
  );
}

export default function PaystackSettlementTimeline({ timeline, rangeLabel = "", onShowAll }) {
  const [showRows, setShowRows] = useState(false);
  if (!timeline) return null;
  const account = timeline.settlementAccount || "Moniepoint";
  const owner = timeline.ownerName || "Nelson";
  const periods = timeline.periods || [];
  const totals = timeline.totals || {};
  const slug = rangeLabel.replace(/[^0-9a-z]+/gi, "-").toLowerCase();
  const first = periods[0];
  // Bank settlement was already running when the range starts: it began earlier.
  const startedEarlier = first?.kind === "bank" && timeline.rangeFrom
    && new Date(first.from) - new Date(timeline.rangeFrom) <= (timeline.gapDays || 7) * DAY;
  const milestones = (timeline.milestones || []).filter((m) => m.date);

  return (
    <article className="psr-card pst" aria-label="Settlement timeline">
      <h3>When settlement to {account} started and stopped</h3>
      <p className="psr-note">
        Paystack's balance ledger shows where each settlement went: a settlement the ledger credits to the balance stayed
        in Paystack; any other settlement was paid to {account}. Each payment is matched to the first settlement after it
        (within {timeline.gapDays} days). No Paystack settlement within that time means the money stayed in the balance.
      </p>

      <div className="pma-totals">
        <div>
          <span>{owner}'s, all periods</span>
          <b>{money(totals.ownerTotal)}</b>
          <small>{money(totals.settledToBank)} settled to {account} ({plural(totals.settledToBankCount, "settlement")}) + {money(totals.toOwner)} in transfers with no withdrawal</small>
        </div>
        <div className={timeline.currentMode === "kept" ? "" : "is-good"}>
          <span>Right now</span>
          <b className="pst-mode">{timeline.currentMode === "kept" ? "Money stays in Paystack" : timeline.currentMode === "bank" ? `Paying out to ${account}` : "No payments yet"}</b>
          <small>
            {timeline.lastBankPeriodEnd ? `Last settlement period to ${account} ended ${when(timeline.lastBankPeriodEnd)}` : `No settlement to ${account} in this range`}
            {Number(totals.settledToBalanceCount) ? ` · ${plural(totals.settledToBalanceCount, "settlement")} (${money(totals.settledToBalance)}) went into the balance and aren't counted as ${owner}'s` : ""}
          </small>
        </div>
      </div>

      {startedEarlier && (
        <p className="psr-note pst-warn">
          Settlement to {account} was already running on the first day of this range, so it started earlier.
          {onShowAll && <> <button type="button" className="psr-toggle" onClick={onShowAll}>Show everything Paystack keeps</button></>}
        </p>
      )}
      {timeline.bankAfterSwitch?.count > 0 && (
        <p className="psr-note pst-warn">
          {plural(timeline.bankAfterSwitch.count, "settlement")} ({money(timeline.bankAfterSwitch.amount)}) went to {account} after money had started
          staying in Paystack. Paystack does this on its own when no transfer is made for 90 days, or when the payout setting is switched back.
        </p>
      )}

      {milestones.length > 0 && (
        <dl className="psr-rows pst-milestones">
          {milestones.map((m) => (
            <div key={m.key}>
              <dt>{m.label}{m.settlementId !== undefined && m.settlementId !== "" ? <small>Settlement #{m.settlementId}{m.amount != null ? ` · ${money(m.amount)}` : ""}</small> : null}</dt>
              <dd>{when(m.date)}</dd>
            </div>
          ))}
        </dl>
      )}

      {periods.length > 0 ? (
        <ol className="pst-periods">
          {periods.map((p, i) => <Period key={p.number} p={p} account={account} owner={owner} ongoing={i === periods.length - 1} />)}
        </ol>
      ) : (
        <p className="psr-note">No payments or settlements in this range.</p>
      )}

      {timeline.settlements?.length > 0 && (
        <div className="pma-section">
          <button type="button" className="pma-section-head" onClick={() => setShowRows((v) => !v)} aria-expanded={showRows}>
            <span><b>Every settlement and where it went</b><small>With the ledger evidence for each one</small></span>
            <span className="pma-chev">{plural(timeline.settlements.length, "settlement")} <Icon name="chevronDown" size={15} /></span>
          </button>
          {showRows && (
            <div className="pma-section-body">
              <button type="button" className="psr-toggle" onClick={() => csv(timeline.settlements, [[(r) => when(r.date), "Date"], ["settlementId", "Paystack settlement id"], ["amount", "Amount"], [(r) => (r.destination === "balance" ? "Paystack balance" : account), "Went to"], ["period", "Period"], ["evidence", "Evidence"]], `paystack-settlements-${slug}.csv`)}>Download CSV</button>
              <ul className="psr-list">
                {timeline.settlements.map((s) => (
                  <li key={s.settlementId}>
                    <span><b className="psr-org">Settlement #{s.settlementId}</b> · {when(s.date)} · period {s.period}</span>
                    <span>{s.destination === "balance" ? "Stayed in the Paystack balance" : `Paid to ${account}`} — {s.evidence}</span>
                    <b>{money(s.amount)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
