import type { Booking } from "./types";

function compact(iso: string): string {
  return iso.slice(0, 10).replaceAll("-", "");
}

function addDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

function escapeText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/** An all-day calendar event spanning the trip (DTEND is exclusive, so it's the day after the end). */
export function bookingToIcs(booking: Booking, ticketUrl: string, now: Date = new Date()): string {
  const dep = booking.departure;
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Bangladesh Hikes//Booking//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${booking.ref}@bangladeshhikes`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(dep.start_date)}`,
    `DTEND;VALUE=DATE:${compact(addDay(dep.end_date))}`,
    `SUMMARY:${escapeText(`${dep.trail_name} with Bangladesh Hikes`)}`,
    `LOCATION:${escapeText(dep.meeting_point)}`,
    `DESCRIPTION:${escapeText(`Booking ${booking.ref}, ${booking.seats} seat(s). Ticket: ${ticketUrl}`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function downloadIcs(booking: Booking, ticketUrl: string) {
  const blob = new Blob([bookingToIcs(booking, ticketUrl)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${booking.ref}.ics`;
  a.click();
  URL.revokeObjectURL(url);
}
