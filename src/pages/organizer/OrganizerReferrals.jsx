/* OrganizerReferrals.jsx — Invite organizers with your code.
   Built on the organizer design system. Data loading unchanged. */
import { useEffect, useState } from "react";
import { getToken } from "../../services/authService";
import OrganizerShell from "../../components/OrganizerShell";
import TictifyLoader from "../../components/TictifyLoader";
import Icon from "../../components/Icon";
import { PageHead, Skeleton } from "../../components/OrganizerDS";
import { num } from "../../utils/organizerFormat";
import "../../styles/organizer-grow.css";

export default function OrganizerReferrals() {
  const [d, setD] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/api/organizer/referrals`, { headers: { Authorization: `Bearer ${getToken()}` } })
      .then((r) => r.json())
      .then(setD);
  }, []);

  const link = d && `${window.location.origin}/register?invite=${d.referralCode}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <OrganizerShell active="/organizer/referrals">
      {!d ? (
        <>
          <TictifyLoader compact label="Loading your referrals…" />
          <Skeleton blocks={[96, 240, [120, 120, 120]]} />
        </>
      ) : (
        <div className="ds-page gr-page">
          <PageHead kicker="Referrals" title="Grow with Tictify" sub="Invite organizers, grow the community, and track your impact." />

          <section className="gr-pass" aria-label="Your referral code">
            <div className="gr-pass-main">
              <span className="gr-pass-label">Your referral code</span>
              <strong className="gr-pass-code">{d.referralCode}</strong>
              <div className="gr-pass-link">
                <span title={link}>{link}</span>
              </div>
              <div className="gr-pass-actions">
                <button type="button" className="ds-btn is-light" onClick={copy}>
                  <Icon name={copied ? "check" : "copy"} size={16} /> {copied ? "Link copied" : "Copy invite link"}
                </button>
                <button type="button" className="ds-btn is-ghost-dark" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`Join Tictify: ${link}`)}`, "_blank", "noopener")}>
                  <Icon name="chat" size={16} /> Share on WhatsApp
                </button>
              </div>
            </div>
            <div className="gr-pass-stub">
              <span className="gr-pass-label">Joined through you</span>
              <strong>{num(d.referrals)}</strong>
              <span>organizer{d.referrals === 1 ? "" : "s"}</span>
            </div>
          </section>

          <ol className="gr-steps">
            {[["01", "Share your link", "Send it to organizers you know: by WhatsApp, DM or email."], ["02", "They register", "Your code is attached to their account automatically."], ["03", "You grow together", "Track everyone who joined through you right here."]].map(([n, t, s]) => (
              <li key={n}><b>{n}</b><strong>{t}</strong><span>{s}</span></li>
            ))}
          </ol>
        </div>
      )}
    </OrganizerShell>
  );
}
