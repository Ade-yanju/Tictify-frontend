/* ═══════════════════════════════════════════════════════════
   Organizer design system — React components
   The code side of styles/organizer-ds.css. Every rebuilt
   organizer screen is composed from these; pages add layout only.
═══════════════════════════════════════════════════════════ */
import Icon from "./Icon";
import { statusTone } from "../utils/organizerFormat";

export function PageHead({ kicker, title, sub, children }) {
  return (
    <header className="ds-head">
      <div className="ds-head-text">
        {kicker && <span className="ds-kicker">{kicker}</span>}
        <h1 className="ds-title">{title}</h1>
        {sub && <p className="ds-sub">{sub}</p>}
      </div>
      {children && <div className="ds-head-actions">{children}</div>}
    </header>
  );
}

export function Stat({ icon, label, value, meta, title, tone }) {
  return (
    <div className={`ds-stat ${tone ? `is-${tone}` : ""}`}>
      <span className="ds-stat-label"><span>{label}</span>{icon && <Icon name={icon} size={16} />}</span>
      <strong className="ds-stat-value" title={title}>{value}</strong>
      {meta && <span className="ds-stat-meta">{meta}</span>}
    </div>
  );
}

export function Stamp({ status, children }) {
  const text = children ?? String(status || "pending").replaceAll("_", " ").toLowerCase();
  return <span className={`ds-stamp ${statusTone(status)}`}>{text}</span>;
}

export function Panel({ label, title, meta, action, className = "", children }) {
  return (
    <section className={`ds-panel ${className}`}>
      {(label || title || action) && (
        <div className="ds-panel-head">
          <div>
            {label && <span className="ds-label">{label}</span>}
            {title && <h2 className="ds-panel-title">{title}</h2>}
            {meta && <p className="ds-panel-meta">{meta}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({ icon = "ticket", title, children, action }) {
  return (
    <div className="ds-empty">
      <span className="ds-empty-icon"><Icon name={icon} size={22} /></span>
      {title && <strong>{title}</strong>}
      {children && <span>{children}</span>}
      {action}
    </div>
  );
}

export function Modal({ title, children, actionLabel = "Got it", onClose, tone }) {
  return (
    <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="ds-modal-title">
      <div className={`ds-modal ${tone ? `is-${tone}` : ""}`}>
        <h3 id="ds-modal-title">{title}</h3>
        <div className="ds-modal-body">{children}</div>
        <button type="button" className="ds-btn is-primary is-block" onClick={onClose}>{actionLabel}</button>
      </div>
    </div>
  );
}

export function Skeleton({ blocks = [] }) {
  return (
    <div className="ds-page" aria-busy="true">
      {blocks.map((b, i) =>
        Array.isArray(b) ? (
          <div className="ds-skel-row" key={i} style={{ gridTemplateColumns: `repeat(${b.length}, minmax(0, 1fr))` }}>
            {b.map((h, j) => <div className="ds-skel" style={{ height: h }} key={j} />)}
          </div>
        ) : (
          <div className="ds-skel" style={{ height: b }} key={i} />
        ),
      )}
    </div>
  );
}

/* One table, two layouts: a real <table> on wide screens and, under
   720px, each row becomes a card. `columns`: { key, label, render,
   align: "end", primary: true (card title), hideOnCard }. */
export function DataTable({ columns, rows, rowKey, caption, onRowClick }) {
  return (
    <div className="ds-table-wrap">
      <table className="ds-table">
        {caption && <caption className="ds-sr">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.align === "end" ? "is-end" : ""}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey ? rowKey(row, i) : i}
              className={onRowClick ? "is-clickable" : ""}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  data-label={c.label}
                  className={[c.align === "end" ? "is-end" : "", c.primary ? "is-primary" : "", c.hideOnCard ? "is-hide-card" : ""].join(" ").trim() || undefined}
                >
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
