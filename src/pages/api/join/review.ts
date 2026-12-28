/**
 * /api/join/review?t=...: the approve/deny page linked from each Slack review
 * message. The logic is in src/lib/join/review.ts. GET only shows the request;
 * the buttons POST.
 */
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import {
  actOnReview,
  showReview,
  type ReviewConfig,
  type ReviewPage,
} from "../../../lib/join/review";

export const prerender = false;

type Env = Record<string, string | undefined>;

function config(): ReviewConfig {
  const vars = env as unknown as Env;
  return {
    buttondownApiKey: vars.BUTTONDOWN_API_KEY,
    slackReviewWebhookUrl: vars.SLACK_REVIEW_WEBHOOK_URL,
    reviewSecret: vars.JOIN_REVIEW_SECRET,
    slackInviteUrl: vars.SLACK_INVITE_URL,
    resendApiKey: vars.RESEND_API_KEY,
    emailFrom: vars.JOIN_EMAIL_FROM,
    githubToken: vars.GITHUB_TOKEN,
  };
}

function page(p: ReviewPage): Response {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${p.title} · syracuse.io</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:36rem;margin:2rem auto;padding:0 1rem}blockquote{margin:.25rem 0 1rem;padding-left:.75rem;border-left:3px solid #ccc;white-space:pre-wrap}button{font:inherit;padding:.5rem 1rem;margin-right:.5rem}h2{font-size:1.1rem}.profile{display:flex;gap:1rem;margin:0 0 1rem;overflow-wrap:anywhere}.profile img{border-radius:4px;flex:none}</style><h1>${p.title}</h1>\n${p.body}</html>`,
    {
      status: p.status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex",
        "Referrer-Policy": "no-referrer",
      },
    }
  );
}

export const GET: APIRoute = async ({ url }) =>
  page(await showReview(url.searchParams.get("t") ?? "", config()));

export const POST: APIRoute = async ({ request }) => {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const t = form.get("t");
  const action = form.get("action");
  return page(
    await actOnReview(
      typeof t === "string" ? t : "",
      typeof action === "string" ? action : "",
      config()
    )
  );
};
