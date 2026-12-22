/* ═══════════════════════════════════════════════════════════
   AmbassadorDashboard.jsx — Tictify Campus Partner hub.
   Invite-code ticket with a commission stub · four stat tiles ·
   organizers onboarded · commission history.
   Loading is the same layout, sketched. Data logic is unchanged.
   Shared parts: components/PartnerDash.jsx (styles/partner-dash.css)
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import PagedHistory from "../components/PagedHistory";
import { EARNINGS_COLUMNS, EARNINGS_COLS } from "../components/historyColumns";
import { getToken, logout } from "../services/authService";
import { PubHead, PubStatus } from "../components/PublicDS";
import { CodeTicket, DashSkeleton, DashStat, PartnerFrame } from "../components/PartnerDash";

const ORGANIZER_COLUMNS = [
  { key: "name", label: "Organizer", render: (r) => <strong>{r.name}</strong> },
  {
    key: "joinedAt",
    label: "Joined",
    render: (r) => (
      <span className="hx-muted">
        {r.joinedAt ? new Date(r.joinedAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" }) : "—"}
      </span>
    ),
  },
  { key: "events", label: "Events created", align: "right", render: (r) => <span className="hx-amt">{Number(r.events || 0).toLocaleString("en-NG")}</span> },
];

/* ══════════════════════════════════════════════════════════
   PAGE
══════════════════════════════════════════════════════════ */
export default function AmbassadorDashboard() {
  const navigate = useNavigate();

  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(""); // "" | "code" | "link"

  useEffect(() => {
    let cancelled = false;

    async function loadMe() {
      const token = getToken();
      if (!token) {
        navigate("/login", { replace: true });
        return;
      }
      try {
        const res = await fetch(
          `${import.meta.env.VITE_API_URL}/api/ambassadors/me`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          navigate("/login", { replace: true });
          return;
        }
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!cancelled) setMe(data);
      } catch {
        if (!cancelled) setError("Unable to load your dashboard. Please try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadMe();
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  async function copyText(text, which) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback for older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(which);
    setTimeout(() => setCopied(""), 2000);
  }

  const firstName = me?.fullName?.trim().split(/\s+/)[0] || "Partner";
  const code = me?.inviteCode || "";
  const inviteLink = `${window.location.origin}/register?invite=${code}`;
  const stats = me?.stats || {};

  const commissionBalance = stats.commissionBalance ?? 0;

  return (
    <PartnerFrame className="amx-page" onLogout={() => logout()}>
      {loading ? (
        <DashSkeleton />
      ) : error ? (
        <div className="pdx-center">
          <PubStatus
            tone="bad"
            kicker="Partner hub"
            title="Something went wrong"
            actions={
              <button type="button" className="tk-btn tk-btn--ink" onClick={() => window.location.reload()}>
                Try again
              </button>
            }
          >
            {error}
          </PubStatus>
        </div>
      ) : (
        <>
          <PubHead
            kicker={me?.university ? `Campus partner · ${me.university}` : "Campus partner"}
            title={`Welcome, ${firstName}`}
            lead="Bring organizers on board, share your code, earn on every sale."
            className="pdx-head"
          />

          <CodeTicket
            label="Your invite code"
            code={code}
            actions={
              <>
                <button type="button" className="tk-btn tk-btn--purple" onClick={() => copyText(code, "code")} disabled={!code}>
                  <Icon name={copied === "code" ? "check" : "copy"} />
                  <span aria-live="polite">{copied === "code" ? "Copied!" : "Copy code"}</span>
                </button>
                <button type="button" className="tk-btn tk-btn--ghost pdx-ghost-paper" onClick={() => copyText(inviteLink, "link")} disabled={!code}>
                  <Icon name={copied === "link" ? "check" : "link"} />
                  <span aria-live="polite">{copied === "link" ? "Copied!" : "Copy invite link"}</span>
                </button>
              </>
            }
            note={
              <>
                Promoter tip: add <code>?ref={code || "YOURCODE"}</code> to any
                event link to track your ticket sales.
              </>
            }
            stubLabel="Commission balance"
            stubValue={`₦${commissionBalance.toLocaleString()}`}
            stubMeta={`₦${(stats.commissionEarned ?? 0).toLocaleString()} earned all-time`}
            stubAction={
              commissionBalance >= 500 ? (
                <button type="button" className="tk-btn tk-btn--paper pdx-stub-btn" onClick={() => navigate("/organizer/withdraw")}>
                  Withdraw commissions <Icon name="arrowRight" />
                </button>
              ) : (
                <p className="pdx-stub-meta"><Icon name="lock" size={13} /> Withdrawals unlock at ₦500</p>
              )
            }
          />

          <section className="pdx-stats" aria-label="Your numbers">
            <DashStat icon="users" label="Organizers onboarded" value={(stats.organizersOnboarded ?? 0).toLocaleString()} />
            <DashStat icon="ticket" label="Tickets sold via your links" value={(stats.ticketsSold ?? 0).toLocaleString()} />
            <DashStat icon="coins" label="Sales revenue driven" value={`₦${(stats.salesRevenue ?? 0).toLocaleString()}`} />
            <DashStat
              icon="percent"
              label="Commission rate"
              value="5%"
              sub="of platform fees from your sales & organizers"
            />
          </section>

          <div className="pdx-history">
            <PagedHistory
              title="Organizers you onboarded"
              path="/api/ambassadors/me/organizers"
              columns={ORGANIZER_COLUMNS}
              cols="minmax(0,2fr) minmax(110px,1fr) minmax(110px,.8fr)"
              label="organizers"
              emptyText="No organizers yet. Share your invite link — everyone who signs up with it appears here."
            />
          </div>

          <div className="pdx-history">
            <PagedHistory
              title="Commission history"
              path="/api/ambassadors/me/earnings"
              columns={EARNINGS_COLUMNS}
              cols={EARNINGS_COLS}
              label="entries"
              emptyText="No commissions yet. They appear here as tickets sell through your code and organizers."
            />
          </div>
        </>
      )}
    </PartnerFrame>
  );
}
