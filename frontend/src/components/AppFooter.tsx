import { Link, useLocation } from "react-router-dom";
import { APP_VERSION } from "../version";

const tabs = [
  { to: "/", label: "マップ", icon: "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3z M9 2v17M15 5v17" },
  { to: "/collection", label: "図鑑", icon: "M3 5h18v14H3z M7 10h10M7 14h4" },
  { to: "/ranking", label: "ランキング", icon: "M3 21V10h6v11M9 21V3h6v18M15 21V13h6v8M3 21h18" },
  { to: "/friends", label: "フレンド", icon: "M16 21v-2a7 6 0 0 0-14 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17 4q6 4 0 7M18 14q4 1 4 7" },
];

export default function AppFooter() {
  const { pathname } = useLocation();
  const section = pathname.split("/")[1].toLowerCase();
  const showNav = !["login", "signup", "onboarding"].includes(section);
  const activeTab = ["group", "u", "regions", "region"].includes(section)
    ? "/"
    : section === "serial-collection" ? "/collection" : "/" + section;

  return (
    <>
      {section && (
        <footer
          style={{
            textAlign: "center",
            fontSize: 12,
            opacity: 0.6,
            padding: "16px 0 24px",
            marginBottom: showNav ? "var(--nc-nav-height)" : 0,
          }}
        >
          {APP_VERSION}
        </footer>
      )}
      {showNav && (
        <nav className="nc-nav" aria-label="メインナビゲーション">
          {tabs.map(({ to, label, icon }) => (
            <Link
              key={to}
              to={to}
              aria-current={to === activeTab ? "page" : undefined}
              onClick={() => window.scrollTo(0, 0)}
            >
              <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={icon} />
              </svg>
              {label}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
