/* ═══════════════════════════════════════════════════════════
   AdminDailyReport.jsx — Daily sales report (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head       kicker · title · timezone / updated chips
     toolbar    quick ranges · from · to · refresh
     stats      tickets · collected · platform fees · affiliate · visits
     chart      money collected per day (one series)
     note       installment activity
     tables     daily breakdown (with totals) · visitor details
   Load, auto-refresh and totals logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, PageHead, Panel, Skeleton, Stat } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import { compactNaira } from "../../utils/organizerFormat";
import "../../styles/admin-daily.css";

const RANGES = [[6, "7 days"], [29, "30 days"], [89, "90 days"]];
const shortDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-NG", { day: "numeric", month: "short" });
const longDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" });

function DayTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="dfr-tip">
      <span>{longDay(row.date)}</span>
      <b>{`₦${Number(row.grossCollected || 0).toLocaleString("en-NG")}`}</b>
      <small>{Number(row.ticketsSold || 0).toLocaleString("en-NG")} tickets</small>
    </div>
  );
}

const API = import.meta.env.VITE_API_URL;
const today = () => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};
const daysAgo = (days) => {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

const money = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;
const number = (value) => Number(value || 0).toLocaleString("en-NG");

export default function AdminDailyReport() {
  const [from, setFrom] = useState(() => daysAgo(29));
  const [to, setTo] = useState(() => today());
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async (silent = false) => {
    const token = getToken();
    if (!token) {
      logout();
      window.location.assign("/login");
      return;
    }

    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ from, to });
      const response = await fetch(`${API}/api/admin/daily-report?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Unable to load daily report");
      setReport(data);
    } catch (err) {
      setError(err.message || "Unable to load daily report");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadReport();
    const timer = setInterval(() => loadReport(true), 60_000);
    return () => clearInterval(timer);
  }, [loadReport]);

  const totals = report?.totals || {};
  const rows = report?.rows || [];
  const visitorDetails = report?.visitorDetails || [];
  const refreshedAt = report?.refreshedAt
    ? new Date(report.refreshedAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
    : "—";

  const totalInstallmentPayments = useMemo(
    () => rows.reduce((sum, row) => sum + Number(row.installmentPayments || 0), 0),
    [rows],
  );


  const activeRange = RANGES.find(([d]) => from === daysAgo(d) && to === today())?.[0];

  return (
    <AdminChrome active="/admin/daily-report">
      <div className="ds-page adm-page dfr-page">
        <PageHead kicker="Finance & reports" title="Daily sales report" sub="Tickets, money collected, Tictify fees and affiliate commissions, day by day.">
          <span className="dfr-chip"><Icon name="clock" size={14} /> Africa/Lagos</span>
          <span className="dfr-chip is-live">{refreshing && <i aria-hidden="true" />}Updated {refreshedAt}</span>
        </PageHead>

        <div className="adm-toolbar dfr-toolbar" aria-label="Report filters">
          <div className="adm-tabs" role="group" aria-label="Quick range">
            {RANGES.map(([d, label]) => (
              <button type="button" key={d} className={activeRange === d ? "is-active" : ""} aria-pressed={activeRange === d} onClick={() => { setFrom(daysAgo(d)); setTo(today()); }}>
                {label}
              </button>
            ))}
          </div>
          <div className="dfr-dates">
            <label className="ds-field">
              <span className="ds-field-label">From</span>
              <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <label className="ds-field">
              <span className="ds-field-label">To</span>
              <input type="date" value={to} max={today()} onChange={(event) => setTo(event.target.value)} />
            </label>
            <button type="button" className="ds-btn is-primary" onClick={() => loadReport()} disabled={loading || refreshing}>
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}

        {loading && !report ? (
          <Skeleton blocks={[[110, 110, 110, 110, 110], 280, 380]} />
        ) : (
          <>
            <section className="ds-stats dfr-stats" aria-label="Totals for the range">
              <Stat icon="ticket" label="Tickets sold" value={number(totals.ticketsSold)} meta={`${number(totals.ticketOrders)} completed orders`} />
              <Stat icon="coins" label="Collected" value={compactNaira(totals.grossCollected)} title={money(totals.grossCollected)} meta="Successful guest payments" />
              <Stat icon="trend" label="Platform fees" value={compactNaira(totals.platformFees)} title={money(totals.platformFees)} meta="Tictify fee on sales" tone="good" />
              <Stat icon="percent" label="Affiliate paid" value={compactNaira(totals.affiliatePaid)} title={money(totals.affiliatePaid)} meta={`${number(totals.affiliatePayments)} commission credits`} />
              <Stat icon="eye" label="Page visits" value={number(totals.pageVisits)} meta={`${number(totals.uniqueVisitors)} unique IPs`} />
            </section>

            <Panel
              label="Trend"
              title="Collected per day"
              meta="Successful guest payments for each day in the range."
              className="dfr-chart"
              action={<strong className="dfr-chart-total">{compactNaira(totals.grossCollected)}</strong>}
            >
              {rows.length === 0 ? (
                <Empty icon="bars" title="No days in this range">Pick another range to see activity.</Empty>
              ) : (
                <div className="dfr-chart-box" role="img" aria-label={`Money collected per day across ${rows.length} days. Exact values are in the daily breakdown table below.`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="18%">
                      <CartesianGrid vertical={false} stroke="#EEE8F5" />
                      <XAxis dataKey="date" tickFormatter={shortDay} tickLine={false} axisLine={{ stroke: "#DCD3E8" }} tick={{ fill: "#6E6480", fontSize: 11 }} minTickGap={18} />
                      <YAxis width={56} tickLine={false} axisLine={false} tick={{ fill: "#6E6480", fontSize: 11 }} tickFormatter={(v) => compactNaira(v)} />
                      <Tooltip cursor={{ fill: "rgba(99,32,174,.06)" }} content={<DayTip />} />
                      <Bar dataKey="grossCollected" fill="#6320AE" radius={[4, 4, 0, 0]} maxBarSize={28} activeBar={{ fill: "#7B3BCB" }} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Panel>

            <p className="dfr-note">
              <Icon name="calendar" size={18} />
              <span>
                <strong>{number(totalInstallmentPayments)} installment payments</strong> in this range. Deposits show on the day they're collected; a ticket counts only once the guest clears the balance and it's issued.
              </span>
            </p>

            <Panel label="Breakdown" title="Daily breakdown" meta="New rows appear automatically as payments and commissions are recorded." className="adm-table-panel dfr-daily">
              {rows.length === 0 ? (
                <Empty icon="calendar" title="No activity">Nothing recorded for this range.</Empty>
              ) : (
                <Paged items={rows} perPage={15} perPageOptions={[15, 31, 92]} label="days" light>{(dayRows) => (
                <div className="ds-table-wrap">
                  <table className="ds-table dfr-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th className="is-end">Tickets</th>
                        <th className="is-end">Collected</th>
                        <th className="is-end">Ticket revenue</th>
                        <th className="is-end">Platform gain</th>
                        <th className="is-end">Affiliate paid</th>
                        <th className="is-end">Installments</th>
                        <th className="is-end">Visits</th>
                        <th className="is-end">Unique IPs</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayRows.map((row) => (
                        <tr key={row.date}>
                          <td data-label="Date" className="is-primary dfr-date">{longDay(row.date)}</td>
                          <td data-label="Tickets" className="is-end"><strong>{number(row.ticketsSold)}</strong><span className="ds-cell-sub">{number(row.ticketOrders)} orders</span></td>
                          <td data-label="Collected" className="is-end">{money(row.grossCollected)}</td>
                          <td data-label="Ticket revenue" className="is-end is-hide-card">{money(row.ticketRevenue)}</td>
                          <td data-label="Platform gain" className="is-end dfr-good">{money(row.platformFees)}</td>
                          <td data-label="Affiliate paid" className="is-end dfr-purple">{money(row.affiliatePaid)}</td>
                          <td data-label="Installments" className="is-end is-hide-card">{number(row.installmentPayments)}<span className="ds-cell-sub">{number(row.installmentTicketOrders)} completed</span></td>
                          <td data-label="Visits" className="is-end">{number(row.pageVisits)}</td>
                          <td data-label="Unique IPs" className="is-end is-hide-card">{number(row.uniqueVisitors)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th>Range total</th>
                        <th className="is-end">{number(totals.ticketsSold)}</th>
                        <th className="is-end">{money(totals.grossCollected)}</th>
                        <th className="is-end">{money(totals.ticketRevenue)}</th>
                        <th className="is-end">{money(totals.platformFees)}</th>
                        <th className="is-end">{money(totals.affiliatePaid)}</th>
                        <th className="is-end">{number(totals.installmentPayments)}</th>
                        <th className="is-end">{number(totals.pageVisits)}</th>
                        <th className="is-end">{number(totals.uniqueVisitors)}</th>
                      </tr>
                    </tfoot>
                  </table>
                </div>
                )}</Paged>
              )}
            </Panel>

            <Panel label={<><Icon name="lock" size={13} /> Admins only</>} title="Visitor details" meta="Page activity grouped by IP address for the selected range." className="adm-table-panel dfr-visitors">
              {visitorDetails.length === 0 ? (
                <Empty icon="eye" title="No page visits">No visits recorded for this date range.</Empty>
              ) : (
                <Paged items={visitorDetails} perPage={25} perPageOptions={[25, 50, 100]} label="visitor rows" light>{(page) => (
                  <div className="ds-table-wrap">
                    <table className="ds-table dfr-table">
                      <thead>
                        <tr><th>Date</th><th>IP address</th><th>Page</th><th className="is-end">Visits</th><th>Last seen</th></tr>
                      </thead>
                      <tbody>
                        {page.map((visitor) => (
                          <tr key={`${visitor.date}-${visitor.ip}-${visitor.path}`}>
                            <td data-label="Date" className="dfr-date">{longDay(visitor.date)}</td>
                            <td data-label="IP address" className="is-primary"><code className="dfr-ip">{visitor.ip}</code></td>
                            <td data-label="Page"><code className="dfr-path">{visitor.path}</code></td>
                            <td data-label="Visits" className="is-end">{number(visitor.visits)}</td>
                            <td data-label="Last seen" className="dfr-date">{visitor.lastVisitedAt ? new Date(visitor.lastVisitedAt).toLocaleString("en-NG") : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}</Paged>
              )}
            </Panel>
          </>
        )}
      </div>
    </AdminChrome>
  );
}
