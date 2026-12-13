import { useState, type ReactNode } from "react";

import { useProviders } from "../lib/queries";
import type { Provider, ProviderName } from "../lib/types";

const GLYPHS: Record<ProviderName, ReactNode> = {
  google: (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  ),
  facebook: (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#1877F2" d="M48 24C48 10.75 37.25 0 24 0S0 10.75 0 24c0 11.98 8.78 21.91 20.25 23.71V30.94h-6.1V24h6.1v-5.29c0-6.01 3.58-9.34 9.07-9.34 2.62 0 5.37.47 5.37.47v5.91h-3.03c-2.98 0-3.91 1.85-3.91 3.75V24h6.66l-1.07 6.94h-5.59v16.77C39.22 45.91 48 35.98 48 24z" />
    </svg>
  ),
  instagram: (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <defs>
        <radialGradient id="ig-grad" cx="0.3" cy="1.07" r="1.2">
          <stop offset="0" stopColor="#FFDD55" />
          <stop offset="0.45" stopColor="#FF543E" />
          <stop offset="1" stopColor="#C837AB" />
        </radialGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill="url(#ig-grad)" />
      <rect x="11" y="11" width="26" height="26" rx="8" fill="none" stroke="#fff" strokeWidth="3.2" />
      <circle cx="24" cy="24" r="6.2" fill="none" stroke="#fff" strokeWidth="3.2" />
      <circle cx="32.2" cy="15.8" r="2" fill="#fff" />
    </svg>
  ),
  tiktok: (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#25F4EE" d="M31 4h-6.4v26.1a5.6 5.6 0 1 1-4-5.4v-6.6A12 12 0 1 0 31 30V16.6a15.6 15.6 0 0 0 9.1 2.9v-6.4A9.2 9.2 0 0 1 31 4z" transform="translate(-1.4 -1.2)" />
      <path fill="#FE2C55" d="M31 4h-6.4v26.1a5.6 5.6 0 1 1-4-5.4v-6.6A12 12 0 1 0 31 30V16.6a15.6 15.6 0 0 0 9.1 2.9v-6.4A9.2 9.2 0 0 1 31 4z" transform="translate(1.4 1.2)" />
      <path fill="#111" d="M31 4h-6.4v26.1a5.6 5.6 0 1 1-4-5.4v-6.6A12 12 0 1 0 31 30V16.6a15.6 15.6 0 0 0 9.1 2.9v-6.4A9.2 9.2 0 0 1 31 4z" />
    </svg>
  ),
};

const ENV_KEYS: Record<ProviderName, string> = {
  google: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET",
  facebook: "FACEBOOK_CLIENT_ID and FACEBOOK_CLIENT_SECRET",
  instagram: "INSTAGRAM_CLIENT_ID and INSTAGRAM_CLIENT_SECRET",
  tiktok: "TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET",
};

export function startSocial(provider: ProviderName, next: string) {
  window.location.assign(`/api/auth/oauth/${provider}/start?next=${encodeURIComponent(next)}`);
}

export function notConfiguredMessage(p: Pick<Provider, "name" | "label">): string {
  const base = `${p.label} sign-in isn't switched on yet. Use your email for now.`;
  return import.meta.env.DEV ? `${base} (Developers: add ${ENV_KEYS[p.name]} to backend/.env.)` : base;
}

interface Props {
  next: string;
  verb: "Continue" | "Link";
  exclude?: ProviderName[];
}

export function SocialButtons({ next, verb, exclude = [] }: Props) {
  const { data: providers = [] } = useProviders();
  const [notice, setNotice] = useState<string | null>(null);
  const shown = providers.filter((p) => !exclude.includes(p.name));

  return (
    <div className="social">
      <div className="social-grid">
        {shown.map((p) => (
          <button
            key={p.name}
            type="button"
            className={`social-btn ${p.enabled ? "" : "social-off"}`}
            onClick={() => (p.enabled ? startSocial(p.name, next) : setNotice(notConfiguredMessage(p)))}
          >
            {GLYPHS[p.name]}
            <span>
              {verb} with {p.label}
            </span>
          </button>
        ))}
      </div>
      {notice && (
        <p className="social-notice" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}

export { GLYPHS as SOCIAL_GLYPHS };
