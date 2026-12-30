/* ═══════════════════════════════════════════════════════════
   AdvertiseBooking.jsx — the advertiser's private page.
   Opened from Paystack's return, or the link in their email.
   Shows where the booking is (paid → review → live → finished),
   the dates, a preview, and the live results.
   Styles: styles/advertise.css (adv-)
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import BillboardPreview from "../components/BillboardPreview";
import { PubLoading, PubPage, PubStatus, Skel } from "../components/PublicDS";
import { bookingTokenKey, naira } from "../utils/billboard";
import { downloadAdvertReceipt, hasReceipt } from "../utils/billboardReceipt";
import "../styles/advertise.css";

const API = import.meta.env.VITE_API_URL || "";
const when = (d) => (d ? new Date(d).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—");

const STAGES = ["Paid", "In review", "Live", "Finished"];
function stageIndex(b) {
  if (!b) return -1;
  if (b.status === "PENDING_PAYMENT" || b.status === "UNDERPAID") return -1;
  if (b.status === "PAID") return 1;
  if (b.status === "ENDED" || b.statusLabel === "Finished") return 3;
  if (b.status === "APPROVED") return b.live || b.statusLabel === "Paused" ? 2 : 1;
  return -1;
}

export default function AdvertiseBooking() {
  const { reference } = useParams();
  const [params] = useSearchParams();
  const paid = params.get("paid");
  const [token] = useState(() => {
    const fromUrl = params.get("t");
    try {
      if (fromUrl) localStorage.setItem(bookingTokenKey(reference), fromUrl);
      return fromUrl || localStorage.getItem(bookingTokenKey(reference)) || "";
    } catch {
      return fromUrl || "";
    }
  });
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(token));
  const [copied, setCopied] = useState(false);
  const tries = useRef(0);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API}/api/billboard/bookings/${encodeURIComponent(reference)}?t=${encodeURIComponent(token)}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.message || "We couldn't load your advert.");
      setBooking(body.booking);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [reference, token]);

  useEffect(() => {
    const timer = setTimeout(load, 0); // load after paint
    return () => clearTimeout(timer);
  }, [load]);

  // Just back from Paystack but not confirmed yet: check again a few times
  useEffect(() => {
    if (booking?.status !== "PENDING_PAYMENT" || paid !== "1" || tries.current >= 6) return undefined;
    const timer = setTimeout(() => { tries.current += 1; load(); }, 5000);
    return () => clearTimeout(timer);
  }, [booking, paid, load]);

  // Live: refresh the numbers every minute
  useEffect(() => {
    if (!booking?.live) return undefined;
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, [booking?.live, load]);

  const privateLink = token ? `${window.location.origin}/advertise/booking/${encodeURIComponent(reference)}?t=${encodeURIComponent(token)}` : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(privateLink); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };

  if (loading) {
    return (
      <PubPage className="adv-page">
        <PubLoading label="Loading your advert…">
          <div className="adv-status-card"><Skel w="40%" h={22} /><Skel w="80%" h={48} /><Skel w="100%" h={120} /></div>
        </PubLoading>
      </PubPage>
    );
  }

  if (!token || error || !booking) {
    return (
      <PubPage className="adv-page">
        <PubStatus
          tone="bad"
          title={!token ? "Open the link from your email" : "We couldn't find that advert"}
          actions={<Link className="tk-btn tk-btn--purple" to="/advertise">Back to advertising</Link>}
        >
          <p>{!token
            ? "This page is private. Use the button in the email we sent after your payment, or the link you copied from this page."
            : error}</p>
          <p>Reference: <b className="tk-mono">{reference}</b>. Need help? Email <a href="mailto:tictify@gmail.com">tictify@gmail.com</a> with this reference.</p>
        </PubStatus>
      </PubPage>
    );
  }

  const stage = stageIndex(booking);
  const rate = booking.impressions ? ((booking.clicks / booking.impressions) * 100).toFixed(1) : "0.0";
  const changesLeft = Math.max(0, (booking.plan.changesAllowed || 0) - (booking.changesUsed || 0));

  return (
    <PubPage className="adv-page">
      <section className="adv-status-card">
        <div className="adv-status-top">
          <div>
            <span className="tk-mono adv-kicker">Your billboard · {booking.reference}</span>
            <h1 className="tk-display adv-status-title">{booking.statusLabel}</h1>
            <p className="adv-status-sub">{booking.company} · {booking.plan.name} plan · {booking.plan.days} days · {naira(booking.amount)}</p>
          </div>
          <span className={`adv-pill is-${booking.live ? "live" : booking.status.toLowerCase()}`}>
            {booking.live && <i aria-hidden="true" />}{booking.statusLabel}
          </span>
        </div>

        {booking.status === "PENDING_PAYMENT" && (
          <p className="adv-callout is-warn" role="status">
            <Icon name="clock" size={18} />
            {paid === "1" ? "Confirming your payment with Paystack… this page updates by itself." : "We haven't received your payment yet. If you paid, this page updates within a few minutes."}
          </p>
        )}
        {booking.status === "UNDERPAID" && (
          <p className="adv-callout is-bad" role="alert"><Icon name="alertTriangle" size={18} />Paystack reported less than the plan price. We'll contact you, or email tictify@gmail.com with your reference.</p>
        )}
        {booking.status === "PAID" && (
          <p className="adv-callout" role="status"><Icon name="checkCircle" size={18} />Payment received. We're checking your advert, usually within one working day. Your {booking.plan.days} days start when it goes live, and we'll email {booking.contactEmail} when it does.</p>
        )}
        {booking.status === "REJECTED" && (
          <p className="adv-callout is-bad" role="alert">
            <Icon name="alertTriangle" size={18} />
            <span>We couldn&apos;t approve this advert: {booking.rejectedReason}{" "}
              {booking.refundStatus && booking.refundStatus !== "failed" ? "Your refund has been started. Paystack refunds can take up to 10 working days." : "We'll contact you about your refund."}</span>
          </p>
        )}

        {stage >= 0 && (
          <ol className="adv-stages" aria-label="Progress">
            {STAGES.map((s, i) => (
              <li key={s} className={i < stage ? "is-done" : i === stage ? "is-now" : ""} aria-current={i === stage ? "step" : undefined}>
                <span>{i < stage ? <Icon name="check" size={14} /> : i + 1}</span>{s}
              </li>
            ))}
          </ol>
        )}

        <dl className="adv-facts">
          <div><dt>Starts</dt><dd>{booking.startsAt ? when(booking.startsAt) : booking.preferredStart ? `${when(booking.preferredStart)} (requested)` : "When approved"}</dd></div>
          <div><dt>Ends</dt><dd>{when(booking.endsAt)}</dd></div>
          <div><dt>Paid</dt><dd>{when(booking.paidAt)}</dd></div>
          <div><dt>Free changes left</dt><dd>{changesLeft}</dd></div>
        </dl>

        <div className="adv-results" aria-label="Results">
          <div><span>Times shown</span><b className="tk-display">{booking.impressions.toLocaleString("en-NG")}</b></div>
          <div><span>Clicks</span><b className="tk-display">{booking.clicks.toLocaleString("en-NG")}</b></div>
          <div><span>Click rate</span><b className="tk-display">{rate}%</b></div>
        </div>
        <p className="adv-hint-dark">A time shown is counted when your billboard has been on a visitor&apos;s screen for a full second.{booking.live ? " Updates every minute." : ""}</p>

        <div className="adv-preview-box is-dark">
          <span className="tk-mono">Your billboard</span>
          <BillboardPreview headline={booking.creative.headline} message={booking.creative.message} ctaLabel={booking.creative.ctaLabel} imageUrl={booking.creative.imageUrl} brand={booking.company} />
          <a className="adv-link" href={booking.creative.linkUrl} target="_blank" rel="noreferrer"><Icon name="link" size={14} /> {booking.creative.linkUrl}</a>
        </div>

        <div className="adv-actions">
          {privateLink && (
            <button type="button" className="tk-btn tk-btn--ghost" onClick={copy}><Icon name="copy" size={16} /> {copied ? "Link copied" : "Copy private link"}</button>
          )}
          {changesLeft > 0 && ["PAID", "APPROVED"].includes(booking.status) && (
            <a className="tk-btn tk-btn--ghost" href={`mailto:tictify@gmail.com?subject=${encodeURIComponent(`Billboard change request ${booking.reference}`)}&body=${encodeURIComponent("What should change (headline, message or link):\n\n")}`}>
              <Icon name="mail" size={16} /> Request a change
            </a>
          )}
          {hasReceipt(booking) && (
            <button type="button" className="tk-btn tk-btn--ghost" onClick={() => downloadAdvertReceipt(booking)}><Icon name="book" size={16} /> Download receipt (PDF)</button>
          )}
          <Link className="tk-btn tk-btn--ghost" to="/advertise">Book another</Link>
        </div>
        <p className="adv-hint-dark">Keep the private link: anyone with it can see this page.</p>
      </section>
    </PubPage>
  );
}
