/* ═══════════════════════════════════════════════════════════
   AdminInstallments.jsx — Installment plans (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head      kicker · title · refresh
     stats     all · active · completed · outstanding
     toolbar   status tabs with counts · search
     table     event · guest · organizer · due · progress · balance · status
   Load and filter logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, PageHead, Panel, Skeleton, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import { compactNaira, num, pct } from "../../utils/organizerFormat";
import "../../styles/admin-installments.css";

const pretty = (s) => String(s || "").toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const API = `${import.meta.env.VITE_API_URL || ""}/api/installments/admin/list`;
const STATUS_FILTERS = ["ALL", "RESERVED", "PARTIALLY_PAID", "PAID", "EXPIRED", "CANCELLED", "REFUNDED"];

const money = (value) => `₦${Number(value || 0).toLocaleString("en-NG")}`;
const date = (value) => value
  ? new Date(value).toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" })
  : "—";

export default function AdminInstallments() {
  const [plans, setPlans] = useState([]);
  const [status, setStatus] = useState("ALL");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPlans = useCallback(async () => {
    const token = getToken();
    if (!token) {
      logout();
      window.location.assign("/login");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const response = await fetch(API, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Unable to load installment plans");
      setPlans(Array.isArray(body) ? body : []);
    } catch (loadError) {
      setError(loadError.message || "Unable to load installment plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial data load is the external synchronization this screen needs.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPlans();
  }, [loadPlans]);

  const visiblePlans = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return plans.filter((plan) => {
      const matchesStatus = status === "ALL" || plan.status === status;
      if (!normalized) return matchesStatus;
      return matchesStatus && [
        plan.event?.title,
        plan.eventTitle,
        plan.organizer?.name,
        plan.name,
        plan.email,
        plan.reference,
      ].some((value) => String(value || "").toLowerCase().includes(normalized));
    });
  }, [plans, query, status]);

  const totals = useMemo(() => ({
    all: plans.length,
    active: plans.filter((plan) => ["RESERVED", "PARTIALLY_PAID"].includes(plan.status)).length,
    paid: plans.filter((plan) => plan.status === "PAID").length,
    outstanding: plans
      .filter((plan) => ["RESERVED", "PARTIALLY_PAID"].includes(plan.status))
      .reduce((sum, plan) => sum + Number(plan.amountRemaining || 0), 0),
  }), [plans]);


  const counts = plans.reduce((c, p) => ({ ...c, [p.status]: (c[p.status] || 0) + 1 }), { ALL: plans.length });
  const [now] = useState(() => Date.now());

  return (
    <AdminChrome active="/admin/installments">
      <div className="ds-page adm-page ain-page">
        <PageHead kicker="Operations" title="Installment plans" sub="Reserved tickets, guest balances and completed payment plans in one view.">
          <button className="ds-btn is-secondary" type="button" onClick={loadPlans} disabled={loading}>
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </PageHead>

        <section className="ds-stats is-4" aria-label="Installment summary">
          <Stat icon="ticket" label="All plans" value={num(totals.all)} meta="Since installments launched" />
          <Stat icon="clock" label="Active" value={num(totals.active)} meta="Reserved or part-paid" tone={totals.active ? "accent" : undefined} />
          <Stat icon="checkCircle" label="Completed" value={num(totals.paid)} meta={`${pct(totals.paid, totals.all)}% of plans`} tone="good" />
          <Stat icon="wallet" label="Outstanding" value={compactNaira(totals.outstanding)} title={money(totals.outstanding)} meta="Still owed on active plans" />
        </section>

        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}

        <div className="adm-toolbar">
          <div className="adm-tabs" role="tablist" aria-label="Filter by status">
            {STATUS_FILTERS.map((item) => (
              <button type="button" role="tab" key={item} aria-selected={status === item} className={status === item ? "is-active" : ""} onClick={() => setStatus(item)}>
                {item === "ALL" ? "All" : pretty(item)}
                <small>{num(counts[item] || 0)}</small>
              </button>
            ))}
          </div>
          <div className="adm-toolbar-right">
            <label className="adm-search">
              <Icon name="search" size={16} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Event, guest or reference" aria-label="Search plans" />
            </label>
          </div>
        </div>

        <Panel className="adm-table-panel">
          {loading ? (
            <div className="ain-loading"><Skeleton blocks={[52, 52, 52, 52]} /></div>
          ) : visiblePlans.length === 0 ? (
            <Empty icon="ticket" title={plans.length ? "No plans match these filters" : "No installment plans yet"}>
              {plans.length ? "Try a different status or search term." : "New installment reservations will appear here."}
            </Empty>
          ) : (
            <Paged items={visiblePlans} perPage={20} label="plans" light>{(rows) => (
              <div className="ds-table-wrap">
                <table className="ds-table ain-table">
                  <thead>
                    <tr><th>Event</th><th>Guest</th><th>Organizer</th><th>Due</th><th>Progress</th><th className="is-end">Balance</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((plan) => {
                      const paid = Number(plan.amountPaid || 0);
                      const left = Number(plan.amountRemaining || 0);
                      const active = ["RESERVED", "PARTIALLY_PAID"].includes(plan.status);
                      const overdue = active && plan.dueAt && new Date(plan.dueAt).getTime() < now;
                      return (
                        <tr key={plan._id || plan.reference}>
                          <td data-label="Event" className="is-primary">
                            {plan.event?.title || plan.eventTitle || "Untitled event"}
                            <code className="ain-ref">{plan.reference}</code>
                          </td>
                          <td data-label="Guest">
                            {plan.name || "Guest"}
                            <span className="ds-cell-sub">{plan.email || "—"}</span>
                          </td>
                          <td data-label="Organizer">{plan.organizer?.name || plan.organizer?.email || "—"}</td>
                          <td data-label="Due" className={`ain-due ${overdue ? "is-overdue" : ""}`}>
                            {date(plan.dueAt)}
                            {overdue && <span className="ds-cell-sub">Overdue</span>}
                          </td>
                          <td data-label="Progress">
                            <span className="ain-progress">
                              <span className="ds-meter" aria-hidden="true"><i style={{ width: `${pct(paid, paid + left)}%` }} /></span>
                              <span className="ain-progress-text">{money(paid)} <small>· {pct(paid, paid + left)}%</small></span>
                            </span>
                          </td>
                          <td data-label="Balance" className="is-end ain-bal"><strong>{money(left)}</strong></td>
                          <td data-label="Status"><Stamp status={plan.status === "REFUNDED" ? "REVERSED" : plan.status}>{pretty(plan.status || "unknown").toLowerCase()}</Stamp></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}</Paged>
          )}
        </Panel>
      </div>
    </AdminChrome>
  );
}
