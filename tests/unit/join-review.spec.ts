import { test, expect } from "@playwright/test";
import { signReview, verifyReview } from "../../src/lib/join/token";
import { actOnReview, showReview } from "../../src/lib/join/review";

const SECRET = "test-secret";
const INCOMING = "https://hooks.slack.com/services/T0/B0/abc";
const INVITE = "https://join.slack.com/t/example/shared_invite/zt-test";
const req = {
  email: "sam@example.com",
  slack: true,
  newsletter: true,
  heard: "Open Hack",
  ties: "<b>live here</b>",
};

type Call = { url: string; init?: RequestInit };

function fakeFetch(buttondown?: Response, resend?: Response) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.includes("buttondown"))
      return buttondown ?? new Response("{}", { status: 201 });
    if (u.includes("hooks.slack.com")) return new Response("ok");
    if (u.includes("api.resend.com"))
      return resend ?? new Response('{"id":"x"}', { status: 200 });
    throw new Error(`unexpected fetch ${u}`);
  }) as typeof fetch;
  return { fn, calls };
}

/** Every lookup answers "not found". */
const nothingPublic = (async () =>
  new Response("", { status: 404 })) as unknown as typeof fetch;

const hosts = (calls: Call[]) => calls.map((c) => new URL(c.url).hostname);

test.describe("review tokens", () => {
  test("round-trip, and reject forgeries, other secrets and old links", async () => {
    const now = Date.UTC(2026, 11, 3);
    const token = await signReview(req, SECRET, now);
    expect(await verifyReview(token, SECRET, now)).toMatchObject(req);
    expect(await verifyReview(token, "other", now)).toBeNull();

    const [body, sig] = token.split(".");
    const forged = btoa(
      JSON.stringify({
        e: "evil@example.com",
        s: 1,
        n: 1,
        h: "",
        t: "",
        x: now * 2,
      })
    )
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    expect(await verifyReview(`${forged}.${sig}`, SECRET, now)).toBeNull();
    expect(await verifyReview(`${body}.`, SECRET, now)).toBeNull();
    expect(await verifyReview("nonsense", SECRET, now)).toBeNull();

    const in31Days = now + 31 * 24 * 60 * 60 * 1000;
    expect(await verifyReview(token, SECRET, in31Days)).toBeNull();
  });
});

test.describe("review page", () => {
  test("opening the link changes nothing and escapes what they typed", async () => {
    const token = await signReview(req, SECRET);
    const p = await showReview(token, { reviewSecret: SECRET }, nothingPublic);
    expect(p.status).toBe(200);
    expect(p.body).toContain('method="post"');
    expect(p.body).toContain('value="approve"');
    expect(p.body).toContain('value="deny"');
    expect(p.body).toContain("&lt;b&gt;live here&lt;/b&gt;");
    expect(p.body).not.toContain("<b>live here");
  });

  test("a bad link or a missing secret says so", async () => {
    expect((await showReview("nope", { reviewSecret: SECRET })).status).toBe(
      400
    );
    expect((await showReview("nope", {})).status).toBe(503);
  });

  test("approve adds the newsletter, emails the invite through Resend and notes it in Slack", async () => {
    const token = await signReview(req, SECRET);
    const { fn, calls } = fakeFetch();
    const p = await actOnReview(
      token,
      "approve",
      {
        reviewSecret: SECRET,
        buttondownApiKey: "bd",
        slackReviewWebhookUrl: INCOMING,
        slackInviteUrl: INVITE,
        resendApiKey: "re_test",
      },
      fn
    );
    expect(p.status).toBe(200);
    expect(hosts(calls)).toEqual([
      "api.buttondown.com",
      "api.resend.com",
      "hooks.slack.com",
    ]);
    const sent = calls[1];
    const headers = sent.init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer re_test");
    expect(headers["Idempotency-Key"]).toMatch(/^[0-9a-f]{64}$/);
    const email = JSON.parse(String(sent.init?.body));
    expect(email.to).toEqual(["sam@example.com"]);
    expect(email.from).toBe("CODE Syracuse <hi@syracuse.io>");
    expect(email.text).toContain(INVITE);
    expect(email.html).toBeUndefined();
    expect(p.body).toContain("Emailed the Slack invite to sam@example.com");
    expect(p.body).not.toContain("mailto:");
    const note = JSON.parse(String(calls[2].init?.body)).text;
    expect(note).toContain("approved");
    expect(note).toContain("Slack invite emailed");
  });

  test("a second press sends with the same key, and JOIN_EMAIL_FROM sets the sender", async () => {
    const token = await signReview({ ...req, newsletter: false }, SECRET);
    const cfg = {
      reviewSecret: SECRET,
      slackInviteUrl: INVITE,
      resendApiKey: "re_test",
      emailFrom: "Syracuse Tech <hello@example.org>",
    };
    const keys: string[] = [];
    for (let i = 0; i < 2; i++) {
      const { fn, calls } = fakeFetch();
      await actOnReview(token, "approve", cfg, fn);
      const sent = calls.find((c) => c.url.includes("resend"));
      expect(JSON.parse(String(sent?.init?.body)).from).toBe(cfg.emailFrom);
      keys.push(
        (sent?.init?.headers as Record<string, string>)["Idempotency-Key"]
      );
    }
    expect(keys[0]).toBe(keys[1]);

    const other = await signReview(
      { ...req, email: "kim@example.com" },
      SECRET
    );
    const { fn, calls } = fakeFetch();
    await actOnReview(other, "approve", cfg, fn);
    const sent = calls.find((c) => c.url.includes("resend"));
    expect(
      (sent?.init?.headers as Record<string, string>)["Idempotency-Key"]
    ).not.toBe(keys[0]);
  });

  test("if Resend fails, the reviewer gets the draft and Slack says it wasn't sent", async () => {
    const token = await signReview({ ...req, newsletter: false }, SECRET);
    const { fn, calls } = fakeFetch(
      undefined,
      new Response('{"message":"domain is not verified"}', { status: 403 })
    );
    const p = await actOnReview(
      token,
      "approve",
      {
        reviewSecret: SECRET,
        slackReviewWebhookUrl: INCOMING,
        slackInviteUrl: INVITE,
        resendApiKey: "re_test",
      },
      fn
    );
    expect(p.status).toBe(502);
    expect(p.body).toContain("Resend didn't send");
    expect(p.body).toContain("mailto:sam@example.com?");
    const note = JSON.parse(String(calls.at(-1)?.init?.body)).text;
    expect(note).toContain("FAILED");
  });

  test("without a Resend key, the reviewer gets the draft and Slack says it wasn't sent", async () => {
    const token = await signReview(req, SECRET);
    const { fn, calls } = fakeFetch();
    const p = await actOnReview(
      token,
      "approve",
      {
        reviewSecret: SECRET,
        buttondownApiKey: "bd",
        slackReviewWebhookUrl: INCOMING,
        slackInviteUrl: INVITE,
      },
      fn
    );
    expect(p.status).toBe(200);
    expect(hosts(calls)).toEqual(["api.buttondown.com", "hooks.slack.com"]);
    const added = JSON.parse(String(calls[0].init?.body));
    expect(added.email_address).toBe("sam@example.com");
    expect(added.type).toBeUndefined();
    expect(added.ip_address).toBeUndefined();
    expect(p.body).toContain("mailto:sam@example.com?");
    expect(p.body).toContain(encodeURIComponent(INVITE));
    expect(p.body).toContain("RESEND_API_KEY isn't set");
    expect(p.body).not.toContain("SLACK_INVITE_URL isn't set");
    const note = JSON.parse(String(calls[1].init?.body)).text;
    expect(note).toContain("approved");
    expect(note).toContain("NOT emailed");
  });

  test("without the invite secret, the reviewer is told to paste the link in", async () => {
    const token = await signReview({ ...req, newsletter: false }, SECRET);
    const { fn, calls } = fakeFetch();
    const p = await actOnReview(
      token,
      "approve",
      { reviewSecret: SECRET, resendApiKey: "re_test" },
      fn
    );
    expect(calls).toHaveLength(0);
    expect(p.body).toContain("SLACK_INVITE_URL isn't set");
    expect(p.body).toContain(encodeURIComponent("[invite link]"));
  });

  test("deny sends nothing to them, only a note in Slack", async () => {
    const token = await signReview(req, SECRET);
    const { fn, calls } = fakeFetch();
    const p = await actOnReview(
      token,
      "deny",
      {
        reviewSecret: SECRET,
        buttondownApiKey: "bd",
        slackReviewWebhookUrl: INCOMING,
      },
      fn
    );
    expect(p.title).toBe("Denied");
    expect(hosts(calls)).toEqual(["hooks.slack.com"]);
    expect(JSON.parse(String(calls[0].init?.body)).text).toContain("denied");
  });

  test("a workflow trigger isn't posted to again, so the workflow doesn't rerun", async () => {
    const token = await signReview({ ...req, slack: false }, SECRET);
    const { fn, calls } = fakeFetch();
    await actOnReview(
      token,
      "approve",
      {
        reviewSecret: SECRET,
        buttondownApiKey: "bd",
        slackReviewWebhookUrl: "https://hooks.slack.com/triggers/T0/1/abc",
      },
      fn
    );
    expect(hosts(calls)).toEqual(["api.buttondown.com"]);
  });

  test("a bad token or action does nothing", async () => {
    const { fn, calls } = fakeFetch();
    const cfg = {
      reviewSecret: SECRET,
      buttondownApiKey: "bd",
      slackReviewWebhookUrl: INCOMING,
    };
    expect((await actOnReview("nope", "approve", cfg, fn)).status).toBe(400);
    const token = await signReview(req, SECRET);
    expect((await actOnReview(token, "delete", cfg, fn)).status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});
