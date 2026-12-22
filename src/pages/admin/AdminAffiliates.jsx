/* ═══════════════════════════════════════════════════════════
   AdminAffiliates.jsx — Affiliates (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head         kicker · title
     stats        affiliates · tickets · sales volume · memberships
     commissions  earned vs still owed (ink strip with paid-out meter)
     toolbar      search by name, email or code
     table        affiliate · code · tickets · volume · earned · balance · status
   Load and revoke / reinstate logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminPage from "../../components/AdminPage";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, Panel, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { compactNaira, num, pct } from "../../utils/organizerFormat";
import "../../styles/admin-affiliates.css";

const fmtNaira = (n) => `₦${Number(n || 0).toLocaleString()}`;

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AdminAffiliates() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [affiliates, setAffiliates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [query, setQuery] = useState("");
  const [processingId, setProcessingId] = useState(null);

  async function loadAffiliates() {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/affiliates`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!res.ok) throw new Error("Unauthorized or session expired");

      const data = await res.json();
      setStats(data.stats || null);
      setAffiliates(Array.isArray(data.affiliates) ? data.affiliates : []);
    } catch (err) {
      setError(err.message || "Unable to load affiliates.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAffiliates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  async function handleToggle(aff) {
    if (processingId) return;
    if (
      aff.isActive &&
      !window.confirm(
        "Revoke this affiliate? Their login will be disabled immediately."
      )
    ) {
      return;
    }

    setActionError("");
    setProcessingId(aff._id);

    /* optimistic flip — reverted if the server says no */
    setAffiliates((list) =>
      list.map((a) =>
        a._id === aff._id ? { ...a, isActive: !a.isActive } : a
      )
    );

    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/affiliates/${aff._id}/toggle`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Action failed");

      await loadAffiliates();
    } catch (err) {
      /* roll back the optimistic flip */
      setAffiliates((list) =>
        list.map((a) =>
          a._id === aff._id ? { ...a, isActive: aff.isActive } : a
        )
      );
      setActionError(err.message || "Action failed. Please try again.");
    } finally {
      setProcessingId(null);
    }
  }

  const q = query.trim().toLowerCase();
  const filtered = affiliates.filter(
    (a) =>
      !q ||
      (a.name || "").toLowerCase().includes(q) ||
      (a.email || "").toLowerCase().includes(q) ||
      (a.affiliateCode || "").toLowerCase().includes(q)
  );


  const earned = Number(stats?.commissionsEarned || 0);
  const unpaid = Number(stats?.commissionsUnpaid || 0);
  const paidOut = Math.max(0, earned - unpaid);
  const activeCount = affiliates.filter((a) => a.isActive).length;

  return (
    <AdminPage
      active="/admin/affiliates"
      className="aaf-page"
      kicker="Community"
      title="Affiliates"
      sub="Affiliate memberships, the tickets they sell and the commission they're owed."
      loading={loading}
      error={error}
    >
      <section className="ds-stats is-4" aria-label="Summary">
        <Stat icon="users" label="Affiliates" value={Number(stats?.totalAffiliates || 0).toLocaleString()} meta={`${num(activeCount)} active`} />
        <Stat icon="ticket" label="Tickets sold" value={Number(stats?.ticketsSold || 0).toLocaleString()} meta="Through affiliate links" tone="good" />
        <Stat icon="bars" label="Sales volume" value={compactNaira(stats?.salesVolume)} title={fmtNaira(stats?.salesVolume)} meta="What those guests paid" />
        <Stat icon="coins" label="Membership revenue" value={compactNaira(stats?.membershipRevenue)} title={fmtNaira(stats?.membershipRevenue)} meta="Join fees collected" />
      </section>

      {/* Commissions strip */}
      <section className="aaf-comm" aria-label="Commissions">
        <div className="aaf-comm-main">
          <span className="aaf-kicker">Commissions earned</span>
          <strong>{fmtNaira(earned)}</strong>
          <span className="aaf-meter" aria-hidden="true"><i style={{ width: `${pct(paidOut, earned)}%` }} /></span>
          <span className="aaf-comm-note">{pct(paidOut, earned)}% paid out · {fmtNaira(paidOut)}</span>
        </div>
        <div className="aaf-comm-owed">
          <span className="aaf-kicker">Still owed</span>
          <strong>{fmtNaira(unpaid)}</strong>
          <span className="aaf-comm-note">Unpaid balances across all affiliates</span>
        </div>
      </section>

      {/* Action error (inline, dismissible) */}
      {actionError && (
        <p className="ds-alert is-bad aaf-alert" role="alert">
          <Icon name="alertTriangle" size={16} />
          <span>{actionError}</span>
          <button type="button" className="aaf-alert-close" onClick={() => setActionError("")} aria-label="Dismiss">
            <Icon name="x" size={14} />
          </button>
        </p>
      )}

      <div className="adm-toolbar">
        <h2 className="aaf-dir-title">
          All affiliates <small>{num(filtered.length)}</small>
        </h2>
        <div className="adm-toolbar-right">
          <label className="adm-search">
            <Icon name="search" size={16} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email or code"
              aria-label="Search affiliates"
            />
          </label>
        </div>
      </div>

      <Panel className="adm-table-panel">
        {affiliates.length === 0 ? (
          <Empty icon="percent" title="No affiliates yet">Affiliates appear here once they join.</Empty>
        ) : filtered.length === 0 ? (
          <Empty icon="search" title="No matches">No affiliates match “{query}”.</Empty>
        ) : (
          <Paged items={filtered} perPage={15} label="affiliates" light>{(rows) => (
            <div className="ds-table-wrap">
              <table className="ds-table aaf-table">
                <thead>
                  <tr>
                    <th>Affiliate</th>
                    <th>Code</th>
                    <th className="is-end">Tickets</th>
                    <th className="is-end">Sales volume</th>
                    <th className="is-end">Earned</th>
                    <th className="is-end">Balance</th>
                    <th>Status</th>
                    <th className="is-end"><span className="ds-sr">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a._id} className={a.isActive ? "" : "is-off"}>
                      <td data-label="Affiliate" className="is-primary">
                        {a.name || "Affiliate"}
                        <span className="ds-cell-sub">{a.email || "—"}</span>
                        <span className="ds-cell-sub aaf-date">Joined {a.joinedAt ? new Date(a.joinedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—"}</span>
                      </td>
                      <td data-label="Code">
                        {a.affiliateCode ? <code className="aaf-code">{a.affiliateCode}</code> : <span className="aaf-dim">—</span>}
                      </td>
                      <td data-label="Tickets" className="is-end">{Number(a.ticketsSold || 0).toLocaleString()}</td>
                      <td data-label="Sales volume" className="is-end">{fmtNaira(a.salesVolume)}</td>
                      <td data-label="Earned" className="is-end">{fmtNaira(a.totalEarned)}</td>
                      <td data-label="Balance" className="is-end"><strong>{fmtNaira(a.balance)}</strong></td>
                      <td data-label="Status"><Stamp status={a.isActive ? "ACTIVE" : "REVOKED"}>{a.isActive ? "active" : "revoked"}</Stamp></td>
                      <td data-label="Actions" className="is-end">
                        <div className="adm-row-actions">
                          <button
                            type="button"
                            className={`adm-mini ${a.isActive ? "is-danger" : "is-good"}`}
                            disabled={processingId === a._id}
                            onClick={() => handleToggle(a)}
                          >
                            {processingId === a._id ? "…" : a.isActive ? "Revoke" : "Reinstate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}</Paged>
        )}
      </Panel>
    </AdminPage>
  );
}
