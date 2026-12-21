/* Column definitions for <PagedHistory> lists on the affiliate and
   ambassador dashboards (kept apart so PagedHistory.jsx only exports a
   component, which React Fast Refresh needs). */
/* Wallet history columns shared by the affiliate and ambassador dashboards. */
const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;
const day = (d) => (d ? new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—");

export const EARNINGS_COLUMNS = [
  { key: "createdAt", label: "Date", render: (r) => <span className="hx-muted">{day(r.createdAt)}</span> },
  { key: "description", label: "Details", render: (r) => r.description || (r.type === "DEBIT" ? "Withdrawal" : "Commission") },
  {
    key: "amount",
    label: "Amount",
    align: "right",
    render: (r) => (
      <span className={`hx-amt ${r.type === "DEBIT" ? "is-out" : "is-in"}`}>
        {r.type === "DEBIT" ? "−" : "+"}{naira(r.amount)}
      </span>
    ),
  },
];
export const EARNINGS_COLS = "minmax(110px,.8fr) minmax(0,2.4fr) minmax(110px,.9fr)";
