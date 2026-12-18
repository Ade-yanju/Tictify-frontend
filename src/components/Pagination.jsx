import { useEffect, useMemo, useState } from "react";

/* Reusable, accessible pagination.
   - <Pagination page total perPage onPage onPerPage /> for server/client lists
   - usePagination(items, perPage) slices a client-side array and resets to
     page 1 when the list (e.g. a search filter) changes. */

function pageWindow(page, pageCount) {
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push(`gap-${p}`);
    out.push(p);
  });
  return out;
}

export default function Pagination({
  page,
  total,
  perPage,
  onPage,
  onPerPage,
  perPageOptions = [10, 20, 50],
  disabled = false,
  label = "items",
  light = false,
}) {
  const pageCount = Math.max(1, Math.ceil(Number(total || 0) / perPage));
  const start = total ? (page - 1) * perPage + 1 : 0;
  const end = Math.min(page * perPage, Number(total || 0));
  if (!total && !onPerPage) return null;

  return (
    <nav className={`tf-pager${light ? " is-light" : ""}`} aria-label="Pagination">
      <style>{CSS}</style>
      <span className="tf-pager-info">
        Showing <strong>{start.toLocaleString("en-NG")}–{end.toLocaleString("en-NG")}</strong> of{" "}
        <strong>{Number(total || 0).toLocaleString("en-NG")}</strong> {label}
      </span>
      <div className="tf-pager-controls">
        {onPerPage && (
          <label className="tf-pager-size">
            <span>Rows</span>
            <select value={perPage} onChange={(e) => onPerPage(Number(e.target.value))} disabled={disabled}>
              {perPageOptions.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
        )}
        <button type="button" onClick={() => onPage(page - 1)} disabled={disabled || page <= 1} aria-label="Previous page">‹ Prev</button>
        <span className="tf-pager-pages">
          {pageWindow(page, pageCount).map((p) =>
            typeof p === "string" ? (
              <span key={p} className="tf-pager-gap" aria-hidden="true">…</span>
            ) : (
              <button
                key={p}
                type="button"
                className={p === page ? "is-current" : ""}
                aria-current={p === page ? "page" : undefined}
                onClick={() => onPage(p)}
                disabled={disabled}
              >
                {p}
              </button>
            ),
          )}
        </span>
        <span className="tf-pager-compact" aria-hidden="true">{page} / {pageCount}</span>
        <button type="button" onClick={() => onPage(page + 1)} disabled={disabled || page >= pageCount} aria-label="Next page">Next ›</button>
      </div>
    </nav>
  );
}

export function usePagination(items, initialPerPage = 10) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(initialPerPage);
  const list = Array.isArray(items) ? items : [];
  const pageCount = Math.max(1, Math.ceil(list.length / perPage));

  useEffect(() => { setPage(1); }, [list.length, perPage]);
  useEffect(() => { if (page > pageCount) setPage(pageCount); }, [page, pageCount]);

  const pageItems = useMemo(() => list.slice((page - 1) * perPage, page * perPage), [list, page, perPage]);
  return {
    pageItems,
    pagerProps: {
      page,
      perPage,
      total: list.length,
      onPage: (p) => setPage(Math.min(Math.max(1, p), pageCount)),
      onPerPage: setPerPage,
    },
  };
}

/* Render-prop wrapper: <Paged items={list}>{(page) => page.map(...)}</Paged>
   Safe to use anywhere in JSX (no hook-order concerns in the parent). */
export function Paged({ items, perPage = 12, perPageOptions, label = "items", light = false, children }) {
  const { pageItems, pagerProps } = usePagination(items, perPage);
  const options = perPageOptions || [perPage, perPage * 2, perPage * 4];
  return (
    <>
      {children(pageItems)}
      {(items?.length || 0) > options[0] && <Pagination {...pagerProps} perPageOptions={options} label={label} light={light} />}
    </>
  );
}

const CSS = `
.tf-pager { display:flex; align-items:center; justify-content:space-between; gap:14px; flex-wrap:wrap; padding:16px 4px; color:#c9c5bc; font-size:14px; }
.tf-pager-info strong { color:#f2efe9; }
.tf-pager-controls { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.tf-pager button { min-width:44px; min-height:44px; padding:8px 14px; border:1px solid rgba(255,255,255,.22); border-radius:10px; background:transparent; color:#f2efe9; font-family:inherit; font-size:14px; font-weight:700; line-height:1; cursor:pointer; }
.tf-pager button:hover:not(:disabled) { border-color:#e8c96a; color:#e8c96a; }
.tf-pager button.is-current { background:#e8c96a; border-color:#e8c96a; color:#0a0b12; }
.tf-pager button:disabled { opacity:.45; cursor:not-allowed; }
.tf-pager-pages { display:flex; gap:6px; }
.tf-pager-gap { align-self:center; color:#c9c5bc; padding:0 2px; }
.tf-pager-compact { display:none; color:#e8c96a; font-weight:800; }
.tf-pager-size { display:flex; align-items:center; gap:8px; color:#c9c5bc; font-weight:700; }
.tf-pager-size select { min-height:44px; padding:6px 10px; border:1px solid rgba(255,255,255,.22); border-radius:10px; background:#0b0d16; color:#f2efe9; }
/* Light (organizer) theme */
.tf-pager.is-light, .tf-pager.is-light .tf-pager-size, .tf-pager.is-light .tf-pager-gap { color:#4a3d5a; }
.tf-pager.is-light .tf-pager-info strong { color:#1d1428; }
.tf-pager.is-light button { border-color:#d9cfe6; background:#fff; color:#2b203a; }
.tf-pager.is-light button:hover:not(:disabled) { border-color:#7418ed; color:#7418ed; }
.tf-pager.is-light button.is-current { background:#7418ed; border-color:#7418ed; color:#fff; }
.tf-pager.is-light .tf-pager-compact { color:#7418ed; }
.tf-pager.is-light .tf-pager-size select { border-color:#d9cfe6; background:#fff; color:#2b203a; }
@media (max-width:600px) {
  .tf-pager { flex-direction:column; align-items:stretch; }
  .tf-pager-controls { justify-content:space-between; }
  .tf-pager-pages { display:none; }
  .tf-pager-compact { display:inline; }
}
`;
