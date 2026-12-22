/* ═══════════════════════════════════════════════════════════
   AdminAmbassadors.jsx — Campus ambassadors (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head          kicker · title
     stats         waiting · approved · rejected · total
     leaderboard   partners ranked: tickets · revenue · organizers · commission
     toolbar       status tabs with counts
     applications  application cards (who · campus · reach · motivation)
     dialog        full application · approve / reject / revoke / reinstate
   Load, leaderboard and action logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Detail, Section } from "../../components/AdminDetails";
import AdminPage from "../../components/AdminPage";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, Panel, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { num } from "../../utils/organizerFormat";
import "../../styles/admin-ambassadors.css";

const STATUSES = ["ALL", "APPLIED", "APPROVED", "REJECTED", "REVOKED"];
const STATUS_LABEL = { ALL: "All", APPLIED: "Waiting", APPROVED: "Approved", REJECTED: "Rejected", REVOKED: "Revoked" };

const fmtNaira = (n) => `₦${Number(n || 0).toLocaleString()}`;

const normStatus = (s) => (s || "APPLIED").toUpperCase();

function initials(name) {
  return (
    String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AdminAmbassadors() {
  const navigate = useNavigate();
  const [ambassadors, setAmbassadors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [processingId, setProcessingId] = useState(null);
  const [selected, setSelected] = useState(null);
  const [successMessage, setSuccessMessage] = useState("");
  const [leaders, setLeaders] = useState([]);

  async function loadLeaderboard() {
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/ambassadors/leaderboard`,
        { headers: { Authorization: `Bearer ${getToken()}` } }
      );
      if (!res.ok) throw new Error();
      const data = await res.json();
      setLeaders(Array.isArray(data) ? data : []);
    } catch {
      /* leaderboard is non-blocking — leave as-is */
    }
  }

  async function loadAmbassadors() {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/ambassadors`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error("Session expired");

      const data = await res.json();
      setAmbassadors(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load ambassador applications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAmbassadors();
    loadLeaderboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  async function handleAction(id, action) {
    if (processingId) return;

    setProcessingId(id);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/ambassadors/${id}/${action}`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Action failed");

      setSuccessMessage(data.message || `Application ${action}d successfully!`);
      setTimeout(() => setSuccessMessage(""), 3000);

      setSelected(null);
      await Promise.all([loadAmbassadors(), loadLeaderboard()]);
    } catch {
      setError("Action failed. Please try again.");
    } finally {
      setProcessingId(null);
    }
  }

  function confirmRevoke(id) {
    if (
      window.confirm(
        "Revoke this partner? Their invite code will stop working immediately."
      )
    ) {
      handleAction(id, "revoke");
    }
  }

  const filtered = ambassadors.filter(
    (a) => statusFilter === "ALL" || normStatus(a.status) === statusFilter
  );

  const stats = {
    applied: ambassadors.filter((a) => normStatus(a.status) === "APPLIED").length,
    approved: ambassadors.filter((a) => normStatus(a.status) === "APPROVED").length,
    rejected: ambassadors.filter((a) => normStatus(a.status) === "REJECTED").length,
  };
  const counts = ambassadors.reduce(
    (c, a) => ({ ...c, [normStatus(a.status)]: (c[normStatus(a.status)] || 0) + 1 }),
    { ALL: ambassadors.length },
  );

  return (
    <AdminPage
      active="/admin/ambassadors"
      className="aam-page"
      kicker="Community"
      title="Campus ambassadors"
      sub="Review Campus Partner applications and track what approved partners bring in."
      loading={loading}
      error={error}
    >
      <section className="ds-stats is-4" aria-label="Summary">
        <Stat icon="clock" label="Waiting for review" value={num(stats.applied)} meta="New applications" tone={stats.applied ? "accent" : undefined} />
        <Stat icon="checkCircle" label="Approved" value={num(stats.approved)} meta="Active partners" tone="good" />
        <Stat icon="closeCircle" label="Rejected" value={num(stats.rejected)} meta="Not taken forward" />
        <Stat icon="graduation" label="Total" value={num(ambassadors.length)} meta="All applications" />
      </section>

      {successMessage && (
        <p className="ds-alert is-good aam-success" role="status">
          <Icon name="checkCircle" size={16} />
          <span>{successMessage}</span>
          <button type="button" className="aam-success-close" onClick={() => setSuccessMessage("")} aria-label="Dismiss">
            <Icon name="x" size={14} />
          </button>
        </p>
      )}

      {/* Partner leaderboard */}
      <Panel label={<><Icon name="trophy" size={13} /> Leaderboard</>} title="Partner leaderboard" meta="What each partner's invite code has brought in." className="adm-table-panel aam-lb">
        {leaders.length === 0 ? (
          <Empty icon="trophy" title="No approved partners yet">Approve an application to start the board.</Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table aam-lb-table">
              <thead>
                <tr>
                  <th>Partner</th>
                  <th className="is-end">Tickets</th>
                  <th className="is-end">Revenue</th>
                  <th className="is-end">Organizers</th>
                  <th className="is-end">Commission</th>
                  <th className="is-end"><span className="ds-sr">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {leaders.map((l, i) => (
                  <tr key={l.id} className={l.status === "REVOKED" ? "is-revoked" : ""}>
                    <td data-label="Partner" className="is-primary">
                      <span className="aam-who">
                        <span className={`aam-rank ${i < 3 ? `is-${i + 1}` : ""}`}>{String(i + 1).padStart(2, "0")}</span>
                        <span>
                          {l.fullName || "Partner"}
                          {l.status === "REVOKED" && <> <Stamp status="REVOKED" /></>}
                          <span className="ds-cell-sub">
                            {l.university || "—"}
                            {l.inviteCode && <> · <code className="aam-code">{l.inviteCode}</code></>}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td data-label="Tickets" className="is-end">{Number(l.ticketsSold || 0).toLocaleString()}</td>
                    <td data-label="Revenue" className="is-end">{fmtNaira(l.revenue)}</td>
                    <td data-label="Organizers" className="is-end">{Number(l.organizersOnboarded || 0).toLocaleString()}</td>
                    <td data-label="Commission" className="is-end"><strong>{fmtNaira(l.commissionEarned)}</strong></td>
                    <td data-label="Actions" className="is-end">
                      <div className="adm-row-actions">
                        {l.status === "APPROVED" ? (
                          <button
                            type="button"
                            className="adm-mini is-danger"
                            disabled={processingId === l.id}
                            onClick={() => confirmRevoke(l.id)}
                          >
                            {processingId === l.id ? "…" : "Revoke"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="adm-mini is-good"
                            disabled={processingId === l.id}
                            onClick={() => handleAction(l.id, "reinstate")}
                          >
                            {processingId === l.id ? "…" : "Reinstate"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {/* Filter */}
      <div className="adm-toolbar">
        <h2 className="aam-section-title">Applications</h2>
        <div className="adm-tabs" role="tablist" aria-label="Filter by status">
          {STATUSES.map((status) => (
            <button type="button" role="tab" key={status} aria-selected={statusFilter === status} className={statusFilter === status ? "is-active" : ""} onClick={() => setStatusFilter(status)}>
              {STATUS_LABEL[status]}
              <small>{num(counts[status] || 0)}</small>
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <Empty icon="graduation" title="No ambassador applications">Nothing with this status right now.</Empty>
      ) : (
        <Paged items={filtered} perPage={12} label="ambassadors" light>{(rows) => (
          <div className="aam-grid">
            {rows.map((amb) => {
              const st = normStatus(amb.status);
              return (
                <article key={amb._id} className={`aam-card is-${st.toLowerCase()}`}>
                  <button type="button" className="aam-card-hit" onClick={() => setSelected(amb)} aria-label={`Open application from ${amb.fullName || "applicant"}`} />
                  <header className="aam-card-head">
                    <span className="adm-avatar" aria-hidden="true">{initials(amb.fullName)}</span>
                    <span className="aam-card-who">
                      <strong>{amb.fullName || "Applicant"}</strong>
                      <span>{amb.university || "—"}{amb.level ? ` · ${amb.level}` : ""}</span>
                    </span>
                    <Stamp status={st}>{STATUS_LABEL[st]?.toLowerCase()}</Stamp>
                  </header>

                  <dl className="aam-reach">
                    <div><dt>Organizers</dt><dd>{amb.organizersKnown ?? 0}</dd></div>
                    <div><dt>Orgs</dt><dd>{amb.organizationsCount ?? 0}</dd></div>
                    <div><dt>WhatsApp</dt><dd>{amb.whatsapp || "—"}</dd></div>
                  </dl>

                  {amb.motivation && <p className="aam-motivation">“{amb.motivation}”</p>}

                  <footer className="aam-card-foot">
                    {st === "APPROVED" && amb.inviteCode ? <code className="aam-code">{amb.inviteCode}</code> : <span />}
                    {st === "APPLIED" && (
                      <button type="button" className="adm-mini is-primary" onClick={() => setSelected(amb)}>
                        Review
                      </button>
                    )}
                    {st === "APPROVED" && (
                      <button
                        type="button"
                        className="adm-mini is-danger"
                        disabled={processingId === amb._id}
                        onClick={(e) => {
                          e.stopPropagation();
                          confirmRevoke(amb._id);
                        }}
                      >
                        {processingId === amb._id ? "…" : "Revoke"}
                      </button>
                    )}
                    {st === "REVOKED" && (
                      <button
                        type="button"
                        className="adm-mini is-good"
                        disabled={processingId === amb._id}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAction(amb._id, "reinstate");
                        }}
                      >
                        {processingId === amb._id ? "…" : "Reinstate"}
                      </button>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}</Paged>
      )}

      {/* Modal */}
      {selected && (
        <AmbassadorModal
          ambassador={selected}
          onClose={() => setSelected(null)}
          onApprove={() => handleAction(selected._id, "approve")}
          onReject={() => handleAction(selected._id, "reject")}
          onRevoke={() => confirmRevoke(selected._id)}
          onReinstate={() => handleAction(selected._id, "reinstate")}
          isProcessing={processingId === selected._id}
        />
      )}
    </AdminPage>
  );
}

/* ================= DIALOG ================= */

function AmbassadorModal({
  ambassador,
  onClose,
  onApprove,
  onReject,
  onRevoke,
  onReinstate,
  isProcessing,
}) {
  const status = normStatus(ambassador.status);
  return (
    <div className="ds-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="aam-modal-title">
      <div className="ds-modal adm-dialog is-wide aam-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="adm-dialog-close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={18} />
        </button>

        <header className="aam-modal-head">
          <span className="adm-avatar is-lg" aria-hidden="true">{initials(ambassador.fullName)}</span>
          <div>
            <span className="ds-label">
              Application · {ambassador.createdAt ? new Date(ambassador.createdAt).toLocaleDateString() : "—"}
            </span>
            <h3 id="aam-modal-title">{ambassador.fullName || "Applicant"}</h3>
            <Stamp status={status}>{STATUS_LABEL[status]?.toLowerCase()}</Stamp>
          </div>
        </header>

        <Section title="Contact">
          <Detail label="Email" value={ambassador.email} />
          <Detail label="WhatsApp" value={ambassador.whatsapp} mono />
        </Section>

        <Section title="Campus & reach">
          <Detail label="University" value={ambassador.university} wide />
          <Detail label="Department" value={ambassador.department} />
          <Detail label="Level" value={ambassador.level} />
          <Detail label="Organizers known" value={ambassador.organizersKnown ?? 0} />
          <Detail label="Organizations" value={ambassador.organizationsCount ?? 0} />
        </Section>

        {ambassador.socials && (
          <section className="adm-section">
            <h4>Social media</h4>
            <p className="aam-longtext">{ambassador.socials}</p>
          </section>
        )}

        <section className="adm-section">
          <h4>Motivation</h4>
          <blockquote className="aam-quote">{ambassador.motivation || "—"}</blockquote>
        </section>

        {status === "APPROVED" && ambassador.inviteCode && (
          <div className="aam-invite">
            <span>Invite code</span>
            <code>{ambassador.inviteCode}</code>
          </div>
        )}

        <div className="aam-modal-foot">
          <button type="button" className="ds-btn is-secondary" onClick={onClose} disabled={isProcessing}>
            Cancel
          </button>
          {status === "APPLIED" && (
            <>
              <button type="button" className="ds-btn adm-btn-danger" onClick={onReject} disabled={isProcessing}>
                {isProcessing ? "…" : "Reject"}
              </button>
              <button type="button" className="ds-btn is-primary" onClick={onApprove} disabled={isProcessing}>
                {isProcessing ? "…" : "Approve"}
              </button>
            </>
          )}
          {status === "APPROVED" && (
            <button type="button" className="ds-btn adm-btn-danger" onClick={onRevoke} disabled={isProcessing}>
              {isProcessing ? "…" : "Revoke"}
            </button>
          )}
          {status === "REVOKED" && (
            <button type="button" className="ds-btn is-primary" onClick={onReinstate} disabled={isProcessing}>
              {isProcessing ? "…" : "Reinstate"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
