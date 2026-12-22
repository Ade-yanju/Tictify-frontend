/* OrganizerInsights.jsx — What's working, at a glance.
   Built on the organizer design system. Data loading unchanged
   (events stats + referrals, fetched together). */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken } from "../../services/authService";
import OrganizerShell from "../../components/OrganizerShell";
import TictifyLoader from "../../components/TictifyLoader";
import Icon from "../../components/Icon";
import { PageHead, Stat, Stamp, Empty, Skeleton, DataTable } from "../../components/OrganizerDS";
import { num, naira, compactNaira, pct } from "../../utils/organizerFormat";
import "../../styles/organizer-grow.css";

export default function OrganizerInsights() {
  const navigate = useNavigate();
  const [e, setE] = useState([]);
  const [r, setR] = useState(null);

  useEffect(() => {
    const h = { Authorization: `Bearer ${getToken()}` };
    Promise.all([
      fetch(`${import.meta.env.VITE_API_URL}/api/organizer/events/stats`, { headers: h }).then((x) => x.json()),
      fetch(`${import.meta.env.VITE_API_URL}/api/organizer/referrals`, { headers: h }).then((x) => x.json()),
    ]).then(([a, b]) => {
      setE(Array.isArray(a) ? a : []);
      setR(b);
    });
  }, []);

  const sold = e.reduce((n, x) => n + (x.ticketsSold || 0), 0);
  const scan = e.reduce((n, x) => n + (x.ticketsScanned || 0), 0);
  const rev = e.reduce((n, x) => n + (x.revenue || 0), 0);
  const rate = sold ? Math.round((scan / sold) * 100) : 0;
  const ranked = [...e].sort((a, b) => (b.revenue || 0) - (a.revenue || 0));
  const best = ranked[0];

  return (
    <OrganizerShell active="/organizer/insights">
      {r === null ? (
        <>
          <TictifyLoader compact label="Loading your insights…" />
          <Skeleton blocks={[96, [112, 112, 112, 112, 112], 320]} />
        </>
      ) : (
        <div className="ds-page gr-page">
          <PageHead kicker="Insights" title="What’s working" sub="See what is working and make your next event even better." />

          <section className="ds-stats gr-strip" aria-label="Totals">
            <Stat icon="calendar" label="Events" value={num(e.length)} />
            <Stat icon="ticket" label="Tickets sold" value={num(sold)} />
            <Stat icon="coins" label="Revenue" value={compactNaira(rev)} title={naira(rev)} tone="accent" />
            <Stat icon="checkCircle" label="Attendance" value={`${rate}%`} meta={`${num(scan)} scanned`} />
            <Stat icon="share" label="Referrals" value={num(r?.referrals || 0)} meta="Organizers you invited" />
          </section>

          {best && (
            <section className="gr-best">
              <span className="ds-label">Top earner</span>
              <strong>{best.title}</strong>
              <span>{naira(best.revenue)} from {num(best.ticketsSold)} tickets · {pct(best.ticketsScanned, best.ticketsSold)}% turned up</span>
            </section>
          )}

          <section className="gr-section">
            <div className="gr-section-head">
              <span className="ds-label">Event performance</span>
              <h2 className="ds-panel-title">Ranked by revenue</h2>
            </div>
            {ranked.length ? (
              <DataTable
                caption="Event performance"
                rows={ranked}
                rowKey={(x) => String(x.eventId)}
                onRowClick={(x) => navigate(`/organizer/stats?eventId=${x.eventId}`)}
                columns={[
                  { key: "title", label: "Event", primary: true },
                  { key: "sold", label: "Sold", align: "end", render: (x) => <span className="ds-num">{num(x.ticketsSold)}</span> },
                  { key: "att", label: "Attended", align: "end", render: (x) => <span className="ds-num">{num(x.ticketsScanned)}<small className="gr-dim"> {pct(x.ticketsScanned, x.ticketsSold)}%</small></span> },
                  { key: "rev", label: "Revenue", align: "end", render: (x) => <span className="ds-num is-money">{naira(x.revenue)}</span> },
                  { key: "status", label: "Status", align: "end", render: (x) => <Stamp status={x.status} /> },
                ]}
              />
            ) : (
              <Empty icon="trend" title="No events yet"
                action={<button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/create-event")}><Icon name="plus" size={16} /> Create event</button>}>
                Create your first event to start seeing performance insights.
              </Empty>
            )}
          </section>
        </div>
      )}
    </OrganizerShell>
  );
}
