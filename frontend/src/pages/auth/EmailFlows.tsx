import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";

import { Field, FormError } from "../../components/Field";
import { Loading } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { useSetUser } from "../../lib/queries";
import type { User } from "../../lib/types";
import { AuthLayout } from "./AuthLayout";
import { passwordProblem } from "./SignUp";

export function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const setUser = useSetUser();
  const [state, setState] = useState<"working" | "done" | "failed" | "signin">(token ? "working" : "failed");
  const [message, setMessage] = useState("This link is missing its code. Open the link from your email again.");
  const sent = useRef(false);

  useEffect(() => {
    document.title = "Confirm email | Bangladesh Hikes";
    if (!token || sent.current) return;
    sent.current = true; // StrictMode runs effects twice in dev; tokens are single-use
    api<{ user: User }>("/auth/verify-email", { method: "POST", body: { token } })
      .then(({ user }) => {
        setUser(user);
        setState("done");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          sent.current = false; // let them retry the same link after signing in
          setState("signin");
          return;
        }
        setMessage(err instanceof ApiError ? err.message : "Couldn't confirm your email.");
        setState("failed");
      });
  }, [token, setUser]);

  return (
    <AuthLayout mediaId="canopy-window" word="Almost there" caption="A window in the canopy">
      {state === "working" && <Loading label="Confirming your email" />}
      {state === "done" && (
        <>
          <h1 className="auth-title">Email confirmed</h1>
          <p>Tickets and trip updates will go to this address from now on.</p>
          <Link to="/departures" className="btn btn-go">
            Find your next trail
          </Link>
        </>
      )}
      {state === "signin" && (
        <>
          <h1 className="auth-title">Sign in to confirm</h1>
          <p>For your safety, open this link while signed in to the account that asked for it.</p>
          <Link
            to={`/signin?next=${encodeURIComponent(`/verify-email?token=${token}`)}`}
            className="btn btn-go"
          >
            Sign in and confirm
          </Link>
        </>
      )}
      {state === "failed" && (
        <>
          <h1 className="auth-title">That link didn't work</h1>
          <p>{message}</p>
          <p className="muted">You can send a fresh link from your account settings.</p>
          <Link to="/account?tab=settings" className="btn btn-ghost">
            Account settings
          </Link>
        </>
      )}
    </AuthLayout>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Reset password | Bangladesh Hikes";
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/auth/forgot-password", { method: "POST", body: { email } });
      setSent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the link. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout mediaId="night-train-1" word="Lost the way" caption="Waiting for the night train out of Dhaka">
      <h1 className="auth-title">Reset your password</h1>
      {sent ? (
        <>
          <p role="status">
            If an account exists for <strong>{email}</strong>, a reset link is on its way. It works for one hour.
          </p>
          <p className="muted">Nothing after a few minutes? Check spam, or try the email you booked with.</p>
          <Link to="/signin" className="btn btn-ghost">
            Back to sign in
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="auth-form">
          <p className="muted">Enter the email you signed up with and we'll send a link to choose a new password.</p>
          <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <FormError message={error} />
          <button type="submit" className="btn btn-go auth-submit" disabled={busy}>
            {busy ? "Sending" : "Send reset link"}
          </button>
          <p className="auth-switch">
            <Link to="/signin" className="link">
              Back to sign in
            </Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const setUser = useSetUser();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = "Choose a new password | Bangladesh Hikes";
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(password) ?? (password !== confirm ? "The two passwords don't match." : null);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { user } = await api<{ user: User }>("/auth/reset-password", { method: "POST", body: { token, password } });
      setUser(user);
      navigate("/account", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reset your password.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout mediaId="ridge-walker" word="Fresh start" caption="On the ridge, Bandarban">
      <h1 className="auth-title">Choose a new password</h1>
      {!token ? (
        <p>
          This link is missing its code.{" "}
          <Link to="/forgot-password" className="link">
            Request a new link
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={submit} className="auth-form">
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="At least 8 characters, with a number or symbol."
          />
          <Field label="Type it again" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <FormError message={error} />
          <button type="submit" className="btn btn-go auth-submit" disabled={busy}>
            {busy ? "Saving" : "Save password and sign in"}
          </button>
          <p className="muted">This signs you out on every other device.</p>
        </form>
      )}
    </AuthLayout>
  );
}
