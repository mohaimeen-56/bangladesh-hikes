import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";

import { Field, FormError, Select, TextArea } from "../components/Field";
import { PageHero } from "../components/PageHero";
import { api, ApiError } from "../lib/api";
import { useMe } from "../lib/queries";

const TOPICS = ["Booking question", "Group or corporate trip", "Partnership", "Something else"] as const;

const FAQ = [
  {
    q: "How fit do I need to be?",
    a: "Each trail shows an effort level. Easy trips suit anyone who walks regularly. Moderate trips need you to manage 5 to 7 hours of walking with climbs. Hard trips involve river wading and steep scrambles, so train for a few weeks first.",
  },
  {
    q: "When and how do I pay?",
    a: "Booking holds your seats without payment. Our team confirms within 24 hours and emails you how to pay. Your seats are guaranteed once payment is received.",
  },
  {
    q: "Can I cancel?",
    a: "Yes. Cancel from your ticket up to 3 days before departure and your seats go back on sale. Closer than that, call us and we'll sort it out together.",
  },
  {
    q: "What's included?",
    a: "Transport from Dhaka and back, permits, local guides, homestay or camp stays, and meals on the trail. Personal gear, snacks and tips are not included.",
  },
  {
    q: "Is it safe for solo women travellers?",
    a: "Many of our hikers come alone. Groups are small, trip leads stay with the group throughout, and sleeping arrangements are separated. Tell us in the booking notes if you'd like to share with other women.",
  },
  {
    q: "Trip terms",
    a: "Follow the trip lead's safety instructions, respect village customs and the forest department rules, and carry out everything you carry in. We may change routes for weather or security, and will refund in full if we cancel a departure.",
  },
];

function ContactForm() {
  const { data: me } = useMe();
  const [form, setForm] = useState({ name: me?.name ?? "", email: me?.email ?? "", topic: TOPICS[0] as string, body: "" });
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setState("busy");
    setError(null);
    try {
      await api("/contact", { method: "POST", body: form });
      setState("sent");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send your message.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="contact-sent" role="status">
        <h3>Message sent</h3>
        <p>We reply within a day, usually sooner. Check {form.email} for our answer.</p>
      </div>
    );
  }

  return (
    <form className="contact-form" onSubmit={submit}>
      <div className="two-col">
        <Field label="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoComplete="name" />
        <Field label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="email" />
      </div>
      <Select label="What's it about" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
        {TOPICS.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </Select>
      <TextArea label="Message" rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required minLength={10} />
      <FormError message={error} />
      <button type="submit" className="btn btn-go" disabled={state === "busy"}>
        {state === "busy" ? "Sending" : "Send message"}
      </button>
    </form>
  );
}

export default function About() {
  useEffect(() => {
    document.title = "About and contact | Bangladesh Hikes";
  }, []);

  return (
    <>
      <PageHero mediaId="hill-para" brushWord="Who we are" title="We walk the country we grew up in" position="center 60%" />
      <section className="paper section-tight">
        <div className="wrap about-grid">
          <div className="prose">
            <h2 className="block-title">Bangladesh Hikes</h2>
            <p>
              We started by taking friends to the places we kept coming back to: the ridges above Boga Lake, the river gorges past
              Thanchi, the chars off Bhola where the sky goes on forever. Now we take small groups every week.
            </p>
            <p>
              We keep groups small, hire guides and cooks from the villages we pass through, and plan every route around the
              seasons, the tides and the permits, so you can spend your energy on the walk.
            </p>
            <p>
              Next, we're planning trips beyond the border. <Link to="/beyond" className="link">See where we're headed.</Link>
            </p>
          </div>
          <div>
            <h2 className="block-title">Get in touch</h2>
            <ContactForm />
          </div>
        </div>
      </section>
      <section id="faq" className="navy section-tight">
        <div className="wrap faq">
          <h2 className="block-title">Questions</h2>
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
