/* ═══════════════════════════════════════════════════════════
   TicketSales.jsx — Ticket sales
   Built on the organizer design system (components/OrganizerDS).
   Frame: header · money strip (4) · door strip (2) · sales by
   event (table → cards) · installment reservations.
   Data loading is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getToken } from "../../services/authService";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import { PageHead, Stat, Stamp, Panel, Empty, Modal, Skeleton, DataTable } from "../../components/OrganizerDS";
import { num, naira, compactNaira, pct } from "../../utils/organizerFormat";
import "../../styles/organizer-sales.css";

const EMPTY_SALES = {
  stats: { totalTickets: 0, totalRevenue: 0, platformFees: 0, scanned: 0, unscanned: 0 },
  events: [],
};

export default function TicketSales() {
  const navigate = useNavigate();
  const [data, setData] = useState(EMPTY_SALES);
  const [installments, setInstallments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState({ open: false, type: "error", message: "" });

  useEffect(() => {
    let mounted = true;

    async function loadSales() {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/tickets/sales`,
          {
            headers: {
              Authorization: `Bearer ${getToken()}`,
            },
          },
        );

        if (!res.ok) throw new Error("Failed to load ticket sales");

        const json = await res.json();
        if (!mounted) return;

        setData({
          stats: {
            totalTickets: Number(json?.stats?.totalTickets || 0),
            totalRevenue: Number(json?.stats?.totalRevenue || 0),
            platformFees: Number(json?.stats?.platformFees || 0),
            scanned: Number(json?.stats?.scanned || 0),
            unscanned: Number(json?.stats?.unscanned || 0),
          },
          events: Array.isArray(json?.events)
            ? json.events.map((e) => ({
                eventId: e.eventId,
                title: e.title || "Untitled Event",
                ticketsSold: Number(e.ticketsSold || 0),
                revenue: Number(e.revenue || 0),
                status: e.status || "UNKNOWN",
              }))
            : [],
        });
      } catch (err) {
        if (!mounted) return;
        setModal({
          open: true,
          type: "error",
          message:
            err.message || "Unable to load ticket sales at the moment.",
        });
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadSales();
    fetch(`${import.meta.env.VITE_API_URL}/api/installments/organizer/list`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    })
      .then((res) => (res.ok ? res.json() : []))
      .then((rows) => mounted && setInstallments(Array.isArray(rows) ? rows : []))
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const { stats, events } = data;
  const earnings = stats.totalRevenue - stats.platformFees;
  const admitted = pct(stats.scanned, stats.scanned + stats.unscanned);
  const sorted = [...events].sort((a, b) => b.revenue - a.revenue);
  const topRevenue = sorted[0]?.revenue || 0;

  return (
    <OrganizerChrome active="/organizer/sales" legacyPrefix="sl">
      {modal.open && (
        <Modal
          title={modal.type === "error" ? "Couldn’t load sales" : "Done"}
          onClose={() => setModal((m) => ({ ...m, open: false }))}
        >
          {modal.message}
        </Modal>
      )}

      {loading ? (
        <>
          <TictifyLoader compact label="Loading sales data…" />
          <Skeleton blocks={[96, [112, 112, 112, 112], 280]} />
        </>
      ) : (
        <div className="ds-page sl-page">
          <PageHead
            kicker="Ticket sales"
            title="Sales"
            sub="Every ticket you’ve sold, what it earned and who has walked in."
          >
            <button type="button" className="ds-btn is-secondary" onClick={() => navigate("/organizer/transactions")}>
              <Icon name="ticket" size={16} /> Transactions
            </button>
            <button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/withdraw")}>
              <Icon name="wallet" size={16} /> Withdraw
            </button>
          </PageHead>

          {/* Money strip */}
          <section className="ds-stats sl-money" aria-label="Sales summary">
            <Stat icon="coins" label="Your earnings" value={compactNaira(earnings)} title={naira(earnings)} meta="After platform fees" tone="accent" />
            <Stat icon="bars" label="Gross revenue" value={compactNaira(stats.totalRevenue)} title={naira(stats.totalRevenue)} meta="Paid by guests" />
            <Stat icon="percent" label="Platform fees" value={compactNaira(stats.platformFees)} title={naira(stats.platformFees)} meta={`${pct(stats.platformFees, stats.totalRevenue)}% of gross`} />
            <Stat icon="ticket" label="Tickets sold" value={num(stats.totalTickets)} meta={`Across ${num(events.length)} event${events.length === 1 ? "" : "s"}`} />
          </section>

          {/* Door strip */}
          <Panel className="sl-door" label="At the door" title={`${admitted}% of guests admitted`} meta={`${num(stats.scanned)} scanned · ${num(stats.unscanned)} still to arrive`}
            action={<button type="button" className="ds-link" onClick={() => navigate("/organizer/scan/select")}>Open scanner <Icon name="arrowRight" size={14} /></button>}>
            <div className="sl-door-bar" role="img" aria-label={`${num(stats.scanned)} scanned, ${num(stats.unscanned)} pending`}>
              {stats.scanned > 0 && <i className="is-in" style={{ flexGrow: stats.scanned }} />}
              {stats.unscanned > 0 && <i className="is-out" style={{ flexGrow: stats.unscanned }} />}
            </div>
            <div className="sl-door-key">
              <span><i className="is-in" />Scanned <b>{num(stats.scanned)}</b></span>
              <span><i className="is-out" />Pending entry <b>{num(stats.unscanned)}</b></span>
            </div>
          </Panel>

          {/* Sales by event */}
          <section className="sl-section">
            <div className="sl-section-head">
              <span className="ds-label">Sales by event</span>
              <h2 className="ds-panel-title">Ranked by revenue</h2>
            </div>
            {sorted.length === 0 ? (
              <Empty icon="ticket" title="No ticket sales yet"
                action={<button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/events")}>Share an event</button>}>
                When guests buy tickets, each event’s takings rank here.
              </Empty>
            ) : (
              <DataTable
                caption="Sales by event"
                rows={sorted}
                rowKey={(e) => e.eventId}
                onRowClick={(e) => e.eventId && navigate(`/organizer/stats?eventId=${e.eventId}`)}
                columns={[
                  { key: "title", label: "Event", primary: true },
                  { key: "ticketsSold", label: "Tickets", align: "end", render: (e) => <span className="ds-num">{num(e.ticketsSold)}</span> },
                  {
                    key: "share", label: "Share of revenue", hideOnCard: true,
                    render: (e) => (
                      <span className="sl-share">
                        <span className="ds-meter"><i style={{ width: `${topRevenue ? (e.revenue / topRevenue) * 100 : 0}%` }} /></span>
                        <small>{pct(e.revenue, stats.totalRevenue)}%</small>
                      </span>
                    ),
                  },
                  { key: "revenue", label: "Revenue", align: "end", render: (e) => <span className="ds-num is-money">{naira(e.revenue)}</span> },
                  { key: "status", label: "Status", align: "end", render: (e) => <Stamp status={e.status} /> },
                ]}
              />
            )}
          </section>

          {/* Installments */}
          <section className="sl-section">
            <div className="sl-section-head">
              <span className="ds-label">Pay in parts</span>
              <h2 className="ds-panel-title">Installment reservations</h2>
            </div>
            {installments.length === 0 ? (
              <Empty icon="clock" title="No installment plans yet">
                Guests paying in parts will show here with what they owe.
              </Empty>
            ) : (
              <DataTable
                caption="Installment reservations"
                rows={installments}
                rowKey={(p) => p._id}
                columns={[
                  { key: "event", label: "Event", primary: true, render: (p) => p.event?.title || p.eventTitle || "Event" },
                  { key: "email", label: "Guest", render: (p) => <span className="sl-email">{p.email}</span> },
                  { key: "paid", label: "Paid", align: "end", render: (p) => <span className="ds-num">{naira(p.amountPaid)}</span> },
                  { key: "left", label: "Balance", align: "end", render: (p) => <span className="ds-num is-money">{naira(p.amountRemaining)}</span> },
                  { key: "status", label: "Status", align: "end", render: (p) => <Stamp status={p.status} /> },
                ]}
              />
            )}
          </section>
        </div>
      )}
    </OrganizerChrome>
  );
}
