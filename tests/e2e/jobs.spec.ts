import { test, expect } from "@playwright/test";

// The e2e build reads made-up roles from tests/fixtures/jobs.ts. The first two
// have a write-up, so they have pages.
const ROBOTICS = "/jobs/example-robotics-senior-software-engineer";
const WIDGETS = "/jobs/salt-city-widgets-software-engineer-platform";
// Just closed, with a write-up.
const LIMESTONE = "/jobs/limestone-labs-senior-firmware-engineer";

test.describe("/jobs", () => {
  test("intro, Slack link and the promoted-listing panel always render", async ({
    page,
  }) => {
    await page.goto("/jobs");
    await expect(page).toHaveTitle(/jobs/i);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jobs");
    await expect(
      page.getByText("Locals post for free in our Slack's #jobs channel", {
        exact: false,
      })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /join the Slack for #jobs/ })
    ).toHaveAttribute("href", "/slack");
    const panel = page.locator("#promote");
    await expect(panel.getByRole("heading", { level: 2 })).toHaveText(
      /Promote your listing/
    );
    await expect(panel).toContainText("a custom writeup");
    // The address is in the "Post a job" box, not the panel.
    await expect(panel).not.toContainText("@");
    // No price is stated for job posts; the only dollar figures are pay.
    await expect(page.getByText(/\$\d/)).toHaveCount(
      await page.locator("[data-job]").getByText(/\$\d/).count()
    );
  });

  test("post a job opens a box with the address to write to", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/jobs");
    const box = page.getByRole("dialog", { name: "Post a job" });
    await expect(box).toBeHidden();

    // From the link at the top.
    await page.getByRole("button", { name: /hiring\? post a job/ }).click();
    await expect(box).toBeVisible();
    await expect(box.getByText("mike@syracuse.io")).toBeVisible();
    const mail = box.getByRole("link", { name: "open in your email app" });
    await expect(mail).toHaveAttribute(
      "href",
      `mailto:mike@syracuse.io?subject=${encodeURIComponent("Post a job on syracuse.io")}`
    );
    await expect(mail).toHaveAttribute("data-track", "sponsor_contact");
    await box.getByRole("button", { name: "copy" }).click();
    await expect(box.getByRole("button", { name: "copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "mike@syracuse.io"
    );
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();

    // And from the panel.
    await page
      .locator("#promote")
      .getByRole("button", { name: "post a job" })
      .click();
    await expect(box).toBeVisible();
    await box.getByRole("button", { name: "close" }).click();
    await expect(box).toBeHidden();
  });

  test("never shows a zero count", async ({ page }) => {
    await page.goto("/jobs");
    await expect(page.getByText(/\b0 (open )?(jobs|roles)\b/i)).toHaveCount(0);
    await expect(page.getByText(/no (open )?(jobs|roles)/i)).toHaveCount(0);
  });

  test("lists curated roles, nearby first, then worth the drive", async ({
    page,
  }) => {
    await page.goto("/jobs");
    await expect(
      page.getByText("4 roles at 4 employers · checked weekly")
    ).toBeVisible();

    const nearby = page.locator("section", {
      has: page.getByRole("heading", { name: "Around Syracuse" }),
    });
    const titles = await nearby.locator("[data-job] .text-lg").allInnerTexts();
    // Promoted first, then newest, then the ones that just closed.
    expect(titles).toEqual([
      "Senior Software Engineer",
      "Software Engineer, Platform",
      "Software Engineer II (Payments, Billing)",
      "Senior Firmware Engineer",
      "Web Developer",
    ]);
    await expect(nearby.locator("[data-job]").first()).toContainText(
      "Promoted"
    );
    await expect(nearby.locator("[data-job]").nth(1)).toContainText("New");
    await expect(nearby.locator("[data-job]").nth(2)).toContainText(
      "Erie Canal Data · Liverpool, NY · remote"
    );

    const drive = page.locator("section", {
      has: page.getByRole("heading", { name: "Worth the drive" }),
    });
    await expect(drive.locator("[data-job]")).toHaveCount(1);
    // An unknown work mode is left off.
    await expect(drive.locator("[data-job]")).toContainText(
      "Mohawk Valley Systems · Rome, NY"
    );
    await expect(drive.locator("[data-job]")).not.toContainText("unknown");

    // Aged-out rows and rows without a web link never render.
    await expect(page.getByText("Old Listing Co")).toHaveCount(0);
    await expect(page.getByText("Broken Co")).toHaveCount(0);
  });

  test("tags a role that just closed, and doesn't link to its posting", async ({
    page,
  }) => {
    await page.goto("/jobs");
    const row = (company: string) =>
      page.locator("[data-job]", { hasText: company });

    // "Closed" stands in for "Promoted" and "New".
    const withPage = row("Limestone Labs");
    await expect(withPage.getByText("Closed", { exact: true })).toBeVisible();
    await expect(withPage).not.toContainText(/promoted|new/i);
    await expect(withPage.getByRole("link")).toHaveAttribute("href", LIMESTONE);

    const noPage = row("Onondaga Outfitters");
    await expect(noPage.getByText("Closed", { exact: true })).toBeVisible();
    await expect(noPage.getByRole("link")).toHaveCount(0);
    await expect(noPage).not.toContainText("apply");

    await expect(
      row("Example Robotics").getByText("Closed", { exact: true })
    ).toHaveCount(0);
    // Off the board 10 days after closing, even if its row is still there.
    await expect(page.getByText("Long Gone Co")).toHaveCount(0);
  });

  test("shows pay and clearance only where the posting states them", async ({
    page,
  }) => {
    await page.goto("/jobs");
    const row = (company: string) =>
      page.locator("[data-job]", { hasText: company });
    await expect(row("Salt City Widgets")).toContainText(
      "$95k–$120k · US citizens only"
    );
    await expect(row("Example Robotics")).toContainText("$110k–$140k");
    await expect(row("Mohawk Valley Systems")).toContainText(
      "Secret clearance"
    );
    await expect(row("Erie Canal Data")).not.toContainText(/\$|clearance/);
  });

  test("a role goes to its page, or to the posting when it has none", async ({
    page,
  }) => {
    await page.goto("/jobs");
    const link = (company: string) =>
      page.locator("[data-job]", { hasText: company }).getByRole("link");
    await expect(link("Example Robotics")).toHaveAttribute("href", ROBOTICS);
    await expect(link("Example Robotics")).toContainText("details →");
    // The apply button on the page is what's counted.
    await expect(link("Example Robotics")).not.toHaveAttribute("data-track");

    const direct = link("Erie Canal Data");
    await expect(direct).toHaveAttribute(
      "href",
      "https://example.com/jobs/erie-payments"
    );
    await expect(direct).toContainText("apply →");
    await expect(direct).toHaveAttribute("rel", "noopener");
    await expect(direct).toHaveAttribute("data-track", "job_click");
    await expect(direct).toHaveAttribute("data-company", "Erie Canal Data");
  });

  test("has no job search markup, which belongs on the roles' own pages", async ({
    page,
  }) => {
    await page.goto("/jobs");
    await expect(
      page.locator('script[type="application/ld+json"]')
    ).toHaveCount(0);
  });
});

test.describe("A role's page", () => {
  test("shows the role, the write-up and the company", async ({ page }) => {
    await page.goto(ROBOTICS);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Senior Software Engineer"
    );
    await expect(page).toHaveTitle(
      "Senior Software Engineer at Example Robotics, Syracuse, NY · syracuse.io"
    );
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      /^This made-up company needs an engineer/
    );
    await expect(
      page.getByText("Example Robotics · Syracuse, NY · hybrid · full-time")
    ).toBeVisible();
    await expect(page.getByText("$110k–$140k", { exact: true })).toBeVisible();
    await expect(page.getByText(/^posted \w{3} \d+/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "What you'd do" })
    ).toBeVisible();
    await expect(
      page.getByRole("listitem").filter({ hasText: "Review other people's" })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "About Example Robotics" })
    ).toBeVisible();
    await expect(page.getByText("builds robots for tests")).toBeVisible();
  });

  test("links out to the employer's posting to apply", async ({ page }) => {
    await page.goto(ROBOTICS);
    const apply = page.getByRole("link", { name: "apply on their site →" });
    await expect(apply).toHaveAttribute(
      "href",
      "https://example.com/jobs/robotics-senior"
    );
    await expect(apply).toHaveAttribute("rel", "sponsored noopener");
    await expect(apply).toHaveAttribute("data-track", "job_click");
    await expect(
      page.getByRole("link", { name: "see all jobs" })
    ).toHaveAttribute("href", "/jobs");
  });

  test("carries JobPosting markup that matches the page", async ({ page }) => {
    await page.goto(ROBOTICS);
    const json = await page
      .locator('script[type="application/ld+json"]')
      .textContent();
    const ld = JSON.parse(json!);
    expect(ld["@type"]).toBe("JobPosting");
    expect(ld.title).toBe("Senior Software Engineer");
    expect(ld.url).toBe(`https://syracuse.io${ROBOTICS}`);
    expect(ld.datePosted).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(ld.employmentType).toEqual(["FULL_TIME"]);
    expect(ld.description).toContain("&lt;in Syracuse&gt; &amp; talk");
  });

  test("has no markup when the employer's posting date isn't known", async ({
    page,
  }) => {
    await page.goto(WIDGETS);
    await expect(page.getByText(/^added \w{3} \d+/)).toBeVisible();
    await expect(
      page.locator('script[type="application/ld+json"]')
    ).toHaveCount(0);
    // No bio, no empty card.
    await expect(page.getByRole("heading", { name: /^About / })).toHaveCount(0);
  });

  test("says when the role has closed, with no way to apply and no markup", async ({
    page,
  }) => {
    await page.goto(LIMESTONE);
    await expect(page).toHaveTitle(/^Closed: Senior Firmware Engineer at/);
    await expect(page.getByText("This role has closed.")).toBeVisible();
    await expect(page.getByText(/^marked closed \w{3} \d+/)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "What you'd do" })
    ).toBeVisible();
    await expect(
      page.locator('a[href="https://example.com/jobs/limestone-firmware"]')
    ).toHaveCount(0);
    await expect(
      page.locator('script[type="application/ld+json"]')
    ).toHaveCount(0);
  });

  test("is in the sitemap", async ({ request }) => {
    const body = await (await request.get("/sitemap.xml")).text();
    expect(body).toContain(`<loc>https://syracuse.io${ROBOTICS}</loc>`);
    expect(body).not.toContain("erie-canal-data");
    expect(body).not.toContain("limestone-labs");
  });

  test("answers 404 with a way back once the role is gone", async ({
    page,
  }) => {
    const res = await page.goto("/jobs/some-closed-job");
    expect(res!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "That job is off the board"
    );
    await expect(
      page.getByRole("link", { name: "see open jobs →" })
    ).toHaveAttribute("href", "/jobs");
  });
});
