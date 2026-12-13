export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const FIELD_LABELS: Record<string, string> = {
  email: "Email",
  password: "Password",
  new_password: "New password",
  name: "Name",
  contact_name: "Your name",
  contact_phone: "Phone",
  contact_email: "Email",
  emergency_name: "Emergency contact",
  emergency_phone: "Emergency phone",
  phone: "Phone",
  body: "Message",
  title: "Title",
  seats: "Seats",
  accept_terms: "Terms",
};

interface ValidationItem {
  loc?: (string | number)[];
  msg?: string;
}

/** Turn a FastAPI error `detail` (string or validation list) into one readable sentence. */
export function describeError(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const item = detail[0] as ValidationItem;
    const field = String(item.loc?.[item.loc.length - 1] ?? "");
    const label = FIELD_LABELS[field] ?? "";
    let msg = (item.msg ?? "is not valid").replace(/^Value error, /, "");
    if (field === "accept_terms") return "Accept the trip terms to continue.";
    if (msg.startsWith("String should match pattern")) msg = "doesn't look right. Use digits, spaces or +.";
    if (msg.startsWith("String should have at least")) msg = msg.replace("String should have", "needs");
    if (msg.startsWith("value is not a valid email")) msg = "isn't a valid email address.";
    return label ? `${label} ${msg.charAt(0).toLowerCase()}${msg.slice(1)}` : msg;
  }
  return "Something went wrong. Try again.";
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export async function api<T>(path: string, options: { method?: Method; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const { method = "GET", body, signal } = options;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      signal,
      credentials: "include",
      headers: {
        "X-BH-Client": "web",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    throw new ApiError(0, "Can't reach Bangladesh Hikes right now. Check your connection and try again.");
  }
  if (!response.ok) {
    let message = "Something went wrong. Try again.";
    try {
      message = describeError((await response.json()).detail);
    } catch {
      /* non-JSON error body: keep the generic message */
    }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function toQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
