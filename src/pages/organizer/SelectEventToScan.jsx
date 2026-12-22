/* ═══════════════════════════════════════════════════════════
   SelectEventToScan.jsx — Door control: pick a live event
   Built on the organizer design system (components/OrganizerDS).
   Frame: header · how-it-works strip · live event gate cards.
   Loading (LIVE events only) is unchanged.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import { PageHead, Empty, Skeleton } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import "../../styles/organizer-scan.css";

const EMPTY_EVENTS = [];

function when(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return { day: "—", month: "TBA", line: "Date to be announced" };
  return {
    day: d.getDate(),
    month: d.toLocaleDateString("en-GB", { month: "short" }),
    line: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) +
      " · " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
  };
}

export default function SelectEventToScan() {
  const navigate = useNavigate();
  const [events, setEvents] = useState(EMPTY_EVENTS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadEvents = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/events/organizer`, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      if (!res.ok) throw new Error("Failed to load events");
      const data = await res.json();
      // Only LIVE events are scannable
      setEvents(Array.isArray(data) ? data.filter((e) => e.status === "LIVE") : []);
    } catch {
      setError("Unable to load your events. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  return (
    <OrganizerChrome active="/organizer/scan/select" legacyPrefix="gate">
      {loading ? (
        <>
          <TictifyLoader compact label="Loading your events…" />
          <Skeleton blocks={[96, 84, [260, 260, 260]]} />
        </>
      ) : (
        <div className="ds-page sc-page">
          <PageHead kicker="Door control" title="Scan tickets" sub="Pick a live event to open the scanner. Each QR code admits one guest, once." />

          <ol className="sc-steps" aria-label="How scanning works">
            <li><b>01</b><span><strong>Choose the event</strong> Only live events can be scanned.</span></li>
            <li><b>02</b><span><strong>Point at the QR</strong> On the guest’s phone or printout.</span></li>
            <li><b>03</b><span><strong>Admit or stop</strong> Green admits, red explains why not.</span></li>
          </ol>

          {error ? (
            <Empty icon="alert" title="Couldn’t load your events"
              action={<button type="button" className="ds-btn is-primary" onClick={loadEvents}>Try again</button>}>
              {error}
            </Empty>
          ) : events.length === 0 ? (
            <Empty icon="qr" title="No live events to scan"
              action={<button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/events")}>Go to my events</button>}>
              Publish an event and it will appear here on the day, ready for the door.
            </Empty>
          ) : (
            <section className="sc-grid" aria-label="Live events">
              {events.map((event) => {
                const w = when(event.date);
                return (
                  <article key={event._id} className="sc-card">
                    <div className="sc-card-media">
                      {event.banner ? <img src={event.banner} alt="" loading="lazy" /> : <span aria-hidden="true"><Icon name="ticket" size={28} /></span>}
                      <span className="ds-stamp is-live sc-card-live">Live</span>
                    </div>
                    <div className="sc-card-body">
                      <div className="sc-card-head">
                        <span className="ds-date" aria-hidden="true"><b>{w.month}</b><span>{w.day}</span></span>
                        <div>
                          <h2 className="sc-card-title">{event.title}</h2>
                          <p className="sc-card-meta">{w.line}</p>
                          {event.location && <p className="sc-card-meta"><Icon name="pin" size={13} /> {event.location}</p>}
                        </div>
                      </div>
                      <button type="button" className="ds-btn is-primary is-block" onClick={() => navigate(`/organizer/scan?event=${event._id}`)}>
                        <Icon name="qr" size={17} /> Start scanning
                      </button>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </div>
      )}
    </OrganizerChrome>
  );
}
