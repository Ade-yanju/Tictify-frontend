/* ═══════════════════════════════════════════════════════════
   Contact.jsx — Contact Tictify
   Route: /contact. Support contact: tictify@gmail.com
   The form builds a mailto: link from the fields and opens the
   user's email client — no backend required.
   Layout: display headline · message form ticket · email stub +
   what-we-help-with list. Styles: styles/info-pages.css (ctx-)
═══════════════════════════════════════════════════════════ */
import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { PubHead, PubPage } from "../components/PublicDS";
import "../styles/info-pages.css";

const SUPPORT_EMAIL = "tictify@gmail.com";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  const emailValid = EMAIL_RE.test(email.trim());
  const messageValid = message.trim().length > 0;
  const canSend = emailValid && messageValid;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!canSend) return;
    const subject = `Tictify enquiry from ${name.trim() || "a visitor"}`;
    const body =
      `Name: ${name.trim() || "-"}\n` +
      `Email: ${email.trim()}\n\n` +
      `${message.trim()}\n`;
    window.location.href =
      `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body)}`;
  };

  const emailBad = email.length > 0 && !emailValid;
  const messageBad = message.length > 0 && !messageValid;

  return (
    <PubPage className="ctx-page">
      <PubHead
        kicker="Contact"
        title="Talk to a"
        accent="real human"
        lead={
          <>
            Whether you&apos;re a guest who needs help with a ticket, an organizer with a question,
            or a brand looking to partner with us, we&apos;d love to hear from you. Send us a note
            below or email us directly — we typically respond within 24–48 hours.
          </>
        }
      />

      <div className="ctx-grid">
        <div className="tk-form-ticket ctx-form">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">Send a message</span>
            <Icon name="chat" size={20} />
          </div>
          <div className="tk-form-ticket__body">
            <form className="ctx-fields" onSubmit={handleSubmit} noValidate>
              <div className="tk-field">
                <label className="tk-field__label" htmlFor="ctx-name">Your name</label>
                <input
                  id="ctx-name"
                  className="tk-input"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Okafor"
                  autoComplete="name"
                />
              </div>

              <div className="tk-field">
                <label className="tk-field__label" htmlFor="ctx-email">Your email</label>
                <input
                  id="ctx-email"
                  className={`tk-input ${emailBad ? "is-bad" : ""}`}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  aria-invalid={emailBad || undefined}
                  aria-describedby={emailBad ? "ctx-email-err" : undefined}
                />
                {emailBad && (
                  <p className="tk-hint is-err" id="ctx-email-err"><Icon name="alert" size={14} /> Please enter a valid email address.</p>
                )}
              </div>

              <div className="tk-field">
                <label className="tk-field__label" htmlFor="ctx-msg">Message</label>
                <textarea
                  id="ctx-msg"
                  className={`tk-input ctx-textarea ${messageBad ? "is-bad" : ""}`}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can we help?"
                  rows={5}
                  aria-invalid={messageBad || undefined}
                />
                {messageBad && (
                  <p className="tk-hint is-err"><Icon name="alert" size={14} /> Please add a short message.</p>
                )}
              </div>

              <button className="tk-btn tk-btn--purple tk-btn--lg tk-btn--block" type="submit" disabled={!canSend}>
                Send message <Icon name="arrowRight" />
              </button>
              {!canSend && (
                <p className="tk-hint">
                  Enter a valid email and a message to enable sending. Submitting opens your email
                  app with the message ready to go.
                </p>
              )}
            </form>
          </div>
        </div>

        <aside className="ctx-side">
          <a className="ctx-mail" href={`mailto:${SUPPORT_EMAIL}`}>
            <span className="tk-mono">Email us</span>
            <strong>{SUPPORT_EMAIL}</strong>
            <span className="ctx-mail-go" aria-hidden="true"><Icon name="arrowRight" size={20} /></span>
          </a>

          <section className="ctx-help" aria-labelledby="ctx-help">
            <h2 className="tk-mono ctx-help-title" id="ctx-help">What we can help with</h2>
            <ul>
              <li>
                <span className="ctx-help-ic" aria-hidden="true"><Icon name="ticket" size={18} /></span>
                <span><strong>Buyer support</strong> — trouble paying, a ticket that didn&apos;t arrive, or a refund question.</span>
              </li>
              <li>
                <span className="ctx-help-ic" aria-hidden="true"><Icon name="briefcase" size={18} /></span>
                <span><strong>Organizer help</strong> — setting up events, ticket types, scanning at the gate or withdrawing earnings.</span>
              </li>
              <li>
                <span className="ctx-help-ic" aria-hidden="true"><Icon name="users" size={18} /></span>
                <span><strong>Partnerships</strong> — promoters, affiliates, venues and brands who want to work with us.</span>
              </li>
            </ul>
          </section>

          <p className="ctx-out">
            New here? Learn more <Link to="/about">about Tictify</Link>, or{" "}
            <Link to="/events">browse live events</Link>.
          </p>
        </aside>
      </div>
    </PubPage>
  );
}
