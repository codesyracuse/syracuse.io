/** Adding someone to the newsletter through Buttondown's API. */

type Fetch = typeof fetch;

export type AddResult = "added" | "blocked" | "error";

export interface Subscriber {
  email: string;
  heard: string;
  ties: string;
}

/** Buttondown's error codes for a subscriber its firewall turned away. */
const BLOCKED_CODES = [
  "ip_address_spammy",
  "email_blocked",
  "subscriber_blocked",
];
const EXISTS_CODES = ["email_already_exists", "subscriber_already_exists"];

/**
 * Adds them unconfirmed, so Buttondown sends its confirmation email (double
 * opt-in). Pass the visitor's IP when there is one, so Buttondown's firewall
 * judges them instead of our server.
 */
export async function addToButtondown(
  apiKey: string,
  s: Subscriber,
  ip: string | undefined,
  fetchImpl: Fetch,
  medium = "join"
): Promise<AddResult> {
  const notes = [
    s.heard && `How they heard: ${s.heard}`,
    s.ties && `Ties to Syracuse: ${s.ties}`,
  ]
    .filter(Boolean)
    .join("\n");
  try {
    const res = await fetchImpl("https://api.buttondown.com/v1/subscribers", {
      method: "POST",
      headers: {
        Authorization: `Token ${apiKey}`,
        "Content-Type": "application/json",
      },
      // No `type`: new API subscribers start unactivated and get Buttondown's
      // confirmation email.
      body: JSON.stringify({
        email_address: s.email,
        ...(ip && { ip_address: ip }),
        referrer_url: "https://syracuse.io/join",
        utm_source: "syracuse.io",
        utm_medium: medium,
        ...(notes && { notes }),
      }),
    });
    if (res.ok) return "added";
    const text = await res.text();
    if (EXISTS_CODES.some((c) => text.includes(c))) return "added";
    if (BLOCKED_CODES.some((c) => text.includes(c))) return "blocked";
    console.error(`join: Buttondown returned ${res.status}`);
    return "error";
  } catch (err) {
    console.error("join: Buttondown request failed", err);
    return "error";
  }
}
