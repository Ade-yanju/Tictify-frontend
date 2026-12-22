/* ═══════════════════════════════════════════════════════════
   About.jsx — About Tictify
   Route: /about. Support contact: tictify@gmail.com
   Layout: display headline · "what it is" lead · two how-it-works
   ticket stubs (attending / organizing) · fee callout · what makes
   it different · mission · CTA band. Copy is unchanged.
   Styles: styles/info-pages.css (abx-)
═══════════════════════════════════════════════════════════ */
import { Link } from "react-router-dom";
import Icon from "../components/Icon";
import { PubHead, PubPage } from "../components/PublicDS";
import "../styles/info-pages.css";

const SUPPORT_EMAIL = "tictify@gmail.com";

const ATTEND = [
  <>Browse live events on the <Link to="/events">events page</Link> and open the one you want.</>,
  "Choose your ticket type — regular, VIP, early-bird, group or whatever the organizer has set up.",
  "Pay securely by card or bank transfer through Paystack. We never see or store your card details.",
  "Receive your unique QR-code ticket by email the moment payment is confirmed.",
  <>Show the QR code at the gate — it&apos;s scanned once, and you&apos;re in.</>,
];

const ORGANIZE = [
  "Create an event with your banner, details, date and venue.",
  "Set up ticket types and prices — including early-bird, group and discounted tickets.",
  "Sell online and share one link everywhere your audience already is.",
  "Track sales and revenue in real time as tickets go out.",
  "Scan guests in at the gate from any phone — no special hardware needed.",
  <>Withdraw your earnings to a Nigerian bank account whenever you&apos;re ready.</>,
];

const DIFFERENT = [
  { icon: "qr", title: "Secure QR entry", text: "single-use codes that stop duplicated and resold tickets at the door." },
  { icon: "trend", title: "Real-time sales", text: "watch tickets sell and revenue grow live, not after the event." },
  { icon: "bank", title: "Automatic payouts", text: "withdraw straight to your Nigerian bank account." },
  { icon: "percent", title: "Flexible pricing", text: "discount, early-bird and group tickets built in." },
  { icon: "users", title: "Promoter & affiliate tools", text: "let partners help you sell and earn a commission you control." },
];

function Steps({ items }) {
  return (
    <ol className="abx-steps">
      {items.map((t, i) => (
        <li key={i}>
          <span className="tk-mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
          <p>{t}</p>
        </li>
      ))}
    </ol>
  );
}

export default function About() {
  return (
    <PubPage className="abx-page">
      <PubHead
        kicker="About"
        title="Ticketing built for"
        accent="how Nigeria celebrates"
      >
        <a className="tk-btn tk-btn--ghost" href={`mailto:${SUPPORT_EMAIL}`}>
          <Icon name="mail" /> Questions? {SUPPORT_EMAIL}
        </a>
      </PubHead>

      {/* What it is */}
      <section className="abx-intro" aria-labelledby="abx-what">
        <h2 className="pub-h2" id="abx-what">What Tictify is</h2>
        <div className="abx-intro-text">
          <p className="abx-big">
            Tictify is a Nigerian event ticketing platform that connects the people who throw
            events with the people who show up for them.
          </p>
          <p>
            Organizers use Tictify to publish an event and sell tickets online in minutes;
            attendees use it to discover what&apos;s happening, pay securely, and walk in with a
            ticket that actually works. Every ticket we issue is a unique QR code, delivered
            straight to your email, that is scanned once at the gate — no paper stubs to lose, no
            screenshots to forge, no long queues to stand in.
          </p>
          <p>
            We built Tictify because buying and selling tickets in Nigeria should be as simple as
            sending a message. Whether it&apos;s a detty-December concert, a campus night, a
            comedy show, a wedding after-party or a music festival, the flow should be clear, the
            payment should be trusted, and the money should reach the organizer&apos;s bank
            account without drama.
          </p>
        </div>
      </section>

      {/* Who it's for */}
      <section className="abx-who" aria-labelledby="abx-who">
        <p className="tk-mono abx-label" id="abx-who">Who it&apos;s for</p>
        <p>
          Tictify is for <strong>event organizers</strong> putting on parties, concerts,
          festivals, campus events, comedy nights, shows and everything in between — and for the{" "}
          <strong>attendees</strong> across Nigeria who want a safe, straightforward way to buy
          their spot. If you host events or you love going to them, Tictify was made with you in
          mind.
        </p>
      </section>

      {/* How it works */}
      <div className="abx-how">
        <section className="tk-form-ticket abx-card" aria-labelledby="abx-attend">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">If you&apos;re attending</span>
            <Icon name="ticket" size={20} />
          </div>
          <div className="tk-form-ticket__body">
            <h2 id="abx-attend">How it works</h2>
            <p className="tk-form-ticket__sub">Buying a ticket takes a couple of minutes and no account setup:</p>
            <Steps items={ATTEND} />
          </div>
        </section>

        <section className="tk-form-ticket abx-card is-org" aria-labelledby="abx-org">
          <div className="tk-form-ticket__head">
            <span className="tk-mono">If you&apos;re organizing</span>
            <Icon name="briefcase" size={20} />
          </div>
          <div className="tk-form-ticket__body">
            <h2 id="abx-org">How it works</h2>
            <p className="tk-form-ticket__sub">Everything you need to run ticketing lives in one dashboard:</p>
            <Steps items={ORGANIZE} />
            <p className="abx-fee">
              <Icon name="wallet" size={18} />
              <span>
                Importantly, organizers keep the full ticket price they set. Tictify&apos;s service
                fee (₦50 + 2% of the ticket subtotal) and the payment-processing fee are added on top
                at checkout and paid by the guest,
                so the price you set is the amount that reaches your wallet.
              </span>
            </p>
          </div>
        </section>
      </div>

      {/* What makes it different */}
      <section className="abx-diff" aria-labelledby="abx-diff">
        <h2 className="pub-h2" id="abx-diff">What makes Tictify different</h2>
        <ul className="abx-diff-grid">
          {DIFFERENT.map((d) => (
            <li key={d.title}>
              <span className="abx-diff-ic" aria-hidden="true"><Icon name={d.icon} size={22} /></span>
              <strong>{d.title}</strong>
              <p>{d.text.charAt(0).toUpperCase() + d.text.slice(1)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Mission */}
      <section className="abx-mission" aria-labelledby="abx-mission">
        <p className="tk-mono abx-label" id="abx-mission">Our mission</p>
        <blockquote className="tk-display">
          We&apos;re on a simple mission: to make event ticketing simple, secure and affordable
          for Nigerian event culture — so organizers can focus on the show and guests can focus
          on <span className="tk-accent">the moment.</span>
        </blockquote>
      </section>

      {/* CTA */}
      <section className="abx-cta" aria-labelledby="abx-cta">
        <div>
          <h2 className="pub-h2" id="abx-cta">Ready to get started?</h2>
          <p>
            <Link to="/events">Browse events</Link> to find your next night out, or{" "}
            <Link to="/contact">get in touch</Link> if you&apos;d like to sell with
            us. You can also read our{" "}
            <Link to="/terms">Terms of Service</Link>,{" "}
            <Link to="/privacy">Privacy Policy</Link> and{" "}
            <Link to="/refunds">Refunds &amp; Cancellations</Link> policy.
          </p>
        </div>
        <div className="abx-cta-actions">
          <Link className="tk-btn tk-btn--paper tk-btn--lg" to="/events">Browse events <Icon name="arrowRight" /></Link>
          <Link className="tk-btn tk-btn--ghost tk-btn--lg" to="/contact">Sell with us</Link>
        </div>
      </section>
    </PubPage>
  );
}
