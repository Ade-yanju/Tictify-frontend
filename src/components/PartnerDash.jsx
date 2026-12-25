/* ═══════════════════════════════════════════════════════════
   PartnerDash — shared parts for the Affiliate and Campus Partner
   dashboards, in the public "ticket" language.

   PartnerFrame   ink page + slim top bar (logo · Events · Log out)
   CodeTicket     the promo / invite code as a paper ticket, with a
                  purple stub for the balance + withdraw action
   DashStat       one stat tile on ink
   DashSkeleton   layout-shaped loading state for both dashboards
   Styles: styles/partner-dash.css (pdx-) on top of PublicDS.
═══════════════════════════════════════════════════════════ */
import { Link } from "react-router-dom";
import Icon from "./Icon";
import { PubLoading, Skel } from "./PublicDS";
import "../styles/tictify-ticket.css";
import "../styles/public-ds.css";
import "../styles/partner-dash.css";
import BrandLogo from "./BrandLogo";

export function PartnerFrame({ className = "", onLogout, children }) {
  return (
    <div className={`tk-page pub-page pdx-page ${className}`}>
      <header className="pdx-top">
        <div className="pdx-top-inner">
          <Link to="/" className="pdx-logo" aria-label="Tictify home">
            <BrandLogo alt="Tictify" />
          </Link>
          <nav className="pdx-nav" aria-label="Primary">
            <Link to="/events" className="pdx-link">Events</Link>
            <button type="button" className="pdx-logout" onClick={onLogout}>
              <Icon name="signOut" size={16} /> <span>Log out</span>
            </button>
          </nav>
        </div>
      </header>
      <main className="pub-main pdx-main">{children}</main>
      <footer className="pdx-foot">
        <p>© {new Date().getFullYear()} Tictify. All rights reserved. · Tictify Nigeria Limited (Company Registration No. 9279658)</p>
      </footer>
    </div>
  );
}

export function CodeTicket({ label, code, actions, note, stubLabel, stubValue, stubMeta, stubAction }) {
  return (
    <section className="pdx-ticket" aria-label={label}>
      <div className="pdx-ticket-body">
        <p className="tk-mono pdx-ticket-label">{label}</p>
        <div className="pdx-code tk-mono">{code || "—"}</div>
        {actions && <div className="pdx-ticket-actions">{actions}</div>}
        {note && <p className="pdx-ticket-note">{note}</p>}
      </div>
      <div className="pdx-ticket-stub">
        <span className="tk-notch tk-notch--t" aria-hidden="true" />
        <span className="tk-notch tk-notch--b" aria-hidden="true" />
        <p className="tk-mono pdx-stub-label">{stubLabel}</p>
        <b className="pdx-stub-value">{stubValue}</b>
        {stubMeta && <p className="pdx-stub-meta">{stubMeta}</p>}
        {stubAction}
      </div>
    </section>
  );
}

export function DashStat({ icon, label, value, sub }) {
  return (
    <div className="pdx-stat">
      <span className="pdx-stat-ic" aria-hidden="true"><Icon name={icon} size={20} /></span>
      <p className="tk-mono pdx-stat-label">{label}</p>
      <b className="pdx-stat-value">{value}</b>
      {sub && <p className="pdx-stat-sub">{sub}</p>}
    </div>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="pdx-event is-skel" aria-hidden="true">
      <div className="pdx-event-media"><Skel w="100%" h="100%" r={0} style={{ position: "absolute", inset: 0 }} /></div>
      <div className="pdx-event-body">
        <Skel paper w="80%" h={22} />
        <Skel paper w="50%" h={12} style={{ marginTop: 10 }} />
        <div className="pdx-event-actions"><Skel paper w="100%" h={44} r={12} /><Skel paper w="100%" h={44} r={12} /></div>
      </div>
    </div>
  );
}

export function DashSkeleton({ label = "Loading your dashboard…", cards = 0 }) {
  return (
    <PubLoading label={label} className="pdx-skel">
      <Skel w={120} h={12} />
      <Skel w="min(100%, 460px)" h={64} style={{ marginTop: 14 }} />
      <div className="pdx-ticket" style={{ marginTop: 28 }}>
        <div className="pdx-ticket-body">
          <Skel paper w={130} h={12} />
          <Skel paper w="70%" h={56} style={{ marginTop: 14 }} />
          <div className="pdx-ticket-actions"><Skel paper w={150} h={48} r={12} /><Skel paper w={170} h={48} r={12} /></div>
        </div>
        <div className="pdx-ticket-stub">
          <Skel w={90} h={12} style={{ opacity: .5 }} />
          <Skel w={160} h={40} style={{ marginTop: 12, opacity: .5 }} />
        </div>
      </div>
      <div className="pdx-stats">
        {[0, 1, 2, 3].map((i) => (
          <div className="pdx-stat" key={i}>
            <Skel w={40} h={40} r={12} />
            <Skel w="60%" h={11} style={{ marginTop: 14 }} />
            <Skel w="45%" h={28} style={{ marginTop: 10 }} />
          </div>
        ))}
      </div>
      {cards > 0 && (
        <div className="pdx-events-grid">
          {Array.from({ length: cards }).map((_, i) => <EventCardSkeleton key={i} />)}
        </div>
      )}
    </PubLoading>
  );
}
