import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";

import { Field, FormError } from "../../components/Field";
import { notConfiguredMessage, SocialButtons } from "../../components/SocialButtons";
import { api, ApiError } from "../../lib/api";
import { useMe, useProviders, useSetUser } from "../../lib/queries";
import type { User } from "../../lib/types";
import { AuthLayout } from "./AuthLayout";

export function socialError(code: string | null, providerLabel: string): string | null {
  switch (code) {
    case null:
    case "":
    case "not_configured":
      return null; // not_configured gets a provider-specific message instead
    case "state":
      return "Sign-in was interrupted or took too long. Try again.";
    case "cancelled":
      return `${providerLabel} sign-in was cancelled.`;
    case "provider":
      return `${providerLabel} didn't respond. Try again, or use your email.`;
    case "email_in_use":
      return `That email already has an account here. Sign in with your password, then link ${providerLabel} from your account settings.`;
    case "linked_elsewhere":
      return `That ${providerLabel} account is already linked to a different Bangladesh Hikes account.`;
    default:
      return "Sign-in didn't work. Try again.";
  }
}

export function useNextPath(): string {
  const [params] = useSearchParams();
  const next = params.get("next") ?? "/account";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/account";
}

export default function SignIn() {
  const [params] = useSearchParams();
  const next = useNextPath();
  const navigate = useNavigate();
  const setUser = useSetUser();
  const { data: me } = useMe();
  const { data: providers = [] } = useProviders();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const code = params.get("error");
  const provider = providers.find((p) => p.name === params.get("provider"));
  const socialMessage =
    code === "not_configured" && provider ? notConfiguredMessage(provider) : socialError(code, provider?.label ?? "That provider");

  useEffect(() => {
    document.title = "Sign in | Bangladesh Hikes";
  }, []);

  if (me) return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await api<{ user: User }>("/auth/login", { method: "POST", body: { email, password } });
      setUser(user);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't sign in. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout mediaId="char-herder" word="Welcome back" caption="Buffalo coming home across the char, Bhola">
      <h1 className="auth-title">Sign in</h1>
      <p className="muted">Your trips, tickets and saved trails are waiting.</p>
      <FormError message={socialMessage} />
      <SocialButtons next={next} verb="Continue" />
      <p className="auth-or">
        <span>or use your email</span>
      </p>
      <form onSubmit={submit} className="auth-form">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <p className="auth-aside">
          <Link to="/forgot-password" className="link">
            Forgot your password?
          </Link>
        </p>
        <FormError message={error} />
        <button type="submit" className="btn btn-go auth-submit" disabled={busy}>
          {busy ? "Signing in" : "Sign in"}
        </button>
      </form>
      <p className="auth-switch">
        New here?{" "}
        <Link to={`/signup?next=${encodeURIComponent(next)}`} className="link">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  );
}
