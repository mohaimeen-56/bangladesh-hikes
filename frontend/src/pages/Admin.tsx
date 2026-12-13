import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { Field, FormError, Select } from "../components/Field";
import { useToast } from "../components/Toast";
import { Empty, Loading } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { bdt, dateRange } from "../lib/format";
import { useAdminBookings, useAdminSummary, useTrails } from "../lib/queries";
import type { Booking } from "../lib/types";

interface Message {
  id: number;
  name: string;
  email: string;
  topic: string;
  body: string;
  created_at: string;
}

function NewDeparture() {
  const { data: trails = [] } = useTrails();
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState({
    trail_slug: "",
    start_date: "",
    price_bdt: "",
    seats_total: "14",
    meeting_point: "Arambagh bus counter, Dhaka (9:30 p.m.)",
    leader: "Hill team",
    early_bird_pct: "0",
    early_bird_until: "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/admin/departures", {
        method: "POST",
        body: {
          ...form,
          price_bdt: Number(form.price_bdt),
          seats_total: Number(form.seats_total),
          early_bird_pct: Number(form.early_bird_pct),
          early_bird_until: form.early_bird_until || null,
        },
      });
      await qc.invalidateQueries({ queryKey: ["departures"] });
      await qc.invalidateQueries({ queryKey: ["trails"] });
      toast("Departure published");
      setForm((f) => ({ ...f, start_date: "", early_bird_until: "" }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't publish the departure.");
    }
  }

  return (
    <form className="admin-card admin-form" onSubmit={submit}>
      <h2 className="block-title">Publish a departure</h2>
      <Select label="Trail" value={form.trail_slug} onChange={set("trail_slug")} required>
        <option value="">Choose a trail</option>
        {trails.map((t) => (
          <option key={t.slug} value={t.slug}>
            {t.name}
          </option>
        ))}
      </Select>
      <div className="two-col">
        <Field label="Start date" type="date" value={form.start_date} onChange={set("start_date")} required />
        <Field label="Price per person (BDT)" type="number" min={1} value={form.price_bdt} onChange={set("price_bdt")} required />
      </div>
      <div className="two-col">
        <Field label="Seats" type="number" min={1} max={60} value={form.seats_total} onChange={set("seats_total")} required />
        <Field label="Trip lead" value={form.leader} onChange={set("leader")} required />
      </div>
      <Field label="Meeting point" value={form.meeting_point} onChange={set("meeting_point")} required />
      <div className="two-col">
        <Field label="Early-bird discount (%)" type="number" min={0} max={50} value={form.early_bird_pct} onChange={set("early_bird_pct")} />
        <Field label="Early bird until" type="date" value={form.early_bird_until} onChange={set("early_bird_until")} />
      </div>
      <FormError message={error} />
      <button type="submit" className="btn btn-go btn-sm">
        Publish departure
      </button>
    </form>
  );
}

function BookingsTable() {
  const [status, setStatus] = useState("");
  const { data: bookings, isLoading } = useAdminBookings(status);
  const qc = useQueryClient();
  const toast = useToast();

  async function change(b: Booking, next: string) {
    try {
      await api(`/admin/bookings/${b.ref}/status`, { method: "POST", body: { status: next } });
      await qc.invalidateQueries({ queryKey: ["admin"] });
      toast(`${b.ref} is now ${next}. The hiker has been emailed.`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Couldn't update the booking.", "error");
    }
  }

  return (
    <section className="admin-card">
      <div className="admin-card-head">
        <h2 className="block-title">Bookings</h2>
        <label className="filter-control">
          <span>Show</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All</option>
            <option value="pending">Waiting for confirmation</option>
            <option value="confirmed">Confirmed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
      </div>
      {isLoading && <Loading label="Loading bookings" />}
      {bookings && bookings.length === 0 && <Empty title="No bookings here" />}
      {bookings && bookings.length > 0 && (
        <div className="table-scroll" tabIndex={0}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Ref</th>
                <th scope="col">Trail</th>
                <th scope="col">Dates</th>
                <th scope="col">Hiker</th>
                <th scope="col">Seats</th>
                <th scope="col">Total</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.ref}>
                  <td>
                    <Link to={`/bookings/${b.ref}`} className="link">
                      {b.ref}
                    </Link>
                  </td>
                  <td>{b.departure.trail_name}</td>
                  <td>{dateRange(b.departure.start_date, b.departure.end_date)}</td>
                  <td>
                    {b.contact_name}
                    <br />
                    <span className="muted">{b.contact_phone}</span>
                  </td>
                  <td>{b.seats}</td>
                  <td>{bdt(b.total_bdt)}</td>
                  <td>
                    <label className="sr-only" htmlFor={`st-${b.ref}`}>
                      Status for {b.ref}
                    </label>
                    <select id={`st-${b.ref}`} value={b.status} onChange={(e) => change(b, e.target.value)}>
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function Admin() {
  const { data: summary } = useAdminSummary();
  const { data: messages = [] } = useQuery({ queryKey: ["admin", "messages"], queryFn: () => api<Message[]>("/admin/messages") });

  useEffect(() => {
    document.title = "Team dashboard | Bangladesh Hikes";
  }, []);

  const tiles = summary
    ? [
        ["Waiting for confirmation", summary.bookings_pending],
        ["Confirmed bookings", summary.bookings_confirmed],
        ["Confirmed revenue", bdt(summary.revenue_confirmed_bdt)],
        ["Hikers signed up", summary.hikers],
        ["Waitlist sign-ups", summary.waitlist],
        ["Messages", summary.messages],
      ]
    : [];

  return (
    <div className="admin paper">
      <div className="wrap">
        <h1 className="admin-title">Team dashboard</h1>
        <dl className="admin-tiles">
          {tiles.map(([label, value]) => (
            <div key={label as string}>
              <dt>{label}</dt>
              <dd className="wide">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="admin-grid">
          <BookingsTable />
          <div className="admin-side">
            <NewDeparture />
            <section className="admin-card">
              <h2 className="block-title">Messages</h2>
              {messages.length === 0 && <p className="muted">No messages yet.</p>}
              <ul className="messages">
                {messages.map((m) => (
                  <li key={m.id}>
                    <p>
                      <strong>{m.topic}</strong> from {m.name}
                    </p>
                    <p className="muted">
                      <a className="link" href={`mailto:${m.email}`}>
                        {m.email}
                      </a>
                    </p>
                    <p>{m.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
