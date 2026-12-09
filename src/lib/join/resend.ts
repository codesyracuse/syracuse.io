/** Sending one email through Resend's API. */

type Fetch = typeof fetch;

/** Used when JOIN_EMAIL_FROM isn't set. Its domain must be verified in Resend. */
export const DEFAULT_FROM = "CODE Syracuse <hi@syracuse.io>";

export interface Email {
  from: string;
  to: string;
  subject: string;
  text: string;
  /**
   * Resend sends only once per key for 24 hours, so a second press of the
   * same button doesn't send the email twice.
   */
  idempotencyKey?: string;
}

export async function sendWithResend(
  apiKey: string,
  email: Email,
  fetchImpl: Fetch
): Promise<boolean> {
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(email.idempotencyKey && {
          "Idempotency-Key": email.idempotencyKey,
        }),
      },
      body: JSON.stringify({
        from: email.from,
        to: [email.to],
        subject: email.subject,
        text: email.text,
      }),
    });
    if (res.ok) return true;
    // Resend's error body says what's wrong (an unverified domain, a bad key)
    // and never holds the key itself.
    console.error(
      `join: Resend returned ${res.status}`,
      (await res.text()).slice(0, 300)
    );
    return false;
  } catch (err) {
    console.error("join: Resend request failed", err);
    return false;
  }
}

/** A short, stable key for one action on one review link. */
export async function idempotencyKey(...parts: string[]): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(parts.join("\n"))
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
