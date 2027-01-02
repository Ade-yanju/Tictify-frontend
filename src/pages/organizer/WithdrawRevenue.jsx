/* ═══════════════════════════════════════════════════════════
   WithdrawRevenue.jsx — Withdraw to your bank
   Built on the organizer design system (components/OrganizerDS).
   Frame: header · balance pass + latest payout + notes (5) ·
   transfer slip form (7) · OTP confirmation modal.
   All request / OTP / tracking logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { getToken } from "../../services/authService";
import { useNavigate } from "react-router-dom";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import { PageHead, Stamp, Skeleton } from "../../components/OrganizerDS";
import { naira } from "../../utils/organizerFormat";
import { botNumber } from "../../utils/whatsapp";
import "../../styles/organizer-withdraw.css";

// Fallback only for local/test environments. Production bank options come
// from the backend's live Paystack bank list.
const NIGERIAN_BANKS = [
  { code: "", name: "-- Select Bank --" },
  { code: "044", name: "Access Bank" },
  { code: "011", name: "First Bank of Nigeria" },
  { code: "058", name: "Guaranty Trust Bank (GTB)" },
  { code: "50211", name: "Kuda Bank" },
  { code: "50515", name: "Moniepoint MFB" },
  { code: "999992", name: "OPay (Digital Bank)" }, // Fixed code for Paystack
  { code: "033", name: "United Bank for Africa (UBA)" },
  { code: "057", name: "Zenith Bank" },
];

const OTP_TTL_MS = 10 * 60 * 1000;
/* This is only a display estimate. The backend calculates and stores the
   final fee, which is the source of truth for every withdrawal. */
function getTransferCharge(amount) {
  return amount > 0 ? 100 : 0;
}

function formatOtpCountdown(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = String(Math.floor(safeSeconds / 60)).padStart(2, "0");
  const remaining = String(safeSeconds % 60).padStart(2, "0");
  return `${minutes}:${remaining}`;
}

export default function WithdrawRevenue() {

  const navigate = useNavigate();
  const [form, setForm] = useState({
    amount: "",
    bankCode: "",
    accountNumber: "",
    accountName: "",
  });
  const [balance, setBalance] = useState(0);
  const [banks, setBanks] = useState(NIGERIAN_BANKS);
  const [latestWithdrawal, setLatestWithdrawal] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingBalance, setLoadingBalance] = useState(true);
  const [modal, setModal] = useState({
    open: false,
    type: "success",
    title: "",
    message: "",
  });

  // OTP confirmation step (opened after a 201 { requiresOtp: true } response)
  const [otpStep, setOtpStep] = useState({
    open: false,
    withdrawalId: null,
    message: "",
    expiresAt: null,
    whatsappLinked: false,
  });
  const [otp, setOtp] = useState("");
  const [resending, setResending] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  // Cancel: the withdrawal id being cancelled, and the inline "are you sure?"
  const [cancelling, setCancelling] = useState(null);
  const [askCancel, setAskCancel] = useState(false);

  async function loadBalance() {
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/dashboard/organizer`,
        {
          headers: { Authorization: `Bearer ${getToken()}` },
        },
      );
      const data = await res.json();
      setBalance(Number(data?.stats?.walletBalance || 0));
    } catch {
      // Balance fetch failed - keep default 0
    } finally {
      setLoadingBalance(false);
    }
  }

  async function loadBanks() {
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/withdrawals/banks`,
        { headers: { Authorization: `Bearer ${getToken()}` } },
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data?.banks) && data.banks.length) {
        setBanks([{ code: "", name: "-- Select Bank --" }, ...data.banks]);
      }
    } catch {
      // Keep the small fallback list for local/test environments where the
      // backend may not have Paystack credentials configured.
    }
  }

  async function loadWithdrawalHistory() {
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/withdrawals/all`,
        { headers: { Authorization: `Bearer ${getToken()}` } },
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data) && data.length) {
        setLatestWithdrawal(data[0]);
      }
    } catch {
      // Withdrawal history is non-blocking; the server status remains the
      // source of truth when a request is actively being tracked.
    }
  }

  useEffect(() => {
    loadBalance();
    loadBanks();
    loadWithdrawalHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!otpStep.open || !otpStep.expiresAt) {
      setOtpSecondsLeft(0);
      return undefined;
    }

    const updateCountdown = () => {
      setOtpSecondsLeft(Math.max(0, Math.ceil((otpStep.expiresAt - Date.now()) / 1000)));
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [otpStep.open, otpStep.expiresAt]);

  // Fixed: Ensure the input value is always a clean number string (no commas)
  function updateField(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function submit(e) {
    e.preventDefault();
    const amountNum = Number(form.amount);

    if (!amountNum || !Number.isInteger(amountNum) || amountNum < 500) {
      return setModal({
        open: true,
        type: "error",
        message: "Minimum withdrawal is ₦500 (whole naira only).",
      });
    }

    if (amountNum > balance) {
      return setModal({
        open: true,
        type: "error",
        message: "Insufficient balance.",
      });
    }

    setLoading(true);
    try {
      const selectedBank = banks.find((b) => b.code === form.bankCode);

      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/withdrawals/request`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({
            amount: amountNum,
            bankDetails: {
              bankName: selectedBank?.name || "",
              bankCode: form.bankCode,
              accountNumber: form.accountNumber.trim(),
              accountName: form.accountName.trim(),
            },
          }),
        },
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Withdrawal failed");

      if (data.requiresOtp) {
        // No money moves yet — the server emailed a 6-digit code.
        // Keep the form filled so a re-request is painless if the code expires.
        setOtp("");
        setOtpError("");
        const serverExpiresAt = Date.parse(data.otpExpiresAt || "");
        const expiresAt = Number.isFinite(serverExpiresAt)
          ? serverExpiresAt
          : Date.now() + OTP_TTL_MS;
        setOtpStep({
          open: true,
          withdrawalId: data.withdrawalId,
          message:
            data.message ||
            "We sent a 6-digit confirmation code to your email.",
          expiresAt,
          whatsappLinked: Boolean(data.whatsappLinked),
        });
      } else {
        // Legacy path (no OTP required) — original success behavior
        setModal({
          open: true,
          type: "success",
          title: "",
          message: "Payout successful! Funds are arriving now.",
        });
        // Reload the server balance instead of applying a client-side
        // subtraction. Wallet holds and provider settlement are backend truth.
        loadBalance();
        setForm({
          amount: "",
          bankCode: "",
          accountNumber: "",
          accountName: "",
        });
      }
    } catch (err) {
      setModal({ open: true, type: "error", title: "", message: err.message });
    } finally {
      setLoading(false);
    }
  }

  /* The organizer's own cancel: while waiting for the code, or queued and
     not yet sent to the bank (the held funds go back to the wallet). */
  async function cancelWithdrawal(withdrawalId) {
    if (!withdrawalId || cancelling) return;
    setCancelling(withdrawalId);
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/withdrawals/${withdrawalId}/cancel`,
        { method: "POST", headers: { Authorization: `Bearer ${getToken()}` } },
      );
      const data = await res.json().catch(() => ({}));
      if (otpStep.withdrawalId === withdrawalId) closeOtpStep();
      setAskCancel(false);
      if (data.withdrawal) setLatestWithdrawal((current) => (current?.id === withdrawalId ? data.withdrawal : current));
      setModal({
        open: true,
        type: res.ok ? "success" : "error",
        title: res.ok ? "Withdrawal cancelled" : "Couldn’t cancel",
        message: data.message || (res.ok ? "Your withdrawal was cancelled." : "Could not cancel the withdrawal. Try again."),
      });
      loadBalance();
      loadWithdrawalHistory();
    } catch {
      setModal({ open: true, type: "error", title: "Couldn’t cancel", message: "Check your connection and try again." });
    } finally {
      setCancelling(null);
    }
  }

  function closeOtpStep() {
    setOtpStep({ open: false, withdrawalId: null, message: "", expiresAt: null, whatsappLinked: false });
    setOtpSecondsLeft(0);
    setOtp("");
    setOtpError("");
  }

  /* A fresh code on email and the verified WhatsApp number */
  async function resendCode() {
    if (resending || !otpStep.withdrawalId) return;
    setResending(true);
    setOtpError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/withdrawals/${otpStep.withdrawalId}/resend-code`,
        { method: "POST", headers: { Authorization: `Bearer ${getToken()}` } },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not send a new code.");
      const serverExpiresAt = Date.parse(data.otpExpiresAt || "");
      setOtp("");
      setOtpStep((step) => ({
        ...step,
        message: data.message || step.message,
        expiresAt: Number.isFinite(serverExpiresAt) ? serverExpiresAt : Date.now() + OTP_TTL_MS,
        whatsappLinked: data.whatsappLinked ?? step.whatsappLinked,
      }));
    } catch (err) {
      setOtpError(err.message || "Could not send a new code.");
    } finally {
      setResending(false);
    }
  }

  async function trackWithdrawal(withdrawalId) {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // The transfer API is asynchronous. Keep the organizer page aligned with
    // the backend/webhook state for a short period, then leave the queued
    // message in place if the bank/provider is still processing.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await wait(5000);
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/withdrawals/${withdrawalId}/status`,
          { headers: { Authorization: `Bearer ${getToken()}` } },
        );
        if (!res.ok) continue;
        const status = await res.json();
        setLatestWithdrawal(status);
        if (status.status === "SUCCESS") {
          setModal({
            open: true,
            type: "success",
            title: "Payout completed 🎉",
            message: status.message,
          });
          await loadBalance();
          return;
        }
        if (status.status === "FAILED" || status.status === "REJECTED") {
          setModal({
            open: true,
            type: "error",
            title: "Withdrawal update",
            message: status.message,
          });
          await loadBalance();
          return;
        }
      } catch {
        // A temporary status request failure should not disturb the queued
        // withdrawal; the next scheduled attempt will reconcile it.
      }
    }
  }

  async function confirmOtp(e) {
    e.preventDefault();
    if (otp.length !== 6) {
      setOtpError("Enter the 6-digit code from your email or WhatsApp.");
      return;
    }

    if (otpSecondsLeft <= 0) {
      setOtpError("This code has expired. Tap Resend code for a new one.");
      return;
    }

    setOtpLoading(true);
    setOtpError("");
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/withdrawals/${otpStep.withdrawalId}/confirm`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify({ otp }),
        },
      );

      const data = await res.json();

      if (!res.ok) {
        const msg = data.message || "Confirmation failed. Try again.";
        // Expired code / too many attempts / withdrawal gone → start over
        if (res.status === 404 || data.status === "CANCELLED" || /expired|too many attempts/i.test(msg)) {
          closeOtpStep();
          setModal({ open: true, type: "error", title: "", message: msg });
        } else {
          // Wrong code — server message includes attempts left
          setOtpError(msg);
        }
        return;
      }

      closeOtpStep();
      setModal({
        open: true,
        type: "success",
        title:
          data.status === "SUCCESS"
            ? "Payout on the way! 🎉"
            : data.status === "PROCESSING"
              ? "Withdrawal processing"
              : "Withdrawal queued",
        message: data.message || "Your withdrawal has been confirmed.",
      });
      setForm({ amount: "", bankCode: "", accountNumber: "", accountName: "" });
      loadBalance();
      loadWithdrawalHistory();
      trackWithdrawal(otpStep.withdrawalId);
    } catch (err) {
      setOtpError(err.message || "Something went wrong. Try again.");
    } finally {
      setOtpLoading(false);
    }
  }

  const amountNum = Number(form.amount) || 0;
  const fee = getTransferCharge(amountNum);
  const quick = [["25%", 0.25], ["50%", 0.5], ["Max", 1]];
  const overBalance = amountNum > balance;

  return (
    <OrganizerChrome active="/organizer/withdraw" legacyPrefix="payout">
      {loading && (
        <div className="ds-overlay"><TictifyLoader fullScreen label="Sending your withdrawal securely…" /></div>
      )}

      {modal.open && (
        <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="wd-modal-title">
          <div className={`ds-modal wd-modal ${modal.type === "error" ? "is-error" : "is-success"}`}>
            <span className="wd-modal-icon" aria-hidden="true"><Icon name={modal.type === "error" ? "close" : "check"} size={22} /></span>
            <h3 id="wd-modal-title">{modal.title || (modal.type === "error" ? "Couldn’t withdraw" : "Done")}</h3>
            <p>{modal.message}</p>
            <button type="button" className="ds-btn is-primary is-block" onClick={() => setModal({ ...modal, open: false })}>OK</button>
          </div>
        </div>
      )}

      {otpStep.open && (
        <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="wd-otp-title">
          <form className="ds-modal wd-modal is-otp" onSubmit={confirmOtp}>
            <span className="wd-modal-icon" aria-hidden="true"><Icon name="mail" size={22} /></span>
            <h3 id="wd-otp-title">Confirm your withdrawal</h3>
            <p>{otpStep.message}</p>
            <label className="ds-field">
              <span className="ds-field-label">6-digit security code</span>
              <input
                className="wd-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="••••••"
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setOtpError("");
                }}
                aria-invalid={Boolean(otpError)}
                autoFocus
              />
            </label>
            {otpError && <p className="ds-alert is-bad" role="alert"><Icon name="alert" size={16} /> {otpError}</p>}
            <p className={`wd-otp-timer ${otpSecondsLeft > 0 && otpSecondsLeft <= 60 ? "is-urgent" : ""} ${otpSecondsLeft === 0 ? "is-expired" : ""}`}>
              <Icon name="clock" size={15} />
              {otpSecondsLeft > 0
                ? <span>Code expires in <strong>{formatOtpCountdown(otpSecondsLeft)}</strong>. No money moves until you confirm.</span>
                : <span>This code has expired. Tap <strong>Resend code</strong> for a new one.</span>}
            </p>
            <div className="wd-otp-help">
              <span>Didn&apos;t get the code?</span>
              <div className="wd-otp-help-actions">
                <button type="button" className="ds-btn is-secondary" onClick={resendCode} disabled={resending || otpLoading}>
                  <Icon name="mail" size={15} /> {resending ? "Sending…" : "Resend code"}
                </button>
                {otpStep.whatsappLinked && botNumber() && (
                  <a
                    className="ds-btn is-secondary"
                    href={`https://wa.me/${botNumber()}?text=${encodeURIComponent("CODE")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Icon name="whatsapp" size={15} /> Get code on WhatsApp
                  </a>
                )}
              </div>
              {!otpStep.whatsappLinked && (
                <small>Tip: link your WhatsApp in the Tictify bot to get codes there too, even when email is down.</small>
              )}
            </div>
            <button type="submit" className="ds-btn is-primary is-block" disabled={otpLoading || otp.length !== 6 || otpSecondsLeft <= 0}>
              {otpLoading ? "Confirming…" : "Confirm withdrawal"}
            </button>
            <button type="button" className="ds-btn is-secondary is-block wd-cancel-btn" onClick={() => cancelWithdrawal(otpStep.withdrawalId)} disabled={otpLoading || Boolean(cancelling)}>
              {cancelling ? "Cancelling…" : "Cancel withdrawal"}
            </button>
            <button type="button" className="wd-link-btn" onClick={closeOtpStep} disabled={otpLoading || Boolean(cancelling)}>Close and confirm later</button>
          </form>
        </div>
      )}

      {loadingBalance ? (
        <>
          <TictifyLoader compact label="Loading your balance…" />
          <Skeleton blocks={[96, [300, 460]]} />
        </>
      ) : (
        <div className="ds-page wd-page">
          <PageHead kicker="Payouts" title="Withdraw" sub="Move your ticket earnings to any Nigerian bank account.">
            <button type="button" className="ds-btn is-secondary" onClick={() => navigate("/organizer/transactions")}>
              <Icon name="ticket" size={16} /> Payout history
            </button>
          </PageHead>

          <div className="wd-grid">
            <div className="wd-side">
              <section className="wd-pass" aria-label="Available balance">
                <span className="wd-pass-label"><Icon name="wallet" size={15} /> Available balance</span>
                <strong className="wd-pass-value">{naira(balance)}</strong>
                <span className="wd-pass-note">Earnings from all your live and past events</span>
              </section>

              {latestWithdrawal && (
                <section className="ds-panel wd-latest" aria-label="Latest withdrawal">
                  <div className="wd-latest-top">
                    <span className="ds-label">Latest withdrawal</span>
                    <Stamp status={latestWithdrawal.status} />
                  </div>
                  {latestWithdrawal.message && <p>{latestWithdrawal.message}</p>}
                  {latestWithdrawal.accountLast4 && (
                    <small><Icon name="bank" size={14} /> {latestWithdrawal.bankName || "Bank account"} ····{latestWithdrawal.accountLast4}</small>
                  )}
                  {latestWithdrawal.canCancel && (
                    askCancel ? (
                      <div className="wd-cancel-ask" role="group" aria-label="Cancel this withdrawal?">
                        <p>
                          Cancel this {naira(latestWithdrawal.amount)} withdrawal?{" "}
                          {latestWithdrawal.status === "AWAITING_OTP"
                            ? "No money has left your wallet yet."
                            : "The money held for it goes back to your wallet."}
                        </p>
                        <div>
                          <button type="button" className="ds-btn is-secondary wd-cancel-btn" onClick={() => cancelWithdrawal(latestWithdrawal.id)} disabled={Boolean(cancelling)}>
                            {cancelling ? "Cancelling…" : "Yes, cancel it"}
                          </button>
                          <button type="button" className="ds-btn is-secondary" onClick={() => setAskCancel(false)} disabled={Boolean(cancelling)}>Keep it</button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" className="ds-btn is-secondary wd-cancel-btn" onClick={() => setAskCancel(true)}>
                        <Icon name="close" size={15} /> Cancel withdrawal
                      </button>
                    )
                  )}
                </section>
              )}

              <ul className="wd-notes">
                <li><Icon name="bolt" size={15} /> Most payouts land within minutes; some banks take up to 24 hours.</li>
                <li><Icon name="shield" size={15} /> Every withdrawal is confirmed with a code sent to your email and your linked WhatsApp.</li>
                <li><Icon name="info" size={15} /> Minimum ₦500, whole naira. A small transfer charge applies.</li>
              </ul>
            </div>

            <form className="ds-panel wd-slip" onSubmit={submit} noValidate>
              <div className="wd-step">
                <span className="wd-step-no">01</span>
                <div>
                  <span className="ds-label">Amount</span>
                  <h2 className="ds-panel-title">How much?</h2>
                </div>
              </div>

              <label className="wd-amount" htmlFor="wd-amount">
                <span aria-hidden="true">₦</span>
                <input
                  id="wd-amount"
                  type="number"
                  inputMode="numeric"
                  name="amount"
                  min="500"
                  step="1"
                  placeholder="0"
                  value={form.amount}
                  onChange={updateField}
                  aria-invalid={overBalance}
                  aria-describedby="wd-amount-hint"
                  required
                />
              </label>
              <div className="wd-quick">
                {quick.map(([label, share]) => (
                  <button
                    type="button"
                    key={label}
                    disabled={balance < 500}
                    onClick={() => setForm((prev) => ({ ...prev, amount: String(Math.floor(balance * share)) }))}
                  >
                    {label}
                  </button>
                ))}
                <span id="wd-amount-hint" className={overBalance ? "is-bad" : ""}>
                  {overBalance ? "More than your balance" : `Up to ${naira(balance)}`}
                </span>
              </div>

              {amountNum >= 500 && (
                <dl className="wd-receipt" aria-label="Payout breakdown">
                  <div><dt>Withdrawal</dt><dd>{naira(amountNum)}</dd></div>
                  <div><dt>Transfer charge</dt><dd>− {naira(fee)}</dd></div>
                  <div className="is-total"><dt>Your bank receives</dt><dd>{naira(amountNum - fee)}</dd></div>
                </dl>
              )}

              <div className="wd-step">
                <span className="wd-step-no">02</span>
                <div>
                  <span className="ds-label">Destination</span>
                  <h2 className="ds-panel-title">Where should it go?</h2>
                </div>
              </div>

              <label className="ds-field">
                <span className="ds-field-label">Bank</span>
                <select name="bankCode" value={form.bankCode} onChange={updateField} required>
                  {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                </select>
              </label>
              <div className="wd-two">
                <label className="ds-field">
                  <span className="ds-field-label">Account number</span>
                  <input name="accountNumber" inputMode="numeric" maxLength={10} placeholder="0123456789" value={form.accountNumber} onChange={updateField} required />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Account name</span>
                  <input name="accountName" placeholder="As it appears at your bank" value={form.accountName} onChange={updateField} autoComplete="name" required />
                </label>
              </div>

              <button type="submit" className="ds-btn is-primary is-block wd-cta" disabled={loading}>
                {loading ? "Processing…" : <><Icon name="arrowRight" size={16} /> Request withdrawal</>}
              </button>
              <p className="ds-hint wd-fine">We’ll email you a 6-digit code to confirm. Nothing leaves your wallet until you do.</p>
            </form>
          </div>
        </div>
      )}
    </OrganizerChrome>
  );
}
