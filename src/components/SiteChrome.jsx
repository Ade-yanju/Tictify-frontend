/* ═══════════════════════════════════════════════════════════
   SiteChrome — the public header and footer from the homepage,
   shared by every public page so the whole site reads as one
   product. Styles: styles/tictify-ticket.css (tk- classes).
   Wrap the page in `tk-scope` (or `tk-page`) for the tokens;
   SiteHeader/SiteFooter add tk-scope themselves so they also
   work inside pages that still use their own CSS.
═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "../styles/tictify-ticket.css";
import BrandLogo from "./BrandLogo";

const logo = "/logo.png";

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/* Scroll to a homepage section; from another page, go home first. */
function useSectionNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (id) => {
    if (pathname === "/") {
      document.getElementById(id)?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
    } else {
      navigate(`/#${id}`);
    }
  };
}

export function SiteHeader() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const toSection = useSectionNav();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const section = (id) => {
    setOpen(false);
    toSection(id);
  };
  const go = (path) => {
    setOpen(false);
    navigate(path);
  };

  const links = [
    { label: "Events", path: "/events", onClick: () => go("/events") },
    { label: "How it works", onClick: () => section("how") },
    { label: "Pricing", onClick: () => section("pricing") },
    { label: "Find my tickets", path: "/my-tickets", onClick: () => go("/my-tickets") },
    { label: "Advertise", path: "/advertise", onClick: () => go("/advertise") },
  ];
  const current = (l) => (l.path && pathname.startsWith(l.path) ? "page" : undefined);

  return (
    <header className={`tk-scope tk-header ${scrolled || open ? "is-scrolled" : ""}`}>
      <div className="tk-wrap tk-nav">
        <button
          className="tk-logo-btn"
          onClick={() => (pathname === "/" ? section("home") : go("/"))}
          aria-label="Tictify home"
        >
          <BrandLogo src={logo} alt="Tictify" className="tk-logo" width="113" height="36" />
        </button>

        <nav className="tk-links" aria-label="Primary">
          {links.map((l) => (
            <button key={l.label} className="tk-link" aria-current={current(l)} onClick={l.onClick}>
              {l.label}
            </button>
          ))}
          <button className="tk-btn tk-btn--ghost" onClick={() => go("/login")}>
            Organizer login
          </button>
          <button className="tk-btn tk-btn--purple" onClick={() => go("/register")}>
            Sell tickets
          </button>
        </nav>

        <button
          className={`tk-burger ${open ? "is-open" : ""}`}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="tk-drawer"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>

      <div id="tk-drawer" className={`tk-drawer ${open ? "is-open" : ""}`}>
        {links.map((l) => (
          <button key={l.label} className="tk-link" aria-current={current(l)} onClick={l.onClick}>
            {l.label}
          </button>
        ))}
        <div className="tk-drawer-cta">
          <button className="tk-btn tk-btn--ghost tk-btn--block" onClick={() => go("/login")}>
            Organizer login
          </button>
          <button className="tk-btn tk-btn--purple tk-btn--block" onClick={() => go("/register")}>
            Sell tickets
          </button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const navigate = useNavigate();
  const toSection = useSectionNav();

  return (
    <footer className="tk-scope tk-footer">
      <div className="tk-wrap">
        <div className="tk-footer__grid">
          <div className="tk-footer__brand">
            <BrandLogo src={logo} alt="Tictify" className="tk-logo" width="113" height="36" />
            <p>Event ticketing for organizers and guests who want the door to just work.</p>
          </div>
          <div className="tk-footer__col">
            <h4>Guests</h4>
            <button onClick={() => navigate("/events")}>Find an event</button>
            <button onClick={() => navigate("/my-tickets")}>Find my tickets</button>
            <button onClick={() => toSection("guests")}>How buying works</button>
            <button onClick={() => navigate("/affiliate")}>Become an affiliate</button>
          </div>
          <div className="tk-footer__col">
            <h4>Organizers</h4>
            <button onClick={() => navigate("/register")}>Create an event</button>
            <button onClick={() => navigate("/login")}>Organizer login</button>
            <button onClick={() => toSection("organizers")}>How selling works</button>
            <button onClick={() => navigate("/campusambassadors")}>Become a Campus Partner</button>
          </div>
          <div className="tk-footer__col">
            <h4>Company</h4>
            <button onClick={() => toSection("pricing")}>Pricing</button>
            <button onClick={() => navigate("/about")}>About</button>
            <button onClick={() => navigate("/contact")}>Contact</button>
            <button onClick={() => navigate("/advertise")}>Advertise with us</button>
            <button onClick={() => navigate("/feedback")}>Feedback</button>
            <button onClick={() => navigate("/gate/login")}>Gate staff login</button>
            <a href="/blog">Blog</a>
          </div>
        </div>

        <div className="tk-footer__legal">
          <button onClick={() => navigate("/terms")}>Terms of Service</button>
          <button onClick={() => navigate("/privacy")}>Privacy Policy</button>
          <button onClick={() => navigate("/refunds")}>Refunds</button>
          <a href="mailto:tictify@gmail.com">tictify@gmail.com</a>
        </div>
        <div className="tk-footer__bottom">
          <p>
            © {new Date().getFullYear()} Tictify. All rights reserved. · Tictify Nigeria Limited (Company Registration No. 9279658)
          </p>
          <p className="tk-mono" style={{ fontSize: 12 }}>Built for events across Nigeria</p>
        </div>
      </div>
    </footer>
  );
}
