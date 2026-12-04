/**
 * The approve/deny page behind the link in each Slack review message.
 *
 * GET shows the request with Approve and Deny buttons and changes nothing, so
 * Slack's link previews can't act on it. The buttons POST back here.
 *
 * - Approve: someone who asked for the email is added to Buttondown, which
 *   sends its confirmation email. Someone who asked for the Slack gets an
 *   email from the reviewer: the page opens it ready to send, with the invite
 *   link, because Slack only sends invites by itself on Enterprise plans.
 * - Deny: nothing is sent to them.
 *
 * Either way, an incoming webhook gets a short note in the review channel so
 * the channel shows what happened. Anyone with the link can use it, so the
 * link should only ever be posted in a private channel.
 */
import { addToButtondown } from "./buttondown";
import {
  isSlackHook,
  isWorkflowTrigger,
  postToSlack,
  slackSafe,
} from "./slack";
import { verifyReview, type ReviewRequest } from "./token";

type Fetch = typeof fetch;

export interface ReviewConfig {
  buttondownApiKey?: string;
  slackReviewWebhookUrl?: string;
  reviewSecret?: string;
  /**
   * The Slack invite link for approved requests. A secret, never in the repo,
   * so it only reaches people who were approved.
   */
  slackInviteUrl?: string;
}

export interface ReviewPage {
  status: number;
  title: string;
  /** HTML for the page body. Everything from the request is escaped. */
  body: string;
}

function html(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wants(r: ReviewRequest): string {
  return [r.slack && "the Slack", r.newsletter && "the email"]
    .filter(Boolean)
    .join(" and ");
}

const invalid: ReviewPage = {
  status: 400,
  title: "Link expired",
  body: "<p>This review link has expired or isn't valid. Handle the request by hand from the Slack message.</p>",
};

const notConfigured: ReviewPage = {
  status: 503,
  title: "Not set up",
  body: "<p>Review links aren't set up on this site (JOIN_REVIEW_SECRET).</p>",
};

function summary(r: ReviewRequest): string {
  const answer = (t: string) => (t ? html(t) : "<em>(no answer)</em>");
  return [
    `<p><strong>${html(r.email)}</strong> wants ${wants(r)}.</p>`,
    "<p>How'd you hear about us?</p>",
    `<blockquote>${answer(r.heard)}</blockquote>`,
    "<p>What are your ties to Syracuse?</p>",
    `<blockquote>${answer(r.ties)}</blockquote>`,
  ].join("\n");
}

/** The page the Slack link opens. Changes nothing. */
export async function showReview(
  token: string,
  config: ReviewConfig,
  now = Date.now()
): Promise<ReviewPage> {
  if (!config.reviewSecret) return notConfigured;
  const r = await verifyReview(token, config.reviewSecret, now);
  if (!r) return invalid;
  const t = html(token);
  return {
    status: 200,
    title: "Review a /join request",
    body: [
      summary(r),
      `<form method="post"><input type="hidden" name="t" value="${t}"><button name="action" value="approve">Approve</button> <button name="action" value="deny">Deny</button></form>`,
    ].join("\n"),
  };
}

/** The invite email, as a link that opens it ready to send. */
function inviteMailto(email: string, inviteUrl: string): string {
  const subject = "Your invite to the syracuse.io Slack";
  const body = [
    "Hi,",
    "",
    "Thanks for asking to join the syracuse.io Slack. Here's your invite:",
    inviteUrl,
    "",
    "See you there.",
  ].join("\n");
  // Keep the @ readable: some mail apps don't decode %40 in the address.
  const to = encodeURIComponent(email).replace(/%40/g, "@");
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** What the Approve or Deny button does. */
export async function actOnReview(
  token: string,
  action: string,
  config: ReviewConfig,
  fetchImpl: Fetch = fetch,
  now = Date.now()
): Promise<ReviewPage> {
  if (!config.reviewSecret) return notConfigured;
  const r = await verifyReview(token, config.reviewSecret, now);
  if (!r) return invalid;
  if (action !== "approve" && action !== "deny") {
    return {
      status: 400,
      title: "Pick one",
      body: "<p>Use Approve or Deny.</p>",
    };
  }

  const lines: string[] = [];
  const notes: string[] = [];
  let status = 200;

  if (action === "deny") {
    lines.push(`<p>Denied. Nothing was sent to ${html(r.email)}.</p>`);
    notes.push("denied");
  } else {
    if (r.newsletter) {
      if (!config.buttondownApiKey) {
        status = 503;
        lines.push(
          "<p>Couldn't add them to the email: BUTTONDOWN_API_KEY isn't set. Add them in Buttondown by hand.</p>"
        );
        notes.push("email not added (no Buttondown key)");
      } else {
        // No IP: the reviewer is vouching for them, and the visitor's IP is
        // what may have tripped Buttondown's firewall in the first place.
        const result = await addToButtondown(
          config.buttondownApiKey,
          r,
          undefined,
          fetchImpl,
          "join-review"
        );
        if (result === "added") {
          lines.push(
            "<p>Added to the email. Buttondown will ask them to confirm.</p>"
          );
          notes.push("added to the email");
        } else if (result === "blocked") {
          lines.push(
            "<p>Buttondown's firewall still blocks this address. If you're sure, add them in Buttondown by hand.</p>"
          );
          notes.push("Buttondown still blocks them");
        } else {
          status = 502;
          lines.push(
            "<p>Buttondown returned an error, so they weren't added. Try the button again in a bit.</p>"
          );
          notes.push("Buttondown error, not added");
        }
      }
    }
    if (r.slack) {
      const invite = config.slackInviteUrl?.startsWith("https://")
        ? config.slackInviteUrl
        : "";
      if (!invite) {
        lines.push(
          "<p>SLACK_INVITE_URL isn't set, so the invite email below has no link. Paste the invite link into it before you send it.</p>"
        );
      }
      lines.push(
        `<p>Slack invites go out by email. <a href="${html(inviteMailto(r.email, invite || "[invite link]"))}">Open the invite email</a> to send it from your mail app.</p>`
      );
      notes.push("Slack invite email opened for the reviewer");
    }
    notes.unshift("approved");
  }

  // A note in the channel, so it shows what happened. Only for an incoming
  // webhook: posting to a workflow trigger would start the workflow again.
  const url = config.slackReviewWebhookUrl;
  if (isSlackHook(url) && !isWorkflowTrigger(url)) {
    await postToSlack(
      url,
      { text: `${slackSafe(r.email)}: ${notes.join(", ")}.` },
      fetchImpl
    );
  }

  return {
    status,
    title: action === "deny" ? "Denied" : "Approved",
    body: [summary(r), ...lines].join("\n"),
  };
}
