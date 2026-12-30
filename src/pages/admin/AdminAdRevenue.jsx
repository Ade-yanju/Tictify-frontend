/* ═══════════════════════════════════════════════════════════
   AdminAdRevenue.jsx — money received for paid adverts.
   Only billboard bookings are paid for (pop-up ads are free), so
   every figure here comes from what Paystack confirmed on each
   booking, minus refunds. The booking list at the bottom is the
   evidence: each line carries its Paystack reference.
   API: GET /api/admin/billboard/revenue?from=&to=
   Styles: styles/admin-ad-revenue.css (aar-)
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useState } from "react";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, PageHead, Panel, Skeleton, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import "../../styles/admin-ad-revenue.css";

const API = import.meta.env.VITE_API_URL || "";
const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 2 })}`;
const when = (d) => (d ? new Date(d).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) : "—");
const monthName = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleString("en-NG", { month: "short", year: "numeric", timeZone: "UTC" });

/* Lagos calendar day, as YYYY-MM-DD */
const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const shiftDay = (day, by) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};
const PRESETS = [
  ["all", "All time", () => ["", ""]],
  ["month", "This month", () => { const t = lagosToday(); return [`${t.slice(0, 8)}01`, t]; }],
  ["30", "Last 30 days", () => { const t = lagosToday(); return [shiftDay(t, -29), t]; }],
  ["year", "This year", () => { const t = lagosToday(); return [`${t.slice(0, 4)}-01-01`, t]; }],
];

const BUCKETS = [
  ["earned", "Earned", "Approved or finished runs", "PAID"],
  ["awaitingReview", "Awaiting your review", "Paid, not yet approved or rejected", "PENDING"],
  ["shortPayments", "Short payments", "Paystack reported less than the plan price", "FAILED"],
  ["rejectedNotRefunded", "Rejected, not refunded", "No refund asked for, or the request failed: decide and refund by hand if owed", "FAILED"],
  ["refundInProgress", "Refund in progress", "Asked Paystack to refund; not finished", "PENDING"],
  ["refunded", "Refunded", "Paystack finished the refund", "REJECTED"],
];
const BUCKET_LABEL = Object.fromEntries(BUCKETS.map(([k, l]) => [k, l]));
const BUCKET_STAMP = Object.fromEntries(BUCKETS.map(([k, , , s]) => [k, s]));

async function api(path) {
  const token = getToken();
  if (!token) { logout(); window.location.assign("/login"); throw new Error("Signed out"); }
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.message || "Request failed");
  return body;
}

function downloadCsv(rows, name) {
  const head = ["Received (Lagos time)", "Paystack reference", "Paystack transaction id", "Advertiser", "Audience", "Plan", "Plan price", "Received", "Channel", "Status", "Where it sits", "Refund", "Views", "Clicks"];
  const cell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const lines = rows.map((r) => [when(r.receivedAt), r.reference, r.transactionId, r.company, r.audience, r.plan, r.planPrice, r.received, r.channel, r.status, BUCKET_LABEL[r.bucket], r.refundStatus, r.impressions, r.clicks].map(cell).join(","));
  const url = URL.createObjectURL(new Blob([[head.map(cell).join(","), ...lines].join("\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* Kept per month: one series, so no legend; hover or focus a bar for its figures. */
function MonthChart({ months }) {
  const [hover, setHover] = useState(null);
  const [asTable, setAsTable] = useState(false);
  const max = Math.max(...months.map((m) => m.kept), 1);
  const shown = hover == null ? null : months[hover];
  return (
    <Panel
      label="By month"
      title="Advert money kept"
      meta="Received minus refunds, by the month Paystack took the payment (Lagos time)."
      action={<button type="button" className="ds-btn is-secondary is-sm" onClick={() => setAsTable((v) => !v)}>{asTable ? "Show chart" : "Show table"}</button>}
    >
      {asTable ? (
        <div className="ds-table-wrap">
          <table className="ds-table">
            <thead><tr><th>Month</th><th className="is-end">Bookings</th><th className="is-end">Received</th><th className="is-end">Refunded</th><th className="is-end">Kept</th></tr></thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <td data-label="Month" className="is-primary">{monthName(m.month)}</td>
                  <td data-label="Bookings" className="is-end">{m.count}</td>
                  <td data-label="Received" className="is-end">{naira(m.received)}</td>
                  <td data-label="Refunded" className="is-end">{naira(m.refunded)}</td>
                  <td data-label="Kept" className="is-end"><strong>{naira(m.kept)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="aar-chart">
          <div className="aar-tip" aria-live="polite">
            {shown ? (
              <>
                <strong>{monthName(shown.month)}</strong>
                <span>Kept {naira(shown.kept)}</span>
                <span>Received {naira(shown.received)} · Refunded {naira(shown.refunded)} · {shown.count} booking{shown.count === 1 ? "" : "s"}</span>
              </>
            ) : <span>Point at a month for its figures.</span>}
          </div>
          <div className="aar-bars" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }} onMouseLeave={() => setHover(null)}>
            {months.map((m, i) => (
              <button
                key={m.month}
                type="button"
                className={`aar-bar ${hover === i ? "is-on" : ""}`}
                onMouseEnter={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${monthName(m.month)}: kept ${naira(m.kept)}`}
              >
                <span className="aar-bar-fill" style={{ height: `${Math.max(0, (m.kept / max) * 100)}%` }} />
              </button>
            ))}
          </div>
          <div className="aar-axis" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
            {months.map((m, i) => <span key={m.month}>{months.length <= 12 || i % Math.ceil(months.length / 12) === 0 ? monthName(m.month) : ""}</span>)}
          </div>
        </div>
      )}
    </Panel>
  );
}

export default function AdminAdRevenue() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [preset, setPreset] = useState("all");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams();
      if (from) q.set("from", from);
      if (to) q.set("to", to);
      setData(await api(`/api/admin/billboard/revenue?${q}`));
      setError("");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    const timer = setTimeout(load, 0); // load after paint
    return () => clearTimeout(timer);
  }, [load]);

  const choose = (key) => {
    const [f, t] = PRESETS.find(([k]) => k === key)[2]();
    setPreset(key); setFrom(f); setTo(t); setLoading(true);
  };
  const setDate = (which) => (e) => {
    setPreset("custom");
    if (which === "from") setFrom(e.target.value); else setTo(e.target.value);
    setLoading(true);
  };

  const t = data?.totals;
  const rangeText = from || to ? `${from || "the start"} to ${to || "today"}` : "all time";

  return (
    <AdminChrome active="/admin/ad-revenue">
      <div className="ds-page adm-page aar-page">
        <PageHead
          kicker="Marketing"
          title="Advert revenue"
          sub="Money received for billboard adverts, from what Paystack confirmed on each booking. Pop-up ads are free, so they bring in nothing here."
        >
          <a className="ds-btn is-secondary" href="/admin/billboard"><Icon name="trend" size={16} /> Billboard bookings</a>
        </PageHead>

        <div className="aar-range" role="group" aria-label="Date range">
          <div className="adm-tabs">
            {PRESETS.map(([key, label]) => (
              <button key={key} type="button" className={preset === key ? "is-active" : ""} aria-pressed={preset === key} onClick={() => choose(key)}>{label}</button>
            ))}
          </div>
          <label className="aar-date"><span>From</span><input type="date" value={from} max={to || undefined} onChange={setDate("from")} /></label>
          <label className="aar-date"><span>To</span><input type="date" value={to} min={from || undefined} onChange={setDate("to")} /></label>
        </div>

        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}

        {loading && !data ? (
          <Skeleton blocks={[[110, 110, 110, 110], 260, 220]} />
        ) : !t ? null : (
          <>
            <div className="ds-stats" aria-busy={loading}>
              <Stat icon="coins" label="Received" value={naira(t.received)} meta={`${t.bookings} paid booking${t.bookings === 1 ? "" : "s"}, ${rangeText}`} />
              <Stat icon="closeCircle" label="Refunded" value={naira(t.refunded + t.refundInProgress)} meta={t.refundInProgress ? `${naira(t.refundInProgress)} still in progress` : "Finished by Paystack"} />
              <Stat icon="wallet" label="Kept" value={naira(t.kept)} meta="Received minus refunds" tone="good" />
              <Stat icon="bars" label="Average booking" value={naira(Math.round(t.averageBooking))} meta={`${data.earnedPerformance.clicks.toLocaleString("en-NG")} clicks from ${data.earnedPerformance.impressions.toLocaleString("en-NG")} views on earned runs`} />
            </div>

            {!t.partsAddUp && (
              <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>The parts below don’t add up to the total received. Please report this.</span></p>
            )}

            {t.bookings === 0 ? (
              <Empty icon="coins" title="No advert money in this range">Paid billboard bookings will show here once Paystack confirms them.</Empty>
            ) : (
              <>
                <MonthChart months={data.byMonth} />

                <div className="aar-two">
                  <Panel label="Where it sits" title="Every naira received" meta={`These add up to ${naira(t.received)}.`}>
                    <ul className="aar-buckets">
                      {BUCKETS.map(([key, label, hint]) => (
                        <li key={key} className={data.buckets[key].count ? "" : "is-empty"}>
                          <div><strong>{label}</strong><span>{hint}</span></div>
                          <div className="aar-bucket-num"><strong>{naira(data.buckets[key].amount)}</strong><span>{data.buckets[key].count} booking{data.buckets[key].count === 1 ? "" : "s"}</span></div>
                        </li>
                      ))}
                    </ul>
                  </Panel>

                  <Panel label="By plan" title="What sells" meta="Kept money, after refunds.">
                    <div className="ds-table-wrap">
                      <table className="ds-table">
                        <thead><tr><th>Plan</th><th className="is-end">Bookings</th><th className="is-end">Kept</th><th className="is-end">Click rate</th></tr></thead>
                        <tbody>
                          {data.byPlan.map((p) => (
                            <tr key={`${p.audience}:${p.key}`}>
                              <td data-label="Plan" className="is-primary">{p.name} <small className="aar-muted">{p.audience === "business" ? "Business" : "Organizer"} · {naira(p.price)}</small></td>
                              <td data-label="Bookings" className="is-end">{p.count}</td>
                              <td data-label="Kept" className="is-end">{naira(p.kept)}</td>
                              <td data-label="Click rate" className="is-end">{p.impressions ? `${((p.clicks / p.impressions) * 100).toFixed(2)}%` : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="aar-split">
                      Organizers <strong>{naira(data.byAudience.organizer?.kept)}</strong> ({data.byAudience.organizer?.count || 0}) ·
                      Businesses <strong>{naira(data.byAudience.business?.kept)}</strong> ({data.byAudience.business?.count || 0})
                      {data.byChannel.length > 0 && <> · Paid by {data.byChannel.map((c) => `${c.channel.replaceAll("_", " ")} ${naira(c.received)}`).join(", ")}</>}
                    </p>
                  </Panel>
                </div>

                <Panel
                  className="adm-table-panel"
                  label="Evidence"
                  title="Every paid booking"
                  meta="Look up any reference on the Paystack dashboard to check it. The Paystack activity page also shows advert money from Paystack’s own records, as “Advert bookings”."
                  action={<button type="button" className="ds-btn is-secondary is-sm" onClick={() => downloadCsv(data.bookings, `advert-revenue-${from || "start"}-to-${to || "today"}.csv`)}><Icon name="book" size={15} /> Download CSV</button>}
                >
                  <Paged items={data.bookings} perPage={15} label="bookings" light>{(rows) => (
                    <div className="ds-table-wrap">
                      <table className="ds-table">
                        <thead>
                          <tr><th>Received</th><th>Reference</th><th>Advertiser</th><th>Plan</th><th className="is-end">Amount</th><th>Where it sits</th></tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr key={r.reference}>
                              <td data-label="Received">{when(r.receivedAt)}{!r.paidAtFromPaystack && <small className="aar-muted"> (recorded time)</small>}</td>
                              <td data-label="Reference"><code className="aar-ref">{r.reference}</code>{r.transactionId && <small className="aar-muted"> #{r.transactionId}</small>}</td>
                              <td data-label="Advertiser" className="is-primary">{r.company || "—"}</td>
                              <td data-label="Plan">{r.plan} <small className="aar-muted">{r.channel.replaceAll("_", " ")}</small></td>
                              <td data-label="Amount" className="is-end"><strong>{naira(r.received)}</strong>{r.received !== r.planPrice && <small className="aar-muted"> plan {naira(r.planPrice)}</small>}</td>
                              <td data-label="Where it sits"><Stamp status={BUCKET_STAMP[r.bucket]}>{BUCKET_LABEL[r.bucket]}</Stamp></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}</Paged>
                </Panel>
              </>
            )}

            {(data.notRevenue.unpaidForms > 0 || data.notRevenue.otherCurrency.length > 0) && (
              <p className="aar-note">
                Not counted: {data.notRevenue.unpaidForms} booking form{data.notRevenue.unpaidForms === 1 ? "" : "s"} started but never paid ({naira(data.notRevenue.unpaidValue)} at plan prices)
                {data.notRevenue.otherCurrency.length > 0 && `, and ${data.notRevenue.otherCurrency.length} payment(s) in another currency (${data.notRevenue.otherCurrency.map((o) => o.reference).join(", ")})`}.
              </p>
            )}
          </>
        )}
      </div>
    </AdminChrome>
  );
}
