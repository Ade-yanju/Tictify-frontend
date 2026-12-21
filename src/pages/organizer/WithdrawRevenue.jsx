/* ═══════════════════════════════════════════════════════════
   WithdrawRevenue.jsx — Tictify 2026 Organizer Ops
   Inter Tight + Big Shoulders · ink #0F0A18 · purple #6320AE / lilac #C9B2F7
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { getToken } from "../../services/authService";
import { useNavigate } from "react-router-dom";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";

function injectStyles(id, content) {
  if (typeof document !== "undefined" && !document.getElementById(id)) {
    const el = document.createElement("style");
    el.id = id;
    el.innerHTML = content;
    document.head.appendChild(el);
  }
}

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

/* ── Nav icons (inline, dependency-free) ─────────────────── */

const NAV = [
  {
    key: "dashboard",
    label: "Dashboard",
    to: "/organizer/dashboard",
    icon: "grid",
  },
  {
    key: "create",
    label: "Create Event",
    to: "/organizer/create-event",
    icon: "plusCircle",
  },
  {
    key: "events",
    label: "My Events",
    to: "/organizer/events",
    icon: "calendar",
  },
  { key: "sales", label: "Sales", to: "/organizer/sales", icon: "bars" },
  {
    key: "scan",
    label: "Scan Tickets",
    to: "/organizer/scan/select",
    icon: "qr",
  },
  {
    key: "withdraw",
    label: "Withdraw",
    to: "/organizer/withdraw",
    icon: "wallet",
  },
];

/* ── App shell: sidebar ≥1024px, blurred top bar below ───── */
function Shell({ active, title, subtitle, children }) {
  return (
    <OrganizerChrome active={active} title={title} subtitle={subtitle} legacyPrefix="wdr">
      {children}
    </OrganizerChrome>
  );
}

export default function WithdrawRevenue() {

  // eslint-disable-next-line no-unused-vars -- hook preserved from original page logic (back nav now lives in the shell)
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
  });
  const [otp, setOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);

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
    } catch (err) {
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

  function closeOtpStep() {
    setOtpStep({ open: false, withdrawalId: null, message: "", expiresAt: null });
    setOtpSecondsLeft(0);
    setOtp("");
    setOtpError("");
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
      setOtpError("Enter the 6-digit code from your email.");
      return;
    }

    if (otpSecondsLeft <= 0) {
      setOtpError("This code has expired. Request the withdrawal again.");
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
        if (res.status === 404 || /expired|too many attempts/i.test(msg)) {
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

  return (
    <Shell
      active="withdraw"
      title="Withdraw Revenue"
      subtitle="Move your ticket earnings to your Nigerian bank account"
    >
      {(loading || loadingBalance) && (
        <div className="wdr-overlay">
          <TictifyLoader
            fullScreen
            label={loadingBalance ? "Loading your balance…" : "Sending your withdrawal securely…"}
          />
        </div>
      )}

      {modal.open && (
        <div className="wdr-overlay">
          <div
            className={`wdr-modal ${modal.type === "error" ? "is-error" : "is-success"}`}
          >
            <div className="wdr-modal-icon" aria-hidden="true">
              {modal.type === "error" ? (
                <Icon name="close" />
              ) : (
                <Icon name="check" />
              )}
            </div>
            <h3>
              {modal.title || (modal.type === "error" ? "Error" : "Success")}
            </h3>
            <p>{modal.message}</p>
            <button
              className="wdr-btn wdr-btn-gold"
              onClick={() => setModal({ ...modal, open: false })}
            >
              OK
            </button>
          </div>
        </div>
      )}

      {otpStep.open && (
        <div className="wdr-overlay">
          <form
            className="wdr-modal is-otp"
            onSubmit={confirmOtp}
            aria-label="Confirm withdrawal with the code from your email"
          >
            <div className="wdr-modal-icon" aria-hidden="true">
              <Icon name="mail" />
            </div>
            <h3>Confirm your withdrawal</h3>
            <p>{otpStep.message}</p>
            <label className="wdr-otp-label" htmlFor="wdr-withdrawal-otp">6-digit security code</label>
            <input
              id="wdr-withdrawal-otp"
              className="wdr-input wdr-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6));
                setOtpError("");
              }}
              aria-label="6-digit confirmation code"
              // eslint-disable-next-line jsx-a11y/no-autofocus
              autoFocus
            />
            {otpError && (
              <p className="wdr-otp-error" role="alert">
                {otpError}
              </p>
            )}
            <button
              type="submit"
              className="wdr-btn wdr-btn-gold wdr-otp-confirm"
              disabled={otpLoading || otp.length !== 6 || otpSecondsLeft <= 0}
            >
              {otpLoading ? "Confirming..." : "Confirm withdrawal"}
            </button>
            <button
              type="button"
              className="wdr-otp-cancel"
              onClick={closeOtpStep}
              disabled={otpLoading}
            >
              Cancel
            </button>
            <p className={"wdr-otp-note " + (otpSecondsLeft > 0 && otpSecondsLeft <= 60 ? "is-urgent" : "") + (otpSecondsLeft === 0 ? " is-expired" : "")}>
              <Icon name="clock" size={15} />
              <span>
                {otpSecondsLeft > 0 ? (
                  <>Code expires in <strong>{formatOtpCountdown(otpSecondsLeft)}</strong>. No money moves until you confirm.</>
                ) : (
                  <>This code has expired. Request the withdrawal again.</>
                )}
              </span>
            </p>
          </form>
        </div>
      )}

      <div className="wdr-stage">
        {latestWithdrawal && (
          <section className={`wdr-status-card is-${String(latestWithdrawal.status || "").toLowerCase()}`}>
            <div className="wdr-status-topline">
              <span className="wdr-status-label">Latest withdrawal</span>
              <strong>{String(latestWithdrawal.status || "").replaceAll("_", " ")}</strong>
            </div>
            <p>{latestWithdrawal.message}</p>
            {latestWithdrawal.accountLast4 && (
              <small>
                {latestWithdrawal.bankName || "Bank account"} ····{latestWithdrawal.accountLast4}
              </small>
            )}
          </section>
        )}

        {/* ── Hero balance card ── */}
        <section className="wdr-hero">
          <div className="wdr-hero-icon" aria-hidden="true">
            <Icon name="wallet" />
          </div>
          <span className="wdr-hero-label">Available balance</span>
          <span className="wdr-hero-amount">₦{balance.toLocaleString()}</span>
          <span className="wdr-hero-hint">
            Earnings from all your live and past events
          </span>
        </section>

        {/* ── Withdrawal form ── */}
        <form className="wdr-card" onSubmit={submit}>
          <label className="wdr-label" htmlFor="wdr-amount">
            Amount (₦)
          </label>
          <div className="wdr-amount-wrap">
            <span className="wdr-naira" aria-hidden="true">
              ₦
            </span>
            <input
              id="wdr-amount"
              className="wdr-input wdr-input-amount"
              type="number" // Stays numeric only
              name="amount"
              placeholder="e.g. 5000"
              value={form.amount}
              onChange={updateField}
              required
            />
          </div>

          {/* Live payout breakdown — tiered transfer charge, borne by the organizer
              (₦50 for ₦9,999 and below · ₦200 for ₦10,000 and above — mirrors the server) */}
          {Number(form.amount) >= 500 && (
            <div className="wdr-feebox">
              {(() => {
                const amt = Number(form.amount);
                const fee = getTransferCharge(amt);
                return (
                  <>
                    <div className="wdr-feerow">
                      <span>Withdrawal</span>
                      <span>₦{amt.toLocaleString()}</span>
                    </div>
                    <div className="wdr-feerow">
                      <span>Transfer charge</span>
                      <span>− ₦{fee}</span>
                    </div>
                    <div className="wdr-feerow is-total">
                      <span>Your bank receives</span>
                      <span>₦{(amt - fee).toLocaleString()}</span>
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          <label className="wdr-label" htmlFor="wdr-bank">
            Bank
          </label>
          <select
            id="wdr-bank"
            className="wdr-input wdr-select"
            name="bankCode"
            value={form.bankCode}
            onChange={updateField}
            required
          >
            {banks.map((b) => (
              <option key={b.code} value={b.code}>
                {b.name}
              </option>
            ))}
          </select>

          <label className="wdr-label" htmlFor="wdr-acct-no">
            Account Number
          </label>
          <input
            id="wdr-acct-no"
            className="wdr-input"
            name="accountNumber"
            placeholder="0123456789"
            value={form.accountNumber}
            onChange={updateField}
            required
          />

          <label className="wdr-label" htmlFor="wdr-acct-name">
            Account Name
          </label>
          <input
            id="wdr-acct-name"
            className="wdr-input"
            name="accountName"
            placeholder="John Doe"
            value={form.accountName}
            onChange={updateField}
            required
          />

          <button className="wdr-btn wdr-btn-gold wdr-cta" disabled={loading}>
            {loading ? "Processing..." : "Request Withdrawal"}
          </button>

          <p className="wdr-note">
            Withdrawals are typically processed within minutes, but can take up
            to 24 hours depending on your bank.
          </p>
        </form>
      </div>
    </Shell>
  );
}

/* ══════════════════════════════════════════════════════════
   CSS — all responsive behavior lives here
══════════════════════════════════════════════════════════ */
const CSS = `

*, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
:root {
  --bg:#0F0A18; --surface:#150F22; --card:rgba(255,255,255,0.04);
  --border:rgba(255,255,255,0.08); --border-h:rgba(255,255,255,0.18);
  --gold:#C9B2F7; --gold-dim:rgba(201,178,247,0.12); --gold-glo:rgba(201,178,247,0.22);
  --text:#F5F1FB; --muted:#B3A8C7; --danger:#E05C5C; --live:#6BF0A0;
  --font-h:'Inter Tight',sans-serif; --font-b:'Inter Tight',sans-serif;
  --r:20px; --r-sm:12px;
}
body { background:var(--bg); color:var(--text); font-family:var(--font-b); -webkit-font-smoothing:antialiased; overflow-x:clip; }
button, input, select { font-family:var(--font-b); }
button { cursor:pointer; }

@keyframes wdrSpin { to { transform:rotate(360deg); } }
@keyframes wdrFadeUp { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:none; } }

/* ── Shell ── */
.wdr-app { display:flex; min-height:100svh; background:var(--bg); color:var(--text); font-family:var(--font-b); }
.wdr-sidebar { position:sticky; top:0; height:100svh; width:250px; flex-shrink:0; background:var(--surface); border-right:1px solid var(--border); padding:26px 16px; display:flex; flex-direction:column; }
.wdr-wordmark { font-family:var(--font-h); font-weight:800; font-size:23px; letter-spacing:-.02em; color:var(--text); background:none; border:none; text-align:left; padding:2px 12px; }
.wdr-wordmark span { color:var(--gold); }
.wdr-sidebar .wdr-wordmark { margin-bottom:30px; }
.wdr-nav { display:flex; flex-direction:column; gap:4px; }
.wdr-nav-item { position:relative; display:flex; align-items:center; gap:12px; padding:11px 14px; background:none; border:none; border-radius:var(--r-sm); color:var(--muted); font-size:14.5px; font-weight:500; text-align:left; transition:color .2s, background .2s; }
.wdr-nav-item svg { width:19px; height:19px; flex-shrink:0; }
.wdr-nav-item:hover { color:var(--text); background:var(--card); }
.wdr-nav-item.is-active { color:var(--gold); background:var(--gold-dim); }
.wdr-nav-item.is-active::before { content:''; position:absolute; left:0; top:9px; bottom:9px; width:3px; border-radius:3px; background:var(--gold); }

.wdr-topbar { display:none; }
.wdr-burger { display:none; flex-direction:column; justify-content:center; align-items:center; gap:5px; width:42px; height:42px; background:var(--card); border:1px solid var(--border); border-radius:12px; }
.wdr-burger span { display:block; width:18px; height:2px; background:var(--text); border-radius:2px; transition:transform .3s, opacity .3s; }
.wdr-burger.is-open span:nth-child(1) { transform:translateY(7px) rotate(45deg); }
.wdr-burger.is-open span:nth-child(2) { opacity:0; }
.wdr-burger.is-open span:nth-child(3) { transform:translateY(-7px) rotate(-45deg); }
.wdr-drawer { display:none; }

.wdr-main { flex:1; min-width:0; padding:clamp(16px,3vw,40px); }
.wdr-head { margin-bottom:clamp(22px,4vw,34px); }
.wdr-title { font-family:var(--font-h); font-weight:800; font-size:clamp(24px,4vw,34px); letter-spacing:-.02em; }
.wdr-subtitle { color:var(--muted); font-size:14.5px; margin-top:7px; line-height:1.6; }

/* ── Stage ── */
.wdr-stage { max-width:460px; animation:wdrFadeUp .4s ease; }

.wdr-status-card { margin-bottom:20px; padding:16px 18px; background:var(--card); border:1px solid var(--border); border-radius:var(--r); }
.wdr-status-card.is-pending, .wdr-status-card.is-awaiting_otp { border-color:rgba(201,178,247,.35); background:linear-gradient(145deg,var(--gold-dim),var(--card)); }
.wdr-status-card.is-processing, .wdr-status-card.is-success { border-color:rgba(107,240,160,.35); background:linear-gradient(145deg,rgba(107,240,160,.08),var(--card)); }
.wdr-status-card.is-failed, .wdr-status-card.is-rejected { border-color:rgba(224,92,92,.35); background:linear-gradient(145deg,rgba(224,92,92,.08),var(--card)); }
.wdr-status-topline { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.wdr-status-label { color:var(--muted); font-size:12px; font-weight:600; letter-spacing:.1em; text-transform:uppercase; }
.wdr-status-topline strong { color:var(--gold); font-family:var(--font-h); font-size:12px; letter-spacing:.05em; text-transform:uppercase; }
.wdr-status-card.is-processing .wdr-status-topline strong, .wdr-status-card.is-success .wdr-status-topline strong { color:var(--live); }
.wdr-status-card.is-failed .wdr-status-topline strong, .wdr-status-card.is-rejected .wdr-status-topline strong { color:var(--danger); }
.wdr-status-card p { margin-top:9px; color:var(--text); font-size:13.5px; line-height:1.55; }
.wdr-status-card small { display:block; margin-top:8px; color:var(--muted); font-size:12px; }

/* Hero balance card */
.wdr-hero { position:relative; overflow:hidden; background:linear-gradient(145deg, var(--gold-dim), var(--card) 65%); border:1px solid rgba(201,178,247,.32); border-radius:var(--r); padding:clamp(22px,4vw,30px); display:flex; flex-direction:column; gap:6px; margin-bottom:20px; }
.wdr-hero::after { content:''; position:absolute; top:-70px; right:-70px; width:200px; height:200px; border-radius:50%; background:radial-gradient(circle, var(--gold-glo), transparent 70%); pointer-events:none; }
.wdr-hero-icon { width:42px; height:42px; border-radius:13px; background:var(--gold-dim); color:var(--gold); display:grid; place-items:center; margin-bottom:10px; }
.wdr-hero-icon svg { width:20px; height:20px; }
.wdr-hero-label { font-size:12px; font-weight:600; letter-spacing:.12em; text-transform:uppercase; color:var(--muted); }
.wdr-hero-amount { font-family:var(--font-h); font-weight:800; font-size:clamp(30px,6vw,40px); letter-spacing:-.02em; color:var(--gold); font-variant-numeric:tabular-nums; }
.wdr-hero-hint { font-size:12.5px; color:var(--muted); }

/* Form card */
.wdr-card { background:var(--card); border:1px solid var(--border); border-radius:var(--r); padding:clamp(20px,4vw,28px); }
.wdr-feebox { margin:4px 0 18px; padding:14px 16px; background:var(--gold-dim); border:1px solid rgba(201,178,247,.3); border-radius:var(--r-sm); display:grid; gap:8px; }
.wdr-feerow { display:flex; justify-content:space-between; font-size:13.5px; color:var(--muted); }
.wdr-feerow span:last-child { font-variant-numeric:tabular-nums; }
.wdr-feerow.is-total { border-top:1px dashed rgba(201,178,247,.35); padding-top:8px; color:var(--text); font-weight:700; }
.wdr-feerow.is-total span:last-child { color:var(--gold); font-family:var(--font-h); font-size:15px; }
.wdr-label { display:block; font-size:12px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; color:var(--muted); margin-bottom:8px; }
.wdr-input { width:100%; padding:14px 16px; background:rgba(255,255,255,.03); border:1px solid var(--border); border-radius:var(--r-sm); color:var(--text); font-size:14px; margin-bottom:18px; outline:none; transition:border-color .2s, box-shadow .2s; }
.wdr-input::placeholder { color:var(--muted); }
.wdr-input:focus { border-color:rgba(201,178,247,.5); box-shadow:0 0 0 3px var(--gold-dim); }
.wdr-select { appearance:none; -webkit-appearance:none; background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'><path d='M1 1l5 5 5-5' fill='none' stroke='%238B887E' stroke-width='1.6' stroke-linecap='round'/></svg>"); background-repeat:no-repeat; background-position:right 16px center; padding-right:40px; }
.wdr-select option { background:var(--surface); color:var(--text); }
.wdr-amount-wrap { position:relative; }
.wdr-naira { position:absolute; left:16px; top:14px; color:var(--gold); font-weight:700; font-size:14px; pointer-events:none; }
.wdr-input-amount { padding-left:34px; font-variant-numeric:tabular-nums; }

.wdr-btn { padding:14px 26px; border-radius:999px; border:1px solid transparent; font-weight:700; font-size:14.5px; transition:transform .25s, box-shadow .25s, opacity .2s; }
.wdr-btn-gold { background:linear-gradient(135deg,#6320AE,#7735CC); color:#fff; font-family:var(--font-h); }
.wdr-btn-gold:hover { transform:translateY(-2px); box-shadow:0 10px 30px var(--gold-glo); }
.wdr-btn-gold:disabled { opacity:.6; cursor:not-allowed; transform:none; box-shadow:none; }
.wdr-cta { width:100%; margin-top:4px; }
.wdr-note { margin-top:14px; font-size:12.5px; color:var(--muted); line-height:1.6; text-align:center; }

/* ── Overlays / modal ── */
.wdr-overlay { position:fixed; inset:0; background:rgba(15,10,24,.85); backdrop-filter:blur(12px); -webkit-backdrop-filter:blur(12px); display:grid; place-items:center; z-index:2000; padding:20px; }
.wdr-processing { text-align:center; color:var(--text); font-family:var(--font-h); font-weight:600; }
.wdr-processing p { margin-top:16px; }
.wdr-spinner { width:44px; height:44px; margin:0 auto; border:3px solid var(--border); border-top-color:var(--gold); border-radius:50%; animation:wdrSpin 1s linear infinite; }

.wdr-modal { width:min(100%,360px); background:var(--surface); border:1px solid var(--border); border-radius:var(--r); padding:clamp(24px,5vw,36px); text-align:center; animation:wdrFadeUp .3s ease; }
.wdr-modal.is-success { border-color:rgba(107,240,160,.35); background:linear-gradient(180deg, rgba(107,240,160,.1), var(--surface) 60%); }
.wdr-modal.is-error { border-color:rgba(224,92,92,.35); background:linear-gradient(180deg, rgba(224,92,92,.1), var(--surface) 60%); }
.wdr-modal-icon { width:52px; height:52px; margin:0 auto 16px; border-radius:50%; display:grid; place-items:center; }
.wdr-modal-icon svg { width:24px; height:24px; }
.wdr-modal.is-success .wdr-modal-icon { background:rgba(107,240,160,.14); color:var(--live); }
.wdr-modal.is-error .wdr-modal-icon { background:rgba(224,92,92,.14); color:var(--danger); }
.wdr-modal h3 { font-family:var(--font-h); font-weight:700; font-size:18px; margin-bottom:10px; }
.wdr-modal.is-success h3 { color:var(--live); }
.wdr-modal.is-error h3 { color:var(--danger); }
.wdr-modal p { color:var(--muted); font-size:14px; line-height:1.6; margin-bottom:22px; overflow-wrap:anywhere; }
.wdr-modal .wdr-btn { width:100%; }

/* ══════════ RESPONSIVE ══════════ */
@media (max-width:1023px) {
  .wdr-app { display:block; }
  .wdr-sidebar { display:none; }
  .wdr-topbar { position:sticky; top:0; z-index:900; display:flex; align-items:center; justify-content:space-between; height:60px; padding:0 16px; background:rgba(15,10,24,.82); backdrop-filter:blur(14px); -webkit-backdrop-filter:blur(14px); border-bottom:1px solid var(--border); }
  .wdr-burger { display:flex; }
  .wdr-drawer { display:flex; flex-direction:column; gap:2px; position:fixed; inset:60px 0 0 0; background:rgba(15,10,24,.97); backdrop-filter:blur(16px); -webkit-backdrop-filter:blur(16px); padding:18px clamp(16px,5vw,32px); z-index:899; opacity:0; transform:translateY(-8px); pointer-events:none; transition:opacity .3s, transform .3s; }
  .wdr-drawer.is-open { opacity:1; transform:none; pointer-events:auto; }
  .wdr-drawer-item { display:flex; align-items:center; gap:14px; background:none; border:none; border-bottom:1px solid var(--border); color:var(--text); font-family:var(--font-h); font-size:17px; font-weight:600; text-align:left; padding:18px 4px; }
  .wdr-drawer-item svg { width:20px; height:20px; color:var(--muted); }
  .wdr-drawer-item.is-active { color:var(--gold); }
  .wdr-drawer-item.is-active svg { color:var(--gold); }
  .wdr-stage { margin:0 auto; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration:.01ms !important; animation-iteration-count:1 !important; transition:none !important; }
  .wdr-spinner { animation:wdrSpin 1s linear infinite !important; }
}

/* ── OTP confirmation step ── */
.wdr-modal.is-otp { width:min(100%, 480px) !important; padding:30px !important; border:1px solid #e4d8f2 !important; border-radius:24px !important; background:#fff !important; box-shadow:0 28px 80px rgba(38,17,68,.22), 0 4px 18px rgba(38,17,68,.08) !important; color:#2d203b !important; text-align:left !important; }
.wdr-modal.is-otp .wdr-modal-icon { width:56px; height:56px; margin:0 0 20px; border:1px solid #e5d5fb; border-radius:16px; background:linear-gradient(145deg,#f0e5ff,#faf7ff) !important; color:#6320AE !important; }
.wdr-modal.is-otp .wdr-modal-icon svg { width:24px; height:24px; }
.wdr-modal.is-otp h3 { margin:0 0 9px; color:#2d203b !important; font-family:var(--font-h); font-size:clamp(22px,4vw,28px); font-weight:800; letter-spacing:-.035em; line-height:1.12; text-align:left; }
.wdr-otp-label { display:block; margin:0 0 8px; color:#4a3b58; font-size:12px; font-weight:800; letter-spacing:.08em; text-transform:uppercase; }
.wdr-modal.is-otp > p { margin:0 0 24px !important; color:#81758e !important; font-size:13.5px; line-height:1.65; text-align:left; }
.wdr-modal.is-otp .wdr-otp-input { display:block !important; width:100% !important; max-width:none !important; height:66px !important; margin:0 0 18px !important; padding:0 16px !important; border:1px solid #dfd2ed !important; border-radius:14px !important; background:#fbfaff !important; color:#30213f !important; text-align:center; font-family:var(--font-h); font-weight:800; font-size:clamp(25px,7vw,32px) !important; letter-spacing:.48em; text-indent:.48em; font-variant-numeric:tabular-nums; outline:none !important; box-shadow:none !important; transition:border-color .2s, box-shadow .2s, background .2s; }
.wdr-modal.is-otp .wdr-otp-input:focus { border-color:#7735CC !important; background:#fff !important; box-shadow:0 0 0 4px rgba(99,32,174,.11) !important; }
.wdr-modal.is-otp .wdr-otp-input::placeholder { color:#b8a9c5; letter-spacing:.48em; opacity:1; }
.wdr-modal .wdr-otp-error { margin:-2px 0 16px !important; padding:10px 12px; border:1px solid #f0bdc8; border-radius:10px; background:#fff3f5; color:#b33650 !important; font-size:12px !important; line-height:1.45 !important; overflow-wrap:anywhere; }
.wdr-otp-confirm { display:block !important; width:100% !important; min-height:49px; border:0 !important; border-radius:11px !important; background:#6320AE !important; color:#fff !important; font-size:13px !important; box-shadow:0 10px 22px rgba(99,32,174,.2) !important; }
.wdr-otp-confirm:hover:not(:disabled) { background:#561C9B !important; box-shadow:0 13px 26px rgba(99,32,174,.27) !important; }
.wdr-otp-confirm:disabled { background:#d9c8ed !important; color:#fff !important; opacity:1 !important; box-shadow:none !important; }
.wdr-otp-cancel { display:block !important; width:100% !important; min-height:40px; margin:9px 0 0 !important; padding:8px !important; border:1px solid #e2d8eb !important; border-radius:10px !important; background:#fff !important; color:#756681 !important; font-size:12.5px !important; font-weight:700 !important; transition:background .2s, border-color .2s, color .2s; }
.wdr-otp-cancel:hover:not(:disabled) { border-color:#cdb9e3 !important; background:#faf7ff !important; color:#4c3760 !important; }
.wdr-otp-cancel:disabled { opacity:.5; cursor:not-allowed; }
.wdr-modal .wdr-otp-note { display:flex; align-items:flex-start; gap:8px; margin:18px 0 0 !important; padding-top:15px; border-top:1px solid #eee8f4; color:#5c4e6c !important; font-size:12px !important; line-height:1.5 !important; }
.wdr-otp-note svg { flex:0 0 auto; margin-top:1px; color:#7735CC; }
.wdr-otp-note strong { color:#5d4a6d; font-weight:800; }
.wdr-otp-note.is-urgent { color:#b9652b !important; }
.wdr-otp-note.is-urgent svg { color:#c4752f; }
.wdr-otp-note.is-expired { color:#b33650 !important; }
.wdr-otp-note.is-expired svg { color:#d14c63; }
@media (max-width:480px) {
  .wdr-modal.is-otp { padding:22px 18px !important; border-radius:18px !important; }
  .wdr-modal.is-otp .wdr-modal-icon { width:48px; height:48px; margin-bottom:16px; border-radius:14px; }
  .wdr-modal.is-otp h3 { font-size:21px; }
  .wdr-modal.is-otp .wdr-otp-input { height:58px !important; letter-spacing:.34em; text-indent:.34em; }
  .wdr-modal.is-otp .wdr-otp-input::placeholder { letter-spacing:.34em; }
}

`;
