import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "./Icon";
import { getUser, logout } from "../services/authService";
import BrandLogo from "./BrandLogo";

/* Admin control room chrome. Same frame as the organizer workspace
   (styles/organizer-exact.css, orgx-*): an ink ticket-stub sidebar on
   desktop; on phones a slim topbar, a bottom tab bar for the daily
   destinations and a full-height "More" sheet for everything else. */

const GROUPS = [
  ["Overview", [["Dashboard", "/admin/dashboard", "grid"]]],
  ["Operations", [
    ["Events", "/admin/events", "calendar"],
    ["Organizers", "/admin/organizers", "users"],
    ["Withdrawals", "/admin/withdrawals", "wallet"],
    ["Installment plans", "/admin/installments", "clock"],
  ]],
  ["Finance & reports", [
    ["Analytics", "/admin/sales", "trend"],
    ["Daily reports", "/admin/daily-report", "book"],
    ["Paystack activity", "/admin/paystack-activity", "card"],
  ]],
  ["Community", [
    ["Ambassadors", "/admin/ambassadors", "graduation"],
    ["Affiliates", "/admin/affiliates", "share"],
    ["Feedback", "/admin/feedback", "chat"],
  ]],
  ["Marketing", [
    ["Ads (pop-ups)", "/admin/ads", "image"],
    ["Billboard bookings", "/admin/billboard", "trend"],
    ["Advert revenue", "/admin/ad-revenue", "coins"],
  ]],
];

/* Flat running number per link (01, 02 …) across all groups. */
const NUMBER = Object.fromEntries(GROUPS.flatMap(([, links]) => links).map(([, path], i) => [path, String(i + 1).padStart(2, "0")]));

const TABS = [
  ["Home", "/admin/dashboard", "grid"],
  ["Events", "/admin/events", "calendar"],
  ["Payouts", "/admin/withdrawals", "wallet"],
  ["Analytics", "/admin/sales", "trend"],
];

const initials = (name = "Admin") =>
  String(name || "Admin").split(" ").filter(Boolean).map((p) => p[0]).join("").slice(0, 2).toUpperCase();

const today = () =>
  new Date().toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

export default function AdminChrome({ active, children, onLogout }) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [user] = useState(() => getUser() || {});

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("surface-light");
    return () => root.classList.remove("surface-light");
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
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

  const nav = (mobile = false) => (
      <nav className={`orgx-nav ${mobile ? "is-mobile" : ""}`} aria-label="Admin">
        {GROUPS.map(([label, links], gi) => (
          <div key={label} className="adx-group">
            <p className={`orgx-nav-label ${gi ? "orgx-nav-label-lower" : ""}`}>{label}</p>
            {links.map(([text, path, icon]) => {
              const on = active === path;
              return (
                <button
                  type="button"
                  key={path}
                  className={`orgx-nav-item ${on ? "is-active" : ""}`}
                  aria-current={on ? "page" : undefined}
                  onClick={() => go(path)}
                >
                  <span className="orgx-nav-no">{NUMBER[path]}</span>
                  <Icon name={icon} size={17} />
                  <span className="orgx-nav-text">{text}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
  );

  const firstName = user?.name?.split(" ")[0] || "admin";
  const moreActive = !TABS.some(([, path]) => active === path);

  return (
    <div className="orgx-shell adx-shell">
      <aside className="orgx-sidebar">
        <button type="button" className="orgx-brand" onClick={() => go("/admin/dashboard")} aria-label="Admin home">
          <BrandLogo alt="Tictify" className="orgx-brand-logo" />
        </button>
        <p className="orgx-brand-tag">Admin · Control room</p>

        <button type="button" className="orgx-cta" onClick={() => go("/admin/withdrawals")}>
          <span className="orgx-cta-k">Queue</span>
          <span className="orgx-cta-t">Review payouts</span>
          <Icon name="arrowRight" size={16} />
        </button>

        {nav()}

        <div className="orgx-side-foot">
          <div className="orgx-side-user adx-user">
            <span className="orgx-user-avatar">{initials(user?.name)}</span>
            <span className="orgx-side-user-text">
              <strong>{user?.name || "Admin"}</strong>
              <small>Administrator</small>
            </span>
          </div>
          <button type="button" className="orgx-logout" onClick={signOut}>
            <Icon name="signOut" size={16} />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      <div className="orgx-workspace">
        <header className="orgx-topbar">
          <button type="button" className="orgx-mobile-brand" onClick={() => go("/admin/dashboard")} aria-label="Admin home">
            <span className="orgx-mobile-mark"><Icon name="shield" size={15} /></span>
            <span>Admin</span>
          </button>
          <div className="orgx-topbar-title">
            <span className="orgx-topbar-eyebrow">{today()} · Control room</span>
            <strong>Welcome back, {firstName}</strong>
          </div>
          <div className="orgx-topbar-actions">
            <span className="adx-role">Admin</span>
            <span className="orgx-user-chip adx-chip">
              <span className="orgx-user-avatar">{initials(user?.name)}</span>
              <strong>{user?.name || "Admin"}</strong>
            </span>
          </div>
        </header>

        <div className={`orgx-mobile-drawer ${menuOpen ? "is-open" : ""}`} aria-hidden={!menuOpen} inert={!menuOpen}>
          <div className="orgx-drawer-head">
            <span className="orgx-drawer-k">Menu</span>
            <button type="button" className="orgx-drawer-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              <Icon name="close" size={18} />
            </button>
          </div>
          <button type="button" className="orgx-cta" onClick={() => go("/admin/withdrawals")}>
            <span className="orgx-cta-k">Queue</span>
            <span className="orgx-cta-t">Review payouts</span>
            <Icon name="arrowRight" size={16} />
          </button>
          {nav(true)}
          <button type="button" className="orgx-logout" onClick={signOut}>
            <Icon name="signOut" size={16} />
            <span>Log out</span>
          </button>
        </div>

        <main className="orgx-main adx-main">{children}</main>

        <nav className="orgx-tabbar" aria-label="Quick navigation">
          {TABS.map(([label, path, icon]) => (
            <button
              type="button"
              key={path}
              className={`orgx-tab ${active === path && !menuOpen ? "is-active" : ""}`}
              aria-current={active === path ? "page" : undefined}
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
