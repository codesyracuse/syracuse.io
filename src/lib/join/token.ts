/**
 * Signed review links. Everything a reviewer needs is in the token itself,
 * signed with JOIN_REVIEW_SECRET, so the site keeps no store of pending
 * requests. The token is signed, not encrypted: it holds only what the Slack
 * message already shows.
 */

/** What a review link carries. */
export interface ReviewRequest {
  email: string;
  slack: boolean;
  newsletter: boolean;
  heard: string;
  ties: string;
  /** When the link stops working, in ms since the epoch. */
  expires: number;
}

/** How long a review link works. */
export const REVIEW_LINK_DAYS = 30;
/** Answers are cut to this in the token, to keep links a sensible length. */
const MAX_TOKEN_ANSWER = 300;

const enc = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
  try {
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signReview(
  req: Omit<ReviewRequest, "expires">,
  secret: string,
  now = Date.now()
): Promise<string> {
  const payload = {
    e: req.email,
    s: req.slack ? 1 : 0,
    n: req.newsletter ? 1 : 0,
    h: req.heard.slice(0, MAX_TOKEN_ANSWER),
    t: req.ties.slice(0, MAX_TOKEN_ANSWER),
    x: now + REVIEW_LINK_DAYS * 24 * 60 * 60 * 1000,
  };
  const body = toBase64Url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign(
    "HMAC",
    await key(secret),
    enc.encode(body)
  );
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

/** The request in a token, or null if it's forged, mangled or expired. */
export async function verifyReview(
  token: string,
  secret: string,
  now = Date.now()
): Promise<ReviewRequest | null> {
  const [body, sigText, extra] = token.split(".");
  if (!body || !sigText || extra !== undefined) return null;
  const sig = fromBase64Url(sigText);
  if (!sig) return null;
  // crypto.subtle.verify compares in constant time.
  const ok = await crypto.subtle.verify(
    "HMAC",
    await key(secret),
    sig,
    enc.encode(body)
  );
  if (!ok) return null;
  const bytes = fromBase64Url(body);
  if (!bytes) return null;
  try {
    const p = JSON.parse(new TextDecoder().decode(bytes)) as Record<
      string,
      unknown
    >;
    if (typeof p.e !== "string" || typeof p.x !== "number") return null;
    if (p.x < now) return null;
    return {
      email: p.e,
      slack: p.s === 1,
      newsletter: p.n === 1,
      heard: typeof p.h === "string" ? p.h : "",
      ties: typeof p.t === "string" ? p.t : "",
      expires: p.x,
    };
  } catch {
    return null;
  }
}
