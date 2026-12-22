/* ═══════════════════════════════════════════════════════════
   PaymentPending.jsx — "your ticket is printing".
   While Paystack confirms, the guest watches a ticket stub being
   issued: QR placeholder scanning, live check counter, reference.
   Failed / delayed states use the shared PubStatus stub.
   Polling logic is unchanged. Styles: styles/payment-pending.css
═══════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { PubPage, PubStatus } from "../components/PublicDS";
import "../styles/payment-pending.css";

const MAX_ATTEMPTS = 20;
const POLL_INTERVAL = 3000;

export default function PaymentPending() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const reference = searchParams.get("ref");
  const touchStartX = useRef(0);

  const [status, setStatus] = useState("PENDING");
  const [attempts, setAttempts] = useState(0);
  const [message, setMessage] = useState(
    "Please wait while we securely verify your payment.",
  );
  const isLocked = status === "PENDING";

  /* ── swipe back ── */
  useEffect(() => {
    if (isLocked) return;
    const start = (e) => (touchStartX.current = e.touches[0].clientX);
    const end = (e) => {
      if (e.changedTouches[0].clientX - touchStartX.current > 80) navigate(-1);
    };
    window.addEventListener("touchstart", start);
    window.addEventListener("touchend", end);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [navigate, isLocked]);

  /* ── polling ── */
  useEffect(() => {
    if (!reference) {
      setStatus("ERROR");
      setMessage("Invalid or missing payment reference.");
      return;
    }

    const interval = setInterval(async () => {
      setAttempts((prev) => prev + 1);

      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/payments/status/${reference}`,
        );
        const data = await res.json();

        if (data.status === "SUCCESS") {
          clearInterval(interval);
          navigate(`/success?ref=${reference}`, { replace: true });
          return;
        }
        if (data.status === "FAILED") {
          clearInterval(interval);
          setStatus("FAILED");
          setMessage("Your payment could not be confirmed.");
          return;
        }

        setAttempts((prev) => {
          if (prev >= MAX_ATTEMPTS) {
            clearInterval(interval);
            setStatus("ERROR");
            setMessage(
              "Verification is taking longer than expected. Your payment may still succeed.",
            );
          }
          return prev;
        });
      } catch {
        setAttempts((prev) => {
          if (prev >= MAX_ATTEMPTS) {
            clearInterval(interval);
            setStatus("ERROR");
            setMessage(
              "Unable to verify payment at the moment. Please refresh or contact support.",
            );
          }
          return prev;
        });
      }
    }, POLL_INTERVAL);

    return () => clearInterval(interval);
  }, [reference, navigate]);

  const progressPct = Math.min((attempts / MAX_ATTEMPTS) * 100, 100);

  return (
    <PubPage className="ppx-page" header={false} footer={false}>
      <div className="ppx-wrap" aria-live="polite" aria-busy={status === "PENDING"}>
        <p className="ppx-brand tk-mono"><Icon name="ticket" size={16} /> Tictify · Secure checkout</p>

        {/* ── PENDING: the ticket is printing ── */}
        {status === "PENDING" && (
          <section className="ppx-ticket">
            <div className="ppx-head">
              <span className="tk-mono">Verifying payment</span>
              <span className="ppx-live tk-mono"><span aria-hidden="true" /> Live</span>
            </div>
            <div className="ppx-body">
              <div className="ppx-qr" aria-hidden="true">
                {Array.from({ length: 49 }).map((_, i) => (
                  <span key={i} style={{ animationDelay: `${(i * 37) % 900}ms` }} />
                ))}
                <span className="ppx-scan" />
              </div>
              <h1 className="ppx-title tk-display">Printing your ticket</h1>
              <p className="ppx-text">{message}</p>

              <div
                className="ppx-track"
                role="progressbar"
                aria-label="Verification checks"
                aria-valuemin={0}
                aria-valuemax={MAX_ATTEMPTS}
                aria-valuenow={Math.min(attempts, MAX_ATTEMPTS)}
              >
                <span style={{ width: `${Math.max(progressPct, 3)}%` }} />
              </div>
              <p className="ppx-meta tk-mono">
                <span>Check {attempts} of {MAX_ATTEMPTS}</span>
                <span>Don&apos;t close this page</span>
              </p>

              {reference && (
                <dl className="ppx-ref">
                  <dt className="tk-mono">Reference</dt>
                  <dd>{reference}</dd>
                </dl>
              )}
            </div>
          </section>
        )}

        {/* ── FAILED ── */}
        {status === "FAILED" && (
          <PubStatus
            tone="bad"
            icon="close"
            kicker="Payment"
            title="Payment failed"
            actions={
              <button type="button" className="tk-btn tk-btn--purple" onClick={() => navigate(-1)}>
                <Icon name="arrowLeft" /> Try again
              </button>
            }
          >
            {message} You haven&apos;t been issued a ticket for this attempt.
          </PubStatus>
        )}

        {/* ── ERROR / TIMEOUT ── */}
        {status === "ERROR" && (
          <PubStatus
            icon="timer"
            kicker="Still checking"
            title="Verification delayed"
            actions={
              <>
                <button type="button" className="tk-btn tk-btn--ink" onClick={() => window.location.reload()}>
                  Refresh page
                </button>
                <button type="button" className="tk-btn tk-btn--ghost ppx-ghost-paper" onClick={() => navigate("/")}>
                  Return to home
                </button>
              </>
            }
          >
            {message}
            {reference && (
              <span className="ppx-ref-inline tk-mono">Ref · {reference}</span>
            )}
          </PubStatus>
        )}
      </div>
    </PubPage>
  );
}
