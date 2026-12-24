import { test, expect, type Page } from "@playwright/test";
import { hasNextEvent, NOTHING_SCHEDULED } from "./next-event";

const GOOGLE = "**/www.googletagmanager.com/**";

/** Everything pushed to gtag so far, as plain arrays. */
function calls(page: Page) {
  return page.evaluate(() =>
    (
      (window as unknown as { dataLayer?: ArrayLike<unknown>[] }).dataLayer ??
      []
    ).map((a) => Array.from(a))
  );
}

async function events(page: Page) {
  return (await calls(page))
    .filter((c) => c[0] === "event")
    .map((c) => ({
      name: c[1] as string,
      params: c[2] as Record<string, string>,
    }));
}

// Cancel the link's navigation (after the tracker has seen the click) so the
// dataLayer survives for inspection.
async function stayOnPage(page: Page) {
  await page.evaluate(() =>
    document.addEventListener("click", (e) => e.preventDefault(), true)
  );
}

test.describe("Analytics", () => {
  test("configures GA4 and Google Ads, and loads gtag.js after the page is ready", async ({
    page,
  }) => {
    const loaded = page.waitForRequest(
      /googletagmanager\.com\/gtag\/js\?id=G-TEST000000/
    );
    await page.route(GOOGLE, (route) =>
      route.fulfill({ body: "", contentType: "text/javascript" })
    );
    await page.goto("/");
    await loaded;
    const configs = (await calls(page))
      .filter((c) => c[0] === "config")
      .map((c) => c[1]);
    expect(configs).toEqual(["G-TEST000000", "AW-000000000"]);
  });

  test("does nothing when Do Not Track is on", async ({ page }) => {
    let googleRequests = 0;
    await page.route(GOOGLE, (route) => {
      googleRequests++;
      return route.fulfill({ body: "" });
    });
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "doNotTrack", { value: "1" })
    );
    await page.goto("/");
    await page.waitForLoadState("load");
    await page.waitForTimeout(500);
    expect(await calls(page)).toEqual([]);
    expect(googleRequests).toBe(0);
  });

  test("does nothing when Global Privacy Control is on", async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true })
    );
    await page.goto("/");
    await page.waitForTimeout(300);
    expect(await calls(page)).toEqual([]);
  });

  test("rsvp_click carries series and provider, and fires the Ads conversion", async ({
    page,
  }) => {
    await page.route(GOOGLE, (route) => route.fulfill({ body: "" }));
    await page.goto("/");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    // The hero goes to the event's page; the RSVP there leaves for Meetup.
    await page.getByRole("link", { name: /^RSVP for / }).click();
    await expect(page).toHaveURL(/\/open-hack\/\d{4}-\d{2}-\d{2}$/);
    await stayOnPage(page);
    await page.getByRole("link", { name: "RSVP on Meetup →" }).click();
    const sent = await events(page);
    expect(sent).toContainEqual({
      name: "rsvp_click",
      params: expect.objectContaining({
        series: "open-hack",
        provider: "meetup",
      }),
    });
    expect(sent).toContainEqual({
      name: "conversion",
      params: { send_to: "AW-000000000/rsvp" },
    });
  });

  test("links to an event's own page aren't counted as RSVPs", async ({
    page,
  }) => {
    await page.goto("/open-hack");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    await stayOnPage(page);
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "RSVP" })
      .click();
    expect((await events(page)).map((e) => e.name)).not.toContain("rsvp_click");
  });

  test("slack_click fires for any link to /slack", async ({ page }) => {
    await page.goto("/");
    await stayOnPage(page);
    await page.getByRole("link", { name: "get an invite" }).click();
    expect((await events(page)).map((e) => e.name)).toContain("slack_click");
  });

  test("sponsor_contact fires from /sponsor with the way they asked about", async ({
    page,
  }) => {
    await page.goto("/sponsor");
    await stayOnPage(page);
    await page.getByRole("link", { name: "ask about this →" }).first().click();
    expect(await events(page)).toContainEqual({
      name: "sponsor_contact",
      params: expect.objectContaining({ way: "host" }),
    });
  });

  test("job_click fires from a role's apply button with the company", async ({
    page,
  }) => {
    await page.goto("/jobs");
    await page.locator("[data-job] a").first().click();
    await expect(page).toHaveURL(/\/jobs\/example-robotics-/);
    await stayOnPage(page);
    await page.getByRole("link", { name: "apply on their site →" }).click();
    expect(await events(page)).toContainEqual({
      name: "job_click",
      params: expect.objectContaining({ company: "Example Robotics" }),
    });
  });

  test("join_signup and email_signup fire only after a successful submit", async ({
    page,
  }) => {
    // Never reach the real handler from this test.
    let posts = 0;
    await page.route("**/api/join", (route) => {
      posts++;
      return route.fulfill({
        status: 200,
        json: { ok: true, message: "Thanks! Check your inbox." },
      });
    });
    await page.goto("/join");
    await page.getByLabel("Email address").fill("someone@example.com");
    // Nothing is sent or reported without a box ticked.
    await page.getByRole("button", { name: "join", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Pick the Slack");
    expect(posts).toBe(0);
    expect((await events(page)).map((e) => e.name)).not.toContain(
      "email_signup"
    );

    await page.getByRole("checkbox", { name: /The email/ }).check();
    await page.getByRole("button", { name: "join", exact: true }).click();
    await expect(page.getByRole("status")).toContainText("Check your inbox");
    const names = (await events(page)).map((e) => e.name);
    expect(names).toContain("join_signup");
    expect(names).toContain("email_signup");
    expect(await events(page)).toContainEqual({
      name: "conversion",
      params: { send_to: "AW-000000000/email" },
    });
  });
});
