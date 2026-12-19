import { test, expect } from "@playwright/test";

// The e2e build reads made-up roles from tests/fixtures/jobs.ts.

test.describe("/jobs", () => {
  test("intro, Slack link and the promoted-listing line always render", async ({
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
    await expect(
      page.getByText("Interested in a promoted listing?")
    ).toBeVisible();
    const promoted = page.getByRole("link", { name: "email mike@syracuse.io" });
    await expect(promoted).toHaveAttribute("data-track", "sponsor_contact");
    await expect(promoted).toHaveAttribute(
      "href",
      `mailto:mike@syracuse.io?subject=${encodeURIComponent("Promoted listing - syracuse.io")}`
    );
    // No price is stated for job posts.
    await expect(page.getByText(/\$\d/)).toHaveCount(0);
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
    // Promoted first, then newest.
    expect(titles).toEqual([
      "Senior Software Engineer",
      "Software Engineer, Platform",
      "Software Engineer II (Payments, Billing)",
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

    // Community contacts: a handle, a plain "yes", and nothing on the rest.
    await expect(nearby.locator("[data-contact]")).toHaveText([
      "Community contact: happy to chat about this role. Ask @saltcity-dev in #jobs.",
      "Community contact: happy to chat about this role. Ask in #jobs.",
    ]);
    await expect(
      nearby.locator("[data-job]").first().locator("[data-contact]")
    ).toHaveCount(0);
    // A value that isn't a Slack handle (here an email) shows no handle.
    await expect(drive.locator("[data-contact]")).toHaveText(
      "Community contact: happy to chat about this role. Ask in #jobs."
    );
    await expect(page.getByText("someone@example.com")).toHaveCount(0);

    // Aged-out rows and rows without a web link never render.
    await expect(page.getByText("Old Listing Co")).toHaveCount(0);
    await expect(page.getByText("Broken Co")).toHaveCount(0);
  });

  test("each role links out to its posting and is tracked", async ({
    page,
  }) => {
    await page.goto("/jobs");
    const link = page.locator("[data-job] a").first();
    await expect(link).toHaveAttribute(
      "href",
      "https://example.com/jobs/robotics-senior"
    );
    await expect(link).toHaveAttribute("data-track", "job_click");
    await expect(link).toHaveAttribute("data-company", "Example Robotics");
    await expect(link).toHaveAttribute("rel", "sponsored noopener");
    await expect(page.locator("[data-job] a").nth(1)).toHaveAttribute(
      "rel",
      "noopener"
    );
  });
});
