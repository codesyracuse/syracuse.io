import { test, expect } from "@playwright/test";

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

  test("nav and open roles agree: jobs link only when there are roles", async ({
    page,
  }) => {
    await page.goto("/jobs");
    const roles = page.getByRole("heading", { name: "Open roles" });
    const navLink = page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "jobs" });
    if ((await roles.count()) === 0) {
      await expect(navLink).toHaveCount(0);
    } else {
      await expect(navLink).toHaveCount(1);
      // Promoted roles are listed first.
      const labels = await page
        .locator("main li a")
        .evaluateAll((as) =>
          as.map((a) => a.textContent?.includes("Promoted") ?? false)
        );
      expect([...labels].sort((a, b) => Number(b) - Number(a))).toEqual(labels);
    }
  });
});
