/* ═══════════════════════════════════════════════════════════
   AdminOrganizers.jsx — Organizers (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head        kicker · title · "Email all organizers"
     stats       organizers · total made · withdrawn · left in wallets
     podium      top five by earnings, share-of-leader bars
     directory   search · sort · table (organizer · tickets · made · withdrawn · left · check)
     dialogs     organizer money (OrganizerMoneyDialog) · broadcast composer
   Load and broadcast logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminPage from "../../components/AdminPage";
import Icon from "../../components/Icon";
import Pagination, { usePagination } from "../../components/Pagination";
import { Empty, Panel, Stat } from "../../components/OrganizerDS";
import { getToken } from "../../services/authService";
import { compactNaira, naira, num, pct } from "../../utils/organizerFormat";
import OrganizerMoneyDialog from "./OrganizerMoneyDialog";
import "../../styles/admin-organizers.css";

const ngn = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v) => ngn.format(Number.isFinite(Number(v)) ? Number(v) : 0);

function initials(name) {
  return (
    String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AdminOrganizers() {
  const navigate = useNavigate();

  const [organizers, setOrganizers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("made");
  const [reloadTick, setReloadTick] = useState(0);

  /* Directory search (name or email) and sort; the podium always uses the full list. */
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = !q ? organizers : organizers.filter(
      (o) =>
        String(o.name || "").toLowerCase().includes(q) ||
        String(o.email || "").toLowerCase().includes(q),
    );
    const key = (o) => (sortBy === "check" ? Math.abs(o.money?.difference || 0) + Number(o.money?.notCounted || 0) + (o.money?.overWithdrawn ? 1e12 : 0) : Number(o.money?.[sortBy] || 0));
    return rows.slice().sort((a, b) => key(b) - key(a));
  }, [organizers, query, sortBy]);
  const { pageItems: pagedOrganizers, pagerProps } = usePagination(visible, 12);

  /* ================= LOAD ORGANIZERS ================= */
  useEffect(() => {
    const token = getToken();
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    async function load() {
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/admin/organizers`,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        if (!res.ok) throw new Error("Unauthorized or session expired");

        const data = await res.json();
        setOrganizers(Array.isArray(data) ? data : []);
      } catch (err) {
        setError(err.message || "Unable to load organizers");
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [navigate, reloadTick]);

  const topOrganizers = organizers.slice(0, 5);
  const leaderRevenue = topOrganizers[0]?.revenue || 0;
  /* Summed in kobo so the totals are exact. */
  const k = (v) => Math.round(Number(v || 0) * 100);
  const totals = organizers.reduce(
    (t, o) => ({
      active: t.active + ((o.events || 0) > 0 ? 1 : 0),
      tickets: t.tickets + (o.ticketsSold || 0),
      made: t.made + k(o.money?.made),
      withdrawn: t.withdrawn + k(o.money?.withdrawn),
      processing: t.processing + k(o.money?.processing),
      left: t.left + k(o.money?.left),
      withLeft: t.withLeft + (k(o.money?.left) > 0 ? 1 : 0),
      mismatched: t.mismatched + (o.money && (!o.money.addsUp || o.money.notCountedCount || o.money.overWithdrawn) ? 1 : 0),
    }),
    { active: 0, tickets: 0, made: 0, withdrawn: 0, processing: 0, left: 0, withLeft: 0, mismatched: 0 },
  );

  return (
    <AdminPage
      active="/admin/organizers"
      className="aor-page"
      kicker="Operations"
      title="Organizers"
      sub="Everyone selling on Tictify, ranked by what they've earned."
      loading={loading}
      error={error}
      actions={
        <button type="button" className="ds-btn is-primary" onClick={() => setBroadcastOpen(true)} disabled={loading}>
          <Icon name="mail" size={16} /> Email all organizers
        </button>
      }
    >
      <section className="ds-stats is-4" aria-label="Summary">
        <Stat icon="users" label="Organizers" value={num(organizers.length)} meta={`${num(totals.active)} active · ${pct(totals.active, organizers.length)}% have created an event`} />
        <Stat icon="trend" label="Total made" value={compactNaira(totals.made / 100)} title={money(totals.made / 100)} meta={`${num(totals.tickets)} tickets · after Tictify's fee`} tone="good" />
        <Stat icon="bank" label="Withdrawn" value={compactNaira(totals.withdrawn / 100)} title={money(totals.withdrawn / 100)} meta={totals.processing ? `${compactNaira(totals.processing / 100)} still processing` : "Paid to organizers' banks"} />
        <Stat icon="wallet" label="Left in wallets" value={compactNaira(totals.left / 100)} title={money(totals.left / 100)} meta={`${num(totals.withLeft)} organizers have money left${totals.mismatched ? ` · ${num(totals.mismatched)} to check` : ""}`} />
      </section>

      {/* ================= PODIUM ================= */}
      <Panel label={<><Icon name="trophy" size={13} /> Leaderboard</>} title="Top performing organizers" meta="Ranked by the organizer's own take after fees." className="aor-podium">
        {topOrganizers.length === 0 ? (
          <Empty icon="trophy" title="No organizers yet">Organizers appear here once they sign up.</Empty>
        ) : (
          <ol className="aor-rank-list">
            {topOrganizers.map((o, i) => (
              <li key={o._id}>
                <button type="button" className={`aor-rank-row ${i === 0 ? "is-first" : ""}`} onClick={() => setSelectedOrg(o)}>
                  <span className="aor-rank-no">{String(i + 1).padStart(2, "0")}</span>
                  <span className="adm-avatar" aria-hidden="true">{initials(o.name)}</span>
                  <span className="aor-rank-who">
                    <strong>{o.name || "Unnamed organizer"}</strong>
                    <span>{num(o.events ?? 0)} events · {num(o.ticketsSold ?? 0)} tickets</span>
                  </span>
                  <span className="aor-rank-bar" aria-hidden="true">
                    <i style={{ width: `${leaderRevenue ? Math.max(4, ((o.revenue || 0) / leaderRevenue) * 100) : 0}%` }} />
                  </span>
                  <strong className="aor-rank-amt">{naira(o.revenue || 0)}</strong>
                </button>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      {/* ================= DIRECTORY ================= */}
      <div className="adm-toolbar">
        <h2 className="aor-dir-title">
          Directory <small>{num(visible.length)}</small>
        </h2>
        <div className="adm-toolbar-right">
          <label className="aor-sort">
            <span>Sort by</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort organizers">
              <option value="made">Total made</option>
              <option value="withdrawn">Withdrawn</option>
              <option value="left">Money left</option>
              <option value="check">Needs checking</option>
            </select>
          </label>
          <label className="adm-search">
            <Icon name="search" size={16} />
            <input type="text" placeholder="Search name or email" aria-label="Search organizers by name or email" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
      </div>

      <Panel className="adm-table-panel">
        {pagedOrganizers.length === 0 ? (
          <Empty icon="users" title={query ? "No organizers match" : "No organizers yet"}>
            {query ? "Try a different name or email." : "Organizers appear here once they sign up."}
          </Empty>
        ) : (
          <div className="ds-table-wrap">
            <table className="ds-table aor-table">
              <thead>
                <tr>
                  <th>Organizer</th>
                  <th className="is-end">Tickets</th>
                  <th className="is-end">Total made</th>
                  <th className="is-end">Withdrawn</th>
                  <th className="is-end">Left</th>
                  <th>Check</th>
                  <th className="is-end"><span className="ds-sr">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {pagedOrganizers.map((o) => (
                  <tr key={o._id} className="aor-row" onClick={() => setSelectedOrg(o)}>
                    <td data-label="Organizer" className="is-primary">
                      <span className="aor-who">
                        <span className="adm-avatar" aria-hidden="true">{initials(o.name)}</span>
                        <span>
                          {o.name || "Unnamed organizer"}
                          <span className="ds-cell-sub">{o.email}</span>
                        </span>
                      </span>
                    </td>
                    <td data-label="Tickets" className="is-end">{num(o.ticketsSold ?? 0)}</td>
                    <td data-label="Total made" className="is-end">{money(o.money?.made)}</td>
                    <td data-label="Withdrawn" className="is-end">
                      {money(o.money?.withdrawn)}
                      {o.money?.processing ? <span className="ds-cell-sub">+{money(o.money.processing)} processing</span> : null}
                    </td>
                    <td data-label="Left" className="is-end"><strong>{money(o.money?.left)}</strong></td>
                    <td data-label="Check">
                      {!o.money ? "—" : o.money.overWithdrawn
                        ? <span className="aor-bad" title="Paystack-confirmed payouts exceed the recorded sales"><Icon name="alertTriangle" size={14} /> Sales missing</span>
                        : !o.money.addsUp
                          ? <span className="aor-bad" title="Wallet balance differs from what the records explain"><Icon name="alertTriangle" size={14} /> {o.money.difference > 0 ? "+" : "−"}{money(Math.abs(o.money.difference))}</span>
                          : o.money.notCountedCount
                            ? <span className="aor-review" title="Withdrawals marked paid without evidence — not counted until settled"><Icon name="info" size={14} /> Review {money(o.money.notCounted)}</span>
                            : <span className="aor-ok"><Icon name="checkCircle" size={14} /> Matches</span>}
                    </td>
                    <td data-label="Actions" className="is-end">
                      <div className="adm-row-actions">
                        <button
                          type="button"
                          className="adm-mini"
                          aria-label={`View ${o.name || "organizer"}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrg(o);
                          }}
                        >
                          <Icon name="eye" size={14} /> View
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination light {...pagerProps} perPageOptions={[12, 24, 48]} label="organizers" />
      </Panel>

      {/* ================= ORGANIZER MONEY ================= */}
      {selectedOrg && <OrganizerMoneyDialog organizer={selectedOrg} onClose={() => setSelectedOrg(null)} onChanged={() => setReloadTick((n) => n + 1)} />}

      {/* ================= BROADCAST COMPOSE MODAL ================= */}
      {broadcastOpen && (
        <BroadcastModal onClose={() => setBroadcastOpen(false)} />
      )}
    </AdminPage>
  );
}

/* ══════════════════════════════════════════════════════════
   BROADCAST COMPOSE MODAL
══════════════════════════════════════════════════════════ */
const DEFAULT_SUBJECT = "Lower Tictify fees: now ₦50 + 2% on paid orders";
const DEFAULT_BODY = `Hi [First Name],

Thanks for being part of Tictify. We've shipped a lot lately to help you sell more and get paid faster, and I wanted to make sure you're getting the most out of it:

- You keep the full ticket price — the platform and payment fees are added on top and paid by the guest.
- Our platform fee is now just ₦50 + 2% of the paid order subtotal, reduced from the previous rate. The fee is shown clearly to guests at checkout.
- Withdraw your earnings to your Nigerian bank account, protected by an email verification code so no one can move your funds without you.
- Sell right up to the gate — fast, secure QR entry, including offline scanning when the venue network is weak.
- Promoter and affiliate links, plus discount and early-bird codes, to push your sales harder.
- A real-time sales dashboard so you always know exactly what's sold and what's left.

If you've got an event coming up, now's a great time to set it up at tictify.ng. Just reply to this email if you'd like a hand — we're happy to help.

Warm regards,
[Your Name]
Tictify · tictify.ng · tictify@gmail.com`;

function BroadcastModal({ onClose }) {
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);

  const [recipients, setRecipients] = useState([]);
  const [count, setCount] = useState(null);
  const [loadingRecipients, setLoadingRecipients] = useState(true);
  const [recipientsError, setRecipientsError] = useState("");

  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [testMsg, setTestMsg] = useState("");
  const [resultMsg, setResultMsg] = useState("");
  const [failedList, setFailedList] = useState([]);
  const [inlineError, setInlineError] = useState("");

  const API = import.meta.env.VITE_API_URL;

  /* ---- Escape to close ---- */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  /* ---- Load recipient count/preview on open ---- */
  useEffect(() => {
    async function load() {
      try {
        const token = getToken();
        const res = await fetch(`${API}/api/admin/broadcast/recipients`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error("Could not load organizer list.");
        const data = await res.json();
        setCount(data.count ?? 0);
        setRecipients(Array.isArray(data.recipients) ? data.recipients : []);
      } catch (err) {
        setRecipientsError(err.message || "Could not load organizer list.");
      } finally {
        setLoadingRecipients(false);
      }
    }
    load();
  }, [API]);

  function resetMessages() {
    setTestMsg("");
    setResultMsg("");
    setFailedList([]);
    setInlineError("");
  }

  async function post(payload) {
    const token = getToken();
    const res = await fetch(`${API}/api/admin/broadcast/send`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || "Something went wrong. Please try again.");
    }
    return data;
  }

  async function handleTest() {
    resetMessages();
    setSending(true);
    try {
      const data = await post({ subject, body, test: true });
      if (data.ok) {
        setTestMsg(`Test sent to ${data.sentTo} — check it looks right.`);
      } else {
        setInlineError(
          `Test could not be sent to ${data.sentTo}. Check the email provider setup and try again.`,
        );
      }
    } catch (err) {
      setInlineError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleSendAll() {
    resetMessages();
    setSending(true);
    try {
      const data = await post({ subject, body });
      setConfirming(false);
      setResultMsg(
        `Sent to ${data.sent} of ${data.total}.` +
          (data.failed ? ` (${data.failed} failed)` : ""),
      );
      setFailedList(Array.isArray(data.failedList) ? data.failedList : []);
    } catch (err) {
      setInlineError(err.message);
    } finally {
      setSending(false);
    }
  }

  const preview = recipients.slice(0, 8);

  return (
    <div className="ds-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="aor-bc-title">
      <div className="ds-modal adm-dialog is-wide aor-bc" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="adm-dialog-close" onClick={onClose} aria-label="Close">
          <Icon name="x" size={18} />
        </button>

        <div className="aor-bc-head">
          <span className="adm-dialog-icon" aria-hidden="true"><Icon name="mail" size={22} /></span>
          <div>
            <span className="ds-label">Broadcast</span>
            <h3 id="aor-bc-title">Email all organizers</h3>
          </div>
        </div>

        {/* recipients summary */}
        <section className="aor-bc-to" aria-label="Recipients">
          {loadingRecipients ? (
            <p className="aor-bc-muted">Loading recipients…</p>
          ) : recipientsError ? (
            <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{recipientsError}</span></p>
          ) : (
            <>
              <p className="aor-bc-count">
                <span>To</span>
                <strong>{num(count)}</strong> organizer{count === 1 ? "" : "s"}
              </p>
              {preview.length > 0 && (
                <ul className="aor-bc-chips">
                  {preview.map((r, i) => (
                    <li key={i} title={r.email}>
                      <span className="adm-avatar is-sm" aria-hidden="true">{initials(r.name || r.email)}</span>
                      <span className="aor-bc-chip-text">
                        <b>{r.name || "—"}</b>
                        <span>{r.email}</span>
                      </span>
                    </li>
                  ))}
                  {count > preview.length && (
                    <li className="is-more">+ {num(count - preview.length)} more</li>
                  )}
                </ul>
              )}
            </>
          )}
        </section>

        {/* subject */}
        <label className="ds-field" htmlFor="aor-bc-subject">
          <span className="ds-field-label">Subject</span>
          <input
            id="aor-bc-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            disabled={sending}
          />
        </label>

        {/* body */}
        <label className="ds-field" htmlFor="aor-bc-body">
          <span className="ds-field-label">Message</span>
          <textarea
            id="aor-bc-body"
            className="aor-bc-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={sending}
            rows={14}
          />
          <span className="ds-hint">
            <code>[First Name]</code> is filled in for each organizer. Replace <code>[Your Name]</code> before sending.
          </span>
        </label>

        {/* messages */}
        {testMsg && <p className="ds-alert is-good" role="status"><Icon name="checkCircle" size={16} /><span>{testMsg}</span></p>}
        {resultMsg && (
          <div className="ds-alert is-good" role="status">
            <Icon name="checkCircle" size={16} />
            <div>
              <p>{resultMsg}</p>
              {failedList.length > 0 && (
                <ul className="aor-bc-failed">
                  {failedList.map((f, i) => (
                    <li key={i}>
                      {f.email} — {f.error}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
        {inlineError && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{inlineError}</span></p>}

        {/* actions */}
        {confirming ? (
          <div className="aor-bc-confirm">
            <p>
              <Icon name="alertTriangle" size={16} />
              This emails {num(count)} organizer{count === 1 ? "" : "s"}. Send now?
            </p>
            <div className="adm-dialog-actions">
              <button
                type="button"
                className="ds-btn is-secondary"
                onClick={() => setConfirming(false)}
                disabled={sending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ds-btn is-primary"
                onClick={handleSendAll}
                disabled={sending}
              >
                {sending ? "Sending…" : "Yes, send"}
              </button>
            </div>
          </div>
        ) : (
          <div className="adm-dialog-actions">
            <button
              type="button"
              className="ds-btn is-secondary"
              onClick={handleTest}
              disabled={sending || loadingRecipients}
            >
              {sending ? "Working…" : "Send test to me"}
            </button>
            <button
              type="button"
              className="ds-btn is-primary"
              onClick={() => {
                resetMessages();
                setConfirming(true);
              }}
              disabled={sending || loadingRecipients || !count}
            >
              <Icon name="mail" size={16} /> Send to all {count ?? ""}
            </button>
          </div>
        )}

        <p className="aor-bc-note">
          The free email tier sends a limited number per day. With many organizers, some may go out tomorrow.
        </p>
      </div>
    </div>
  );
}
