import { test, expect } from "@playwright/test";
import { hasNextEvent, NOTHING_SCHEDULED } from "./next-event";

test.describe("Home", () => {
  test("title and headline", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Syracuse, NY/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Syracuse's developer community. Every month since April 2014."
    );
  });

  test("hero leads with the next date and an RSVP button", async ({ page }) => {
    await page.goto("/");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    await expect(page.getByText(/^Next up · /)).toBeVisible();
    const rsvp = page.getByRole("link", {
      name: /^RSVP for [A-Z][a-z]{2} \d+ →$/,
    });
    // The event's own page, which lists every place to RSVP.
    await expect(rsvp).toHaveAttribute(
      "href",
      /^\/open-hack\/\d{4}-\d{2}-\d{2}$/
    );
  });

  test("date and RSVP are above the fold on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto("/");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    const rsvp = page.getByRole("link", { name: /^RSVP for / });
    const box = await rsvp.boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(667);
    // The day name is the one place amber appears in the hero.
    const day = page.locator("section#rsvp span.text-amber");
    await expect(day).toHaveText(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/);
  });

  test("with nothing scheduled, the hero shows no date and RSVP goes to the email", async ({
    page,
  }) => {
    await page.goto("/");
    test.skip(await hasNextEvent(page), "the feed has an upcoming event");
    await expect(page.getByText(/^Next up · /)).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "RSVP" })
    ).toHaveAttribute("href", "/join?want=email");
  });

  test("never says there are no events", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/no (upcoming )?events/i)).toHaveCount(0);
  });

  test("upcoming list names its source from the provider", async ({ page }) => {
    await page.goto("/");
    const upcoming = page.locator("#upcoming");
    // Hidden when fewer than 2 events follow the hero's.
    if ((await upcoming.count()) === 0) return;
    await expect(upcoming.getByText("via Meetup")).toBeVisible();
    const rows = upcoming.getByRole("link", { name: /RSVP →/ });
    expect(await rows.count()).toBeGreaterThanOrEqual(2);
    expect(await rows.count()).toBeLessThanOrEqual(4);
    await expect(rows.first()).toContainText("Open Hack");
    await expect(rows.first()).toContainText(
      /(MON|TUE|WED|THU|FRI|SAT|SUN) \d\d·\d\d/
    );
  });

  test("series card links to the series page", async ({ page }) => {
    await page.goto("/");
    const card = page.getByRole("link", { name: /Open Hack.*details →/s });
    await expect(card).toHaveAttribute("href", "/open-hack");
    await expect(card).toContainText("at Commonspace");
  });

  test("three ways in", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Come to a meetup" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "get an invite" })
    ).toHaveAttribute("href", "/slack");
    // No signup form on home: it goes through /join.
    await expect(page.locator("form")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "sign up" })).toHaveAttribute(
      "href",
      "/join?want=email"
    );
  });

  test("photos are built images with a dated caption", async ({ page }) => {
    await page.goto("/");
    const figures = page.locator("figure");
    expect(await figures.count()).toBeGreaterThan(1);
    for (const figure of await figures.all()) {
      await expect(figure.locator("img")).toHaveAttribute(
        "src",
        /^\/_astro\/.+\.webp$/
      );
      await expect(figure.locator("img")).toHaveAttribute("alt", /\S/);
      // "Jul 2016", so an old photo is never mistaken for last month's.
      await expect(figure.locator("figcaption")).toContainText(
        /[A-Z][a-z]{2} 20\d\d/
      );
    }
  });

  test("CODE Syracuse popover opens, links to /codes, and closes on Escape", async ({
    page,
  }) => {
    await page.goto("/");
    const pop = page.locator("#codes-pop");
    await expect(pop).toBeHidden();
    await page.getByRole("button", { name: "CODE Syracuse" }).click();
    await expect(pop).toBeVisible();
    await expect(pop).toContainText("501(c)(3) nonprofit");
    await expect(
      pop.getByRole("link", { name: /see more at \/codes/ })
    ).toHaveAttribute("href", "/codes");
    await page.keyboard.press("Escape");
    await expect(pop).toBeHidden();
  });

  test("CODE Syracuse popover closes on outside click", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "CODE Syracuse" }).click();
    await expect(page.locator("#codes-pop")).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(page.locator("#codes-pop")).toBeHidden();
  });

  test("Mike's photo is a built image that loads", async ({ page }) => {
    await page.goto("/");
    const photo = page.getByRole("img", { name: /^Mike/ });
    // A build-time file, never the /_image endpoint, which a static deploy lacks.
    await expect(photo).toHaveAttribute("src", /^\/_astro\/.+\.webp$/);
    await photo.scrollIntoViewIfNeeded();
    await expect
      .poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
  });

  test("Mike's card has a working email link", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByRole("link", { name: "mike@syracuse.io" })
    ).toHaveAttribute("href", "mailto:mike@syracuse.io");
  });

  test("made possible by lists hosts and links to sponsor and chip in", async ({
    page,
  }) => {
    await page.goto("/");
    const section = page.locator("#support");
    await expect(section).toContainText("Commonspace");
    await expect(
      section.getByRole("link", { name: "sponsor →" })
    ).toHaveAttribute("href", "/sponsor");
    await expect(
      section.getByRole("link", { name: "chip in →" })
    ).toHaveAttribute("href", "/sponsor#chip-in");
  });

  test("emits WebSite and Organization JSON-LD", async ({ page }) => {
    await page.goto("/");
    const data = (
      await page.locator('script[type="application/ld+json"]').allTextContents()
    ).map((b) => JSON.parse(b));
    const site = data.find((d) => d["@type"] === "WebSite");
    const org = data.find((d) => d["@type"] === "NonprofitOrganization");
    expect(site.url).toBe("https://syracuse.io");
    expect(site.publisher["@id"]).toBe(org["@id"]);
    expect(org.alternateName).toEqual([
      "CODE Syracuse",
      "CODES",
      "syracuse.io",
    ]);
  });

  test("emits Event JSON-LD for upcoming events", async ({ page }) => {
    await page.goto("/");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    const events = blocks
      .map((b) => JSON.parse(b))
      .filter((d) => d["@type"] === "Event");
    expect(events.length).toBeGreaterThan(0);
    expect(events[0].location.address).toMatchObject({
      streetAddress: "351 S Warren St, Suite 200",
      postalCode: "13202",
      addressLocality: "Syracuse",
    });
  });

  test("works with JavaScript disabled", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    test.skip(!(await hasNextEvent(page)), NOTHING_SCHEDULED);
    await expect(page.getByRole("link", { name: /^RSVP for / })).toBeVisible();
    await context.close();
  });
});
