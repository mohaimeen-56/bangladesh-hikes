import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";

import { useMe } from "../lib/queries";

const LINKS = [
  { to: "/trails", label: "Trails" },
  { to: "/departures", label: "Departures" },
  { to: "/gallery", label: "Gallery" },
  { to: "/stories", label: "Stories" },
  { to: "/beyond", label: "Beyond Bangladesh" },
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function Nav() {
  const { data: user } = useMe();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  // These pages open on a light panel, so the nav needs its own background from the start.
  const lightTop = /^\/(signin|signup|verify-email|forgot-password|reset-password|admin|book\/)/.test(pathname);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`nav ${scrolled || open || lightTop ? "nav-solid" : ""}`}>
      <div className="nav-inner wrap">
        <Link to="/" className="nav-logo" aria-label="Bangladesh Hikes home">
          <img src="/brand/logo-horizontal-cream.svg" alt="" width="150" height="54" />
        </Link>

        <nav className="nav-links" aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="nav-actions">
          {user ? (
            <Link to="/account" className="nav-user" aria-label={`Your account, ${user.name}`}>
              {user.avatar_url ? <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" /> : <span>{initials(user.name)}</span>}
            </Link>
          ) : (
            <Link to="/signin" className="nav-signin">
              Sign in
            </Link>
          )}
          <Link to="/departures" className="btn btn-go btn-sm nav-book">
            Book a trail
          </Link>
          <button
            type="button"
            className="nav-burger"
            aria-expanded={open}
            aria-controls="nav-sheet"
            onClick={() => setOpen((o) => !o)}
          >
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
            <span aria-hidden="true" />
            <span aria-hidden="true" />
          </button>
        </div>
      </div>

      <div id="nav-sheet" className={`nav-sheet ${open ? "is-open" : ""}`} hidden={!open}>
        <nav aria-label="Main mobile" className="wrap">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className="nav-sheet-link">
              {l.label}
            </NavLink>
          ))}
          <div className="nav-sheet-foot">
            {user ? (
              <Link to="/account" className="btn btn-ghost">
                Your account
              </Link>
            ) : (
              <Link to="/signin" className="btn btn-ghost">
                Sign in
              </Link>
            )}
            <Link to="/departures" className="btn btn-go">
              Book a trail
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}
