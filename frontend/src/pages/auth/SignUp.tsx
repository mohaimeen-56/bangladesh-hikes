import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";

import { Field, FormError } from "../../components/Field";
import { SocialButtons } from "../../components/SocialButtons";
import { useToast } from "../../components/Toast";
import { api, ApiError } from "../../lib/api";
import { useMe, useSetUser } from "../../lib/queries";
import type { User } from "../../lib/types";
import { AuthLayout } from "./AuthLayout";
import { useNextPath } from "./SignIn";

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (/^\d+$/.test(password) || /^[a-zA-Z]+$/.test(password)) return "Mix letters with a number or symbol.";
  return null;
}

export default function SignUp() {
  const next = useNextPath();
  const navigate = useNavigate();
  const setUser = useSetUser();
  const toast = useToast();
  const { data: me } = useMe();
  const [form, setForm] = useState({ name: "", email: "", password: "", marketing_opt_in: false });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    document.title = "Create an account | Bangladesh Hikes";
  }, []);

  if (me) return <Navigate to={next} replace />;
  const pwProblem = form.password ? passwordProblem(form.password) : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (passwordProblem(form.password)) return;
    setBusy(true);
    setError(null);
    try {
      const { user } = await api<{ user: User }>("/auth/register", { method: "POST", body: form });
      setUser(user);
      toast(`Account created. Check ${user.email} to confirm your email.`);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't create your account. Try again.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout mediaId="cloud-sea" word="Join us" caption="Morning cloud over the hill tracts, Bandarban">
      <h1 className="auth-title">Create your account</h1>
      <p className="muted">Book seats in a minute, keep your tickets in one place, and save trails for later.</p>
      <SocialButtons next={next} verb="Continue" />
      <p className="auth-or">
        <span>or sign up with email</span>
      </p>
      <form onSubmit={submit} className="auth-form">
        <Field label="Your name" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Field label="Email" type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          onBlur={() => setTouched(true)}
          hint="At least 8 characters, with a number or symbol."
          error={touched && pwProblem ? pwProblem : undefined}
        />
        <label className="check">
          <input type="checkbox" checked={form.marketing_opt_in} onChange={(e) => setForm({ ...form, marketing_opt_in: e.target.checked })} />
          <span>Send me trip letters with new departures and early-bird seats.</span>
        </label>
        <FormError message={error} />
        <button type="submit" className="btn btn-go auth-submit" disabled={busy}>
          {busy ? "Creating your account" : "Create account"}
        </button>
      </form>
      <p className="auth-switch">
        Already have an account?{" "}
        <Link to={`/signin?next=${encodeURIComponent(next)}`} className="link">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
