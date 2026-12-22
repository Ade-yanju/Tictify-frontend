/* ═══════════════════════════════════════════════════════════
   Legal.jsx — Terms · Privacy · Refunds
   Routes: /legal (+ /terms, /privacy, /refunds aliases scroll
   to their section). Support contact: tictify@gmail.com
   Layout: display headline, sticky ticket-stub index on the left,
   the document on paper on the right. Copy is unchanged.
   Styles: styles/info-pages.css (lgx-)
═══════════════════════════════════════════════════════════ */
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import Icon from "../components/Icon";
import { PubHead, PubPage } from "../components/PublicDS";
import "../styles/info-pages.css";

const SUPPORT_EMAIL = "tictify@gmail.com";

const TOC = [
  { id: "terms", label: "Terms of Service", icon: "book" },
  { id: "privacy", label: "Privacy Policy", icon: "shield" },
  { id: "refunds", label: "Refunds & Cancellations", icon: "wallet" },
  { id: "contact", label: "Contact", icon: "mail" },
];

export default function Legal() {
  const { pathname } = useLocation();

  /* /terms, /privacy, /refunds land on their section */
  useEffect(() => {
    const map = { "/terms": "terms", "/privacy": "privacy", "/refunds": "refunds" };
    const target = map[pathname];
    if (target) {
      setTimeout(
        () => document.getElementById(target)?.scrollIntoView({ behavior: "smooth" }),
        60,
      );
    }
  }, [pathname]);

  const jump = (id) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <PubPage className="lgx-page">
      <PubHead
        kicker="Legal · Last updated July 2026"
        title="The fine print"
        accent="in plain language"
      >
        <a className="tk-btn tk-btn--ghost" href={`mailto:${SUPPORT_EMAIL}`}>
          <Icon name="mail" /> {SUPPORT_EMAIL}
        </a>
      </PubHead>

      <div className="lgx-layout">
        <nav className="lgx-toc" aria-label="On this page">
          <p className="tk-mono lgx-toc-label">On this page</p>
          {TOC.map((t, i) => (
            <button key={t.id} type="button" onClick={() => jump(t.id)}>
              <span className="tk-mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <Icon name={t.icon} size={16} />
              {t.label}
            </button>
          ))}
        </nav>

        <article className="lgx-doc">
        {/* ═══════════ TERMS ═══════════ */}
        <section id="terms" className="lg2-section">
          <h2>Terms of Service</h2>

          <h3>1. Who we are</h3>
          <p>
            Tictify (&quot;Tictify&quot;, &quot;we&quot;, &quot;us&quot;) operates an online event
            ticketing platform at tictify.ng that lets event organizers create and sell tickets,
            and lets guests discover events and buy tickets with secure QR-code entry. By creating
            an account or buying a ticket, you agree to these terms.
          </p>

          <h3>2. Accounts</h3>
          <p>
            Organizers, affiliates and campus partners must provide accurate details and keep
            their login credentials safe — you are responsible for activity on your account.
            You must be legally able to enter contracts to sell tickets. We may suspend accounts
            that break these terms, attempt fraud, or abuse the platform.
          </p>

          <h3>3. Tickets &amp; entry</h3>
          <p>
            A ticket is a licence to attend the organizer&apos;s event, issued as a unique,
            single-use QR code (group tickets admit the stated number of guests). Duplicated or
            resold QR codes may be refused entry. The organizer — not Tictify — is responsible
            for the event itself: the venue, lineup, safety, age limits and delivery of what was
            advertised.
          </p>

          <h3>4. Fees</h3>
          <p>
            Ticket buyers pay the ticket price plus a Tictify service fee of ₦50 + 2% of the ticket
            subtotal and a payment-processing fee — every fee is itemized at checkout before payment.
            Organizers receive the full
            ticket price. Withdrawals to bank accounts carry a small bank-transfer fee shown
            before the request is confirmed. Affiliate membership costs a one-time fee shown at
            signup. All fees are stated in Nigerian Naira (₦).
          </p>

          <h3>5. Payments &amp; payouts</h3>
          <p>
            Payments are processed by Paystack; Tictify never sees or stores your card details.
            Organizer revenue accrues to a platform wallet and is paid out to Nigerian bank
            accounts on request, subject to review. We may hold or reverse wallet balances where
            fraud, chargebacks or event cancellation require it.
          </p>

          <h3>6. Affiliates, partners &amp; commissions</h3>
          <p>
            Affiliates earn the commission percentage set by the organizer on events that allow
            affiliate promotion. Campus Partners earn a commission from Tictify&apos;s own service
            fee. Commissions accrue only on genuine, completed sales; we may withhold or reverse
            commissions arising from fraud, self-purchases, refunded orders or manipulation, and
            may revoke partner or affiliate accounts that abuse the programme.
          </p>

          <h3>7. Acceptable use</h3>
          <p>
            No unlawful events or content, no misleading event listings, no infringing images,
            no attempts to bypass fees, scrape the platform, or interfere with its operation.
            Organizers confirm they hold the rights to any banner or artwork they upload.
          </p>

          <h3>8. Liability</h3>
          <p>
            Tictify provides the ticketing technology &quot;as is&quot;. To the fullest extent the
            law allows, we are not liable for the conduct of organizers or guests, for events
            being changed, postponed or cancelled, or for indirect losses. Our total liability
            for any claim is limited to the fees Tictify earned on the transaction concerned.
            Nothing here excludes liability that cannot be excluded under Nigerian law.
          </p>

          <h3>9. Changes &amp; governing law</h3>
          <p>
            We may update these terms as the platform evolves; the latest version always lives on
            this page with its date above. Material changes will be highlighted on the site.
            These terms are governed by the laws of the Federal Republic of Nigeria.
          </p>
        </section>

        {/* ═══════════ PRIVACY ═══════════ */}
        <section id="privacy" className="lg2-section">
          <h2>Privacy Policy</h2>

          <h3>What we collect</h3>
          <p>
            <strong>Guests:</strong> name and email at checkout — used to issue your ticket, send
            it to your inbox, and let you retrieve it later. <strong>Organizers, affiliates and
            campus partners:</strong> name, email, and (for partners) university, WhatsApp number
            and application details. <strong>Payouts:</strong> the bank account details you
            provide for withdrawals. We never see or store card numbers — payment is handled
            end-to-end by Paystack.
          </p>

          <h3>How we use it</h3>
          <p>
            To run the platform: issuing tickets and QR codes, sending transactional emails
            (tickets, receipts, account emails), processing payouts and commissions, preventing
            fraud, and — only if you opt in — push notifications about new events. We use
            cookieless analytics to understand page traffic; it does not identify you.
          </p>

          <h3>Sharing</h3>
          <p>
            Organizers see the guest list (name, email, ticket type, entry status) for their own
            events only. Payment data flows through Paystack; emails are delivered through
            established email providers; images are hosted on Cloudinary. We never sell your
            personal data.
          </p>

          <h3>Retention &amp; your rights</h3>
          <p>
            We keep transaction records as required for accounting and fraud prevention. In line
            with the Nigeria Data Protection Act (NDPA), you may request a copy of your data, a
            correction, or deletion of your account by emailing{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the address on the
            account. We respond within 30 days.
          </p>
        </section>

        {/* ═══════════ REFUNDS ═══════════ */}
        <section id="refunds" className="lg2-section">
          <h2>Refunds &amp; Cancellations</h2>

          <h3>Cancelled events</h3>
          <p>
            If an event is cancelled, ticket sales stop immediately, QR codes are deactivated,
            and refunds of the full amount paid (including fees) are issued automatically to the
            original payment method. Bank processing typically takes 3–10 working days to
            reflect.
          </p>

          <h3>Change of mind</h3>
          <p>
            Tickets are generally non-refundable unless the organizer&apos;s own policy says
            otherwise or the event is cancelled or materially changed (for example a new date you
            cannot attend). For requests, contact the organizer first; if you cannot reach them,
            email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> with your payment
            reference (it starts with <code>TICTIFY-</code>) and we will help mediate.
          </p>

          <h3>Installment reservations</h3>
          <p>
            For installment purchases, the Tictify service fee is charged once and included in the
            ticket balance; Paystack&apos;s payment-processing fee is applied to each separate
            payment and shown before it is confirmed. The ticket remains reserved but no QR code
            is issued until the balance is complete. If the balance is not completed by the
            organizer&apos;s deadline, the reservation expires, the ticket is released, and all
            successful installment charges (including applicable processing fees) are refunded to
            the original payment method. Banks and card providers may take 3–10 working days to
            display the refund.
          </p>

          <h3>Duplicate or failed charges</h3>
          <p>
            If you were charged but did not receive a ticket, your payment is recoverable — email
            us with the payment reference and we will either complete the ticket or refund the
            charge. Duplicate charges for the same order are always refunded.
          </p>

          <h3>Affiliate membership</h3>
          <p>
            The affiliate joining fee is refundable within 7 days of payment if you have not yet
            generated any promotional links, and otherwise non-refundable.
          </p>
        </section>

        {/* ═══════════ CONTACT ═══════════ */}
        <section id="contact" className="lg2-section lg2-contact">
          <h2>Contact us</h2>
          <p>
            Support, refunds, data requests, partnerships — one inbox, real humans:
          </p>
          <a className="lg2-mail" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
          <p className="lg2-small">We aim to reply within 24–48 hours.</p>
        </section>
        </article>
      </div>
    </PubPage>
  );
}
