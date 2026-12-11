import { test, expect } from "@playwright/test";
import { hasNextEvent, NOTHING_SCHEDULED } from "./next-event";

test.describe("Event page /open-hack/{date}", () => {
  test("the next event has its own page with the date, venue and RSVP", async ({
    page,
  }) => {
    await page.goto("/open-hack");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    await page.getByRole("link", { name: /^RSVP for / }).click();
    await expect(page).toHaveURL(/\/open-hack\/\d{4}-\d{2}-\d{2}$/);

    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toContainText("Open Hack");
    await expect(h1).toHaveText(
      /^Open Hack · a developer meetup in Syracuse, NY (Mon|Tue|Wed|Thu|Fri|Sat|Sun) [A-Z][a-z]{2} \d+$/
    );
    await expect(page).toHaveTitle(/^Open Hack, [A-Z][a-z]{2} \d+ · /);
    await expect(page.locator("#rsvp")).toContainText("Commonspace");

    const meetup = page.getByRole("link", { name: "RSVP on Meetup →" });
    await expect(meetup).toHaveAttribute(
      "href",
      /meetup\.com\/.+utm_source=syracuse\.io&utm_medium=site&utm_campaign=open-hack/
    );
    await expect(meetup).toHaveAttribute("data-track", "rsvp");
    await expect(meetup).toHaveAttribute("data-provider", "meetup");
  });

  test("has first-time details, the venue and a canonical URL", async ({
    page,
  }) => {
    await page.goto("/open-hack");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    const href = await page
      .getByRole("link", { name: /^RSVP for / })
      .getAttribute("href");
    await page.goto(href!);
    await expect(page.locator("dl")).toContainText(
      "RSVP and we'll send you the door code"
    );
    await expect(page.locator(".card", { hasText: "Where" })).toContainText(
      "351 S Warren St, Suite 200, Syracuse, NY 13202"
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      `https://syracuse.io${href}`
    );
  });

  test("emits one Event in JSON-LD that points at this page", async ({
    page,
  }) => {
    await page.goto("/open-hack");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    const href = await page
      .getByRole("link", { name: /^RSVP for / })
      .getAttribute("href");
    await page.goto(href!);
    const events = (
      await page.locator('script[type="application/ld+json"]').allTextContents()
    )
      .map((b) => JSON.parse(b))
      .filter((d) => d["@type"] === "Event");
    expect(events).toHaveLength(1);
    expect(events[0].url).toBe(`https://syracuse.io${href}`);
  });

  test("is listed in the sitemap", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    const home = await (await request.get("/")).text();
    test.skip(!/href="\/open-hack\/\d/.test(home), NOTHING_SCHEDULED);
    expect(xml).toMatch(
      /<loc>https:\/\/syracuse\.io\/open-hack\/\d{4}-\d{2}-\d{2}<\/loc>/
    );
  });

  test("a date with no event is a 404", async ({ page }) => {
    const res = await page.goto("/open-hack/2001-01-01");
    expect(res!.status()).toBe(404);
  });
});
