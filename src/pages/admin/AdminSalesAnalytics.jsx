/* ═══════════════════════════════════════════════════════════
   AdminSalesAnalytics.jsx — Analytics (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head        kicker · title
     statement   net platform revenue as a + / − statement (ink pass)
     ledgers     money in · money out & held
     charts      revenue by month · tickets by month (one series each)
     rankings    top events · top organizers (share-of-leader bars)
     flow        how the money moves, five steps
   Analytics and finance loading logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import AdminPage from "../../components/AdminPage";
import Icon from "../../components/Icon";
import { Empty, Panel, Skeleton } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { compactNaira, naira, num } from "../../utils/organizerFormat";
import "../../styles/admin-analytics.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (id) => MONTHS[Number(id) - 1] || String(id ?? "");

const EMPTY_DATA = {
  revenueByMonth: [],
  ticketsByMonth: [],
  topEvents: [],
  topOrganizers: [],
};

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AdminSalesAnalytics() {
  const navigate = useNavigate();

  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  /* ── Platform Finance (additive) ── */
  const [finance, setFinance] = useState(null);
  const [financeLoading, setFinanceLoading] = useState(true);
  const [financeError, setFinanceError] = useState("");
  const [financeRetry, setFinanceRetry] = useState(0);

  /* ================= LOAD ANALYTICS ================= */
  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    async function load() {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/admin/analytics`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (!res.ok) throw new Error("Session expired or unauthorized");

        const json = await res.json();

        setData({
          revenueByMonth: json.revenueByMonth || [],
          ticketsByMonth: json.ticketsByMonth || [],
          topEvents: json.topEvents || [],
          topOrganizers: json.topOrganizers || [],
        });
      } catch (err) {
        setError(err.message || "Unable to load analytics data.");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [navigate]);

  /* ================= LOAD PLATFORM FINANCE ================= */
  useEffect(() => {
    const token = getToken();
    if (!token) return; // main effect handles the redirect

    let cancelled = false;
    setFinanceLoading(true);
    setFinanceError("");

    async function loadFinance() {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/admin/finance`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (!res.ok) throw new Error("Unable to load platform finance");

        const json = await res.json();
        if (!cancelled) setFinance(json);
      } catch {
        // silent-retain: keep last loaded figures, just surface a retry note
        if (!cancelled) setFinanceError("Couldn't refresh platform finance.");
      } finally {
        if (!cancelled) setFinanceLoading(false);
      }
    }

    loadFinance();
    return () => {
      cancelled = true;
    };
  }, [financeRetry]);

  return (
    <AdminPage
      active="/admin/sales"
      className="asa-page"
      kicker="Finance & reports"
      title="Analytics"
      sub="Where the money comes from, where it goes, and what's selling."
      loading={loading}
      error={error}
      skeleton={[220, [110, 110, 110], 320]}
    >
      {/* ================= PLATFORM FINANCE ================= */}
      <FinanceSection
        finance={finance}
        loading={financeLoading}
        error={financeError}
        onRetry={() => setFinanceRetry((n) => n + 1)}
      />

      {/* ================= CHARTS ================= */}
      <section className="asa-two" aria-label="Monthly trends">
        <MonthChart
          label="Trend"
          title="Revenue by month"
          meta="Successful payments, everything guests paid."
          data={data.revenueByMonth}
          dataKey="total"
          money
        />
        <MonthChart
          label="Trend"
          title="Tickets by month"
          meta="Tickets issued in each month."
          data={data.ticketsByMonth}
          dataKey="count"
        />
      </section>

      {/* ================= RANKINGS ================= */}
      <section className="asa-two" aria-label="Rankings">
        <Ranking
          title="Top events"
          icon="calendar"
          rows={data.topEvents.map((e) => ({
            name: e.event?.title || "Unknown",
            sold: e.sold || 0,
            revenue: e.revenue || 0,
          }))}
        />
        <Ranking
          title="Top organizers"
          icon="users"
          rows={data.topOrganizers.map((o) => ({
            name: o.organizer?.name || "Unknown",
            sold: o.sold || 0,
            revenue: o.revenue || 0,
          }))}
        />
      </section>
    </AdminPage>
  );
}

/* ================= CHART ================= */

function ChartTip({ active, payload, label, money }) {
  if (!active || !payload?.length) return null;
  const v = payload[0].value;
  return (
    <div className="asa-tip">
      <span>{label}</span>
      <b>{money ? naira(v) : `${num(v)} tickets`}</b>
    </div>
  );
}

function MonthChart({ label, title, meta, data, dataKey, money = false }) {
  const rows = data.map((d) => ({ ...d, month: monthLabel(d._id) }));
  const total = rows.reduce((s, r) => s + (Number(r[dataKey]) || 0), 0);
  const tableId = `asa-tbl-${dataKey}`;
  return (
    <Panel
      label={label}
      title={title}
      meta={meta}
      className="asa-chart"
      action={<strong className="asa-chart-total">{money ? compactNaira(total) : num(total)}</strong>}
    >
      {rows.length === 0 ? (
        <Empty icon="bars" title="No data yet">Figures appear once sales come in.</Empty>
      ) : (
        <>
          <div className="asa-chart-box" role="img" aria-label={`${title}, ${rows.length} months. Values in the table below.`}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="#EEE8F5" />
                <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: "#DCD3E8" }} tick={{ fill: "#6E6480", fontSize: 12 }} />
                <YAxis
                  width={money ? 56 : 44}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "#6E6480", fontSize: 12 }}
                  tickFormatter={(v) => (money ? compactNaira(v) : num(v))}
                />
                <Tooltip cursor={{ fill: "rgba(99,32,174,.06)" }} content={<ChartTip money={money} />} />
                <Bar dataKey={dataKey} fill="#6320AE" radius={[4, 4, 0, 0]} maxBarSize={36} activeBar={{ fill: "#7B3BCB" }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="asa-chart-data">
            <summary>View as table</summary>
            <table id={tableId} className="asa-mini-table">
              <thead><tr><th>Month</th><th>{money ? "Revenue" : "Tickets"}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id}><td>{r.month}</td><td>{money ? naira(r[dataKey]) : num(r[dataKey])}</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </Panel>
  );
}

/* ================= RANKING ================= */

function Ranking({ title, icon, rows }) {
  const lead = rows[0]?.revenue || 0;
  return (
    <Panel label={<><Icon name={icon} size={13} /> Top 5</>} title={title} meta="By what guests paid." className="asa-rank">
      {rows.length === 0 ? (
        <Empty icon={icon} title="No records yet">Rankings appear once sales come in.</Empty>
      ) : (
        <ol className="asa-rank-list">
          {rows.map((r, i) => (
            <li key={i} className={i === 0 ? "is-first" : ""}>
              <span className="asa-rank-no">{String(i + 1).padStart(2, "0")}</span>
              <span className="asa-rank-main">
                <span className="asa-rank-top">
                  <strong>{r.name}</strong>
                  <b>{naira(r.revenue)}</b>
                </span>
                <span className="ds-meter" aria-hidden="true"><i style={{ width: `${lead ? Math.max(3, (r.revenue / lead) * 100) : 0}%` }} /></span>
                <span className="asa-rank-sub">{num(r.sold)} tickets sold</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

/* ================= PLATFORM FINANCE ================= */

function Line({ label, value, sub, tone }) {
  return (
    <div className={`asa-line ${tone ? `is-${tone}` : ""}`}>
      <dt>
        {label}
        {sub && <small>{sub}</small>}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

function FinanceSection({ finance, loading, error, onRetry }) {
  /* Loading skeleton (only when nothing has been loaded yet) */
  if (loading && !finance) {
    return <Skeleton blocks={[220, [260, 260]]} />;
  }

  /* Error with nothing to retain — just a small retry note */
  if (!finance) {
    return (
      <p className="ds-alert is-warn asa-retry" role="status">
        <Icon name="alertTriangle" size={16} />
        <span>{error || "Couldn't load platform finance."}</span>
        <button type="button" className="adm-mini" onClick={onRetry}>Retry</button>
      </p>
    );
  }

  const s = finance.sales || {};
  const c = finance.commissions || {};
  const m = finance.memberships || {};
  const w = finance.withdrawals || {};
  const r = finance.refunds || {};

  /* Statement parts — the same formula the server uses for the net figure. */
  const parts = [
    { label: "Platform fees", value: s.platformFees || 0, sign: "+" },
    { label: "Affiliate memberships", value: m.affiliateJoinRevenue || 0, sign: "+" },
    { label: "Transfer-fee margin", value: w.transferFeeMargin || 0, sign: "+" },
    { label: "Ambassador commissions", value: c.ambassadorPaid || 0, sign: "−" },
  ];
  const plusTotal = parts.filter((p) => p.sign === "+").reduce((t, p) => t + p.value, 0) || 1;

  return (
    <>
      {error && (
        <p className="ds-alert is-warn asa-retry" role="status">
          <Icon name="alertTriangle" size={16} />
          <span>{error} Showing last loaded figures.</span>
          <button type="button" className="adm-mini" onClick={onRetry}>Retry</button>
        </p>
      )}

      {/* Statement — net platform revenue */}
      <section className="asa-statement" aria-label="Net platform revenue">
        <div className="asa-net">
          <span className="asa-kicker">Net platform revenue</span>
          <strong className="asa-net-value">{naira(finance.netPlatformRevenue)}</strong>
          <span className="asa-net-sub">What Tictify keeps after partner cuts, from {naira(s.grossVolume)} in gross volume.</span>
          <div className="asa-mix" aria-hidden="true">
            {parts.filter((p) => p.sign === "+").map((p, i) => (
              <i key={p.label} className={`is-${i}`} style={{ flexGrow: Math.max(p.value, plusTotal * 0.01) }} />
            ))}
          </div>
        </div>
        <dl className="asa-sum">
          {parts.map((p, i) => (
            <div key={p.label} className={p.sign === "−" ? "is-minus" : ""}>
              <dt>
                {p.sign === "+" && <i className={`asa-key is-${i}`} aria-hidden="true" />}
                {p.label}
              </dt>
              <dd>{p.sign} {naira(p.value)}</dd>
            </div>
          ))}
          <div className="is-total">
            <dt>Net</dt>
            <dd>{naira(finance.netPlatformRevenue)}</dd>
          </div>
        </dl>
      </section>

      <section className="asa-two" aria-label="Ledgers">
        <Panel label="Ledger" title="Money in" className="asa-ledger">
          <dl>
            <Line label="Gross volume" value={naira(s.grossVolume)} sub="Everything guests paid" />
            <Line label="Platform fees" value={naira(s.platformFees)} sub="₦50 + 2% of paid order subtotal" tone="good" />
            <Line label="Affiliate memberships" value={naira(m.affiliateJoinRevenue)} sub={`${num(m.affiliatesJoined)} joined`} tone="good" />
            <Line label="Transfer-fee margin" value={naira(w.transferFeeMargin)} sub={`${num(w.processed)} payouts`} tone="good" />
            <Line label="Processing fees" value={naira(s.processingFees)} sub="Passed through to Paystack — not ours" tone="muted" />
            <Line label="Tickets sold" value={num(s.ticketsSold)} sub={`${num(s.orders)} orders`} />
          </dl>
        </Panel>
        <Panel label="Ledger" title="Money out & held" className="asa-ledger">
          <dl>
            <Line label="Organizer ticket revenue" value={naira(s.ticketRevenue)} sub="Owed to organizers" />
            <Line label="Affiliate commissions paid" value={naira(c.affiliatePaid)} sub={`${num(c.affiliatePayments)} payments · organizer-funded`} />
            <Line label="Ambassador commissions" value={naira(c.ambassadorPaid)} sub={`${num(c.ambassadorPayments)} payments · platform-funded`} tone="bad" />
            <Line label="Withdrawals paid out" value={naira(w.paidOut)} sub={`${num(w.processed)} processed`} />
            <Line label="Refunds" value={naira(r.amount)} sub={`${num(r.count)} orders`} tone="bad" />
            <Line label="Wallet liabilities" value={naira(finance.walletLiabilities)} sub="Held in wallets — owed out" tone="warn" />
          </dl>
        </Panel>
      </section>

      {/* How the money flows */}
      <ol className="asa-flow" aria-label="How the money flows">
        <li><span>01</span>Guest pays</li>
        <li><span>02</span>Organizer gets ticket price</li>
        <li><span>03</span>Tictify keeps fees</li>
        <li><span>04</span>Partners earn cuts</li>
        <li><span>05</span>Wallets pay out</li>
      </ol>
    </>
  );
}
