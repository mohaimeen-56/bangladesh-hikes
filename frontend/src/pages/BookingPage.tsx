import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";

import { PeakMark } from "../components/Marks";
import { QRCodeImage } from "../components/QRCodeImage";
import { useToast } from "../components/Toast";
import { Empty, Loading } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { bdt, dateRange, leavesIn, longDate, plural } from "../lib/format";
import { downloadIcs } from "../lib/ics";
import { keys, useBooking } from "../lib/queries";
import type { Booking } from "../lib/types";

const STATUS_TEXT: Record<Booking["status"], string> = {
  pending: "Seats held, waiting for confirmation",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
};

export default function BookingPage() {
  const { ref = "" } = useParams();
  const [params] = useSearchParams();
  const isNew = params.get("new") === "1";
  const qc = useQueryClient();
  const toast = useToast();
  const { data: booking, isLoading, error } = useBooking(ref);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = `Booking ${ref} | Bangladesh Hikes`;
  }, [ref]);

  if (isLoading) return <div className="page-pad"><Loading label="Loading your ticket" /></div>;
  if (error || !booking) {
    return (
      <div className="page-pad wrap">
        <Empty title="We couldn't find that booking">
          <p className="muted">{error instanceof ApiError ? error.message : null}</p>
          <Link to="/account" className="btn btn-ghost">
            Your trips
          </Link>
        </Empty>
      </div>
    );
  }

  const dep = booking.departure;
  const ticketUrl = `${window.location.origin}/bookings/${booking.ref}`;

  async function cancel() {
    setBusy(true);
    try {
      const updated = await api<Booking>(`/bookings/${booking!.ref}/cancel`, { method: "POST" });
      qc.setQueryData(["booking", booking!.ref], updated);
      await qc.invalidateQueries({ queryKey: keys.myBookings });
      await qc.invalidateQueries({ queryKey: ["departures"] });
      toast("Booking cancelled. We've emailed you a copy.");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn't cancel. Try again.", "error");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="booking-page">
      <div className="wrap">
        {isNew && booking.status === "pending" && (
          <div className="booking-hello">
            <PeakMark size={40} className="booking-hello-mark" />
            <div>
              <h1 className="brush booking-hello-title">See you on the trail</h1>
              <p>
                Your seats are held and a copy of this ticket is on its way to {booking.contact_email}. We'll confirm within 24
                hours.
              </p>
            </div>
          </div>
        )}
        {!isNew && <h1 className="sr-only">Booking {booking.ref}</h1>}

        <article className={`pass pass-${booking.status}`} aria-label={`Ticket for ${dep.trail_name}`}>
          <div className="pass-main">
            <img src="/brand/logo-line-navy.svg" alt="Bangladesh Hikes" width="240" height="22" className="pass-logo" />
            <p className={`pass-status status-${booking.status}`}>{STATUS_TEXT[booking.status]}</p>
            <h2 className="pass-trail">{dep.trail_name}</h2>
            <p className="pass-route">
              Dhaka <span aria-hidden="true">to</span> {dep.region_name}
            </p>
            <dl className="pass-grid">
              <div>
                <dt>Hiker</dt>
                <dd>{booking.contact_name}</dd>
              </div>
              <div>
                <dt>Seats</dt>
                <dd>{booking.seats}</dd>
              </div>
              <div>
                <dt>Dates</dt>
                <dd>{dateRange(dep.start_date, dep.end_date)}</dd>
              </div>
              <div>
                <dt>Length</dt>
                <dd>{plural(dep.days, "day")}</dd>
              </div>
              <div className="pass-wide">
                <dt>Meet at</dt>
                <dd>{dep.meeting_point}</dd>
              </div>
              <div>
                <dt>Led by</dt>
                <dd>{dep.leader}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{bdt(booking.total_bdt)}</dd>
              </div>
            </dl>
          </div>
          <div className="pass-stub">
            <QRCodeImage text={ticketUrl} label={`QR code for booking ${booking.ref}`} />
            <p className="pass-ref wide">{booking.ref}</p>
            <p className="pass-leaves">{booking.status === "cancelled" ? "Not travelling" : leavesIn(dep.start_date)}</p>
          </div>
        </article>

        <div className="pass-actions">
          {booking.status !== "cancelled" && (
            <button type="button" className="btn btn-go" onClick={() => downloadIcs(booking, ticketUrl)}>
              Add to calendar
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            Print ticket
          </button>
          <Link to={`/trails/${dep.trail_slug}`} className="btn btn-ghost">
            Trail details and packing list
          </Link>
        </div>

        <section className="booking-details">
          <h2 className="block-title">Details</h2>
          <dl className="detail-list">
            <div>
              <dt>Leaves</dt>
              <dd>{longDate(dep.start_date)}</dd>
            </div>
            <div>
              <dt>Contact</dt>
              <dd>
                {booking.contact_phone}, {booking.contact_email}
              </dd>
            </div>
            <div>
              <dt>Emergency contact</dt>
              <dd>
                {booking.emergency_name}, {booking.emergency_phone}
              </dd>
            </div>
            {booking.notes && (
              <div>
                <dt>Notes</dt>
                <dd>{booking.notes}</dd>
              </div>
            )}
          </dl>

          {booking.can_cancel && (
            <div className="cancel-box">
              {confirming ? (
                <>
                  <p>Cancel this booking and release {plural(booking.seats, "seat")}? This can't be undone.</p>
                  <div className="cancel-actions">
                    <button type="button" className="btn btn-wine" onClick={cancel} disabled={busy}>
                      {busy ? "Cancelling" : "Yes, cancel booking"}
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
                      Keep my seats
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(true)}>
                  Cancel booking
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
