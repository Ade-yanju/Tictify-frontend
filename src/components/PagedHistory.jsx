/* ═══════════════════════════════════════════════════════════
   PagedHistory — a server-paginated list for dashboard history
   (earnings, onboarded organizers, …). The endpoint answers
   ?page=&perPage= with { entries, meta: { total, page, perPage } }.
   Rows render as a table on wide screens and stacked cards on
   phones. Styles are prefixed hx-.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import Pagination from "./Pagination";
import { getToken } from "../services/authService";

const API = import.meta.env.VITE_API_URL || "";

export default function PagedHistory({
  title,
  path,
  columns, // [{ key, label, render(row), align?: "right" }]
  rowKey = (row) => row.id,
  emptyText = "Nothing here yet.",
  label = "entries",
  perPageOptions = [10, 25, 50],
  cols, // CSS grid-template-columns for the rows
}) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(perPageOptions[0]);
  const [reload, setReload] = useState(0);
  /* The last finished request. While a newer one is in flight the old rows
     stay on screen (dimmed), so paging never flashes an empty table. */
  const [result, setResult] = useState({ key: null, entries: [], meta: { total: 0 }, error: "" });
  const requestKey = `${path}|${page}|${perPage}|${reload}`;
  const loading = result.key !== requestKey;
  const data = result;
  const error = loading ? "" : result.error;

  useEffect(() => {
    let cancelled = false;
    const key = `${path}|${page}|${perPage}|${reload}`;
    const params = new URLSearchParams({ page: String(page), perPage: String(perPage) });
    fetch(`${API}${path}?${params}`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.message || "Could not load this list.");
        return body;
      })
      .then((body) => {
        if (cancelled) return;
        setResult({
          key,
          entries: Array.isArray(body.entries) ? body.entries : [],
          meta: body.meta || { total: 0 },
          error: "",
        });
      })
      .catch((e) => {
        if (!cancelled) setResult((prev) => ({ ...prev, key, error: e.message || "Could not load this list." }));
      });
    return () => {
      cancelled = true;
    };
  }, [path, page, perPage, reload]);

  const total = Number(data.meta.total || 0);

  return (
    <section className="hx" aria-busy={loading}>
      <style>{CSS}</style>
      <div className="hx-head">
        <h2 className="hx-title">{title}</h2>
        {total > 0 && <span className="hx-count">{total.toLocaleString("en-NG")} {label}</span>}
      </div>

      {error ? (
        <div className="hx-state hx-state--err" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => setReload((n) => n + 1)}>Try again</button>
        </div>
      ) : !loading && total === 0 ? (
        <div className="hx-state"><p>{emptyText}</p></div>
      ) : (
        <div className={`hx-table ${loading ? "is-loading" : ""}`} role="table" aria-label={title} style={cols ? { "--hx-cols": cols } : undefined}>
          <div className="hx-row hx-row--head" role="row">
            {columns.map((c) => (
              <span key={c.key} role="columnheader" className={c.align === "right" ? "is-right" : ""}>{c.label}</span>
            ))}
          </div>
          {loading && !data.entries.length
            ? Array.from({ length: 4 }).map((_, i) => (
                <div className="hx-row" key={i} aria-hidden="true">
                  {columns.map((c) => <span key={c.key}><i className="hx-skel" /></span>)}
                </div>
              ))
            : data.entries.map((row) => (
                <div className="hx-row" role="row" key={rowKey(row)}>
                  {columns.map((c) => (
                    <span key={c.key} role="cell" data-label={c.label} className={c.align === "right" ? "is-right" : ""}>
                      {c.render ? c.render(row) : row[c.key]}
                    </span>
                  ))}
                </div>
              ))}
        </div>
      )}

      {total > perPageOptions[0] && (
        <Pagination
          page={page}
          total={total}
          perPage={perPage}
          perPageOptions={perPageOptions}
          onPage={(p) => setPage(Math.min(Math.max(1, p), Math.max(1, Math.ceil(total / perPage))))}
          onPerPage={(n) => { setPerPage(n); setPage(1); }}
          disabled={loading}
          label={label}
        />
      )}
    </section>
  );
}

const CSS = `
.hx { margin-top: 36px; }
.hx-head { display:flex; align-items:baseline; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:14px; }
.hx-title { margin:0; font-family:"Big Shoulders Display","Arial Narrow",sans-serif; font-weight:900; text-transform:uppercase; font-size:clamp(28px,4vw,40px); line-height:.95; color:#F5F1FB; }
.hx-count { font:700 12px "JetBrains Mono",ui-monospace,monospace; letter-spacing:.1em; text-transform:uppercase; color:#C2B8D4; }
.hx-table { background:#19122A; border:1px solid #34294B; border-radius:18px; overflow:hidden; transition:opacity .2s; }
.hx-table.is-loading { opacity:.6; }
.hx-row { display:grid; grid-template-columns:var(--hx-cols, minmax(0,1fr) minmax(0,2fr) minmax(0,1fr)); gap:16px; align-items:center; padding:14px 20px; border-bottom:1px solid #231A38; color:#F5F1FB; font-size:15px; }
.hx-row:last-child { border-bottom:0; }
.hx-row--head { padding-top:12px; padding-bottom:12px; border-bottom-color:#34294B; font:700 12px "JetBrains Mono",ui-monospace,monospace; letter-spacing:.1em; text-transform:uppercase; color:#C2B8D4; }
.hx-row > span { min-width:0; overflow-wrap:anywhere; }
.hx-row .is-right { text-align:right; justify-self:end; }
.hx-skel { display:block; height:16px; width:80%; border-radius:6px; background:#231A38; }
.hx-amt { font:700 15px "JetBrains Mono",ui-monospace,monospace; white-space:nowrap; }
.hx-amt.is-in { color:#7EE2B8; }
.hx-amt.is-out { color:#FFA595; }
.hx-muted { color:#C2B8D4; font-size:14px; }
.hx-state { padding:28px 20px; text-align:center; background:#19122A; border:1px dashed #34294B; border-radius:18px; color:#C2B8D4; }
.hx-state p { margin:0; }
.hx-state--err { border-style:solid; border-color:rgba(255,165,149,.4); color:#FFA595; }
.hx-state button { margin-top:12px; min-height:44px; padding:0 18px; border-radius:12px; border:2px solid #34294B; background:transparent; color:#F5F1FB; font:700 15px "Inter Tight",system-ui,sans-serif; cursor:pointer; }
@media (max-width:640px) {
  .hx-row--head { display:none; }
  /* Two lines per row on phones: first + last column side by side,
     the middle column (details / join date) underneath. */
  .hx-row { grid-template-columns:minmax(0,1fr) auto; gap:4px 12px; padding:13px 16px; }
  .hx-row > span:nth-child(1) { grid-column:1; grid-row:1; }
  .hx-row > span:nth-child(3) { grid-column:2; grid-row:1; text-align:right; justify-self:end; }
  .hx-row > span:nth-child(2) { grid-column:1 / -1; grid-row:2; font-size:14px; color:#D3CAE3; }
  .hx-row > span:nth-child(n+4) { grid-column:1 / -1; }
  /* Numbers that need context (e.g. "events created") keep a small label */
  .hx-row > span:nth-child(3)[data-label]:not(:has(.is-in, .is-out))::after { content:" " attr(data-label); display:block; font:700 10px "JetBrains Mono",ui-monospace,monospace; letter-spacing:.08em; text-transform:uppercase; color:#C2B8D4; }
}
`;

