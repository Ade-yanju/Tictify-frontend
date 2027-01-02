/* ═══════════════════════════════════════════════════════════
   AdminWithdrawals.jsx — Payouts (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head      kicker · title
     notices   success / error after a reject
     stats     needs attention · processing · settled · requested
     toolbar   status tabs with counts
     table     organizer · requested · to bank · account · date · status
     dialog    payout slip (requested − fee = to bank) · details · reject
   Load and reject logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminPage from "../../components/AdminPage";
import { Detail, Section } from "../../components/AdminDetails";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, Panel, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { compactNaira, naira, num } from "../../utils/organizerFormat";
import "../../styles/admin-withdrawals.css";

function maskAccountNumber(accountNumber) {
  const value = String(accountNumber || "");
  if (!value) return "—";
  return value.length > 4 ? `•••• ${value.slice(-4)}` : value;
}

function payoutAmount(withdrawal) {
  return withdrawal?.netAmount ?? withdrawal?.amount ?? 0;
}

function payoutStatusLabel(status) {
  if (status === "SUCCESS") return "Settled / confirmed";
  if (status === "PROCESSING") return "Sent to Paystack — awaiting confirmation";
  if (status === "FAILED") return "Failed — funds returned";
  if (status === "PENDING") return "Queued — automatic retry";
  return status || "—";
}

const STATUS_TABS = [
  ["ALL", "All"],
  ["AWAITING_OTP", "Awaiting OTP"],
  ["PENDING", "Queued"],
  ["PROCESSING", "Processing"],
  ["SUCCESS", "Settled"],
  ["FAILED", "Failed"],
  ["REJECTED", "Rejected"],
  ["CANCELLED", "Cancelled by user"],
  ["EXPIRED", "Expired"],
];

const STAMP_TEXT = Object.fromEntries(STATUS_TABS.slice(1));

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—";

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AdminWithdrawals() {
  const navigate = useNavigate();
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedWithdrawal, setSelectedWithdrawal] = useState(null);
  const [processingId, setProcessingId] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  async function loadWithdrawals() {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/withdrawals`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error("Session expired");

      const data = await res.json();
      setWithdrawals(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Unable to load withdrawal requests.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWithdrawals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigate]);

  async function handleReject(withdrawal) {
    if (!withdrawal?._id || processingId) return;
    if (!window.confirm("Reject this queued withdrawal and return the held funds to the organizer wallet?")) return;

    setProcessingId(withdrawal._id);
    setActionError("");
    setSuccessMessage("");

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL}/api/admin/withdrawals/${withdrawal._id}/reject`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not reject withdrawal");

      setSelectedWithdrawal(null);
      setSuccessMessage(data.message || "Withdrawal rejected and funds returned.");
      await loadWithdrawals();
    } catch (err) {
      setActionError(err.message || "Could not reject withdrawal.");
    } finally {
      setProcessingId("");
    }
  }

  const filteredWithdrawals = withdrawals.filter(
    (w) => statusFilter === "ALL" || w.status === statusFilter
  );

  const stats = {
    awaitingOtp: withdrawals.filter((w) => w.status === "AWAITING_OTP").length,
    pending: withdrawals.filter((w) => w.status === "PENDING").length,
    processing: withdrawals.filter((w) => w.status === "PROCESSING").length,
    successful: withdrawals.filter((w) => w.status === "SUCCESS").length,
    rejected: withdrawals.filter((w) => w.status === "REJECTED").length,
    totalAmount: withdrawals.reduce((sum, w) => sum + (w.amount || 0), 0),
    settledAmount: withdrawals
      .filter((w) => w.status === "SUCCESS")
      .reduce((sum, w) => sum + payoutAmount(w), 0),
  };

  const counts = withdrawals.reduce(
    (c, w) => ({ ...c, [w.status]: (c[w.status] || 0) + 1 }),
    { ALL: withdrawals.length },
  );
  const attention = stats.awaitingOtp + stats.pending;

  return (
    <AdminPage
      active="/admin/withdrawals"
      className="awd-page"
      kicker="Operations"
      title="Payouts"
      sub="Organizer withdrawals to their banks. Payouts send automatically; reject a queued one to return the funds."
      loading={loading}
      error={error}
    >
      {successMessage && <p className="ds-alert is-good" role="status"><Icon name="checkCircle" size={16} /><span>{successMessage}</span></p>}
      {actionError && !selectedWithdrawal && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{actionError}</span></p>}

      <section className="ds-stats is-4" aria-label="Summary">
        <Stat icon="clock" label="Needs attention" value={num(attention)} meta={`${num(stats.awaitingOtp)} awaiting OTP · ${num(stats.pending)} queued`} tone={attention ? "accent" : undefined} />
        <Stat icon="bolt" label="Processing" value={num(stats.processing)} meta="Sent to Paystack" />
        <Stat icon="bank" label="Settled to banks" value={compactNaira(stats.settledAmount)} title={naira(stats.settledAmount)} meta={`${num(stats.successful)} payouts confirmed`} tone="good" />
        <Stat icon="coins" label="Total requested" value={compactNaira(stats.totalAmount)} title={naira(stats.totalAmount)} meta={`${num(stats.rejected)} rejected over time`} />
      </section>

      <div className="adm-toolbar">
        <div className="adm-tabs" role="tablist" aria-label="Filter by status">
          {STATUS_TABS.map(([value, label]) => (
            <button type="button" role="tab" key={value} aria-selected={statusFilter === value} className={statusFilter === value ? "is-active" : ""} onClick={() => setStatusFilter(value)}>
              {label}
              <small>{num(counts[value] || 0)}</small>
            </button>
          ))}
        </div>
      </div>

      <Panel className="adm-table-panel">
        {filteredWithdrawals.length === 0 ? (
          <Empty icon="wallet" title="No withdrawal requests">Nothing with this status right now.</Empty>
        ) : (
          <Paged items={filteredWithdrawals} perPage={12} label="withdrawals" light>{(rows) => (
            <div className="ds-table-wrap">
              <table className="ds-table awd-table">
                <thead>
                  <tr>
                    <th>Organizer</th>
                    <th className="is-end">Requested</th>
                    <th className="is-end">To bank</th>
                    <th>Account</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="is-end"><span className="ds-sr">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((withdrawal) => (
                    <tr key={withdrawal._id} className="is-clickable" onClick={() => setSelectedWithdrawal(withdrawal)}>
                      <td data-label="Organizer" className="is-primary">
                        {withdrawal.organizer?.name || "Organizer"}
                        <span className="ds-cell-sub">{withdrawal.organizer?.email}</span>
                      </td>
                      <td data-label="Requested" className="is-end awd-num">{naira(withdrawal.amount || 0)}</td>
                      <td data-label="To bank" className="is-end awd-num"><strong>{naira(payoutAmount(withdrawal))}</strong></td>
                      <td data-label="Account">
                        <span className="awd-acct">
                          <span>{withdrawal.bankDetails?.bankName || "—"}</span>
                          <span className="ds-cell-sub">
                            <code>{maskAccountNumber(withdrawal.bankDetails?.accountNumber)}</code>
                            {withdrawal.bankDetails?.accountName ? ` · ${withdrawal.bankDetails.accountName}` : ""}
                          </span>
                        </span>
                      </td>
                      <td data-label="Date" className="awd-date">{fmtDate(withdrawal.createdAt)}</td>
                      <td data-label="Status"><Stamp status={withdrawal.status}>{STAMP_TEXT[withdrawal.status]}</Stamp></td>
                      <td data-label="Actions" className="is-end">
                        <div className="adm-row-actions">
                          <button
                            type="button"
                            className={`adm-mini ${withdrawal.status === "PENDING" ? "is-primary" : ""}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedWithdrawal(withdrawal);
                            }}
                          >
                            <Icon name="eye" size={14} />
                            {withdrawal.status === "PENDING" ? "Review" : "Details"}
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

      {/* Modal */}
      {selectedWithdrawal && (
        <WithdrawalModal
          withdrawal={selectedWithdrawal}
          onClose={() => setSelectedWithdrawal(null)}
          onReject={handleReject}
          isProcessing={processingId === selectedWithdrawal._id}
          actionError={actionError}
        />
      )}
    </AdminPage>
  );
}

/* ================= DETAIL DIALOG ================= */

function WithdrawalModal({ withdrawal, onClose, onReject, isProcessing, actionError }) {
  return (
    <div className="ds-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="awd-modal-title">
      <div className="ds-modal adm-dialog is-wide awd-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="adm-dialog-close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={18} />
        </button>

        <div className="awd-modal-head">
          <span className="ds-label">Withdrawal · {fmtDate(withdrawal.createdAt)}</span>
          <h3 id="awd-modal-title">{withdrawal.organizer?.name || "Organizer"}</h3>
          <div className="awd-modal-state">
            <Stamp status={withdrawal.status}>{STAMP_TEXT[withdrawal.status]}</Stamp>
            <span>{payoutStatusLabel(withdrawal.status)}</span>
          </div>
        </div>

        {/* Payout slip */}
        <div className="awd-slip" aria-label="Payout breakdown">
          <div><span>Requested</span><b>{naira(withdrawal.amount || 0)}</b></div>
          <div><span>Transfer fee</span><b>− {naira(withdrawal.transferFee || 0)}</b></div>
          <div className="is-total"><span>To bank</span><b>{naira(payoutAmount(withdrawal))}</b></div>
        </div>

        <Section title="Settlement account">
          <Detail label="Bank" value={withdrawal.bankDetails?.bankName} />
          <Detail label="Account number" value={withdrawal.bankDetails?.accountNumber} mono />
          <Detail label="Account name" value={withdrawal.bankDetails?.accountName} wide />
          {withdrawal.bankDetails?.swiftCode && <Detail label="SWIFT code" value={withdrawal.bankDetails?.swiftCode} mono />}
        </Section>

        <Section title="Organizer">
          <Detail label="Name" value={withdrawal.organizer?.name} />
          <Detail label="Email" value={withdrawal.organizer?.email} />
        </Section>

        <Section title="Timeline">
          <Detail label="Requested" value={new Date(withdrawal.createdAt).toLocaleString()} />
          {withdrawal.approvedAt && <Detail label="Approved" value={new Date(withdrawal.approvedAt).toLocaleString()} />}
          {withdrawal.paystackReference && <Detail label="Paystack reference" value={withdrawal.paystackReference} mono wide />}
          {withdrawal.processedBy && <Detail label="Processed by" value={withdrawal.processedBy.name || withdrawal.processedBy.email} />}
          {withdrawal.processedBy?.email && <Detail label="Admin email" value={withdrawal.processedBy.email} />}
        </Section>

        {withdrawal.failureReason && (
          <p className="ds-alert is-warn"><Icon name="info" size={16} /><span>{withdrawal.failureReason}</span></p>
        )}

        {actionError && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{actionError}</span></p>}

        <div className={withdrawal.status === "PENDING" ? "adm-dialog-actions" : ""}>
          <button type="button" className="ds-btn is-secondary is-block" onClick={onClose}>
            Close
          </button>
          {withdrawal.status === "PENDING" && (
            <button
              type="button"
              className="ds-btn adm-btn-danger"
              onClick={() => onReject(withdrawal)}
              disabled={isProcessing}
            >
              {isProcessing ? "Rejecting…" : "Reject & refund"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
