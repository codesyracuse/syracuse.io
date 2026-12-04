import { test, expect } from "@playwright/test";
import { handleJoin, type JoinConfig } from "../../src/lib/join/handle";
import { isEasternTimeZone } from "../../src/lib/join/eastern";

const CONFIG: JoinConfig = {
  buttondownApiKey: "bd-key",
  slackReviewWebhookUrl: "https://hooks.slack.com/services/T0/B0/abc",
};

const WORKFLOW_URL = "https://hooks.slack.com/triggers/T0/1/abc";

type Call = { url: string; init?: RequestInit };

/** A fetch that records calls and answers per host. */
function fakeFetch(
  answers: Partial<Record<"buttondown" | "slack" | "turnstile", Response>> = {}
) {
  const calls: Call[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    if (u.includes("buttondown")) {
      return answers.buttondown ?? new Response("{}", { status: 201 });
    }
    if (u.includes("hooks.slack.com")) {
      return answers.slack ?? new Response("ok");
    }
    if (u.includes("turnstile")) {
      return answers.turnstile ?? Response.json({ success: true });
    }
    throw new Error(`unexpected fetch ${u}`);
  }) as typeof fetch;
  return { fn, calls };
}

function fd(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const person = {
  email: "Sam@Example.com",
  tz: "America/New_York",
  elapsed: "12000",
};

const hosts = (calls: Call[]) => calls.map((c) => new URL(c.url).hostname);

test.describe("isEasternTimeZone", () => {
  test("knows Eastern from the rest", () => {
    expect(isEasternTimeZone("America/New_York")).toBe(true);
    expect(isEasternTimeZone("America/Toronto")).toBe(true);
    expect(isEasternTimeZone("America/Indiana/Knox")).toBe(false);
    expect(isEasternTimeZone("America/Chicago")).toBe(false);
    expect(isEasternTimeZone("Asia/Kolkata")).toBe(false);
    expect(isEasternTimeZone("")).toBe(false);
    expect(isEasternTimeZone(undefined)).toBe(false);
  });
});

test.describe("handleJoin", () => {
  test("Eastern newsletter signup goes straight to Buttondown, no review", async () => {
    const { fn, calls } = fakeFetch();
    const r = await handleJoin(
      fd({ ...person, newsletter: "1", heard: "Open Hack", ties: "live here" }),
      { ip: "203.0.113.9" },
      CONFIG,
      fn
    );
    expect(r).toMatchObject({ status: 200, ok: true });
    expect(r.message).toMatch(/confirm/);
    expect(hosts(calls)).toEqual(["api.buttondown.com"]);
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body).toMatchObject({
      email_address: "sam@example.com",
      ip_address: "203.0.113.9",
    });
    // Double opt-in stays on: we never mark them as already confirmed.
    expect(body.type).toBeUndefined();
    expect(body.notes).toContain("Open Hack");
    expect(
      (calls[0].init?.headers as Record<string, string>).Authorization
    ).toBe("Token bd-key");
  });

  test("Slack always goes to review, and the newsletter part still goes through", async () => {
    const { fn, calls } = fakeFetch();
    const r = await handleJoin(
      fd({ ...person, newsletter: "1", slack: "1" }),
      {},
      CONFIG,
      fn
    );
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/Slack requests by hand/);
    expect(hosts(calls)).toEqual(["api.buttondown.com", "hooks.slack.com"]);
    expect(calls[1].url).toBe(CONFIG.slackReviewWebhookUrl);
    const msg = JSON.parse(String(calls[1].init?.body));
    // An incoming webhook gets just the message.
    expect(Object.keys(msg)).toEqual(["text"]);
    expect(msg.text).toContain("sam@example.com");
    expect(msg.text).toContain("asked for Slack");
    expect(msg.text).toContain("added to Buttondown");
  });

  test("outside Eastern, nothing reaches Buttondown until someone reviews it", async () => {
    const { fn, calls } = fakeFetch();
    const r = await handleJoin(
      fd({ ...person, tz: "Asia/Kolkata", newsletter: "1" }),
      { country: "IN" },
      CONFIG,
      fn
    );
    expect(r.ok).toBe(true);
    expect(hosts(calls)).toEqual(["hooks.slack.com"]);
    const { text } = JSON.parse(String(calls[0].init?.body));
    expect(text).toContain("outside Eastern (Asia/Kolkata)");
    expect(text).toContain("IN");
  });

  test("no time zone at all (no JavaScript) goes to review", async () => {
    const { fn, calls } = fakeFetch();
    await handleJoin(
      fd({ email: "a@example.com", newsletter: "1" }),
      {},
      CONFIG,
      fn
    );
    expect(hosts(calls)).toEqual(["hooks.slack.com"]);
  });

  test("with a review secret, the message links to an approve/deny page", async () => {
    const { fn, calls } = fakeFetch();
    await handleJoin(
      fd({ ...person, slack: "1" }),
      { origin: "https://syracuse.io" },
      { ...CONFIG, reviewSecret: "s3cret" },
      fn
    );
    const { text } = JSON.parse(String(calls[0].init?.body));
    expect(text).toMatch(
      /<https:\/\/syracuse\.io\/api\/join\/review\?t=[\w-]+\.[\w-]+\|Approve or deny>/
    );
  });

  test("a Workflow Builder trigger also gets each detail as its own variable", async () => {
    const { fn, calls } = fakeFetch();
    await handleJoin(
      fd({ ...person, slack: "1", heard: "Open Hack", ties: "live here" }),
      { city: "Syracuse", region: "NY", country: "US" },
      { ...CONFIG, slackReviewWebhookUrl: WORKFLOW_URL },
      fn
    );
    expect(calls[0].url).toBe(WORKFLOW_URL);
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body).toMatchObject({
      email: "sam@example.com",
      wants: "Slack",
      reasons: "asked for Slack",
      time_zone: "America/New_York",
      location: "Syracuse, NY, US",
      newsletter: "didn't ask for it",
      heard: "Open Hack",
      ties: "live here",
    });
    expect(body.text).toContain("sam@example.com");
    for (const v of Object.values(body)) expect(typeof v).toBe("string");
  });

  test("bots get a 'thanks' and nothing else happens", async () => {
    for (const extra of [{ leave_blank: "http://spam" }, { elapsed: "400" }]) {
      const { fn, calls } = fakeFetch();
      const r = await handleJoin(
        fd({ ...person, newsletter: "1", ...extra }),
        {},
        CONFIG,
        fn
      );
      expect(r.ok).toBe(true);
      expect(calls).toHaveLength(0);
    }
  });

  test("with Turnstile on, a missing or bad token is turned away", async () => {
    const config = { ...CONFIG, turnstileSecretKey: "ts-secret" };
    const missing = fakeFetch();
    const r1 = await handleJoin(
      fd({ ...person, newsletter: "1" }),
      {},
      config,
      missing.fn
    );
    expect(r1).toMatchObject({ status: 400, ok: false });
    expect(missing.calls).toHaveLength(0);

    const bad = fakeFetch({ turnstile: Response.json({ success: false }) });
    const r2 = await handleJoin(
      fd({ ...person, newsletter: "1", "cf-turnstile-response": "tok" }),
      { ip: "203.0.113.9" },
      config,
      bad.fn
    );
    expect(r2).toMatchObject({ status: 400, ok: false });
    expect(hosts(bad.calls)).toEqual(["challenges.cloudflare.com"]);

    const good = fakeFetch();
    const r3 = await handleJoin(
      fd({ ...person, newsletter: "1", "cf-turnstile-response": "tok" }),
      {},
      config,
      good.fn
    );
    expect(r3.ok).toBe(true);
    expect(hosts(good.calls)).toEqual([
      "challenges.cloudflare.com",
      "api.buttondown.com",
    ]);
  });

  test("someone already on the list just gets the normal thanks", async () => {
    const { fn } = fakeFetch({
      buttondown: new Response(
        JSON.stringify({ code: "email_already_exists" }),
        {
          status: 400,
        }
      ),
    });
    const r = await handleJoin(
      fd({ ...person, newsletter: "1" }),
      {},
      CONFIG,
      fn
    );
    expect(r.ok).toBe(true);
  });

  test("a signup Buttondown's firewall blocks goes to review instead of vanishing", async () => {
    const { fn, calls } = fakeFetch({
      buttondown: new Response(JSON.stringify({ code: "ip_address_spammy" }), {
        status: 400,
      }),
    });
    const r = await handleJoin(
      fd({ ...person, newsletter: "1" }),
      {},
      CONFIG,
      fn
    );
    expect(r.ok).toBe(true);
    const { text } = JSON.parse(String(calls[1].init?.body));
    expect(text).toContain("firewall blocked");
  });

  test("tells them to email us when it can't store the request", async () => {
    const noQueue = fakeFetch();
    const r1 = await handleJoin(
      fd({ ...person, slack: "1" }),
      {},
      { buttondownApiKey: "bd-key" },
      noQueue.fn
    );
    expect(r1).toMatchObject({ status: 503, ok: false });
    expect(r1.message).toContain("hi@syracuse.io");

    const slackDown = fakeFetch({
      slack: new Response("no_service", { status: 404 }),
    });
    const r2 = await handleJoin(
      fd({ ...person, slack: "1" }),
      {},
      CONFIG,
      slackDown.fn
    );
    expect(r2).toMatchObject({ status: 503, ok: false });

    // A URL that isn't Slack's is treated as not configured.
    const notSlack = fakeFetch();
    const r4 = await handleJoin(
      fd({ ...person, slack: "1" }),
      {},
      { ...CONFIG, slackReviewWebhookUrl: "https://example.com/hook" },
      notSlack.fn
    );
    expect(r4).toMatchObject({ status: 503, ok: false });
    expect(notSlack.calls).toHaveLength(0);

    const noKey = fakeFetch();
    const r3 = await handleJoin(
      fd({ ...person, newsletter: "1" }),
      {},
      {},
      noKey.fn
    );
    expect(r3).toMatchObject({ status: 503, ok: false });
  });

  test("checks the basics before doing anything", async () => {
    const { fn, calls } = fakeFetch();
    expect(
      (await handleJoin(fd({ newsletter: "1" }), {}, CONFIG, fn)).message
    ).toMatch(/Add your email/);
    expect(
      (await handleJoin(fd({ email: "nope", newsletter: "1" }), {}, CONFIG, fn))
        .message
    ).toMatch(/doesn't look right/);
    expect(
      (await handleJoin(fd({ email: "a@example.com" }), {}, CONFIG, fn)).message
    ).toMatch(/Pick the Slack/);
    expect(calls).toHaveLength(0);
  });

  test("what people type can't ping the channel or hide a link in Slack", async () => {
    const { fn, calls } = fakeFetch();
    await handleJoin(
      fd({
        ...person,
        slack: "1",
        heard: "```<!channel> <https://evil.example|click me>",
        ties: "<@U123> & co",
      }),
      {},
      { ...CONFIG, slackReviewWebhookUrl: WORKFLOW_URL },
      fn
    );
    const body = JSON.parse(String(calls[0].init?.body));
    for (const v of [body.text, body.heard, body.ties]) {
      expect(v).not.toMatch(/<!channel>|<https:|<@U123>/);
    }
    expect(body.text).toContain("&lt;!channel&gt;");
    expect(body.text).not.toContain("``````");
    expect(body.ties).toBe("&lt;@U123&gt; &amp; co");
  });
});
