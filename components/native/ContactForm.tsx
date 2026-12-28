"use client";

import { useState } from "react";
import type { UiStrings } from "../../lib/ui-strings";

export function ContactForm({ t }: { t: UiStrings }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error" | "missing">("idle");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !message.trim()) {
      setStatus("missing");
      return;
    }
    setStatus("sending");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim() }),
      });
      if (!response.ok) throw new Error("request failed");
      const payload = (await response.json().catch(() => ({}))) as { ok?: boolean };
      if (!payload.ok) throw new Error("not stored");
      setStatus("sent");
      setMessage("");
    } catch {
      setStatus("error");
    }
  }

  const statusText =
    status === "sent"
      ? t.contactSent
      : status === "error"
        ? t.contactFailed
        : status === "missing"
          ? t.contactMissing
          : "";

  return (
    <form className="contact-form" data-shipsite-contact="" onSubmit={submit} noValidate>
      <div className="contact-row">
        <label htmlFor="contact-name" className="rmc-field-label">
          {t.contactName}
        </label>
        <input
          id="contact-name"
          className="rmc-input"
          type="text"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="contact-row">
        <label htmlFor="contact-email" className="rmc-field-label">
          {t.contactEmail}
        </label>
        <input
          id="contact-email"
          className="rmc-input"
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="contact-row">
        <label htmlFor="contact-message" className="rmc-field-label">
          {t.contactMessage}
        </label>
        <textarea
          id="contact-message"
          className="rmc-textarea"
          name="message"
          rows={6}
          required
          placeholder={t.contactMessagePlaceholder}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>
      <button type="submit" className="rmc-primary" aria-busy={status === "sending" ? "true" : undefined}>
        {status === "sending" ? t.contactSending : t.contactSend}
      </button>
      <p className="contact-status" data-shipsite-status="" role="status" aria-live="polite">
        {statusText}
      </p>
    </form>
  );
}
