import { test, expect } from "@playwright/test";
import { lookUp } from "../../src/lib/join/lookup";
import { lookupHtml } from "../../src/lib/join/lookup-html";
import { showReview } from "../../src/lib/join/review";
import { signReview } from "../../src/lib/join/token";

type Answer = { status?: number; body?: unknown };

/** Answers by the first key the URL contains; anything else is a 404. */
function fakeFetch(answers: Record<string, Answer>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init });
    const key = Object.keys(answers).find((k) => u.includes(k));
    const { status = 200, body = "" } = key ? answers[key] : { status: 404 };
    return new Response(
      typeof body === "string" ? body : JSON.stringify(body),
      {
        status,
      }
    );
  }) as typeof fetch;
  return { fn, calls };
}

const none = { body: { total_count: 0, items: [] } };
const mx = {
  body: { Status: 0, Answer: [{ type: 15, data: "10 mx.x.com." }] },
};
const list = { body: "mailinator.com\nguerrillamail.com\n" };
const user = {
  body: {
    login: "sam",
    name: "Sam <b>Lee</b>",
    location: "Syracuse, NY",
    blog: "javascript:alert(1)",
    avatar_url: "https://avatars.githubusercontent.com/u/1",
    created_at: "2011-06-21T00:00:00Z",
    public_repos: 1,
  },
};

test("a Gravatar shows its picture and profile, from a hash of the address", async () => {
  const { fn, calls } = fakeFetch({
    "gravatar.com/avatar/": {},
    "/v3/profiles/": {
      body: {
        display_name: "Sam Lee",
        profile_url: "https://gravatar.com/sam",
        location: "Syracuse",
        verified_accounts: [
          { service_label: "Mastodon", url: "https://m.example/@sam" },
          { service_label: "Bad", url: "javascript:alert(1)" },
          {
            service_label: "Secret",
            url: "https://s.example",
            is_hidden: true,
          },
        ],
      },
    },
  });
  const l = await lookUp("Sam@gmail.com", undefined, fn);
  // sha256("sam@gmail.com")
  const hash = calls[0].url.match(/[0-9a-f]{64}/)?.[0];
  expect(hash).toBe(
    Buffer.from(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode("sam@gmail.com")
      )
    ).toString("hex")
  );
  expect(calls.some((c) => /sam(@|%40)/i.test(c.url))).toBe(false);
  const page = lookupHtml("sam@gmail.com", l);
  expect(page).toContain(`https://gravatar.com/avatar/${hash}`);
  expect(page).toContain("Sam Lee");
  expect(page).toContain("Mastodon");
  expect(page).not.toContain("javascript:");
  expect(page).not.toContain("Secret");
  expect(page).toContain("GITHUB_TOKEN isn't set");
});

test("finds a GitHub account by its public email, and escapes the profile", async () => {
  const { fn, calls } = fakeFetch({
    "search/users": { body: { total_count: 1, items: [{ login: "sam" }] } },
    "search/commits": none,
    "/users/sam": user,
  });
  const page = lookupHtml(
    "sam@gmail.com",
    await lookUp("sam@gmail.com", "tok", fn)
  );
  const headers = calls.find((c) => c.url.includes("api.github.com"))?.init
    ?.headers as Record<string, string>;
  expect(headers.Authorization).toBe("Bearer tok");
  expect(headers["User-Agent"]).toBeTruthy();
  expect(page).toContain("https://github.com/sam");
  expect(page).toContain("public profile lists this address");
  expect(page).toContain("on GitHub since 2011, 1 public repo");
  expect(page).toContain("Sam &lt;b&gt;Lee&lt;/b&gt;");
  expect(page).not.toContain("<b>Lee");
  expect(page).not.toContain("javascript:");
  expect(page).toContain("linkedin.com");
});

test("falls back to the account behind their commits", async () => {
  const commits = (logins: (string | null)[]) => ({
    body: {
      total_count: logins.length,
      items: logins.map((login) => ({ author: login && { login } })),
    },
  });
  const found = fakeFetch({
    "search/users": none,
    "search/commits": commits(["kim", "sam", "sam", null]),
    "/users/sam": user,
  });
  const l = await lookUp("sam@gmail.com", "tok", found.fn);
  expect(l.github).toMatchObject({
    why: "4 public commits with this address",
    profile: { url: "https://github.com/sam" },
  });

  const loose = fakeFetch({
    "search/users": none,
    "search/commits": commits([null]),
  });
  const l2 = await lookUp("sam@gmail.com", "tok", loose.fn);
  expect(l2.github).toEqual({
    why: "1 public commit with this address, not tied to an account",
  });
});

test("finding nothing reads differently from not being able to look", async () => {
  const empty = fakeFetch({ "search/": none });
  const page = lookupHtml(
    "sam@gmail.com",
    await lookUp("sam@gmail.com", "tok", empty.fn)
  );
  expect(page).toContain("Nothing on Gravatar or GitHub, which is common");
  expect(page).not.toContain("Couldn't");

  const down = fakeFetch({
    gravatar: { status: 429 },
    github: { status: 401 },
    "cloudflare-dns": { status: 500 },
  });
  const page2 = lookupHtml(
    "sam@acme.com",
    await lookUp("sam@acme.com", "tok", down.fn)
  );
  expect(page2).toContain("Couldn't check Gravatar");
  expect(page2).toContain("Couldn't check GitHub");
  expect(page2).toContain("Couldn't fully check the email domain");
  expect(page2).not.toContain("Nothing on");
});

test("checks the domain: throwaway, no mail server, or a site to look at", async () => {
  const check = async (email: string, dns: Answer) =>
    lookupHtml(
      email,
      await lookUp(
        email,
        undefined,
        fakeFetch({ blocklist: list, "cloudflare-dns": dns }).fn
      )
    );
  expect(await check("a@x.mailinator.com", mx)).toContain("throwaway");

  const work = await check("a@acme.com", mx);
  expect(work).toContain('href="https://acme.com"');
  expect(work).not.toContain("bounce");

  for (const dns of [
    { body: { Status: 3 } },
    { body: { Status: 0, Answer: [{ type: 15, data: "0 ." }] } },
  ]) {
    expect(await check("a@acme.com", dns)).toContain("bounce");
  }

  // Everyone's on gmail.com, so there's nothing to say about it.
  expect(await check("a@gmail.com", mx)).not.toContain("Email domain");
});

test("services that hang are dropped at the deadline", async () => {
  const hang = ((_: string, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(init.signal?.reason)
      );
    })) as unknown as typeof fetch;
  const l = await lookUp("sam@acme.com", "tok", hang, 50);
  expect(l).toMatchObject({
    gravatar: "failed",
    github: "failed",
    domain: { disposable: "failed", mail: "failed" },
  });
});

test("the review page keeps its buttons when every lookup fails, and a bad link looks nothing up", async () => {
  const cfg = { reviewSecret: "s", githubToken: "tok" };
  const token = await signReview(
    {
      email: "sam@acme.com",
      slack: true,
      newsletter: false,
      heard: "",
      ties: "",
    },
    "s"
  );
  const broken = (async () => {
    throw new Error("down");
  }) as unknown as typeof fetch;
  const p = await showReview(token, cfg, broken);
  expect(p.status).toBe(200);
  expect(p.body).toContain('value="approve"');
  expect(p.body).toContain("Couldn't check GitHub");

  const { fn, calls } = fakeFetch({});
  expect((await showReview("nope", cfg, fn)).status).toBe(400);
  expect(calls).toHaveLength(0);
});
