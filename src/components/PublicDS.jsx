/* ═══════════════════════════════════════════════════════════
   PublicDS — the homepage's "ticket" language as reusable parts
   for every public screen. Styles: styles/public-ds.css on top of
   the tk- tokens in styles/tictify-ticket.css.

   PubPage     header + main + footer on the ink page
   PubHead     mono kicker · display title (+ accent line) · lead
   Skel        shimmer block; `paper` for use on paper cards
   PubLoading  page-level skeleton wrapper (aria-busy + sr text)
   PubStatus   paper "stub" for errors / empty / done states
═══════════════════════════════════════════════════════════ */
import Icon from "./Icon";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import "../styles/tictify-ticket.css";
import "../styles/public-ds.css";

export function PubPage({ className = "", children, footer = true, header = true }) {
  return (
    <div className={`tk-page pub-page ${className}`}>
      {header && <SiteHeader />}
      <main className="pub-main">{children}</main>
      {footer && <SiteFooter />}
    </div>
  );
}

export function PubHead({ kicker, title, accent, lead, children, className = "" }) {
  return (
    <header className={`pub-head ${className}`}>
      <div className="pub-head-text">
        {kicker && <p className="pub-kicker tk-mono">{kicker}</p>}
        <h1 className="pub-title tk-display">
          {title}
          {accent && <><br /><span className="tk-accent">{accent}</span></>}
        </h1>
        {lead && <p className="pub-lead">{lead}</p>}
      </div>
      {children && <div className="pub-head-actions">{children}</div>}
    </header>
  );
}

export function Skel({ w, h = 16, r, paper = false, className = "", style }) {
  return (
    <span
      className={`pub-skel ${paper ? "is-paper" : ""} ${className}`}
      style={{ width: w, height: h, borderRadius: r, ...style }}
      aria-hidden="true"
    />
  );
}

export function PubLoading({ label = "Loading…", className = "", children }) {
  return (
    <div className={`pub-loading ${className}`} aria-busy="true" aria-live="polite">
      <span className="tk-sr">{label}</span>
      {children}
    </div>
  );
}

export function PubStatus({ icon = "alertTriangle", tone = "info", kicker, title, children, actions }) {
  return (
    <section className={`pub-status is-${tone}`} role={tone === "bad" ? "alert" : "status"}>
      <div className="pub-status-top">
        <span className="tk-mono">{kicker || (tone === "bad" ? "Can't open" : tone === "good" ? "All done" : "Heads up")}</span>
        <span className="pub-status-ic" aria-hidden="true"><Icon name={icon} size={22} /></span>
      </div>
      <div className="pub-status-body">
        <h2 className="tk-display">{title}</h2>
        {children && <div className="pub-status-text">{children}</div>}
        {actions && <div className="pub-status-actions">{actions}</div>}
      </div>
    </section>
  );
}
