/**
 * POST /api/join: the only page on the site that runs on request. The form on
 * /join posts here; the logic is in src/lib/join/handle.ts.
 *
 * Keys are Worker secrets (`npx wrangler secret put NAME`), never in the page:
 * BUTTONDOWN_API_KEY, SLACK_REVIEW_WEBHOOK_URL, JOIN_REVIEW_SECRET,
 * SLACK_INVITE_URL, RESEND_API_KEY and JOIN_EMAIL_FROM (read by the review
 * page) and TURNSTILE_SECRET_KEY.
 * Locally, put them in .dev.vars (gitignored).
 */
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { handleJoin } from "../../lib/join/handle";

export const prerender = false;

type Env = Record<string, string | undefined>;
type CfProperties = { country?: string; region?: string; city?: string };

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const vars = env as unknown as Env;
  const cf = (request as unknown as { cf?: CfProperties }).cf;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const result = await handleJoin(
    form,
    {
      ip: clientAddress,
      country: cf?.country,
      region: cf?.region,
      city: cf?.city,
      origin: new URL(request.url).origin,
    },
    {
      buttondownApiKey: vars.BUTTONDOWN_API_KEY,
      turnstileSecretKey: vars.TURNSTILE_SECRET_KEY,
      slackReviewWebhookUrl: vars.SLACK_REVIEW_WEBHOOK_URL,
      reviewSecret: vars.JOIN_REVIEW_SECRET,
    }
  );

  // The page's script asks for JSON. Without JavaScript the browser posted
  // the form itself, so send it somewhere it can show.
  if (request.headers.get("accept")?.includes("application/json")) {
    return Response.json(
      { ok: result.ok, message: result.message },
      { status: result.status, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (result.ok)
    return Response.redirect(new URL("/join/thanks", request.url), 303);
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>syracuse.io</title><p>${result.message}</p><p><a href="/join">Back to the form</a></p>`,
    {
      status: result.status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
};

/** Anything other than a POST gets sent to the form. */
export const ALL: APIRoute = ({ request }) =>
  Response.redirect(new URL("/join", request.url), 303);
