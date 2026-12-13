import { describe, expect, it } from "vitest";

import { describeError, toQuery } from "../lib/api";
import { bdt, dateRange, daysUntil, leavesIn, seatsLabel } from "../lib/format";
import { bookingToIcs } from "../lib/ics";
import type { Booking } from "../lib/types";
import { passwordProblem } from "../pages/auth/SignUp";
import { socialError } from "../pages/auth/SignIn";

const NOW = new Date(2026, 11, 13); // 13 Dec 2026, local time

describe("format", () => {
  it("formats taka with Indian digit grouping", () => {
    expect(bdt(125000)).toBe("৳1,25,000");
  });

  it("shortens date ranges inside one month", () => {
    expect(dateRange("2026-12-22", "2026-12-24")).toBe("22 to 24 Dec");
    expect(dateRange("2026-12-31", "2027-01-02")).toBe("31 Dec to 2 Jan");
  });

  it("counts calendar days, not hours", () => {
    expect(daysUntil("2026-12-14", NOW)).toBe(1);
    expect(leavesIn("2026-12-14", NOW)).toBe("Leaves tomorrow");
    expect(leavesIn("2026-12-22", NOW)).toBe("Leaves in 9 days");
    expect(leavesIn("2027-01-10", NOW)).toBe("Leaves in 4 weeks");
  });

  it("labels seats", () => {
    expect(seatsLabel(0)).toBe("Full");
    expect(seatsLabel(1)).toBe("1 seat left");
    expect(seatsLabel(5)).toBe("5 seats left");
  });
});

describe("api errors", () => {
  it("passes plain messages through", () => {
    expect(describeError("This departure is full.")).toBe("This departure is full.");
  });

  it("turns validation lists into one readable sentence", () => {
    const detail = [{ loc: ["body", "contact_phone"], msg: "String should match pattern '^\\+?[0-9 ()-]{7,20}$'" }];
    expect(describeError(detail)).toBe("Phone doesn't look right. Use digits, spaces or +.");
    expect(describeError([{ loc: ["body", "accept_terms"], msg: "Input should be True" }])).toBe("Accept the trip terms to continue.");
    expect(describeError([{ loc: ["body", "password"], msg: "Value error, Use letters and at least one number or symbol." }])).toBe(
      "Password use letters and at least one number or symbol.",
    );
  });

  it("builds query strings without empty values", () => {
    expect(toQuery({ region: "bhola", q: "", max_days: undefined, sort: "price" })).toBe("?region=bhola&sort=price");
    expect(toQuery({})).toBe("");
  });
});

describe("calendar export", () => {
  it("creates an all-day event that ends the day after the trip", () => {
    const booking = {
      ref: "BH-ABC234",
      seats: 2,
      departure: { start_date: "2026-12-30", end_date: "2027-01-01", trail_name: "Keokradong summit trek", meeting_point: "Arambagh, Dhaka" },
    } as unknown as Booking;
    const ics = bookingToIcs(booking, "https://example.com/bookings/BH-ABC234", new Date(Date.UTC(2026, 11, 13)));
    expect(ics).toContain("DTSTART;VALUE=DATE:20261230");
    expect(ics).toContain("DTEND;VALUE=DATE:20270102");
    expect(ics).toContain("LOCATION:Arambagh\\, Dhaka");
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
});

describe("auth helpers", () => {
  it("checks password strength like the API does", () => {
    expect(passwordProblem("short1")).toMatch(/8 characters/);
    expect(passwordProblem("onlyletters")).toMatch(/number or symbol/);
    expect(passwordProblem("12345678")).toMatch(/number or symbol/);
    expect(passwordProblem("trail-mix-42")).toBeNull();
  });

  it("explains social sign-in failures", () => {
    expect(socialError(null, "Google")).toBeNull();
    expect(socialError("email_in_use", "Facebook")).toMatch(/link Facebook/);
    expect(socialError("cancelled", "TikTok")).toBe("TikTok sign-in was cancelled.");
  });
});
