/* ═══════════════════════════════════════════════════════════
   InstallmentPlan.jsx — a reserved ticket, part-paid.
   Purple head with the plan status, paper body with what's paid,
   what's left (meter), the deadline, and the pay-now form.
   Fetch / pay logic is unchanged. Styles: styles/installment-plan.css
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Icon from "../components/Icon";
import { PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import "../styles/installment-plan.css";

function money(value) {
  return `₦${Number(value || 0).toLocaleString()}`;
}

const STATUS_TEXT = {
  RESERVED: "Reserved",
  PARTIALLY_PAID: "Part paid",
  PAID: "Paid in full",
  REFUNDED: "Refunded",
  EXPIRED: "Expired",
};

function PlanSkeleton() {
  return (
    <PubLoading label="Loading your reservation…" className="ipx-wrap">
      <div className="ipx-ticket">
        <div className="ipx-head"><Skel w={180} h={12} style={{ opacity: .5 }} /></div>
        <div className="ipx-body">
          <Skel paper w="70%" h={44} />
          <Skel paper w="45%" h={16} style={{ marginTop: 12 }} />
          <Skel paper w="100%" h={10} r={99} style={{ marginTop: 28 }} />
          <div className="ipx-facts">
            {[0, 1, 2, 3].map((i) => (
              <div key={i}><Skel paper w={70} h={10} /><Skel paper w="70%" h={20} style={{ marginTop: 8 }} /></div>
            ))}
          </div>
          <Skel paper w="100%" h={56} r={12} style={{ marginTop: 22 }} />
          <Skel paper w="100%" h={58} r={14} style={{ marginTop: 14 }} />
        </div>
      </div>
    </PubLoading>
  );
}

export default function InstallmentPlan() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [plan, setPlan] = useState(null);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.VITE_API_URL}/api/installments/${token}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Reservation not found");
        return data;
      })
      .then((data) => {
        if (!active) return;
        setPlan(data);
        setAmount(String(data.amountRemaining || ""));
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [token]);

  const dueLabel = useMemo(() => {
    if (!plan?.dueAt) return "—";
    return new Date(plan.dueAt).toLocaleString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }, [plan]);

  async function payBalance() {
    setProcessing(true);
    setError("");
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/installments/${token}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amount === "" ? plan.amountRemaining : Number(amount) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not start payment");
      window.location.href = data.paymentUrl;
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  }

  if (loading) return <PubPage className="ipx-page"><PlanSkeleton /></PubPage>;
  if (error && !plan) {
    return (
      <PubPage className="ipx-page">
        <div className="ipx-wrap">
          <PubStatus
            tone="bad"
            kicker="Installments"
            title="Reservation unavailable"
            actions={
              <button type="button" className="tk-btn tk-btn--ink" onClick={() => navigate("/my-tickets")}>
                Find my tickets
              </button>
            }
          >
            {error}
          </PubStatus>
        </div>
      </PubPage>
    );
  }

  const paid = plan.status === "PAID";
  const refunded = plan.status === "REFUNDED";
  const expired = plan.status === "EXPIRED";
  const inactive = !["RESERVED", "PARTIALLY_PAID"].includes(plan.status);

  const total = Number(plan.amountPaid || 0) + Number(plan.amountRemaining || 0);
  const paidPct = total > 0 ? Math.min(100, Math.round((Number(plan.amountPaid || 0) / total) * 100)) : 0;
  const tone = paid ? "is-good" : refunded || expired ? "is-off" : "is-live";

  return (
    <PubPage className="ipx-page">
      <div className="ipx-wrap">
        <article className={`ipx-ticket ${tone}`}>
          <div className="ipx-head">
            <span className="tk-mono">Installment reservation</span>
            <span className="ipx-chip tk-mono">{STATUS_TEXT[plan.status] || plan.status.replaceAll("_", " ")}</span>
          </div>
          <div className="ipx-body">
            <h1 className="ipx-title tk-display">
              {paid ? "Your ticket is ready" : refunded ? "Reservation refunded" : expired ? "Reservation expired" : "Complete your payment"}
            </h1>
            <p className="ipx-event">{plan.eventTitle}</p>
            <p className="ipx-holder tk-mono">
              <span>{plan.ticketType} × {plan.quantity}</span>
              <span>{plan.name} · {plan.email}</span>
            </p>

            <div className="ipx-meter">
              <div className="ipx-meter-top tk-mono">
                <span>Paid {paidPct}%</span>
                <span>{money(total)} total</span>
              </div>
              <div
                className="ipx-track"
                role="progressbar"
                aria-label="Amount paid"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={paidPct}
              >
                <span style={{ width: `${Math.max(paidPct, 2)}%` }} />
              </div>
            </div>

            <dl className="ipx-facts">
              <div><dt className="tk-mono">Paid</dt><dd>{money(plan.amountPaid)}</dd></div>
              <div><dt className="tk-mono">Remaining</dt><dd className={paid ? "" : "is-strong"}>{money(plan.amountRemaining)}</dd></div>
              <div className="is-wide"><dt className="tk-mono">Complete by</dt><dd>{dueLabel}</dd></div>
            </dl>

            {paid ? (
              <>
                <p className="tk-alert tk-alert--ok">Your QR ticket has been issued and sent to your email.</p>
                <button type="button" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" onClick={() => navigate(`/success/${plan.reference}`)}>
                  View ticket <Icon name="arrowRight" />
                </button>
              </>
            ) : refunded ? (
              <p className="tk-alert tk-alert--info">This reservation expired before completion. A full refund has been issued to your original payment method.</p>
            ) : inactive ? (
              <p className="tk-alert tk-alert--info">This reservation is no longer active. If a refund is pending, it will be sent to your original payment method.</p>
            ) : (
              <div className="ipx-pay">
                <div className="tk-field">
                  <label className="tk-field__label" htmlFor="ip-amount">Amount to pay now</label>
                  <div className="ipx-amount">
                    <span aria-hidden="true">₦</span>
                    <input
                      id="ip-amount"
                      className="tk-input"
                      type="number"
                      inputMode="numeric"
                      min="1"
                      max={plan.amountRemaining}
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      aria-describedby="ip-amount-help"
                    />
                  </div>
                  <p className="tk-hint" id="ip-amount-help">You can pay the full remaining balance or make another part payment. Payment processing fees are shown by Paystack.</p>
                </div>
                {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}
                <button type="button" className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" disabled={processing} onClick={payBalance}>
                  {processing ? "Opening secure payment…" : <>Pay {money(amount || plan.amountRemaining)} <Icon name="arrowRight" /></>}
                </button>
              </div>
            )}
            <p className="ipx-ref tk-mono"><span>Reference</span><span>{plan.reference}</span></p>
          </div>
        </article>
      </div>
    </PubPage>
  );
}
