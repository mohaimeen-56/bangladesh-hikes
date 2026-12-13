import { Link } from "react-router";

import { Topo } from "./Topo";
import { WaitlistForm } from "./WaitlistForm";

const SOCIAL = [
  { label: "Facebook", href: "https://facebook.com/", d: "M14 8h3V4h-3c-2.8 0-4.5 1.8-4.5 4.6V11H7v4h2.5v9h4v-9H17l.5-4h-4V8.8c0-.5.3-.8.5-.8z" },
  { label: "Instagram", href: "https://instagram.com/", d: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm5 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm5.2-1.6a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" },
  { label: "TikTok", href: "https://tiktok.com/", d: "M16.5 3c.4 2.3 1.9 3.8 4.2 4v3.3a8 8 0 0 1-4.1-1.2v6.3a5.9 5.9 0 1 1-5.9-5.9h.6v3.4a2.6 2.6 0 1 0 2 2.5V3z" },
  { label: "YouTube", href: "https://youtube.com/", d: "M22 8.2a3 3 0 0 0-2.1-2.1C18 5.6 12 5.6 12 5.6s-6 0-7.9.5A3 3 0 0 0 2 8.2 31 31 0 0 0 1.6 12 31 31 0 0 0 2 15.8a3 3 0 0 0 2.1 2.1c1.9.5 7.9.5 7.9.5s6 0 7.9-.5a3 3 0 0 0 2.1-2.1c.4-1.2.4-3.8.4-3.8s0-2.6-.4-3.8zM10 15V9l5.2 3z" },
];

export function Footer() {
  return (
    <footer className="footer">
      <Topo seed={31} peaks={4} className="footer-topo" />
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <img src="/brand/logo-stacked-cream.svg" alt="Bangladesh Hikes" width="300" height="137" loading="lazy" />
          <p className="muted">Small-group treks from the hill tracts to the mangroves. Based in Dhaka.</p>
        </div>

        <div className="footer-news">
          <h2 className="footer-title">Trip letters</h2>
          <p className="muted">New departures, early-bird seats and photos from the last trip. About twice a month.</p>
          <WaitlistForm destination="newsletter" label="Your email for trip letters" button="Subscribe" done="You're subscribed. The next letter is on its way." />
        </div>

        <nav className="footer-links" aria-label="Footer">
          <h2 className="footer-title">Explore</h2>
          <Link to="/trails">All trails</Link>
          <Link to="/departures">Departures calendar</Link>
          <Link to="/gallery">Gallery</Link>
          <Link to="/stories">Trip stories</Link>
          <Link to="/reviews">Reviews</Link>
        </nav>

        <nav className="footer-links" aria-label="Company">
          <h2 className="footer-title">Company</h2>
          <Link to="/about">About and contact</Link>
          <Link to="/about#faq">Questions</Link>
          <Link to="/beyond">Beyond Bangladesh</Link>
          <Link to="/account">Your account</Link>
        </nav>
      </div>

      <div className="wrap footer-base">
        <ul className="footer-social" aria-label="Bangladesh Hikes on social media">
          {SOCIAL.map((s) => (
            <li key={s.label}>
              <a href={s.href} target="_blank" rel="noreferrer noopener" aria-label={s.label}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d={s.d} fill="currentColor" />
                </svg>
              </a>
            </li>
          ))}
        </ul>
        <p className="muted">© {new Date().getFullYear()} Bangladesh Hikes</p>
      </div>
    </footer>
  );
}
