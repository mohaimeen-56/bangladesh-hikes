import type { Difficulty } from "./types";

const DAY_MS = 86_400_000;

export function bdt(amount: number): string {
  return `৳${amount.toLocaleString("en-IN")}`;
}

/** Parse an ISO date (YYYY-MM-DD) as a local calendar date. */
export function parseDate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function shortDate(iso: string): string {
  return parseDate(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function longDate(iso: string): string {
  return parseDate(iso).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric" });
}

export function dateRange(startIso: string, endIso: string): string {
  const start = parseDate(startIso);
  const end = parseDate(endIso);
  if (startIso === endIso) return shortDate(startIso);
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  if (sameMonth) return `${start.getDate()} to ${end.getDate()} ${end.toLocaleDateString("en-GB", { month: "short" })}`;
  return `${shortDate(startIso)} to ${shortDate(endIso)}`;
}

export function daysUntil(iso: string, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseDate(iso).getTime() - today.getTime()) / DAY_MS);
}

export function leavesIn(iso: string, now?: Date): string {
  const days = daysUntil(iso, now);
  if (days <= 0) return "Leaves today";
  if (days === 1) return "Leaves tomorrow";
  if (days < 14) return `Leaves in ${days} days`;
  const weeks = Math.round(days / 7);
  if (days < 60) return `Leaves in ${weeks} weeks`;
  return `Leaves ${shortDate(iso)}`;
}

export function seatsLabel(left: number): string {
  if (left === 0) return "Full";
  if (left === 1) return "1 seat left";
  return `${left} seats left`;
}

export const DIFFICULTY: Record<Difficulty, { label: string; level: number; note: string }> = {
  easy: { label: "Easy", level: 1, note: "Flat or gentle. Good for a first trip." },
  moderate: { label: "Moderate", level: 2, note: "Steady climbs, long days. Some fitness needed." },
  hard: { label: "Hard", level: 3, note: "Steep, wet and long. Hike regularly before you come." },
  extreme: { label: "Extreme", level: 4, note: "Expedition pace. Previous multi-day treks required." },
};

export function km(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} km`;
}

export function metres(value: number): string {
  return `${value.toLocaleString("en-IN")} m`;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
