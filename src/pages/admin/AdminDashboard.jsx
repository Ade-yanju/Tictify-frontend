/* ═══════════════════════════════════════════════════════════
   AdminDashboard.jsx — Platform overview
   Built on the shared design system (components/OrganizerDS).
   Frame
     head      kicker · title · Analytics / Review payouts
     hero      GMV pass (gross · platform fees stub) · payout queue card
     stats     tickets · live events · organizers · event pipeline
     work      top events by revenue (8) · recent sales feed (4)
     tiles     workspaces
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import { Empty, PageHead, Panel, Skeleton, Stamp, Stat } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import { compactNaira, naira, num, pct } from "../../utils/organizerFormat";
import "../../styles/admin-dashboard.css";

/* Short, human relative time — "just now", "3m ago", "2d ago". */
function relTime(value) {
  const then = new Date(value).getTime();
  if (!Number.isFinite(then)) return "";
  const diff = Math.max(0, Date.now() - then);
  const s = Math.round(diff / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.round(mo / 12)}y ago`;
}

const WORKSPACES = [
  ["Events", "Monitor, cancel and recount events", "calendar", "/admin/events"],
  ["Organizers", "Accounts, wallets and broadcasts", "users", "/admin/organizers"],
  ["Withdrawals", "Review payout requests", "wallet", "/admin/withdrawals"],
  ["Analytics", "Revenue, sales and finance", "trend", "/admin/sales"],
  ["Daily reports", "Day-by-day trading summary", "book", "/admin/daily-report"],
  ["Paystack activity", "Provider-side payment log", "card", "/admin/paystack-activity"],
  ["Installments", "Reserved payment plans", "clock", "/admin/installments"],
  ["Ambassadors", "Campus programme applications", "graduation", "/admin/ambassadors"],
  ["Affiliates", "Promoter accounts and sales", "share", "/admin/affiliates"],
  ["Feedback", "What the community is saying", "chat", "/admin/feedback"],
  ["Ads", "Pop-up adverts for visitors", "image", "/admin/ads"],
  ["Billboard bookings", "Paid adverts awaiting review", "trend", "/admin/billboard"],
  ["Advert revenue", "Money from paid adverts", "coins", "/admin/ad-revenue"],
];

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    async function load() {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/admin/dashboard`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!response.ok) {
          throw new Error("Session expired or unauthorized");
        }

        setData(await response.json());
      } catch (err) {
        setError(err.message || "Unable to load dashboard");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [navigate]);

  const stats = data?.stats || {};
  const recentSales = data?.recentSales || [];
  const topEvents = [...(data?.salesByEvent || [])].sort((a, b) => (b.revenue || 0) - (a.revenue || 0)).slice(0, 6);
  const topRevenue = topEvents[0]?.revenue || 0;
  const live = stats.liveEvents ?? stats.events ?? 0;
  const scheduled = stats.scheduledEvents || 0;
  const ended = stats.endedEvents || 0;
  const pipeline = live + scheduled + ended;
  const adverts = data?.advertRevenue || null;
  const feeRate = stats.revenue ? ((stats.platformFees || 0) / stats.revenue) * 100 : 0;

  return (
    <AdminChrome active="/admin/dashboard">
      <div className="ds-page ad-page">
        <PageHead kicker="Control room" title="Platform overview" sub="Money, events and people across Tictify, at a glance.">
          <button type="button" className="ds-btn is-secondary" onClick={() => navigate("/admin/sales")}>
            <Icon name="trend" size={16} />
            Analytics
          </button>
          <button type="button" className="ds-btn is-primary" onClick={() => navigate("/admin/withdrawals")}>
            <Icon name="wallet" size={16} />
            Review payouts
          </button>
        </PageHead>

        {loading ? (
          <Skeleton blocks={[[220, 220], [120, 120, 120, 120], [360]]} />
        ) : error ? (
          <Empty
            icon="alertTriangle"
            title="Couldn't load the overview"
            action={<button type="button" className="ds-btn is-primary" onClick={() => { logout(); navigate("/login"); }}>Log in again</button>}
          >
            {error}
          </Empty>
        ) : (
          <>
            <section className="ad-hero">
              <article className="ad-pass" aria-label="Gross sales">
                <div className="ad-pass-main">
                  <span className="ad-pass-label"><Icon name="coins" size={15} />Gross ticket sales · all time</span>
                  <strong className="ad-pass-value" title={naira(stats.revenue)}>{naira(stats.revenue)}</strong>
                  <span className="ad-pass-foot">{num(stats.ticketsSold)} tickets across {num(pipeline)} events</span>
                </div>
                <div className="ad-pass-stub">
                  <span className="ad-pass-label">Platform fees</span>
                  <strong>{compactNaira(stats.platformFees)}</strong>
                  <span className="ad-pass-rate">{feeRate.toFixed(1)}% of gross</span>
                </div>
              </article>

              <article className={`ds-panel ad-queue ${stats.pendingWithdrawals ? "is-waiting" : ""}`}>
                <span className="ds-label">Payout queue</span>
                <strong className="ad-queue-value">{naira(stats.pendingAmount)}</strong>
                <p className="ad-queue-meta">
                  {stats.pendingWithdrawals
                    ? <><b>{num(stats.pendingWithdrawals)}</b> request{stats.pendingWithdrawals === 1 ? "" : "s"} waiting for review</>
                    : "Nothing waiting — the queue is clear."}
                </p>
                <button type="button" className="ds-btn is-primary is-block" onClick={() => navigate("/admin/withdrawals")}>
                  Open withdrawals
                  <Icon name="arrowRight" size={16} />
                </button>
              </article>
            </section>

            <section className="ds-stats ad-stats" aria-label="Key numbers">
              <Stat icon="ticket" label="Tickets sold" value={num(stats.ticketsSold)} meta="Successful payments only" />
              <Stat icon="live" label="Live events" value={num(live)} meta={`${num(scheduled)} drafts · ${num(ended)} ended`} tone="good" />
              <Stat icon="users" label="Organizers" value={num(stats.organizers)} meta="Registered accounts" />
              <div className="ds-stat ad-pipe">
                <span className="ds-stat-label"><span>Event pipeline</span><Icon name="calendar" size={16} /></span>
                <strong className="ds-stat-value">{num(pipeline)}</strong>
                <div className="ad-pipe-bar" role="img" aria-label={`${live} live, ${scheduled} draft, ${ended} ended`}>
                  {live > 0 && <i className="is-live" style={{ flexGrow: live }} />}
                  {scheduled > 0 && <i className="is-draft" style={{ flexGrow: scheduled }} />}
                  {ended > 0 && <i className="is-ended" style={{ flexGrow: ended }} />}
                </div>
                <ul className="ad-pipe-key">
                  <li><i className="is-live" />Live {num(live)}</li>
                  <li><i className="is-draft" />Draft {num(scheduled)}</li>
                  <li><i className="is-ended" />Ended {num(ended)}</li>
                </ul>
              </div>
            </section>

            {adverts && (
              <section className="ds-panel ad-adrev" aria-label="Advert revenue">
                <div className="ad-adrev-main">
                  <span className="ds-label"><Icon name="coins" size={14} /> Advert revenue · billboard</span>
                  <strong className="ad-adrev-value" title={naira(adverts.kept)}>{naira(adverts.kept)}</strong>
                  <span className="ad-adrev-meta">Kept all time, from {num(adverts.bookings)} paid booking{adverts.bookings === 1 ? "" : "s"} confirmed by Paystack</span>
                </div>
                <dl className="ad-adrev-figs">
                  <div><dt>This month</dt><dd>{naira(adverts.thisMonth?.kept)}</dd><small>{num(adverts.thisMonth?.bookings)} booking{adverts.thisMonth?.bookings === 1 ? "" : "s"}</small></div>
                  <div><dt>Received</dt><dd>{naira(adverts.received)}</dd><small>Before refunds</small></div>
                  <div><dt>Refunded</dt><dd>{naira(adverts.refunded)}</dd><small>Incl. in progress</small></div>
                  <div className={adverts.awaitingReview ? "is-waiting" : ""}><dt>To review</dt><dd>{num(adverts.awaitingReview)}</dd><small>Paid, not approved</small></div>
                </dl>
                <div className="ad-adrev-actions">
                  <button type="button" className="ds-btn is-secondary" onClick={() => navigate("/admin/ad-revenue")}>
                    Advert revenue <Icon name="arrowRight" size={16} />
                  </button>
                  {adverts.awaitingReview > 0 && (
                    <button type="button" className="ds-btn is-primary" onClick={() => navigate("/admin/billboard")}>Review bookings</button>
                  )}
                </div>
              </section>
            )}

            <section className="ad-work">
              <Panel
                label="Leaderboard"
                title="Top events by revenue"
                meta="Gross sales from successful payments"
                className="ad-top"
                action={<button type="button" className="ds-link" onClick={() => navigate("/admin/events")}>All events →</button>}
              >
                {topEvents.length === 0 ? (
                  <Empty icon="trend" title="No sales yet">Events appear here after their first successful payment.</Empty>
                ) : (
                  <ol className="ad-rank">
                    {topEvents.map((e, i) => {
                      const sold = e.ticketsSold || 0;
                      const cap = e.capacity || 0;
                      return (
                        <li key={e._id || i}>
                          <span className="ad-rank-no">{String(i + 1).padStart(2, "0")}</span>
                          <div className="ad-rank-main">
                            <div className="ad-rank-top">
                              <strong title={e.title}>{e.title}</strong>
                              <span className="ad-rank-money">{naira(e.revenue)}</span>
                            </div>
                            <div className="ad-rank-bar" aria-hidden="true"><i style={{ width: `${topRevenue ? Math.max(2, (e.revenue / topRevenue) * 100) : 0}%` }} /></div>
                            <div className="ad-rank-meta">
                              <span>{e.organizerName}</span>
                              <span>{num(sold)} sold{cap ? ` · ${pct(sold, cap)}% of ${num(cap)}` : ""}</span>
                              <Stamp status={e.status} />
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </Panel>

              <Panel label="Live feed" title="Recent sales" meta="Last 8 successful payments" className="ad-feed">
                {recentSales.length === 0 ? (
                  <Empty icon="clock" title="Quiet for now">New ticket purchases show up here.</Empty>
                ) : (
                  <ul className="ad-feed-list">
                    {recentSales.map((r, i) => (
                      <li key={r.reference || i}>
                        <span className="ad-feed-dot" aria-hidden="true" />
                        <div className="ad-feed-body">
                          <div className="ad-feed-top">
                            <strong>{num(r.quantity || 1)} × {r.ticketType || "Ticket"}</strong>
                            <span className="ad-feed-amt">{naira(r.amount)}</span>
                          </div>
                          <p className="ad-feed-event" title={r.eventTitle}>{r.eventTitle}</p>
                          <p className="ad-feed-sub"><span>{r.buyerEmailMasked}</span><span>{relTime(r.createdAt)}</span></p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </section>

            <section className="ad-spaces" aria-labelledby="ad-spaces-title">
              <div className="ad-spaces-head">
                <span className="ds-label">Workspaces</span>
                <h2 className="ds-panel-title" id="ad-spaces-title">Where to next?</h2>
              </div>
              <div className="ad-tiles">
                {WORKSPACES.map(([title, desc, icon, path]) => (
                  <button type="button" key={path} className="ad-tile" onClick={() => navigate(path)}>
                    <span className="ad-tile-icon"><Icon name={icon} size={18} /></span>
                    <span className="ad-tile-text">
                      <strong>{title}</strong>
                      <small>{desc}</small>
                    </span>
                    <Icon name="arrowRight" size={16} />
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </AdminChrome>
  );
}
