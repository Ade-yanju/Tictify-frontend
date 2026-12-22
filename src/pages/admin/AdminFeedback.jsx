/* ═══════════════════════════════════════════════════════════
   AdminFeedback.jsx — Feedback inbox (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head      kicker · title · refresh
     stats     all · needs attention · in review · resolved
     toolbar   status tabs with counts · role · category
     inbox     message cards with a three-step status switch
   Load, filter and status-update logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useMemo, useState } from "react";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import { Paged } from "../../components/Pagination";
import { Empty, PageHead, Skeleton, Stat } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { num } from "../../utils/organizerFormat";
import "../../styles/admin-feedback.css";

const STEPS = [["NEW", "New"], ["REVIEWED", "Reviewed"], ["RESOLVED", "Resolved"]];
const CATEGORY_ICON = { BUG: "alertTriangle", FEATURE: "spark", PAYMENT: "card", GENERAL: "chat", OTHER: "info" };

const API = `${import.meta.env.VITE_API_URL || "https://tictify-backend.onrender.com"}/api/feedback/admin`;
const STATUS_FILTERS = ["ALL", "NEW", "REVIEWED", "RESOLVED"];
const ROLE_FILTERS = ["ALL", "ORGANIZER", "AFFILIATE", "AMBASSADOR", "GUEST"];
const CATEGORY_FILTERS = ["ALL", "GENERAL", "BUG", "FEATURE", "PAYMENT", "OTHER"];


function normaliseRole(role) {
  return String(role || "guest").toUpperCase();
}

function pretty(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

export default function AdminFeedback() {

  const [feedback, setFeedback] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [savingId, setSavingId] = useState(null);

  const loadFeedback = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const response = await fetch(API, {
        headers: { Authorization: `Bearer ${getToken()}` },
      });
      const body = await response.json().catch(() => []);
      if (!response.ok) throw new Error(body.message || "Could not load feedback");
      setFeedback(Array.isArray(body) ? body : []);
    } catch (err) {
      setError(err.message || "Could not load feedback");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  async function updateStatus(item, status) {
    const previous = feedback;
    setSavingId(item._id);
    setError("");
    setFeedback((rows) => rows.map((row) => (row._id === item._id ? { ...row, status } : row)));

    try {
      const response = await fetch(`${API}/${item._id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
        body: JSON.stringify({ status }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Could not update feedback");
      setFeedback((rows) => rows.map((row) => (row._id === item._id ? body : row)));
    } catch (err) {
      setFeedback(previous);
      setError(err.message || "Could not update feedback");
    } finally {
      setSavingId(null);
    }
  }

  const counts = useMemo(() => ({
    all: feedback.length,
    new: feedback.filter((item) => item.status === "NEW").length,
    reviewed: feedback.filter((item) => item.status === "REVIEWED").length,
    resolved: feedback.filter((item) => item.status === "RESOLVED").length,
  }), [feedback]);

  const visibleFeedback = useMemo(() => feedback.filter((item) => {
    const roleMatches = roleFilter === "ALL" || normaliseRole(item.role) === roleFilter;
    const categoryMatches = categoryFilter === "ALL" || item.category === categoryFilter;
    const statusMatches = statusFilter === "ALL" || item.status === statusFilter;
    return roleMatches && categoryMatches && statusMatches;
  }), [feedback, roleFilter, categoryFilter, statusFilter]);


  const tabCount = { ALL: counts.all, NEW: counts.new, REVIEWED: counts.reviewed, RESOLVED: counts.resolved };

  return (
    <AdminChrome active="/admin/feedback">
      <div className="ds-page adm-page afb-page">
        <PageHead kicker="Community" title="Feedback inbox" sub="Every suggestion, bug report and payment concern, kept visible and moving.">
          <button type="button" className="ds-btn is-secondary" onClick={() => loadFeedback({ silent: true })} disabled={refreshing}>
            <span className={`afb-spin ${refreshing ? "is-spinning" : ""}`} aria-hidden="true">↻</span>
            {refreshing ? "Refreshing…" : "Refresh"}
          </button>
        </PageHead>

        <section className="ds-stats is-4" aria-label="Feedback summary">
          <Stat icon="chat" label="All submissions" value={num(counts.all)} meta="Since launch" />
          <Stat icon="bell" label="Needs attention" value={num(counts.new)} meta="Not looked at yet" tone={counts.new ? "accent" : undefined} />
          <Stat icon="eye" label="In review" value={num(counts.reviewed)} meta="Being worked on" />
          <Stat icon="checkCircle" label="Resolved" value={num(counts.resolved)} meta="Closed out" tone="good" />
        </section>

        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}

        <div className="adm-toolbar" aria-label="Feedback filters">
          <div className="adm-tabs" role="tablist" aria-label="Filter by status">
            {STATUS_FILTERS.map((status) => (
              <button type="button" role="tab" key={status} aria-selected={statusFilter === status} className={statusFilter === status ? "is-active" : ""} onClick={() => setStatusFilter(status)}>
                {status === "ALL" ? "All" : pretty(status)}
                <small>{num(tabCount[status])}</small>
              </button>
            ))}
          </div>
          <div className="adm-toolbar-right">
            <label className="adm-select">
              <span className="ds-sr">Role</span>
              <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
                {ROLE_FILTERS.map((role) => <option key={role} value={role}>{role === "ALL" ? "Every role" : pretty(role)}</option>)}
              </select>
            </label>
            <label className="adm-select">
              <span className="ds-sr">Category</span>
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                {CATEGORY_FILTERS.map((category) => <option key={category} value={category}>{category === "ALL" ? "Every category" : pretty(category)}</option>)}
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <Skeleton blocks={[[220, 220], [220, 220]]} />
        ) : visibleFeedback.length === 0 ? (
          <Empty icon="checkCircle" title="No feedback matches these filters">Try another status, role or category.</Empty>
        ) : (
          <Paged items={visibleFeedback} perPage={12} label="submissions" light>{(rows) => (
            <div className="afb-grid">
              {rows.map((item) => {
                const st = item.status || "NEW";
                const cat = item.category || "GENERAL";
                return (
                  <article className={`afb-card is-${st.toLowerCase()}`} key={item._id}>
                    <header className="afb-card-top">
                      <span className="adm-avatar" aria-hidden="true">{initials(item.name)}</span>
                      <div className="afb-person">
                        <strong>{item.name}</strong>
                        <span>{item.email}</span>
                      </div>
                      <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
                    </header>

                    <div className="afb-tags">
                      <span className="afb-tag is-role">{pretty(item.role || "guest")}</span>
                      <span className={`afb-tag is-${cat.toLowerCase()}`}><Icon name={CATEGORY_ICON[cat] || "chat"} size={12} /> {pretty(cat)}</span>
                      {item.rating ? (
                        <span className="afb-tag afb-rating" aria-label={`${item.rating} out of 5`}>
                          {"★".repeat(item.rating)}<i>{"★".repeat(Math.max(0, 5 - item.rating))}</i>
                        </span>
                      ) : (
                        <span className="afb-tag is-muted">No rating</span>
                      )}
                      {item.duplicateCount > 1 && <span className="afb-tag is-dup">×{item.duplicateCount} grouped</span>}
                    </div>

                    <p className="afb-message">{item.message}</p>

                    <footer className="afb-steps" role="radiogroup" aria-label={`Update status for ${item.name}`}>
                      {STEPS.map(([value, label]) => (
                        <button
                          type="button"
                          role="radio"
                          key={value}
                          aria-checked={st === value}
                          className={st === value ? "is-on" : ""}
                          disabled={savingId === item._id}
                          onClick={() => st !== value && updateStatus(item, value)}
                        >
                          {label}
                        </button>
                      ))}
                    </footer>
                  </article>
                );
              })}
            </div>
          )}</Paged>
        )}
      </div>
    </AdminChrome>
  );
}
