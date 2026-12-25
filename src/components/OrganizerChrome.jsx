import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "./Icon";
import OrganizerNotificationBell from "./OrganizerNotificationBell";
import { getUser, logout } from "../services/authService";
import BrandLogo from "./BrandLogo";

/* Organizer workspace chrome — "The Ticket".
   Desktop: an ink ticket-stub sidebar with a perforated edge.
   Phones: a slim topbar, a bottom tab bar for the five daily
   destinations, and a full-height "More" sheet for the rest. */

const NAV = [
  ["Overview", "/organizer/dashboard", "grid"],
  ["Create event", "/organizer/create-event", "plusCircle"],
  ["My events", "/organizer/events", "calendar"],
  ["Guests & invites", "/organizer/guests", "users"],
  ["Sales", "/organizer/sales", "bars"],
  ["Transactions", "/organizer/transactions", "ticket"],
  ["Scan tickets", "/organizer/scan/select", "qr"],
  ["Insights", "/organizer/insights", "trend"],
  ["Referrals", "/organizer/referrals", "share"],
  ["Withdraw", "/organizer/withdraw", "wallet"],
];

/* Bottom tab bar on phones (the rest live under "More"). */
const TABS = [
  ["Home", "/organizer/dashboard", "grid"],
  ["Events", "/organizer/events", "calendar"],
  ["Scan", "/organizer/scan/select", "qr"],
  ["Sales", "/organizer/sales", "bars"],
];

function initials(name = "Organizer") {
  return String(name || "Organizer")
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function isActive(active, path) {
  return active === path || active === path.split("/").filter(Boolean).pop();
}

const today = () =>
  new Date().toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

export default function OrganizerChrome({
  active,
  children,
  legacyPrefix = "orgx",
  onLogout,
  title,
  subtitle,
}) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState(() => getUser() || {});

  useEffect(() => {
    const syncUser = () => setUser(getUser() || {});
    syncUser();
    window.addEventListener("tictify:user-updated", syncUser);
    window.addEventListener("storage", syncUser);
    return () => {
      window.removeEventListener("tictify:user-updated", syncUser);
      window.removeEventListener("storage", syncUser);
    };
  }, []);

  // The workspace is a light surface: paint html/body to match, so
  // overscroll, notches and any stray gap never show the dark site ink.
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("surface-light");
    return () => root.classList.remove("surface-light");
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const go = (path) => {
    setMenuOpen(false);
    navigate(path);
  };

  const signOut = () => {
    (onLogout || logout)();
    navigate("/login", { replace: true });
  };

  const item = ([label, path, icon], index) => (
    <button
      type="button"
      className={`orgx-nav-item ${isActive(active, path) ? "is-active" : ""}`}
      aria-current={isActive(active, path) ? "page" : undefined}
      key={path}
      onClick={() => go(path)}
    >
      <span className="orgx-nav-no">{String(index + 1).padStart(2, "0")}</span>
      <Icon name={icon} size={17} />
      <span className="orgx-nav-text">{label}</span>
    </button>
  );

  const nav = (mobile = false) => (
    <nav className={`orgx-nav ${mobile ? "is-mobile" : ""}`} aria-label="Organizer">
      <p className="orgx-nav-label">Workspace</p>
      {NAV.slice(0, 5).map((entry, i) => item(entry, i))}
      <p className="orgx-nav-label orgx-nav-label-lower">Manage &amp; grow</p>
      {NAV.slice(5).map((entry, i) => item(entry, i + 5))}
    </nav>
  );

  const firstName = user?.name?.split(" ")[0] || "organizer";
  const moreActive = !TABS.some(([, path]) => isActive(active, path));

  return (
    <div className={`orgx-shell ${legacyPrefix}-shell`}>
      <aside className="orgx-sidebar">
        <button type="button" className="orgx-brand" onClick={() => go("/organizer/dashboard")} aria-label="Tictify home">
          <BrandLogo alt="Tictify" className="orgx-brand-logo" />
        </button>
        <p className="orgx-brand-tag">Organizer · Admit one</p>

        <button type="button" className="orgx-cta" onClick={() => go("/organizer/create-event")}>
          <span className="orgx-cta-k">New</span>
          <span className="orgx-cta-t">Create event</span>
          <Icon name="arrowRight" size={16} />
        </button>

        {nav()}

        <div className="orgx-side-foot">
          <button type="button" className="orgx-side-user" onClick={() => go("/organizer/profile")}>
            <span className="orgx-user-avatar">{user?.avatar ? <img src={user.avatar} alt="" /> : initials(user?.name)}</span>
            <span className="orgx-side-user-text">
              <strong>{user?.name || "Organizer"}</strong>
              <small>View profile</small>
            </span>
          </button>
          <button type="button" className="orgx-logout" onClick={signOut}>
            <Icon name="signOut" size={16} />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <div className="orgx-workspace">
        <header className="orgx-topbar">
          <button type="button" className="orgx-mobile-brand" onClick={() => go("/organizer/dashboard")} aria-label="Tictify home">
            <span className="orgx-mobile-mark"><Icon name="ticket" size={15} /></span>
            <span>Tictify</span>
          </button>
          <div className="orgx-topbar-title">
            <span className="orgx-topbar-eyebrow">{today()}</span>
            <strong>Welcome back, {firstName}</strong>
          </div>
          <div className="orgx-topbar-actions">
            <label className="orgx-search">
              <Icon name="search" size={15} />
              <input aria-label="Search workspace" placeholder="Search" />
              <kbd>⌘ K</kbd>
            </label>
            <OrganizerNotificationBell />
            <button type="button" className="orgx-user-chip" onClick={() => go("/organizer/profile")}>
              <span className="orgx-user-avatar">{user?.avatar ? <img src={user.avatar} alt="" /> : initials(user?.name)}</span>
              <strong>{user?.name || "Organizer"}</strong>
            </button>
          </div>
        </header>

        <div
          className={`orgx-mobile-drawer ${menuOpen ? "is-open" : ""}`}
          aria-hidden={!menuOpen}
          inert={!menuOpen}
        >
          <div className="orgx-drawer-head">
            <span className="orgx-drawer-k">Menu</span>
            <button type="button" className="orgx-drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              <Icon name="close" size={18} />
            </button>
          </div>
          <button type="button" className="orgx-cta" onClick={() => go("/organizer/create-event")}>
            <span className="orgx-cta-k">New</span>
            <span className="orgx-cta-t">Create event</span>
            <Icon name="arrowRight" size={16} />
          </button>
          {nav(true)}
          <button type="button" className="orgx-nav-item" onClick={() => go("/organizer/profile")}>
            <span className="orgx-nav-no">11</span>
            <Icon name="user" size={17} />
            <span className="orgx-nav-text">Profile</span>
          </button>
          <button type="button" className="orgx-logout" onClick={signOut}>
            <Icon name="signOut" size={16} />
            <span>Log out</span>
          </button>
        </div>

        <main className={`orgx-main ${legacyPrefix}-main`}>
          {title && (
            <header className="orgx-page-intro">
              <p className="orgx-page-kicker">Organizer workspace</p>
              <h1 className="orgx-page-title">{title}</h1>
              {subtitle && <p className="orgx-page-subtitle">{subtitle}</p>}
            </header>
          )}
          {children}
        </main>

        <nav className="orgx-tabbar" aria-label="Quick navigation">
          {TABS.map(([label, path, icon]) => (
            <button
              type="button"
              key={path}
              className={`orgx-tab ${isActive(active, path) && !menuOpen ? "is-active" : ""}`}
              aria-current={isActive(active, path) ? "page" : undefined}
              onClick={() => go(path)}
            >
              <Icon name={icon} size={19} />
              <span>{label}</span>
            </button>
          ))}
          <button
            type="button"
            className={`orgx-tab ${menuOpen || moreActive ? "is-active" : ""}`}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="orgx-tab-more" aria-hidden="true"><i /><i /><i /></span>
            <span>More</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
