import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";

import { Field, FormError } from "../components/Field";
import { Img } from "../components/Img";
import { ReviewCard } from "../components/ReviewCard";
import { notConfiguredMessage, SOCIAL_GLYPHS, startSocial } from "../components/SocialButtons";
import { useToast } from "../components/Toast";
import { TrailCard } from "../components/TrailCard";
import { Empty, Loading } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { bdt, daysUntil, dateRange, plural } from "../lib/format";
import { useLogout, useMe, useMyBookings, useMyReviews, useProviders, useSetUser, useWishlist } from "../lib/queries";
import type { Booking, User } from "../lib/types";

const TABS = [
  { id: "trips", label: "Trips" },
  { id: "saved", label: "Saved trails" },
  { id: "reviews", label: "Reviews" },
  { id: "settings", label: "Settings" },
] as const;
type Tab = (typeof TABS)[number]["id"];

function BookingRow({ b }: { b: Booking }) {
  return (
    <li className={`trip trip-${b.status}`}>
      <Img id={b.departure.cover_media} alt="" sizes="160px" className="trip-img" />
      <div className="trip-body">
        <h3>
          <Link to={`/bookings/${b.ref}`} className="stretched">
            {b.departure.trail_name}
          </Link>
        </h3>
        <p className="muted">
          {dateRange(b.departure.start_date, b.departure.end_date)}, {plural(b.seats, "seat")}, {bdt(b.total_bdt)}
        </p>
      </div>
      <span className={`status status-${b.status}`}>{b.status === "pending" ? "Waiting for confirmation" : b.status === "confirmed" ? "Confirmed" : "Cancelled"}</span>
      <span className="trip-ref wide">{b.ref}</span>
    </li>
  );
}

function Trips() {
  const { data: bookings, isLoading } = useMyBookings();
  if (isLoading) return <Loading label="Loading your trips" />;
  if (!bookings?.length) {
    return (
      <Empty title="No trips yet">
        <p className="muted">Your tickets will appear here as soon as you book.</p>
        <Link to="/departures" className="btn btn-go">
          Find a departure
        </Link>
      </Empty>
    );
  }
  const upcoming = bookings.filter((b) => b.status !== "cancelled" && daysUntil(b.departure.end_date) >= 0);
  const rest = bookings.filter((b) => !upcoming.includes(b));
  return (
    <>
      {upcoming.length > 0 && (
        <section>
          <h2 className="block-title">Coming up</h2>
          <ul className="trip-list">{upcoming.map((b) => <BookingRow key={b.ref} b={b} />)}</ul>
        </section>
      )}
      {rest.length > 0 && (
        <section>
          <h2 className="block-title">Past and cancelled</h2>
          <ul className="trip-list">{rest.map((b) => <BookingRow key={b.ref} b={b} />)}</ul>
        </section>
      )}
    </>
  );
}

function Saved() {
  const { data: trails, isLoading } = useWishlist();
  if (isLoading) return <Loading label="Loading saved trails" />;
  if (!trails?.length) {
    return (
      <Empty title="Nothing saved yet">
        <p className="muted">Tap Save on any trail to keep it here.</p>
        <Link to="/trails" className="btn btn-ghost">
          Browse trails
        </Link>
      </Empty>
    );
  }
  return <div className="trail-grid">{trails.map((t) => <TrailCard key={t.slug} trail={t} />)}</div>;
}

function MyReviews() {
  const { data: reviews, isLoading } = useMyReviews();
  if (isLoading) return <Loading label="Loading your reviews" />;
  if (!reviews?.length) return <Empty title="You haven't reviewed a trail yet"><p className="muted">After a trip, open the trail page to write one.</p></Empty>;
  return <div className="review-columns">{reviews.map((r) => <ReviewCard key={r.id} review={r} />)}</div>;
}

function useAccountAction() {
  const setUser = useSetUser();
  const toast = useToast();
  return async (path: string, method: "POST" | "PATCH" | "DELETE", body: unknown, ok: string): Promise<boolean> => {
    try {
      const res = await api<{ user?: User }>(path, { method, body });
      if (res?.user) setUser(res.user);
      toast(ok);
      return true;
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "That didn't work. Try again.", "error");
      return false;
    }
  };
}

function Settings({ user }: { user: User }) {
  const act = useAccountAction();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const logout = useLogout();
  const { data: providers = [] } = useProviders();
  const [profile, setProfile] = useState({ name: user.name, phone: user.phone ?? "", marketing_opt_in: user.marketing_opt_in });
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [pwError, setPwError] = useState<string | null>(null);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    await act("/account", "PATCH", { name: profile.name, phone: profile.phone || null, marketing_opt_in: profile.marketing_opt_in }, "Profile saved");
  }

  async function saveEmail(e: FormEvent) {
    e.preventDefault();
    if (await act("/account/email", "POST", { email }, `Confirmation link sent to ${email}`)) setEmail("");
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    const body = user.has_password ? pw : { new_password: pw.new_password };
    if (await act("/account/password", "POST", body, user.has_password ? "Password changed. Other devices are signed out." : "Password set")) {
      setPw({ current_password: "", new_password: "" });
    }
  }

  async function signOutEverywhere() {
    try {
      await api("/auth/logout-all", { method: "POST" });
      qc.clear();
      navigate("/signin");
      toast("Signed out on every device");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn't sign out everywhere.", "error");
    }
  }

  return (
    <div className="settings">
      <form className="settings-block" onSubmit={saveProfile}>
        <h2 className="block-title">Profile</h2>
        <Field label="Name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} required minLength={2} />
        <Field label="Phone" type="tel" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} hint="Used to prefill bookings." />
        <label className="check">
          <input type="checkbox" checked={profile.marketing_opt_in} onChange={(e) => setProfile({ ...profile, marketing_opt_in: e.target.checked })} />
          <span>Send me trip letters with new departures.</span>
        </label>
        <button className="btn btn-go btn-sm" type="submit">
          Save profile
        </button>
      </form>

      <div className="settings-block">
        <h2 className="block-title">Email</h2>
        {user.email ? (
          <p>
            {user.email}{" "}
            {user.email_verified ? <span className="chip chip-neon">Confirmed</span> : <span className="chip chip-wine">Not confirmed</span>}
          </p>
        ) : (
          <p className="muted">You signed in without an email. Add one so we can send your tickets.</p>
        )}
        {user.email && !user.email_verified && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act("/auth/resend-verification", "POST", undefined, "New confirmation link sent")}>
            Resend confirmation link
          </button>
        )}
        <form onSubmit={saveEmail} className="inline-form">
          <Field label={user.email ? "Change email" : "Add email"} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <button className="btn btn-ghost btn-sm" type="submit">
            {user.email ? "Change email" : "Add email"}
          </button>
        </form>
      </div>

      <form className="settings-block" onSubmit={savePassword}>
        <h2 className="block-title">{user.has_password ? "Password" : "Set a password"}</h2>
        {!user.has_password && <p className="muted">Add a password to sign in with your email as well as your social account.</p>}
        {user.has_password && (
          <Field label="Current password" type="password" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} required />
        )}
        <Field label="New password" type="password" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} required minLength={8} hint="At least 8 characters, with a number or symbol." />
        <FormError message={pwError} />
        <button className="btn btn-go btn-sm" type="submit">
          {user.has_password ? "Change password" : "Set password"}
        </button>
      </form>

      <div className="settings-block">
        <h2 className="block-title">Sign-in methods</h2>
        <ul className="linked">
          {providers.map((p) => {
            const linked = user.providers.includes(p.name);
            return (
              <li key={p.name}>
                {SOCIAL_GLYPHS[p.name]}
                <span>{p.label}</span>
                {linked ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(`/account/providers/${p.name}`, "DELETE", undefined, `${p.label} unlinked`)}>
                    Unlink
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => (p.enabled ? startSocial(p.name, "/account?tab=settings") : toast(notConfiguredMessage(p), "info"))}
                  >
                    Link
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="settings-block">
        <h2 className="block-title">Sessions</h2>
        <div className="settings-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => logout.mutate(undefined, { onSuccess: () => navigate("/") })}>
            Sign out
          </button>
          <button type="button" className="btn btn-wine btn-sm" onClick={signOutEverywhere}>
            Sign out on every device
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Account() {
  const { data: user } = useMe();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const tab = (TABS.find((t) => t.id === params.get("tab"))?.id ?? "trips") as Tab;

  useEffect(() => {
    document.title = "Your account | Bangladesh Hikes";
  }, []);

  useEffect(() => {
    const via = params.get("signed_in");
    if (via) {
      toast(`Signed in with ${via.charAt(0).toUpperCase()}${via.slice(1)}`);
      setParams((p) => {
        const next = new URLSearchParams(p);
        next.delete("signed_in");
        return next;
      }, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user) return null;

  return (
    <div className="account">
      <header className="account-head">
        <div className="wrap account-head-inner">
          <div className="account-id">
            {user.avatar_url ? <img src={user.avatar_url} alt="" className="account-avatar" referrerPolicy="no-referrer" /> : <span className="account-avatar account-initial">{user.name[0]}</span>}
            <div>
              <h1>{user.name}</h1>
              <p className="muted">{user.email ?? "No email on file"}</p>
            </div>
          </div>
          {user.role === "admin" && (
            <Link to="/admin" className="btn btn-ghost btn-sm">
              Team dashboard
            </Link>
          )}
        </div>
        {user.email && !user.email_verified && (
          <div className="wrap account-banner" role="status">
            Confirm your email so tickets reach you. Check {user.email}, or{" "}
            <Link to="?tab=settings" className="link">
              send a new link
            </Link>
            .
          </div>
        )}
        {!user.email && (
          <div className="wrap account-banner" role="status">
            Add an email address so we can send your booking tickets.{" "}
            <Link to="?tab=settings" className="link">
              Add email
            </Link>
          </div>
        )}
        <nav className="wrap account-tabs" aria-label="Account sections">
          {TABS.map((t) => (
            <Link key={t.id} to={`?tab=${t.id}`} aria-current={tab === t.id ? "page" : undefined} replace>
              {t.label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="wrap account-body">
        {tab === "trips" && <Trips />}
        {tab === "saved" && <Saved />}
        {tab === "reviews" && <MyReviews />}
        {tab === "settings" && <Settings key={user.id} user={user} />}
      </div>
    </div>
  );
}
