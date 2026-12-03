/**
 * The server side of /join: checks for bots, adds people to the newsletter,
 * and puts anyone who needs a human look into the review queue.
 *
 * Kept free of Cloudflare imports so the unit tests can run it with a fake
 * fetch. `src/pages/api/join.ts` wires it to the request and the Worker's env.
 *
 * Who goes where:
 * - Newsletter, browser in Eastern time: added to Buttondown right away.
 *   Buttondown emails them to confirm (double opt-in) before they get anything.
 * - Slack (always), or a browser outside Eastern time (or no time zone at
 *   all): the review queue. After a look, we add them to Buttondown and send
 *   the Slack link by hand.
 * - Bots (filled the hidden field, or submitted faster than a person can):
 *   told "thanks" and dropped, so they learn nothing.
 */
import { isEasternTimeZone } from "./eastern";

export interface JoinConfig {
  buttondownApiKey?: string;
  turnstileSecretKey?: string;
  /**
   * Where review requests go: a Slack incoming webhook
   * (hooks.slack.com/services/...) or a Workflow Builder webhook trigger
   * (hooks.slack.com/triggers/...).
   */
  slackReviewWebhookUrl?: string;
}

export interface JoinContext {
  ip?: string;
  /** From Cloudflare's request.cf, when present. */
  country?: string;
  region?: string;
  city?: string;
}

export interface JoinResult {
  status: number;
  ok: boolean;
  message: string;
}

type Fetch = typeof fetch;

/** The hidden field people never see. Anything in it means a bot. */
export const HONEYPOT_FIELD = "leave_blank";
/** Faster than this from page load to submit, and it wasn't a person. */
export const MIN_ELAPSED_MS = 2500;

const MAX_ANSWER = 500;
const CONTACT = "hi@syracuse.io";

const MSG = {
  noEmail: "Add your email address.",
  badEmail: "That email address doesn't look right.",
  noChoice: "Pick the Slack, the email, or both.",
  notHuman:
    "We couldn't tell you're a person. Give it another try, or email " +
    CONTACT +
    ".",
  broken: `Something broke on our end. Email ${CONTACT} and we'll get you in.`,
};

interface Signup {
  email: string;
  slack: boolean;
  newsletter: boolean;
  heard: string;
  ties: string;
  timeZone: string;
}

function field(form: FormData, name: string): string {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
}

function answer(form: FormData, name: string): string {
  return field(form, name).slice(0, MAX_ANSWER);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What we tell someone once their request is in. */
function thanks(s: Signup, added: boolean): string {
  const parts: string[] = [];
  if (s.newsletter && added) {
    parts.push("Check your inbox to confirm your email address.");
  }
  if (s.slack && (!s.newsletter || added)) {
    parts.push(
      "We look at Slack requests by hand to keep spammers out, so your invite will come by email in a few days."
    );
  } else if (s.slack) {
    parts.push(
      "We look at requests by hand to keep spammers out, so give us a few days. Your Slack invite and the email will follow."
    );
  } else if (!added) {
    parts.push(
      "We look at some signups by hand to keep spammers out, so give us a few days to add you."
    );
  }
  return ["Thanks!", ...parts].join(" ");
}

async function verifyTurnstile(
  secret: string,
  token: string,
  ip: string | undefined,
  fetchImpl: Fetch
): Promise<boolean> {
  if (!token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetchImpl(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body }
    );
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

type AddResult = "added" | "blocked" | "error";

/** Buttondown's error codes for a subscriber its firewall turned away. */
const BLOCKED_CODES = [
  "ip_address_spammy",
  "email_blocked",
  "subscriber_blocked",
];
const EXISTS_CODES = ["email_already_exists", "subscriber_already_exists"];

async function addToButtondown(
  apiKey: string,
  s: Signup,
  ip: string | undefined,
  fetchImpl: Fetch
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
      // confirmation email. Passing the visitor's IP lets Buttondown's
      // firewall judge them instead of judging our server.
      body: JSON.stringify({
        email_address: s.email,
        ip_address: ip,
        referrer_url: "https://syracuse.io/join",
        utm_source: "syracuse.io",
        utm_medium: "join",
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

/**
 * Text from the form, made safe for a Slack message: escaping &, < and >
 * means nobody can sneak in an @channel, a mention or a disguised link.
 */
function slackSafe(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** A free-text answer as a Slack code block it can't break out of. */
function quoted(text: string): string {
  if (!text) return "_(no answer)_";
  return "```" + slackSafe(text).replace(/`/g, "'") + "```";
}

const SLACK_HOOKS = "https://hooks.slack.com/";

/**
 * The review queue: one Slack message per request. Returns false when the
 * queue isn't configured or Slack fails, so the caller can tell the person to
 * email us instead of losing them.
 *
 * An incoming webhook gets a ready-made message in `text`. A Workflow Builder
 * trigger gets the same `text` plus each detail as its own variable, so a
 * workflow can lay them out or add buttons however it likes.
 */
async function queueForReview(
  config: JoinConfig,
  s: Signup,
  reasons: string[],
  newsletterStatus: string,
  ctx: JoinContext,
  fetchImpl: Fetch
): Promise<boolean> {
  const url = config.slackReviewWebhookUrl;
  if (!url || !url.startsWith(SLACK_HOOKS)) {
    console.error(
      "join: review queue isn't configured (SLACK_REVIEW_WEBHOOK_URL)"
    );
    return false;
  }
  const details = {
    email: slackSafe(s.email),
    wants: [s.slack && "Slack", s.newsletter && "the email"]
      .filter(Boolean)
      .join(" and "),
    reasons: slackSafe(reasons.join("; ")),
    time_zone: slackSafe(s.timeZone || "not reported"),
    location: slackSafe(
      [ctx.city, ctx.region, ctx.country].filter(Boolean).join(", ") ||
        "unknown"
    ),
    newsletter: newsletterStatus,
    heard: slackSafe(s.heard || "(no answer)"),
    ties: slackSafe(s.ties || "(no answer)"),
  };
  const text = [
    `*New /join request from ${details.email}*`,
    `• *Wants:* ${details.wants}`,
    `• *Why it's in review:* ${details.reasons}`,
    `• *Browser time zone:* ${details.time_zone}`,
    `• *Location from IP:* ${details.location}`,
    `• *Newsletter:* ${details.newsletter}`,
    "*How'd you hear about us?*",
    quoted(s.heard),
    "*What are your ties to Syracuse?*",
    quoted(s.ties),
    "To approve, add them to Buttondown if they asked for the email and send them the Slack link. Otherwise ignore this.",
  ].join("\n");
  const isWorkflow = url.startsWith(SLACK_HOOKS + "triggers/");

  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(isWorkflow ? { text, ...details } : { text }),
    });
    if (res.ok) return true;
    console.error(`join: Slack returned ${res.status}`);
    return false;
  } catch (err) {
    console.error("join: Slack request failed", err);
    return false;
  }
}

export async function handleJoin(
  form: FormData,
  ctx: JoinContext,
  config: JoinConfig,
  fetchImpl: Fetch = fetch
): Promise<JoinResult> {
  const s: Signup = {
    email: field(form, "email").toLowerCase(),
    slack: form.get("slack") != null,
    newsletter: form.get("newsletter") != null,
    heard: answer(form, "heard"),
    ties: answer(form, "ties"),
    timeZone: field(form, "tz").slice(0, 64),
  };

  if (!s.email) return { status: 400, ok: false, message: MSG.noEmail };
  if (s.email.length > 254 || !EMAIL_RE.test(s.email)) {
    return { status: 400, ok: false, message: MSG.badEmail };
  }
  if (!s.slack && !s.newsletter) {
    return { status: 400, ok: false, message: MSG.noChoice };
  }

  // Bots: say thanks and do nothing.
  const elapsed = Number(field(form, "elapsed"));
  const tooFast = field(form, "elapsed") !== "" && elapsed < MIN_ELAPSED_MS;
  if (field(form, HONEYPOT_FIELD) || tooFast) {
    return { status: 200, ok: true, message: thanks(s, true) };
  }

  if (config.turnstileSecretKey) {
    const human = await verifyTurnstile(
      config.turnstileSecretKey,
      field(form, "cf-turnstile-response"),
      ctx.ip,
      fetchImpl
    );
    if (!human) return { status: 400, ok: false, message: MSG.notHuman };
  }

  const reasons: string[] = [];
  if (s.slack) reasons.push("asked for Slack");
  if (!isEasternTimeZone(s.timeZone)) {
    reasons.push(
      s.timeZone
        ? `time zone outside Eastern (${s.timeZone})`
        : "browser didn't report a time zone"
    );
  }

  let added = false;
  let newsletterStatus = "didn't ask for it";
  if (s.newsletter) {
    if (isEasternTimeZone(s.timeZone)) {
      if (!config.buttondownApiKey) {
        console.error("join: BUTTONDOWN_API_KEY isn't set");
        return { status: 503, ok: false, message: MSG.broken };
      }
      const result = await addToButtondown(
        config.buttondownApiKey,
        s,
        ctx.ip,
        fetchImpl
      );
      if (result === "added") {
        added = true;
        newsletterStatus = "added to Buttondown, waiting on their confirmation";
      } else if (result === "blocked") {
        reasons.push("Buttondown's firewall blocked the signup");
        newsletterStatus = "blocked by Buttondown's firewall, not added";
      } else {
        reasons.push("Buttondown returned an error");
        newsletterStatus = "not added (Buttondown error)";
      }
    } else {
      newsletterStatus = "not added yet, waiting on review";
    }
  }

  if (reasons.length > 0) {
    const queued = await queueForReview(
      config,
      s,
      reasons,
      newsletterStatus,
      ctx,
      fetchImpl
    );
    if (!queued) return { status: 503, ok: false, message: MSG.broken };
  }

  return { status: 200, ok: true, message: thanks(s, added) };
}
