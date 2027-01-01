/* ═══════════════════════════════════════════════════════════
   PaystackMoneyOutAudit.jsx — where every naira that left the
   Paystack account went, from Paystack's own records only.
   Shows what is already counted as the owner's, then every way money
   can leave WITHOUT being counted as theirs:
     · organizer payouts Paystack sent to a different account
     · transfer debits in the balance ledger missing from the transfer list
     · ledger debits bigger than the transfer plus its fee
   and every destination account with what it received.
   Data: revenue endpoint → moneyOut (services/moneyOutAudit.service.js)
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import Icon from "../../components/Icon";

const LAGOS = "Africa/Lagos";
const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);
const count = (v) => Number(v || 0).toLocaleString("en-NG");
const when = (v) => (v ? new Date(v).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: LAGOS }) : "—");
const plural = (n, word) => `${count(n)} ${word}${Number(n) === 1 ? "" : "s"}`;

function csv(rows, columns, name) {
  const cell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const text = [columns.map(([, label]) => cell(label)).join(","), ...rows.map((r) => columns.map(([key]) => cell(typeof key === "function" ? key(r) : r[key])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Section({ title, note, tone, children, open: startOpen = false, rows = 0 }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className={`pma-section ${tone ? `is-${tone}` : ""}`}>
      <button type="button" className="pma-section-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span><b>{title}</b>{note && <small>{note}</small>}</span>
        <span className="pma-chev">{rows ? plural(rows, "record") : ""} <Icon name="chevronDown" size={15} /></span>
      </button>
      {open && <div className="pma-section-body">{children}</div>}
    </div>
  );
}

export default function PaystackMoneyOutAudit({ audit, rangeLabel = "" }) {
  if (!audit) return null;
  const shown = audit.shownAsOwner || {};
  const hidden = audit.notShownAsOwner || {};
  const lc = audit.ledgerCheck || {};
  const owner = audit.ownerName || "Nelson";
  const flagged = Number(hidden.total) > 0 || audit.sharedAccounts > 0;
  const slug = rangeLabel.replace(/[^0-9a-z]+/gi, "-").toLowerCase();

  return (
    <article className={`psr-card pma ${flagged ? "is-flagged" : ""}`} aria-label="Money out audit">
      <h3>Where every naira that left Paystack went</h3>
      <p className="psr-note">
        Only Paystack's records: its transfer list, its settlements and its balance ledger. Every transfer is checked,
        including ones matched to organizer withdrawals, so money can't be hidden as an organizer payout.
      </p>

      <div className="pma-totals">
        <div>
          <span>Counted as {owner}'s</span>
          <b>{money(shown.total)}</b>
          <small>{money(shown.settlements)} settled to {shown.settlementAccount} ({plural(shown.settlementCount, "settlement")}) + {money(shown.transfers)} transferred by hand{Number(shown.settlementsIntoBalanceCount) ? ` · ${plural(shown.settlementsIntoBalanceCount, "settlement")} (${money(shown.settlementsIntoBalance)}) stayed in the Paystack balance and aren't counted` : ""}</small>
        </div>
        <div className={Number(hidden.total) > 0 ? "is-bad" : "is-good"}>
          <span>Left Paystack but not counted as {owner}'s</span>
          <b>{money(hidden.total)}</b>
          <small>{Number(hidden.total) > 0 ? "See the records below" : "Nothing found: every transfer debit is accounted for"}</small>
        </div>
      </div>

      <dl className="psr-rows pma-checks">
        <div className={Number(hidden.sentToWrongAccount) ? "is-bad" : ""}>
          <dt>Organizer payouts sent to a different account<small>{Number(hidden.sentToWrongAccountCount) ? `${plural(hidden.sentToWrongAccountCount, "transfer")}: the Paystack recipient is not the organizer's bank account` : "Every organizer payout went to the organizer's own account"}</small></dt>
          <dd>{money(hidden.sentToWrongAccount)}</dd>
        </div>
        <div className={Number(hidden.missingFromTransferList) ? "is-bad" : ""}>
          <dt>In Paystack's ledger, missing from the transfer list<small>{Number(hidden.missingFromTransferListCount) ? `${plural(hidden.missingFromTransferListCount, "transfer")} took money from the balance but Paystack's transfer list doesn't return them` : "Every ledger transfer debit is in the transfer list"}</small></dt>
          <dd>{money(hidden.missingFromTransferList)}</dd>
        </div>
        <div className={Number(hidden.ledgerChargedMore) ? "is-bad" : ""}>
          <dt>Ledger took more than the transfer plus its fee<small>{Number(hidden.ledgerChargedMoreCount) ? plural(hidden.ledgerChargedMoreCount, "transfer") : "None"}</small></dt>
          <dd>{money(hidden.ledgerChargedMore)}</dd>
        </div>
        <div className={audit.sharedAccounts ? "is-bad" : ""}>
          <dt>Accounts that got both organizer payouts and hand transfers<small>{audit.sharedAccounts ? "An organizer payout and a non-organizer transfer went to the same account" : "None"}</small></dt>
          <dd>{count(audit.sharedAccounts)}</dd>
        </div>
      </dl>

      {lc.hasLedger ? (
        <p className="psr-note">
          Ledger check: Paystack's balance ledger shows <b>{money(lc.ledgerTransferOut)}</b> taken out by transfers (after reversals);
          the transfer list accounts for <b>{money(lc.transferListOut)}</b> (successful transfers with fees).
          {Number(lc.difference) === 0 ? " They match to the kobo." : <> Difference: <b className="pma-bad">{money(lc.difference)}</b>.</>}
        </p>
      ) : (
        <p className="psr-note pma-bad">Paystack's balance ledger didn't load, so the ledger check couldn't run. Refresh to try again.</p>
      )}

      {audit.mismatches?.length > 0 && (
        <Section title="Organizer payouts sent to a different account" note="Counted as paid to the organizer, but Paystack paid someone else" tone="bad" open rows={audit.mismatches.length}>
          <button type="button" className="psr-toggle" onClick={() => csv(audit.mismatches, [[(r) => when(r.date), "Date"], ["transferId", "Paystack transfer id"], ["reference", "Reference"], ["organizer", "Organizer"], ["expected", "Organizer's account"], ["actual", "Paystack paid"], ["amount", "Amount"]], `payouts-wrong-account-${slug}.csv`)}>Download CSV</button>
          <ul className="psr-list">
            {audit.mismatches.map((m) => (
              <li key={`${m.transferId}-${m.reference}`}>
                <span><b className="psr-org">{m.organizer}</b> · {when(m.date)} · <code>{m.reference || m.transferId}</code></span>
                <span>Paystack paid <b>{m.actual}</b>; the withdrawal was for {m.expected || "an unknown account"}</span>
                <b>{money(m.amount)}</b>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {audit.missing?.length > 0 && (
        <Section title="Ledger transfer debits missing from the transfer list" note="Look these transfer ids up on the Paystack dashboard" tone="bad" open rows={audit.missing.length}>
          <button type="button" className="psr-toggle" onClick={() => csv(audit.missing, [[(r) => when(r.date), "Date"], ["transferId", "Paystack transfer id"], ["reason", "Ledger note"], ["amount", "Amount out"]], `ledger-transfers-missing-${slug}.csv`)}>Download CSV</button>
          <ul className="psr-list">
            {audit.missing.map((m) => (
              <li key={m.transferId}><span><b className="psr-org">Transfer #{m.transferId}</b> · {when(m.date)}</span><span>{m.reason || "No note from Paystack"}</span><b>{money(m.amount)}</b></li>
            ))}
          </ul>
        </Section>
      )}

      {audit.overdrawn?.length > 0 && (
        <Section title="Ledger took more than the transfer" tone="bad" open rows={audit.overdrawn.length}>
          <ul className="psr-list">
            {audit.overdrawn.map((m) => (
              <li key={m.transferId}><span><b className="psr-org">{m.recipient}</b> · {when(m.date)} · <code>{m.reference || m.transferId}</code></span><span>Transfer list {money(m.listed)} ({m.status}) · ledger {money(m.ledger)}</span><b>+{money(m.extra)}</b></li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Every account Paystack paid" note="All successful transfers, grouped by the account that received them" rows={audit.accounts?.length || 0}>
        <button type="button" className="psr-toggle" onClick={() => csv(audit.accounts || [], [["account", "Account"], ["paid", "Received"], ["count", "Transfers"], ["asOrganizerPayout", "As organizer payouts"], [(r) => r.organizers.join("; "), "For organizers"], ["notLinked", "Not linked to an organizer"], ["fees", "Transfer fees"], ["notPaidCount", "Failed / pending"], [(r) => when(r.firstAt), "First"], [(r) => when(r.lastAt), "Last"]], `paystack-accounts-paid-${slug}.csv`)}>Download CSV</button>
        <ul className="psr-list pma-accounts">
          {(audit.accounts || []).map((a) => (
            <li key={a.account} className={a.both ? "is-bad" : ""}>
              <span><b className="psr-org">{a.account}</b>{a.both ? " · got both kinds" : ""}</span>
              <span>
                {plural(a.count, "transfer")}
                {Number(a.asOrganizerPayout) ? ` · ${money(a.asOrganizerPayout)} as payouts for ${a.organizers.join(", ")}` : ""}
                {Number(a.notLinked) ? ` · ${money(a.notLinked)} not linked to an organizer` : ""}
                {a.notPaidCount ? ` · ${a.notPaidCount} failed/pending` : ""}
              </span>
              <b>{money(a.paid)}</b>
            </li>
          ))}
        </ul>
      </Section>

      {audit.otherOut?.length > 0 && (
        <Section title="Other money taken from the balance" note="Debits that aren't transfers, by Paystack's own label" rows={audit.otherOut.reduce((s, g) => s + g.count, 0)}>
          <dl className="psr-rows">
            {audit.otherOut.map((g) => (
              <div key={g.label}><dt>{g.label}<small>{plural(g.count, "entry")}</small></dt><dd>−{money(g.out)}</dd></div>
            ))}
          </dl>
        </Section>
      )}
    </article>
  );
}
