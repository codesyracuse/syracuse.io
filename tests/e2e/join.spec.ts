import { test, expect } from "@playwright/test";

/**
 * The tests' preview server has no Buttondown, Turnstile or Slack keys, so
 * nothing here can subscribe anyone or open an issue. What reaches the real
 * services is covered by tests/unit/join.spec.ts with a fake fetch.
 */

const form = (fields: Record<string, string>) => ({
  form: fields,
  headers: { Accept: "application/json" },
  maxRedirects: 0,
});

test.describe("/join page", () => {
  test("has the form, both boxes and the two optional questions", async ({
    page,
  }) => {
    await page.goto("/join");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Join Us");
    const join = page.locator("form#join");
    await expect(join).toHaveAttribute("action", "/api/join");
    await expect(join).toHaveAttribute("method", "post");
    await expect(join.getByLabel("Email address")).toBeVisible();
    await expect(
      join.getByRole("checkbox", { name: /The Slack/ })
    ).not.toBeChecked();
    await expect(
      join.getByRole("checkbox", { name: /The email/ })
    ).not.toBeChecked();
    await expect(join.getByLabel(/How'd you hear about us/)).toBeVisible();
    await expect(join.getByLabel(/ties to Syracuse/)).toBeVisible();
    // The page never talks to the email provider itself.
    expect(await page.content()).not.toContain("buttondown.com");
  });

  test("fills in the time zone and pre-ticks what the link asked for", async ({
    page,
  }) => {
    await page.goto("/join?want=email");
    await expect(
      page.getByRole("checkbox", { name: /The email/ })
    ).toBeChecked();
    await expect(
      page.getByRole("checkbox", { name: /The Slack/ })
    ).not.toBeChecked();
    await expect(page.locator('input[name="tz"]')).not.toHaveValue("");
  });

  test("the honeypot field is hidden from people", async ({ page }) => {
    await page.goto("/join");
    await expect(page.getByLabel("Leave this empty")).not.toBeInViewport();
  });

  test("shows the server's answer when something's wrong", async ({ page }) => {
    await page.route("**/api/join", (route) =>
      route.fulfill({
        status: 503,
        json: { ok: false, message: "Something broke on our end." },
      })
    );
    await page.goto("/join");
    await page.getByLabel("Email address").fill("someone@example.com");
    await page.getByRole("checkbox", { name: /The Slack/ }).check();
    await page.getByRole("button", { name: "join", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Something broke");
    await expect(
      page.getByRole("button", { name: "join", exact: true })
    ).toBeEnabled();
  });
});

test.describe("/api/join", () => {
  test("anything but a POST goes back to the form", async ({ request }) => {
    const res = await request.get("/api/join", { maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toMatch(/\/join$/);
  });

  test("asks for a box to be ticked", async ({ request }) => {
    const res = await request.post(
      "/api/join",
      form({ email: "a@example.com" })
    );
    expect(res.status()).toBe(400);
    expect((await res.json()).message).toMatch(/Pick the Slack/);
  });

  test("tells a bot that filled the hidden field it worked", async ({
    request,
  }) => {
    const res = await request.post(
      "/api/join",
      form({ email: "bot@example.com", newsletter: "1", leave_blank: "x" })
    );
    expect(res.status()).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });

  test("says to email us, not 'thanks', when it can't do the job", async ({
    request,
  }) => {
    // No Buttondown key on the test server.
    const res = await request.post(
      "/api/join",
      form({
        email: "a@example.com",
        newsletter: "1",
        tz: "America/New_York",
        elapsed: "9000",
      })
    );
    expect(res.status()).toBe(503);
    expect((await res.json()).message).toMatch(/hi@syracuse\.io/);
  });

  test("without JavaScript, a bad request gets a page with a way back", async ({
    request,
  }) => {
    const res = await request.post("/api/join", {
      form: { email: "a@example.com" },
      maxRedirects: 0,
    });
    expect(res.status()).toBe(400);
    expect(await res.text()).toContain('href="/join"');
  });
});

test.describe("/api/join/review", () => {
  test("isn't indexed and won't act without its secret", async ({
    request,
  }) => {
    // The test server has no JOIN_REVIEW_SECRET.
    const res = await request.get("/api/join/review?t=anything");
    expect(res.status()).toBe(503);
    expect(res.headers()["x-robots-tag"]).toBe("noindex");
    expect(res.headers()["cache-control"]).toBe("no-store");
    const post = await request.post("/api/join/review", {
      form: { t: "anything", action: "approve" },
    });
    expect(post.status()).toBe(503);
  });
});
