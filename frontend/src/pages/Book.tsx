import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";

import { Field, FormError, TextArea } from "../components/Field";
import { Img } from "../components/Img";
import { DifficultyMark } from "../components/Marks";
import { useToast } from "../components/Toast";
import { Empty, Loading } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { bdt, dateRange, longDate, plural } from "../lib/format";
import { keys, useDepartures, useMe } from "../lib/queries";
import type { Booking } from "../lib/types";

const MAX_SEATS = 8;

export default function Book() {
  const { departureId } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const { data: me } = useMe();
  const { data: deps, isLoading } = useDepartures();
  const dep = deps?.find((d) => String(d.id) === departureId);

  const [seats, setSeats] = useState(1);
  const [form, setForm] = useState({
    contact_name: "",
    contact_phone: "",
    contact_email: "",
    emergency_name: "",
    emergency_phone: "",
    notes: "",
  });
  const [accept, setAccept] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (me) {
      setForm((f) => ({
        ...f,
        contact_name: f.contact_name || me.name,
        contact_email: f.contact_email || me.email || "",
        contact_phone: f.contact_phone || me.phone || "",
      }));
    }
  }, [me]);

  useEffect(() => {
    document.title = dep ? `Book ${dep.trail_name} | Bangladesh Hikes` : "Book | Bangladesh Hikes";
  }, [dep]);

  if (isLoading) return <div className="page-pad"><Loading label="Loading departure" /></div>;
  if (!dep) {
    return (
      <div className="page-pad wrap">
        <Empty title="This departure isn't open for booking">
          <Link to="/departures" className="btn btn-ghost">
            See open departures
          </Link>
        </Empty>
      </div>
    );
  }
  if (dep.seats_left === 0) {
    return (
      <div className="page-pad wrap">
        <Empty title={`${dep.trail_name} on these dates is full`}>
          <p className="muted">Other dates for this trail may still have seats.</p>
          <Link to={`/trails/${dep.trail_slug}#dates`} className="btn btn-ghost">
            See other dates
          </Link>
        </Empty>
      </div>
    );
  }

  const maxSeats = Math.min(MAX_SEATS, dep.seats_left);
  const saving = (dep.price_bdt - dep.current_price_bdt) * seats;
  const update = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!accept) {
      setError("Accept the trip terms to continue.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const booking = await api<Booking>("/bookings", {
        method: "POST",
        body: { ...form, departure_id: dep!.id, seats, accept_terms: true },
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["departures"] }),
        qc.invalidateQueries({ queryKey: keys.myBookings }),
        qc.invalidateQueries({ queryKey: ["trail", dep!.trail_slug] }),
      ]);
      toast(`Seats held. Booking ${booking.ref}`);
      navigate(`/bookings/${booking.ref}?new=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't book. Try again.");
      setBusy(false);
    }
  }

  return (
    <div className="book-page paper">
      <div className="wrap book-grid">
        <form className="book-form" onSubmit={submit} noValidate={false}>
          <h1 className="book-title">Book your seats</h1>
          <p className="muted">No payment now. We confirm within 24 hours and email you how to pay.</p>

          <fieldset className="book-block">
            <legend>Seats</legend>
            <div className="stepper">
              <button type="button" onClick={() => setSeats((s) => Math.max(1, s - 1))} disabled={seats <= 1} aria-label="One seat fewer">
                −
              </button>
              <output aria-live="polite" className="wide">
                {seats}
              </output>
              <button
                type="button"
                onClick={() => setSeats((s) => Math.min(maxSeats, s + 1))}
                disabled={seats >= maxSeats}
                aria-label="One seat more"
              >
                +
              </button>
              <span className="muted">
                {dep.seats_left <= MAX_SEATS ? `${plural(dep.seats_left, "seat")} left` : `Up to ${MAX_SEATS} per booking`}
              </span>
            </div>
          </fieldset>

          <fieldset className="book-block">
            <legend>Who's coming</legend>
            <Field label="Your name" value={form.contact_name} onChange={update("contact_name")} required autoComplete="name" />
            <div className="two-col">
              <Field label="Phone" type="tel" value={form.contact_phone} onChange={update("contact_phone")} required autoComplete="tel" placeholder="+880 1XXX-XXXXXX" />
              <Field label="Email" type="email" value={form.contact_email} onChange={update("contact_email")} required autoComplete="email" hint="Your ticket goes here." />
            </div>
          </fieldset>

          <fieldset className="book-block">
            <legend>Emergency contact</legend>
            <div className="two-col">
              <Field label="Name" value={form.emergency_name} onChange={update("emergency_name")} required />
              <Field label="Phone" type="tel" value={form.emergency_phone} onChange={update("emergency_phone")} required />
            </div>
            <p className="field-hint">Someone who isn't on the trip. We only call them if something goes wrong.</p>
          </fieldset>

          <fieldset className="book-block">
            <legend>Anything we should know</legend>
            <TextArea
              label="Notes (optional)"
              hint="Food needs, medical conditions, names of the other people in your group."
              value={form.notes}
              onChange={update("notes")}
              rows={4}
              maxLength={1000}
            />
          </fieldset>

          <label className="check">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
            <span>
              I'm fit for a {dep.difficulty} trek, I'll follow the trip lead's instructions, and I accept the{" "}
              <Link to="/about#faq" className="link">
                trip terms
              </Link>
              .
            </span>
          </label>

          <FormError message={error} />
          <button type="submit" className="btn btn-go book-submit" disabled={busy}>
            {busy ? "Holding your seats" : `Hold ${plural(seats, "seat")} for ${bdt(dep.current_price_bdt * seats)}`}
          </button>
        </form>

        <aside className="book-summary" aria-label="Trip summary">
          <div className="book-summary-card">
            <Img id={dep.cover_media} alt="" className="book-summary-img" sizes="420px" />
            <div className="book-summary-body">
              <p className="muted">{dep.region_name}</p>
              <h2>{dep.trail_name}</h2>
              <p>{dateRange(dep.start_date, dep.end_date)}</p>
              <DifficultyMark level={dep.difficulty} />
              <dl className="book-facts">
                <div>
                  <dt>Leaves</dt>
                  <dd>{longDate(dep.start_date)}</dd>
                </div>
                <div>
                  <dt>Meet at</dt>
                  <dd>{dep.meeting_point}</dd>
                </div>
                <div>
                  <dt>Led by</dt>
                  <dd>{dep.leader}</dd>
                </div>
              </dl>
              <dl className="book-price">
                <div>
                  <dt>
                    {bdt(dep.current_price_bdt)} × {plural(seats, "seat")}
                  </dt>
                  <dd>{bdt(dep.current_price_bdt * seats)}</dd>
                </div>
                {saving > 0 && (
                  <div className="book-saving">
                    <dt>Early-bird saving</dt>
                    <dd>{bdt(saving)}</dd>
                  </div>
                )}
                <div className="book-total">
                  <dt>Total</dt>
                  <dd className="wide">{bdt(dep.current_price_bdt * seats)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
