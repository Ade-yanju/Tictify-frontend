/* Organizer account ledger — a statement, grouped by day.
   Design system: styles/organizer-ds.css · layout: styles/organizer-ledger.css
   Money/label helpers below are unchanged. */
import { useMemo, useState } from "react";
import Icon from "./Icon";
import { Paged } from "./Pagination";
import { Stat, Stamp, Empty } from "./OrganizerDS";
import { compactNaira } from "../utils/organizerFormat";
import "../styles/organizer-ledger.css";

function fmtMoney(value) {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount)) return "₦0";
  return `₦${amount.toLocaleString("en-NG")}`;
}

function transactionStatus(status) {
  return String(status || "PENDING").toLowerCase().replace(/_/g, " ");
}

function transactionSubtitle(transaction) {
  if (transaction.type === "WITHDRAWAL") {
    const account = transaction.accountLast4 ? ` ····${transaction.accountLast4}` : "";
    return (
      (transaction.bankName || "Bank account") +
      account +
      " · Receive " +
      fmtMoney(transaction.netAmount || 0) +
      (transaction.transferFee ? " · Transfer fee " + fmtMoney(transaction.transferFee) : "")
    );
  }
  if (transaction.type === "FEE") {
    const parts = [];
    if (transaction.platformFee) parts.push("Tictify " + fmtMoney(transaction.platformFee));
    if (transaction.processingFee) parts.push("Processing " + fmtMoney(transaction.processingFee));
    return (transaction.eventTitle || "Ticket payment") + (parts.length ? " · " + parts.join(" · ") : "");
  }
  const ticket = transaction.ticketType ? transaction.ticketType + " · " : "";
  const quantity = transaction.quantity
    ? transaction.quantity + " ticket" + (transaction.quantity === 1 ? "" : "s")
    : "Ticket";
  return ticket + quantity + (transaction.type === "INSTALLMENT" ? " · Deposit received" : " · Wallet credited");
}

function transactionAmount(transaction) {
  if (transaction.type === "TICKET_SALE") return "+" + fmtMoney(transaction.amount || 0);
  if (transaction.type === "WITHDRAWAL") {
    return transaction.direction === "RETURNED"
      ? "+" + fmtMoney(transaction.amount || 0)
      : "−" + fmtMoney(transaction.amount || 0);
  }
  return fmtMoney(transaction.amount || 0);
}

function dayKey(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "unknown" : d.toDateString();
}
function dayLabel(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Date unavailable";
  const today = new Date();
  const yesterday = new Date(Date.now() - 864e5);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}
function timeOf(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}
const ICONS = { WITHDRAWAL: "wallet", FEE: "percent", INSTALLMENT: "clock" };

const FILTERS = [
  { id: "ALL", label: "All" },
  { id: "SALES", label: "Ticket sales" },
  { id: "WITHDRAWALS", label: "Withdrawals" },
  { id: "FEES", label: "Fees" },
];

export default function OrganizerTransactionHistory({ transactions = [] }) {
  const [filter, setFilter] = useState("ALL");

  const summary = useMemo(() => {
    const sales = transactions
      .filter((item) => item.type === "TICKET_SALE" && item.status === "SUCCESS")
      .reduce((total, item) => total + Number(item.amount || 0), 0);
    const withdrawals = transactions
      .filter((item) => item.type === "WITHDRAWAL" && item.direction === "DEBIT")
      .reduce((total, item) => total + Number(item.amount || 0), 0);
    const fees = transactions.reduce((total, item) => {
      if (item.type === "FEE" && item.status !== "FAILED") return total + Number(item.amount || 0);
      if (item.type === "WITHDRAWAL" && item.direction === "DEBIT") return total + Number(item.transferFee || 0);
      return total;
    }, 0);
    return { sales, withdrawals, fees };
  }, [transactions]);

  const visible = transactions.filter((item) => {
    if (filter === "SALES") return item.type === "TICKET_SALE" || item.type === "INSTALLMENT";
    if (filter === "WITHDRAWALS") return item.type === "WITHDRAWAL";
    if (filter === "FEES") return item.type === "FEE" || (item.type === "WITHDRAWAL" && Number(item.transferFee || 0) > 0);
    return true;
  });
  const count = (id) => transactions.filter((item) => {
    if (id === "SALES") return item.type === "TICKET_SALE" || item.type === "INSTALLMENT";
    if (id === "WITHDRAWALS") return item.type === "WITHDRAWAL";
    if (id === "FEES") return item.type === "FEE" || (item.type === "WITHDRAWAL" && Number(item.transferFee || 0) > 0);
    return true;
  }).length;

  return (
    <section className="lg-ledger" aria-label="Account ledger">
      <div className="ds-stats lg-summary">
        <Stat icon="ticket" label="Ticket sales in" value={compactNaira(summary.sales)} title={fmtMoney(summary.sales)} meta="Credited to your wallet" tone="accent" />
        <Stat icon="wallet" label="Withdrawn" value={compactNaira(summary.withdrawals)} title={fmtMoney(summary.withdrawals)} meta="Sent to your bank" />
        <Stat icon="percent" label="Fees" value={compactNaira(summary.fees)} title={fmtMoney(summary.fees)} meta="Platform, processing, transfer" />
      </div>

      <div className="lg-tabs" role="tablist" aria-label="Filter transactions">
        {FILTERS.map((item) => (
          <button
            type="button"
            key={item.id}
            role="tab"
            aria-selected={filter === item.id}
            className={filter === item.id ? "is-active" : ""}
            onClick={() => setFilter(item.id)}
          >
            {item.label}<small>{count(item.id)}</small>
          </button>
        ))}
      </div>

      {visible.length ? (
        <Paged items={visible} perPage={15} label="transactions" light>{(rows) => {
          const groups = [];
          rows.forEach((t) => {
            const k = dayKey(t.createdAt);
            const last = groups[groups.length - 1];
            if (last && last.key === k) last.items.push(t);
            else groups.push({ key: k, label: dayLabel(t.createdAt), items: [t] });
          });
          return (
            <div className="lg-statement">
              {groups.map((g) => (
                <div className="lg-day" key={g.key}>
                  <h3 className="lg-day-head">{g.label}</h3>
                  <ul>
                    {g.items.map((t, index) => {
                      const dir = String(t.direction || "info").toLowerCase();
                      return (
                        <li className="lg-row" key={t.id || t.reference || `${t.createdAt}-${t.type}-${index}`}>
                          <span className={`lg-ic is-${String(t.type || "ticket").toLowerCase()}`} aria-hidden="true">
                            <Icon name={ICONS[t.type] || "ticket"} size={17} />
                          </span>
                          <div className="lg-main">
                            <strong>{t.title || "Transaction"}</strong>
                            <p>{transactionSubtitle(t)}</p>
                            <small>{timeOf(t.createdAt)}{t.reference ? ` · Ref ${String(t.reference).slice(-12)}` : ""}</small>
                          </div>
                          <div className="lg-value">
                            <strong className={`is-${dir}`}>{transactionAmount(t)}</strong>
                            <Stamp status={t.status}>{transactionStatus(t.status)}</Stamp>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          );
        }}</Paged>
      ) : (
        <Empty icon="ticket" title={filter === "ALL" ? "No transactions yet" : "Nothing in this view"}>
          {filter === "ALL" ? "Ticket sales, withdrawals and fees will be listed here as they happen." : "Try another filter to see the rest of your ledger."}
        </Empty>
      )}
    </section>
  );
}
