import "../styles/row-skeleton.css";

/* List-shaped loading state for light panels and modals:
   avatar · two text lines · trailing chip, repeated. */
export default function RowSkeleton({ rows = 3, label = "Loading…", avatar = true, compact = false }) {
  return (
    <div className={`rsk${compact ? " is-compact" : ""}`} role="status" aria-live="polite">
      <span className="rsk-sr">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div className="rsk-row" key={i} aria-hidden="true">
          {avatar ? <span className="rsk-bone rsk-avatar" /> : null}
          <span className="rsk-lines">
            <span className="rsk-bone" style={{ width: `${68 - (i % 3) * 12}%` }} />
            <span className="rsk-bone is-thin" style={{ width: `${44 - (i % 2) * 10}%` }} />
          </span>
          <span className="rsk-bone rsk-chip" />
        </div>
      ))}
    </div>
  );
}
