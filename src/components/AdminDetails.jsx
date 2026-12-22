/* Labelled key/value groups for admin dialogs (styles: admin-ds.css). */
export function Section({ title, children }) {
  return (
    <section className="adm-section">
      <h4>{title}</h4>
      <dl className="adm-details">{children}</dl>
    </section>
  );
}

export function Detail({ label, value, mono, wide }) {
  return (
    <div className={wide ? "is-wide" : ""}>
      <dt>{label}</dt>
      <dd className={mono ? "is-mono" : ""}>{value === 0 ? "0" : value || "—"}</dd>
    </div>
  );
}
