/* ═══════════════════════════════════════════════════════════
   Checkout.jsx — the box office counter.
   Left: who's going + which ticket + how to pay, on paper form
   tickets. Right: a tear-off receipt with the live fee quote and
   the pay button. Bank transfer swaps the counter for a bank slip.
   Payment logic (quote, initiate, transfer polling) is unchanged.
   Styles: styles/checkout.css on top of PublicDS / tk- tokens.
═══════════════════════════════════════════════════════════ */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import "../styles/checkout.css";

/* ── Progress: Details → Payment → Ticket ────────────────── */
function Progress({ step = 1 }) {
  const steps = ["Details", "Payment", "Ticket"];
  return (
    <ol className="ckx-progress tk-mono" aria-label="Checkout progress">
      {steps.map((s, i) => (
        <li
          key={s}
          className={i < step ? "is-done" : i === step ? "is-active" : ""}
          aria-current={i === step ? "step" : undefined}
        >
          <span className="ckx-progress-n" aria-hidden="true">
            {i < step ? <Icon name="check" size={13} /> : String(i + 1).padStart(2, "0")}
          </span>
          {s}
        </li>
      ))}
    </ol>
  );
}

/* ── Early-bird helpers: earlyBirdUntil in future + earlyBirdPrice set ── */
function isEarlyBird(t) {
  return !!(
    t &&
    t.earlyBirdPrice != null &&
    t.earlyBirdUntil &&
    new Date(t.earlyBirdUntil) > new Date()
  );
}
function effectivePrice(t) {
  return isEarlyBird(t) ? Number(t.earlyBirdPrice) : t?.price;
}

/* ── Per-tier stock, read straight off the server's availability record.
   Mirrors computeAvailability's contract exactly:
     • no record            → null (render nothing; never guess)
     • soldOut              → { soldOut:true }
     • remaining 0 + !soldOut → genuinely UNBOUNDED (both the tier
       quantity and the event capacity are undeclared). The server
       reports 0 there only to keep JSON valid, so showing "0 left"
       would be a phantom sell-out. Render nothing instead.
     • pct is only meaningful when a quantity was declared; it stays
       null otherwise so the meter is skipped rather than faked.
   `low` uses the same <=10 threshold the page already used. ── */
function tierStock(avail) {
  if (!avail) return null;
  if (avail.soldOut) return { soldOut: true, remaining: 0, pct: 0, low: false };
  // The organizer hides counts: only an "almost gone" hint, no number.
  if (avail.remaining == null && "lowStock" in avail) return avail.lowStock ? { soldOut: false, remaining: null, pct: null, low: true, hint: true } : null;

  const remaining = Number(avail.remaining);
  if (!Number.isFinite(remaining) || remaining <= 0) return null; // unbounded

  const quantity = Number(avail.quantity);
  const pct =
    Number.isFinite(quantity) && quantity > 0
      ? Math.min(1, remaining / quantity)
      : null;

  return { soldOut: false, remaining, pct, low: remaining <= 10 };
}

/* In-app browsers (TikTok, Instagram, Facebook…) block the bank
   redirects Paystack needs for 3D-Secure/OTP, so CARD payments stall on
   "Please close this web page to continue". Bank transfer has no
   redirect, so it works fine in here — detect the webview and default
   the guest to transfer instead of pushing them out of the app. */
function detectInAppBrowser() {
  const ua = navigator.userAgent || "";
  if (/musical_ly|Bytedance|TikTok/i.test(ua)) return "TikTok";
  if (/Instagram/i.test(ua)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook";
  if (/Snapchat/i.test(ua)) return "Snapchat";
  if (/Twitter/i.test(ua)) return "X (Twitter)";
  if (/LinkedInApp/i.test(ua)) return "LinkedIn";
  return null;
}

/* "14:03" / "1:02:11" — how long the transfer account stays valid */
function formatCountdown(ms) {
  if (!(ms > 0)) return null;
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

function InputField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  error,
  onFocus,
  onBlur,
  focused,
}) {
  const id = useId();
  const bad = Boolean(value && error);
  return (
    <div className={`tk-field ckx-field ${focused ? "is-focused" : ""}`}>
      {label && <label className="tk-field__label" htmlFor={id}>{label}</label>}
      <input
        id={id}
        className={`tk-input ${bad ? "is-bad" : ""}`}
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onFocus={onFocus}
        onBlur={onBlur}
        aria-invalid={bad || undefined}
        aria-describedby={bad ? `${id}-err` : undefined}
      />
      {bad && <p className="tk-hint is-err" id={`${id}-err`}><Icon name="alert" size={14} /> {error}</p>}
    </div>
  );
}

/* ── Loading: the counter, sketched ──────────────────────── */
function CheckoutSkeleton() {
  return (
    <PubLoading label="Preparing checkout…" className="ckx-skel">
      <div className="ckx-top"><Skel w={90} h={14} /><Skel w={260} h={30} r={10} /></div>
      <div className="ckx-shell">
        <div className="ckx-main">
          <div className="ckx-event">
            <div className="ckx-event-img"><Skel w="100%" h="100%" r={0} style={{ position: "absolute", inset: 0 }} /></div>
            <div className="ckx-event-text">
              <Skel paper w="50%" h={11} />
              <Skel paper w="86%" h={30} style={{ marginTop: 12 }} />
              <Skel paper w="60%" h={14} style={{ marginTop: 12 }} />
            </div>
          </div>
          <div className="tk-form-ticket ckx-card">
            <div className="tk-form-ticket__head"><Skel w={120} h={12} style={{ opacity: .5 }} /></div>
            <div className="tk-form-ticket__body ckx-card-body">
              {[0, 1].map((i) => (
                <div key={i}><Skel paper w={110} h={14} /><Skel paper w="100%" h={56} r={12} style={{ marginTop: 8 }} /></div>
              ))}
            </div>
          </div>
          <div className="tk-form-ticket ckx-card">
            <div className="tk-form-ticket__head"><Skel w={140} h={12} style={{ opacity: .5 }} /></div>
            <div className="tk-form-ticket__body ckx-card-body">
              {[0, 1].map((i) => <Skel key={i} paper w="100%" h={74} r={14} />)}
            </div>
          </div>
        </div>
        <div className="ckx-aside">
          <div className="ckx-receipt">
            <div className="ckx-receipt-head"><Skel w={110} h={12} style={{ opacity: .5 }} /></div>
            <div className="ckx-receipt-body">
              {[0, 1, 2].map((i) => (
                <div className="ckx-row" key={i}><Skel paper w="46%" h={13} /><Skel paper w="22%" h={13} /></div>
              ))}
              <div className="ckx-total"><Skel paper w={60} h={12} /><Skel paper w={120} h={34} /></div>
              <Skel paper w="100%" h={58} r={14} />
            </div>
          </div>
        </div>
      </div>
    </PubLoading>
  );
}

export default function Checkout() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const touchStartX = useRef(0);
  const ticketParam = searchParams.get("ticket");

  const [name, setName] = useState("");
  const [email, setEmail] = useState(searchParams.get("email") || "");
  const [phone, setPhone] = useState("");
  const [answers, setAnswers] = useState({});
  const [qty, setQty] = useState(1);
  const [focused, setFocused] = useState({});
  const [event, setEvent] = useState(null);
  const [ticket, setTicket] = useState(null);
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [codeOpen, setCodeOpen] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [appliedCode, setAppliedCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const inAppBrowser = useMemo(() => detectInAppBrowser(), []);
  const [linkCopied, setLinkCopied] = useState(false);
  /* Card redirects break inside webviews — transfer always works, so
     that's the default in one. Elsewhere card stays the default. */
  const [payMethod, setPayMethod] = useState("card");
  const [purchaseMode, setPurchaseMode] = useState("full");
  /* null = still asking the server. Never offer a method the account
     can't actually complete — doing so produces instantly-failed
     payments and a guest who can't buy. */
  const [transferOffered, setTransferOffered] = useState(false);
  const [transferInfo, setTransferInfo] = useState(null);
  const [fallbackNote, setFallbackNote] = useState("");
  const [copiedField, setCopiedField] = useState("");
  const [now, setNow] = useState(() => Date.now());

  /* Clipboard with a hidden-textarea fallback for old webviews */
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
  }

  async function copyCheckoutLink() {
    await copyText(window.location.href);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  }

  async function copyField(field, text) {
    await copyText(String(text));
    setCopiedField(field);
    setTimeout(() => setCopiedField(""), 2000);
  }

  const emailValid = useMemo(
    () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    [email],
  );
  const nameValid = name.trim().length >= 2;

  /* Event-specific registration questions (meal, arrival time, …) */
  const questions = event?.registrationQuestions || [];
  const needsRegistration = questions.length > 0;
  const phoneValid = !needsRegistration || /^\+?\d{7,15}$/.test(phone.replace(/[\s-()]/g, ""));
  const answersValid = questions.every((q) => !q.required || String(answers[q.key] || "").trim());
  const registrationValid = phoneValid && answersValid;
  /* The server refuses any sale past salesEndAt — say so up front
     instead of rendering a button that's guaranteed to fail. */
  const salesClosed = Boolean(event?.salesClosed);

  /* Server-computed stock for the selected tier, matched BY NAME — the
     same key createPaymentSession matches on. It already folds in the
     event-capacity guard, so `remaining` is exactly how many tickets
     the server will actually sell from this tier. */
  const tierAvail = useMemo(
    () =>
      (event?.availability?.tiers || []).find((t) => t.name === ticket?.name) ||
      null,
    [event, ticket],
  );
  const tierSoldOut = Boolean(tierAvail?.soldOut);
  /* 10 stays the hard upper bound (the server clamps there too); stock
     only ever lowers it. No availability data → old flat 10.

     `remaining: 0` with `soldOut: false` does NOT mean empty — it's how
     computeAvailability reports a genuinely UNBOUNDED tier (neither a
     tier quantity nor an event capacity was declared) while keeping the
     JSON a valid number. Treating it as a real count clamped maxQty to
     1, silently capping buyers at a single ticket on every event with
     no declared limits. Only a positive remaining lowers the ceiling. */
  const maxQty = tierSoldOut
    ? 1
    : Math.max(1, Math.min(10, tierAvail?.remaining > 0 ? tierAvail.remaining : tierAvail?.maxPerOrder > 0 ? tierAvail.maxPerOrder : 10));

  /* Switching tiers (or a refetch) can shrink the ceiling under the
     current qty — pull it back so we never post a quantity the server
     will bounce. */
  useEffect(() => {
    setQty((q) => Math.min(q, maxQty));
  }, [maxQty]);

  const canPay =
    emailValid &&
    nameValid &&
    registrationValid &&
    ticket &&
    !processing &&
    !salesClosed &&
    !tierSoldOut;

  const installmentPrincipalDue = quote
    ? Number(quote.subtotal || 0) + Number(quote.platformFee || 0)
    : null;

  useEffect(() => {
    if (!id) {
      setError("This checkout link is invalid or has expired.");
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/events/view/${id}`,
        );
        if (!res.ok) throw new Error("Event not found");
        const data = await res.json();
        if (!Array.isArray(data.ticketTypes) || data.ticketTypes.length === 0)
          throw new Error("No tickets available for this event.");

        /* Land on a tier the buyer can actually buy.
           Defaulting to ticketTypes[0] meant an event whose first tier
           had sold out (the normal end-state of early-bird pricing)
           opened checkout pre-loaded with a sold-out selection: three
           red errors and a dead "Sold out" button on first paint, with
           nothing saying "just pick another one".
           An explicit ?ticket= param still wins — a guest who followed
           a link to a specific tier should see that tier's real state,
           including that it's gone. */
        const soldOutNames = new Set(
          (data.availability?.tiers || [])
            .filter((t) => t.soldOut)
            .map((t) => t.name),
        );
        const requested = data.ticketTypes.find(
          (t) => t.name.toLowerCase() === ticketParam?.toLowerCase(),
        );
        const resolved =
          requested ||
          data.ticketTypes.find((t) => !soldOutNames.has(t.name)) ||
          /* Every tier gone — fall back to the first so the page still
             renders the event and explains the sell-out. */
          data.ticketTypes[0];
        setEvent(data);
        setTicket(resolved);
      } catch (err) {
        setError(err.message || "Unable to prepare checkout.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, ticketParam]);

  /* ── Which payment methods can actually complete right now ── */
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/payments/methods`,
        );
        const data = await res.json();
        if (!active || !data?.transfer) return;
        setTransferOffered(true);
        // Card redirects break inside webviews — transfer is the way out
        if (detectInAppBrowser()) setPayMethod("transfer");
      } catch {
        /* stay on card-only — the safe default */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  /* ── Transparent fee quote (single source of truth for total) ── */
  useEffect(() => {
    setQuote(null);
    if (!ticket || !(ticket.price > 0)) return;
    let active = true;
    (async () => {
      try {
        const params =
          `price=${ticket.price}&qty=${qty}` +
          `&eventId=${id}&ticketType=${encodeURIComponent(ticket.name)}` +
          (appliedCode ? `&code=${encodeURIComponent(appliedCode)}` : "");
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/payments/quote?${params}`,
        );
        if (!res.ok) {
          if (appliedCode) {
            const data = await res.json().catch(() => ({}));
            if (active) {
              setCodeError(data.message || "Invalid discount code");
              setCodeInput("");
              setAppliedCode("");
            }
          }
          throw new Error();
        }
        const data = await res.json();
        if (active && data && typeof data.total === "number") setQuote(data);
      } catch {
        /* graceful fallback — summary falls back to the ticket price */
      }
    })();
    return () => {
      active = false;
    };
  }, [ticket, qty, id, appliedCode]);

  /* One POST to /initiate. `method` is the wire value: "transfer" asks
     for a dedicated account, anything else gets a Paystack link. */
  async function initiate(method) {
    const promoterRef = sessionStorage.getItem("tictify_ref");
    const coHostToken = sessionStorage.getItem("tictify_host");
    const res = await fetch(
      `${import.meta.env.VITE_API_URL}/api/payments/initiate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: id,
          ticketType: ticket.name,
          quantity: qty,
          name,
          email,
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(needsRegistration ? { answers } : {}),
          payMethod: method,
          ...(promoterRef ? { promoter: promoterRef } : {}),
          ...(coHostToken ? { coHostToken } : {}),
          ...(quote?.discount?.code ? { discountCode: quote.discount.code } : {}),
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Payment initialization failed");
    return data;
  }

  async function initiateInstallmentPayment() {
    const promoterRef = sessionStorage.getItem("tictify_ref");
    const coHostToken = sessionStorage.getItem("tictify_host");
    const res = await fetch(
      `${import.meta.env.VITE_API_URL}/api/installments/initiate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: id,
          ticketType: ticket.name,
          quantity: qty,
          name,
          email,
          ...(promoterRef ? { promoter: promoterRef } : {}),
          ...(coHostToken ? { coHostToken } : {}),
          ...(quote?.discount?.code ? { discountCode: quote.discount.code } : {}),
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Could not start installment payment");
    return data;
  }

  /* Card (or free) — hand off to Paystack's hosted page */
  async function payByLink() {
    const data = await initiate("link");
    if (!data?.paymentUrl) throw new Error("Payment initialization failed");
    window.location.href = data.paymentUrl;
  }

  async function handlePayment() {
    if (!canPay) return;
    setProcessing(true);
    setError("");
    setFallbackNote("");
    try {
      if (purchaseMode === "installment") {
        const data = await initiateInstallmentPayment();
        if (!data?.paymentUrl) throw new Error("Installment payment initialization failed");
        window.location.href = data.paymentUrl;
        return;
      }
      /* Free tickets never touch the transfer path */
      if (payMethod !== "transfer" || !(ticket.price > 0)) {
        await payByLink();
        return;
      }

      const data = await initiate("transfer");

      /* Paystack couldn't provision an account — don't dead-end the
         guest, quietly move them to the card path instead. */
      if (data?.transferUnavailable) {
        setFallbackNote(
          "Bank transfer isn't available right now — taking you to secure card payment…",
        );
        await payByLink();
        return;
      }

      if (!data?.transfer || !data?.accountNumber) {
        throw new Error("Could not start the bank transfer");
      }
      setTransferInfo(data);
      setProcessing(false);
    } catch (err) {
      setError(err.message || "Payment failed");
      setProcessing(false);
    }
  }

  /* Escape hatch from the transfer panel back to card */
  async function switchToCard() {
    setProcessing(true);
    setError("");
    setFallbackNote("");
    try {
      await payByLink();
    } catch (err) {
      setError(err.message || "Payment failed");
      setProcessing(false);
    }
  }

  /* ── Waiting for the transfer: poll status every 5s, give up after
     ~20 min. Cleans up on unmount so no interval outlives the page. ── */
  useEffect(() => {
    if (!transferInfo?.reference) return;
    let stopped = false;
    const startedAt = Date.now();
    const LIMIT = 20 * 60 * 1000;

    const poll = async () => {
      if (stopped) return;
      if (Date.now() - startedAt > LIMIT) {
        clearInterval(timer);
        return;
      }
      /* Skip work while the tab is hidden — resumes on return */
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/payments/status/${transferInfo.reference}`,
        );
        if (!res.ok) return;
        const data = await res.json();
        if (stopped) return;
        if (data.status === "SUCCESS") {
          clearInterval(timer);
          navigate(`/success/${transferInfo.reference}`);
        } else if (data.status === "FAILED") {
          clearInterval(timer);
          setError("That payment didn't go through. Please try again.");
          setTransferInfo(null);
        }
      } catch {
        /* transient network blip — the next tick retries */
      }
    };

    const timer = setInterval(poll, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [transferInfo, navigate]);

  /* 1s heartbeat drives the expiry countdown */
  useEffect(() => {
    if (!transferInfo?.expiresAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [transferInfo]);

  const countdown = useMemo(() => {
    if (!transferInfo?.expiresAt) return null;
    const ms = new Date(transferInfo.expiresAt).getTime() - now;
    return Number.isFinite(ms) ? formatCountdown(ms) : null;
  }, [transferInfo, now]);

  useEffect(() => {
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
  }, [navigate]);

  /* ── Loading ── */
  if (loading) {
    return (
      <PubPage className="ckx-page" footer={false}>
        <CheckoutSkeleton />
      </PubPage>
    );
  }

  /* ── Error ── */
  if (error && !event) {
    return (
      <PubPage className="ckx-page" footer={false}>
        <div className="ckx-center">
          <PubStatus
            tone="bad"
            kicker="Checkout"
            title="Can't open checkout"
            actions={
              <>
                <button type="button" className="tk-btn tk-btn--ink" onClick={() => navigate(-1)}>
                  <Icon name="arrowLeft" /> Go back
                </button>
                <button type="button" className="tk-btn tk-btn--ghost ckx-ghost-paper" onClick={() => navigate("/events")}>
                  Browse events
                </button>
              </>
            }
          >
            {error}
          </PubStatus>
        </div>
      </PubPage>
    );
  }

  const eventDate = new Date(event.date);
  const dateOk = !Number.isNaN(eventDate.getTime());
  const totalLabel =
    ticket?.price > 0
      ? `₦${Number(purchaseMode === "installment" ? (installmentPrincipalDue ?? effectivePrice(ticket) * qty) : (quote?.total ?? effectivePrice(ticket) * qty)).toLocaleString()}`
      : "Free";
  const blocker = !nameValid
    ? "Add your full name to continue."
    : !emailValid
      ? "Add a valid email to continue."
      : !registrationValid
        ? "Answer the required questions to continue."
        : "";

  return (
    <PubPage className="ckx-page" footer={false}>
      {processing && (
        <div className="tk-overlay tk-scope" role="status" aria-live="assertive">
          <div className="tk-modal">
            <div className="tk-spinner ckx-spinner" aria-hidden="true" />
            <h3>Opening payment</h3>
            <p>Please don&apos;t close this page.</p>
          </div>
        </div>
      )}

      <div className="ckx-top">
        <button type="button" className="pub-back" onClick={() => navigate(-1)}>
          <Icon name="arrowLeft" /> Back
        </button>
        <Progress step={1} />
      </div>

      {inAppBrowser && !transferInfo && (
        <div className="ckx-iab" role="status">
          <span className="ckx-iab-ic" aria-hidden="true">
            <Icon name={transferOffered ? "bank" : "alertTriangle"} size={20} />
          </span>
          <div className="ckx-iab-text">
            <strong>
              You&apos;re in {inAppBrowser}&apos;s browser — card payments
              can fail here.
            </strong>
            {transferOffered ? (
              <p>
                {inAppBrowser} blocks the secure bank verification step cards
                need. <strong>Pay by bank transfer below and you&apos;re
                done</strong> — it works right here, no app switching. Prefer
                card? Open this page in your browser first.
              </p>
            ) : (
              /* No transfer on this account — the guest MUST leave the
                 webview, so say so plainly instead of offering a method
                 that would fail. */
              <p>
                {inAppBrowser} blocks the secure bank verification step cards
                need, so payment may fail in here.{" "}
                <strong>Open this page in Safari or Chrome</strong> — tap the
                ⋯ menu and choose &ldquo;Open in browser&rdquo;, or copy the
                link below.
              </p>
            )}
          </div>
          <button type="button" className="tk-btn tk-btn--paper ckx-iab-copy" onClick={copyCheckoutLink}>
            {linkCopied ? (
              <>
                <Icon name="check" /> Link copied — paste it in your browser
              </>
            ) : (
              <>
                <Icon name="copy" /> Copy link for card payment
              </>
            )}
          </button>
        </div>
      )}

      {transferInfo ? (
        /* ── BANK SLIP ── */
        <section className="ckx-slip" aria-live="polite">
          <div className="ckx-slip-head">
            <span className="tk-mono">Bank transfer</span>
            {countdown ? (
              <span className="tk-mono">Expires in <b>{countdown}</b></span>
            ) : transferInfo.expiresAt ? (
              <span className="tk-mono">Expired</span>
            ) : null}
          </div>
          <div className="ckx-slip-body">
            <p className="tk-mono ckx-paper-label">Send exactly</p>
            <h1 className="ckx-slip-amt tk-display">₦{Number(transferInfo.total).toLocaleString()}</h1>
            <p className="ckx-slip-sub">
              Open your bank app and make the transfer. Your ticket is
              issued automatically the moment the money lands — keep this
              page open.
            </p>

            <dl className="ckx-slip-rows">
              <div>
                <dt className="tk-mono">Bank</dt>
                <dd>{transferInfo.bankName || "—"}</dd>
              </div>
              <div className="is-acct">
                <dt className="tk-mono">Account number</dt>
                <dd>
                  <span className="ckx-acct">{transferInfo.accountNumber}</span>
                  <button
                    type="button"
                    className="ckx-copy"
                    onClick={() => copyField("acct", transferInfo.accountNumber)}
                  >
                    {copiedField === "acct" ? <><Icon name="check" size={14} /> Copied</> : <><Icon name="copy" size={14} /> Copy</>}
                  </button>
                </dd>
              </div>
              {transferInfo.accountName && (
                <div>
                  <dt className="tk-mono">Account name</dt>
                  <dd>{transferInfo.accountName}</dd>
                </div>
              )}
              <div>
                <dt className="tk-mono">Exact amount</dt>
                <dd>
                  <span className="ckx-mono-strong">₦{Number(transferInfo.total).toLocaleString()}</span>
                  <button
                    type="button"
                    className="ckx-copy"
                    onClick={() => copyField("amt", transferInfo.total)}
                  >
                    {copiedField === "amt" ? <><Icon name="check" size={14} /> Copied</> : <><Icon name="copy" size={14} /> Copy</>}
                  </button>
                </dd>
              </div>
            </dl>

            <p className="tk-alert tk-alert--info ckx-slip-warn">
              <Icon name="alertTriangle" size={16} />
              <span>Transfer the <strong>exact amount</strong> — a different
              figure won&apos;t match your ticket automatically.</span>
            </p>
            {transferInfo.expiresAt && !countdown && (
              <p className="tk-alert tk-alert--err">
                This account has expired — use card instead.
              </p>
            )}

            <div className="ckx-wait tk-mono">
              <span className="ckx-pulse" aria-hidden="true" />
              Waiting for your transfer…
            </div>

            {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}

            <button type="button" className="tk-btn tk-btn--ghost ckx-ghost-paper tk-btn--block" onClick={switchToCard}>
              <Icon name="card" /> I&apos;ll pay by card instead
            </button>
          </div>
        </section>
      ) : (
        <div className="ckx-shell">
          {/* LEFT — event + attendee + ticket */}
          <section className="ckx-main">
            <article className="ckx-event">
              {event.banner ? (
                <div className="ckx-event-img">
                  {event.bannerFit === "contain" ? (
                    <>
                      <img className="ckx-img-back" src={event.banner} alt="" aria-hidden="true" />
                      <img className="ckx-img-front" src={event.banner} alt="" />
                    </>
                  ) : (
                    <img src={event.banner} alt="" />
                  )}
                </div>
              ) : (
                <div className="ckx-event-img is-empty" aria-hidden="true"><Icon name="ticket" size={34} /></div>
              )}
              <div className="ckx-event-text">
                <p className="tk-mono ckx-event-meta">
                  {dateOk ? eventDate.toDateString() : "Date to be announced"}
                  {event.time ? ` · ${event.time}` : ""}
                </p>
                <h1 className="ckx-event-title tk-display">{event.title}</h1>
                <p className="ckx-event-venue"><Icon name="pin" size={15} /> {event.location || "TBA"}</p>
              </div>
            </article>

            <div className="tk-form-ticket ckx-card">
              <div className="tk-form-ticket__head">
                <span className="tk-mono">01 · Who&apos;s going</span>
                <Icon name="user" size={18} />
              </div>
              <div className="tk-form-ticket__body ckx-card-body">
                <InputField
                  label="Full name"
                  placeholder="Gabriel Ogunfunminiyi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  error={nameValid ? "" : "Enter your full name"}
                  focused={focused.name}
                  onFocus={() => setFocused((f) => ({ ...f, name: true }))}
                  onBlur={() => setFocused((f) => ({ ...f, name: false }))}
                />
                <InputField
                  label="Email address"
                  type="email"
                  placeholder="gabriel@tictify.ng"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={emailValid ? "" : "Enter a valid email address"}
                  focused={focused.email}
                  onFocus={() => setFocused((f) => ({ ...f, email: true }))}
                  onBlur={() => setFocused((f) => ({ ...f, email: false }))}
                />
                <p className="tk-hint"><Icon name="mail" size={14} /> Your QR ticket is sent to this email.</p>

                {needsRegistration && (
                  <>
                    <p className="tk-alert tk-alert--info">Enter your full name exactly as it appears on a valid government-issued ID.</p>
                    <InputField
                      label="Phone / WhatsApp number"
                      type="tel"
                      placeholder="+234 803 000 0000"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      error={phoneValid ? "" : "Enter an active phone/WhatsApp number"}
                      focused={focused.phone}
                      onFocus={() => setFocused((f) => ({ ...f, phone: true }))}
                      onBlur={() => setFocused((f) => ({ ...f, phone: false }))}
                    />
                    {questions.map((q) => (
                      <div className="tk-field" key={q.key}>
                        <label className="tk-field__label" htmlFor={`ck-q-${q.key}`} id={`ck-q-${q.key}-label`}>
                          <span>{q.label}</span>
                          <span className="ckx-req tk-mono">{q.required ? "Required" : "Optional"}</span>
                        </label>
                        {q.type === "select" ? (
                          <div className="ckx-choices" role="radiogroup" aria-labelledby={`ck-q-${q.key}-label`} id={`ck-q-${q.key}`}>
                            {q.options.map((option) => (
                              <button
                                key={option}
                                type="button"
                                role="radio"
                                aria-checked={answers[q.key] === option}
                                className={`ckx-choice${answers[q.key] === option ? " is-selected" : ""}`}
                                onClick={() => setAnswers((a) => ({ ...a, [q.key]: option }))}
                              >
                                {option}
                              </button>
                            ))}
                          </div>
                        ) : q.type === "textarea" ? (
                          <textarea
                            id={`ck-q-${q.key}`}
                            className="tk-input ckx-textarea"
                            rows={3}
                            maxLength={1000}
                            value={answers[q.key] || ""}
                            onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
                          />
                        ) : (
                          <input
                            id={`ck-q-${q.key}`}
                            className="tk-input"
                            maxLength={200}
                            value={answers[q.key] || ""}
                            onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))}
                          />
                        )}
                      </div>
                    ))}
                    {!answersValid && <p className="tk-hint is-err"><Icon name="alert" size={14} /> Please answer every required question above.</p>}
                  </>
                )}
              </div>
            </div>

            <div className="tk-form-ticket ckx-card">
              <div className="tk-form-ticket__head">
                <span className="tk-mono">02 · {event.ticketTypes.length > 1 ? "Pick your ticket" : "Your ticket"}</span>
                <Icon name="ticket" size={18} />
              </div>
              <div className="tk-form-ticket__body ckx-card-body">
                {event.ticketTypes.length > 0 && (
                  <div className="ckx-tiers" role="radiogroup" aria-label="Ticket type">
                    {event.ticketTypes.map((t) => {
                      const stock = tierStock(
                        (event.availability?.tiers || []).find(
                          (a) => a.name === t.name,
                        ),
                      );
                      const out = Boolean(stock?.soldOut);
                      const selected = ticket?.name === t.name;
                      const admits = t.groupSize || 1;
                      const eb = isEarlyBird(t);

                      return (
                        <button
                          key={t.name}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={out}
                          className={`ckx-tier${selected ? " is-selected" : ""}${out ? " is-out" : ""}`}
                          onClick={() => setTicket(t)}
                        >
                          <span className="ckx-radio" aria-hidden="true" />
                          <span className="ckx-tier-body">
                            <span className="ckx-tier-head">
                              <span className="ckx-tier-name">{t.name}</span>
                              {eb && <span className="ckx-tag tk-mono">Early bird</span>}
                              {admits > 1 && <span className="ckx-tag is-group tk-mono">Admits {admits}</span>}
                            </span>
                            {out ? (
                              <span className="ckx-stock is-out tk-mono">Sold out</span>
                            ) : (
                              stock && (
                                <span className="ckx-stockwrap">
                                  {stock.pct != null && (
                                    <span className="ckx-track" aria-hidden="true">
                                      <span
                                        className={`ckx-fill${stock.low ? " is-low" : ""}`}
                                        style={{ width: `${Math.max(4, Math.round(stock.pct * 100))}%` }}
                                      />
                                    </span>
                                  )}
                                  <span className={`ckx-stock tk-mono${stock.low ? " is-low" : ""}`}>
                                    {stock.hint ? "Almost gone" : stock.low ? `Only ${stock.remaining} left` : `${stock.remaining} left`}
                                  </span>
                                </span>
                              )
                            )}
                          </span>
                          <span className="ckx-tier-price">
                            {eb && t.price > 0 && <s>₦{Number(t.price).toLocaleString()}</s>}
                            <b>{t.price > 0 ? `₦${Number(effectivePrice(t)).toLocaleString()}` : "Free"}</b>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="ckx-qty">
                  <span className="tk-field__label" id="ckx-qty-label">How many?</span>
                  <div className="ckx-stepper" role="group" aria-labelledby="ckx-qty-label">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={qty <= 1}
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                    >
                      <Icon name="minus" size={18} />
                    </button>
                    <output aria-live="polite">{qty}</output>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={qty >= maxQty}
                      onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
                    >
                      <Icon name="plus" size={18} />
                    </button>
                  </div>
                </div>
                {/* Stock lives on each tier above, so it isn't repeated
                   here. The sold-out case still needs a line, because a
                   tier can only say "Sold out" for the one the guest
                   arrived on. */}
                {tierSoldOut && !salesClosed && (
                  <p className="tk-hint is-err" role="status">
                    <Icon name="alert" size={14} /> {ticket.name} is sold out — pick another ticket type.
                  </p>
                )}
                {qty > 1 && ticket && (
                  <p className="tk-hint">
                    <Icon name="qr" size={14} /> One QR code admits all {qty * (ticket.groupSize || 1)} of
                    you — arrive together or split entries at the gate.
                  </p>
                )}
              </div>
            </div>

            {/* Paid tickets only, and only when there's a real choice
                to make — transfer is hidden when the account can't
                provision one. */}
            {ticket?.price > 0 && !salesClosed && (event.installmentsEnabled || (purchaseMode === "full" && transferOffered)) && (
              <div className="tk-form-ticket ckx-card">
                <div className="tk-form-ticket__head">
                  <span className="tk-mono">03 · How you&apos;ll pay</span>
                  <Icon name="wallet" size={18} />
                </div>
                <div className="tk-form-ticket__body ckx-card-body">
                  {event.installmentsEnabled && (
                    <div className="tk-field">
                      <span className="tk-field__label" id="ckx-plan-label">Payment plan</span>
                      <div className="ckx-opts" role="radiogroup" aria-labelledby="ckx-plan-label">
                        <button
                          type="button"
                          role="radio"
                          aria-checked={purchaseMode === "full"}
                          className={`ckx-opt ${purchaseMode === "full" ? "is-on" : ""}`}
                          onClick={() => setPurchaseMode("full")}
                        >
                          <span className="ckx-opt-ic" aria-hidden="true"><Icon name="card" size={20} /></span>
                          <span className="ckx-opt-text">
                            <b>Pay in full</b>
                            <small>Get your QR ticket after payment</small>
                          </span>
                          <span className="ckx-radio" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={purchaseMode === "installment"}
                          className={`ckx-opt ${purchaseMode === "installment" ? "is-on" : ""}`}
                          onClick={() => setPurchaseMode("installment")}
                        >
                          <span className="ckx-opt-ic" aria-hidden="true"><Icon name="clock" size={20} /></span>
                          <span className="ckx-opt-text">
                            <b>Pay in installments</b>
                            <small>Minimum {event.installmentMinimumPercent || 30}% now · QR after full payment</small>
                          </span>
                          <span className="ckx-radio" aria-hidden="true" />
                        </button>
                      </div>
                      {purchaseMode === "installment" && (
                        <p className="tk-hint">
                          Your tickets will be reserved and your secure payment link will be emailed. Complete the balance by {event.installmentDueAt ? new Date(event.installmentDueAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "the deadline"}.
                        </p>
                      )}
                    </div>
                  )}

                  {purchaseMode === "full" && transferOffered && (
                    <div className="tk-field">
                      <span className="tk-field__label" id="ckx-method-label">Payment method</span>
                      <div className="ckx-opts" role="radiogroup" aria-labelledby="ckx-method-label">
                        {[
                          { id: "card", icon: "card", label: "Card", note: "Visa, Mastercard, Verve" },
                          { id: "transfer", icon: "bank", label: "Bank transfer", note: "Works in any app" },
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            role="radio"
                            aria-checked={payMethod === m.id}
                            className={`ckx-opt ${payMethod === m.id ? "is-on" : ""}`}
                            onClick={() => setPayMethod(m.id)}
                          >
                            <span className="ckx-opt-ic" aria-hidden="true"><Icon name={m.icon} size={20} /></span>
                            <span className="ckx-opt-text">
                              <b>{m.label}</b>
                              <small>{m.note}</small>
                            </span>
                            <span className="ckx-radio" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                      {payMethod === "transfer" && (
                        <p className="tk-hint">
                          We&apos;ll show you an account to send ₦
                          {Number(
                            quote?.total ?? effectivePrice(ticket) * qty,
                          ).toLocaleString()}{" "}
                          to. Your ticket is issued automatically once it lands.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT — the receipt */}
          <aside className="ckx-aside" aria-label="Order summary">
            <div className="ckx-receipt">
              <div className="ckx-receipt-head">
                <span className="tk-mono">Order summary</span>
                <span className="tk-mono">Admit {qty * (ticket?.groupSize || 1)}</span>
              </div>
              <div className="ckx-receipt-body">
                {ticket && (
                  <dl className="ckx-rows">
                    <div className="ckx-row">
                      <dt>
                        <span>{ticket.name} × {qty}</span>
                        {ticket.price > 0 && isEarlyBird(ticket) && <span className="ckx-tag tk-mono">Early bird</span>}
                      </dt>
                      <dd className="ckx-num">
                        {ticket.price > 0 ? (
                          <>
                            {isEarlyBird(ticket) && <s>₦{Number(ticket.price * qty).toLocaleString()}</s>}
                            ₦{Number(quote?.subtotal ?? effectivePrice(ticket) * qty).toLocaleString()}
                          </>
                        ) : (
                          "Free — ₦0"
                        )}
                      </dd>
                    </div>
                    {ticket.price > 0 && quote && (
                      <>
                        <div className="ckx-row">
                          <dt>
                            <span>Tictify service fee (₦50 + 2%)</span>
                            <small>
                              {purchaseMode === "installment"
                                ? "Charged once and included in your ticket balance"
                                : "Instant QR delivery, fraud protection & support"}
                            </small>
                          </dt>
                          <dd className="ckx-num">₦{Number(quote.platformFee || 0).toLocaleString()}</dd>
                        </div>
                        <div className="ckx-row">
                          <dt>
                            <span>Secure payment processing</span>
                            <small>
                              {purchaseMode === "installment"
                                ? "A processing fee is added to each Paystack payment."
                                : "Charged by our payment partner Paystack"}
                            </small>
                          </dt>
                          <dd className="ckx-num">
                            {purchaseMode === "installment"
                              ? "Per payment"
                              : `₦${Number(quote.processingFee || 0).toLocaleString()}`}
                          </dd>
                        </div>
                        {purchaseMode !== "installment" && (
                          <div className="ckx-row is-sub">
                            <dt><span>Total fees</span></dt>
                            <dd className="ckx-num">
                              ₦{(Number(quote.platformFee || 0) + Number(quote.processingFee || 0)).toLocaleString()}
                            </dd>
                          </div>
                        )}
                      </>
                    )}
                  </dl>
                )}

                {/* ── Discount code ── */}
                {ticket?.price > 0 && (
                  <div className="ckx-disc">
                    {quote?.discount ? (
                      <div className="ckx-disc-applied">
                        <Icon name="percent" size={16} />
                        <span>
                          Discount ({quote.discount.code} −
                          {quote.discount.percentOff}%) — −₦
                          {Number(quote.discountAmount || 0).toLocaleString()}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove discount"
                          onClick={() => {
                            setAppliedCode("");
                            setCodeInput("");
                            setCodeError("");
                          }}
                        >
                          <Icon name="close" size={16} />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="ckx-disc-toggle"
                          aria-expanded={codeOpen}
                          onClick={() => setCodeOpen((v) => !v)}
                        >
                          <Icon name="percent" size={15} /> Have a discount code?
                          <span className={`ckx-chev ${codeOpen ? "is-up" : ""}`} aria-hidden="true"><Icon name="chevronDown" size={16} /></span>
                        </button>
                        {codeOpen && (
                          <div className="ckx-disc-row">
                            <input
                              className="tk-input"
                              placeholder="DISCOUNT CODE"
                              aria-label="Discount code"
                              value={codeInput}
                              onChange={(e) => {
                                setCodeInput(e.target.value.toUpperCase());
                                setCodeError("");
                              }}
                            />
                            <button
                              type="button"
                              className="tk-btn tk-btn--ink"
                              disabled={!codeInput.trim()}
                              onClick={() => {
                                setCodeError("");
                                setAppliedCode(codeInput.trim());
                              }}
                            >
                              Apply
                            </button>
                          </div>
                        )}
                        {codeError && <p className="tk-hint is-err" role="alert"><Icon name="alert" size={14} /> {codeError}</p>}
                      </>
                    )}
                  </div>
                )}

                <div className="ckx-total">
                  <span className="tk-mono">{purchaseMode === "installment" ? "Ticket balance" : "Total"}</span>
                  <b>{totalLabel}</b>
                </div>

                <p className="ckx-assure">
                  <Icon name="shield" size={15} />
                  {purchaseMode === "installment"
                    ? "Your QR ticket is issued after the balance is fully paid"
                    : "You’re covered — valid QR ticket or your money back"}
                </p>

                {/* Sales window shut — explain once, up front, instead of
                    letting them fill the form and get refused */}
                {salesClosed && (
                  <div className="tk-alert tk-alert--err ckx-closed" role="status">
                    <strong><Icon name="lock" size={16} /> Ticket sales have closed</strong>
                    <p>
                      The organizer stopped sales for {event.title}
                      {event.salesEndAt
                        ? ` on ${new Date(event.salesEndAt).toLocaleString(undefined, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          })}`
                        : ""}
                      . No more tickets can be bought — including at the gate.
                    </p>
                  </div>
                )}

                {/* Tier exhausted — same treatment as a shut sales window,
                    because the server refuses this purchase just as flatly */}
                {!salesClosed && tierSoldOut && (
                  <div className="tk-alert tk-alert--err ckx-closed" role="status">
                    <strong><Icon name="ticket" size={16} /> {ticket.name} is sold out</strong>
                    <p>
                      {event?.availability?.soldOut
                        ? `${event.title} has sold out — no tickets are left in any category.`
                        : "Every ticket in this category is gone. Pick another ticket type to keep going."}
                    </p>
                  </div>
                )}

                {error && <p className="tk-alert tk-alert--err" role="alert">{error}</p>}
                {fallbackNote && <p className="tk-alert tk-alert--info" role="status">{fallbackNote}</p>}

                <button
                  type="button"
                  className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block ckx-cta"
                  disabled={!canPay}
                  onClick={handlePayment}
                >
                  {(() => {
                    /* The arrow belongs only on the branches that actually
                       advance the flow — a dead "Sold out" button shouldn't
                       promise a next step. */
                    if (salesClosed) return "Ticket sales have closed";
                    if (tierSoldOut) return "Sold out";
                    if (purchaseMode === "installment") return <>Reserve &amp; pay deposit <Icon name="arrowRight" /></>;
                    const label =
                      ticket?.price > 0
                        ? payMethod === "transfer"
                          ? "Get bank transfer details"
                          : "Pay securely"
                        : "Confirm free ticket";
                    return (
                      <>
                        {label} <Icon name="arrowRight" />
                      </>
                    );
                  })()}
                </button>
                {!canPay && !salesClosed && !tierSoldOut && !processing && blocker && (
                  <p className="ckx-why">{blocker}</p>
                )}

                {!salesClosed && !tierSoldOut && (
                  <p className="ckx-trust tk-mono">
                    <Icon name="lock" size={13} /> Secured by Paystack
                  </p>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </PubPage>
  );
}
