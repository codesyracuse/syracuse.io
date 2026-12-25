import { test, expect } from "@playwright/test";

test.describe("Layout", () => {
  test("header has the logo, nav and RSVP button", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(
      page.getByRole("link", { name: "syracuse.io" }).first()
    ).toBeVisible();
    await expect(nav.getByRole("link", { name: "meetups" })).toHaveAttribute(
      "href",
      "/open-hack"
    );
    await expect(nav.getByRole("link", { name: "codes" })).toHaveAttribute(
      "href",
      "/codes"
    );
    await expect(nav.getByRole("link", { name: "sponsor" })).toHaveAttribute(
      "href",
      "/sponsor"
    );
    await expect(nav.getByRole("link", { name: "RSVP" })).toBeVisible();
  });

  test("RSVP goes to the next event's page", async ({ page }) => {
    await page.goto("/");
    const rsvp = page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "RSVP" });
    // Falls back to the email signup if the feed has nothing scheduled.
    await expect(rsvp).toHaveAttribute(
      "href",
      /^(\/join\?want=email|\/open-hack\/\d{4}-\d{2}-\d{2})$/
    );
  });

  // The e2e build always has the fixture's roles (tests/fixtures/jobs.ts), so
  // this checks the link shows; Header.astro drops it when there are none.
  test("jobs is in the nav when there are active jobs", async ({ page }) => {
    await page.goto("/");
    await expect(
      page
        .getByRole("navigation", { name: "Main" })
        .getByRole("link", { name: "jobs" })
    ).toHaveAttribute("href", "/jobs");
  });

  test("footer links and run-by line", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: "slack" })).toHaveAttribute(
      "href",
      "/slack"
    );
    await expect(
      footer.getByRole("link", { name: "code of conduct" })
    ).toBeVisible();
    await expect(footer.getByRole("link", { name: "privacy" })).toBeVisible();
    await expect(footer.getByRole("link", { name: "sponsor" })).toHaveAttribute(
      "href",
      "/sponsor"
    );
    await expect(footer).toContainText(
      "run by CODE Syracuse, a 501(c)(3) nonprofit"
    );
  });

  test("footer has the general contact address", async ({ page }) => {
    await page.goto("/");
    await expect(
      page
        .getByRole("contentinfo")
        .getByRole("link", { name: "hi@syracuse.io" })
    ).toHaveAttribute("href", "mailto:hi@syracuse.io");
  });

  test("design tokens are applied", async ({ page }) => {
    await page.goto("/");
    const bg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor
    );
    expect(bg).toBe("rgb(246, 238, 223)"); // paper
    const band = await page
      .locator("body > div")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(band).toBe("rgb(43, 26, 18)"); // espresso
    const mono = await page
      .getByRole("navigation", { name: "Main" })
      .evaluate((el) => getComputedStyle(el).fontFamily);
    expect(mono).toContain("JetBrains Mono");
    const prose = await page.evaluate(
      () => getComputedStyle(document.body).fontFamily
    );
    expect(prose).toContain("Archivo");
    // Both faces are self-hosted and really load.
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() =>
      [...document.fonts]
        .filter((font) => font.status === "loaded")
        .map((font) => font.family.replace(/"/g, ""))
    );
    expect(loaded).toContain("Archivo Variable");
    expect(loaded).toContain("JetBrains Mono");
    // The arrows come from our own two-glyph files, not a device font.
    const arrows = await page.evaluate(() =>
      [...document.fonts]
        .filter(
          (font) =>
            font.status === "loaded" && font.unicodeRange.includes("2192")
        )
        .map((font) => font.family.replace(/"/g, ""))
    );
    expect(arrows).toContain("JetBrains Mono");
  });

  test("the brand marks are in place", async ({ page }) => {
    await page.goto("/");
    // The brackets lockup is the site logo; the nonprofit's is in the footer.
    const logo = page.getByRole("img", { name: "syracuse.io" });
    await expect(logo).toBeVisible();
    await expect(logo).toHaveAttribute("src", /syracuseio-lockup-dark/);
    const nonprofit = page
      .getByRole("contentinfo")
      .getByRole("img", { name: "CODE Syracuse" });
    await expect(nonprofit).toHaveAttribute("src", /codesyracuse-lockup-dark/);
    for (const img of [logo, nonprofit]) {
      await img.scrollIntoViewIfNeeded();
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
    }
    // The three bands sit under the dark header and hero, once per page.
    await expect(page.locator(".bands")).toHaveCount(1);
    const colors = await page
      .locator(".bands > *")
      .evaluateAll((els) =>
        els.map((el) => getComputedStyle(el).backgroundColor)
      );
    expect(colors).toEqual([
      "rgb(233, 163, 43)", // amber
      "rgb(226, 113, 29)", // orange
      "rgb(196, 80, 27)", // ember
    ]);
  });

  test("dark mode swaps the page colors and keeps print light", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    const colors = () =>
      page.evaluate(() => {
        const css = (el: Element | null, prop: string) =>
          el ? getComputedStyle(el).getPropertyValue(prop) : "";
        const main = document.querySelector("main");
        return {
          page: css(document.body, "background-color"),
          ink: css(document.body, "color"),
          band: css(
            main?.querySelector(".bg-band") ?? null,
            "background-color"
          ),
          link: css(main?.querySelector("a[href^='mailto:']") ?? null, "color"),
        };
      });
    expect(await colors()).toEqual({
      page: "rgb(43, 26, 18)", // espresso
      ink: "rgb(243, 233, 215)", // cream
      band: "rgb(90, 52, 32)", // brown
      link: "rgb(233, 163, 43)", // amber
    });

    await page.emulateMedia({ colorScheme: "dark", media: "print" });
    expect((await colors()).ink).toBe("rgb(43, 26, 18)"); // espresso
  });

  for (const path of ["/", "/open-hack", "/codes", "/sponsor", "/privacy"]) {
    test(`${path}: links on dark bands stay light on hover`, async ({
      page,
    }) => {
      await page.goto(path);
      const links = page.locator(".bg-espresso a:not(.btn), footer a");
      expect(await links.count()).toBeGreaterThan(0);
      for (const link of await links.all()) {
        if (!(await link.isVisible())) continue;
        await link.hover();
        const color = await link.evaluate((el) => getComputedStyle(el).color);
        expect(color, await link.innerText()).not.toBe("rgb(43, 26, 18)"); // espresso
      }
    });
  }

  test("code of conduct renders in the prose layout", async ({ page }) => {
    await page.goto("/code-of-conduct");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Code of Conduct"
    );
    await expect(page).toHaveTitle(/Code of Conduct/);
  });
});

test.describe("Small phones", () => {
  test.use({ viewport: { width: 320, height: 568 } });

  for (const path of [
    "/",
    "/open-hack",
    "/codes",
    "/sponsor",
    "/jobs",
    "/jobs/example-robotics-senior-software-engineer",
    "/privacy",
    "/code-of-conduct",
  ]) {
    test(`${path} doesn't scroll sideways at 320px`, async ({ page }) => {
      await page.goto(path);
      const width = await page.evaluate(
        () => document.documentElement.scrollWidth
      );
      expect(width).toBeLessThanOrEqual(320);
    });
  }

  test("head links the favicon, touch icon and share image", async ({
    page,
  }) => {
    await page.goto("/");
    for (const href of [
      "/favicon.svg",
      "/favicon.png",
      "/apple-touch-icon.png",
    ]) {
      expect((await page.request.get(href)).ok()).toBe(true);
    }
    const og = page.locator('meta[property="og:image"]');
    await expect(og).toHaveAttribute("content", "https://syracuse.io/og.png");
    expect((await page.request.get("/og.png")).ok()).toBe(true);
  });
});

test.describe("Small screens", () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test("the nav links fold into a menu that opens and closes", async ({
    page,
  }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: "RSVP" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "codes" })).toBeHidden();

    await nav.getByLabel("Menu").click();
    await expect(nav.getByRole("link", { name: "codes" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "sponsor" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(nav.getByRole("link", { name: "codes" })).toBeHidden();
  });

  test("the menu opens with JavaScript disabled", async ({ browser }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 375, height: 700 },
    });
    const page = await context.newPage();
    await page.goto("/codes");
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByLabel("Menu").click();
    await expect(nav.getByRole("link", { name: "sponsor" })).toBeVisible();
    await context.close();
  });

  test("the header fits without scrolling sideways", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });
});
