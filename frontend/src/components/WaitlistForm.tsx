import { useState, type FormEvent } from "react";

import { api, ApiError } from "../lib/api";

export type Destination = "nepal" | "tibet" | "mongolia" | "europe" | "newsletter";

interface Props {
  destination: Destination;
  label: string;
  button: string;
  done: string;
  className?: string;
}

export function WaitlistForm({ destination, label, button, done, className = "" }: Props) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setState("busy");
    setError(null);
    try {
      await api("/waitlist", { method: "POST", body: { email, destination } });
      setState("done");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add you. Try again.");
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <p className={`waitlist-done ${className}`} role="status">
        {done}
      </p>
    );
  }

  return (
    <form className={`waitlist ${className}`} onSubmit={submit}>
      <label htmlFor={`wl-${destination}`} className="sr-only">
        {label}
      </label>
      <input
        id={`wl-${destination}`}
        type="email"
        required
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <button type="submit" className="btn btn-go btn-sm" disabled={state === "busy"}>
        {state === "busy" ? "Adding you" : button}
      </button>
      {error && (
        <p className="waitlist-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
