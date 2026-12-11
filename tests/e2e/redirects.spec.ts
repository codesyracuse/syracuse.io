import { test, expect } from "@playwright/test";

async function redirect(
  request: import("@playwright/test").APIRequestContext,
  path: string
) {
  const res = await request.get(path, { maxRedirects: 0 });
  return { status: res.status(), location: res.headers()["location"] };
}

test.describe("Redirects", () => {
  test("/slack goes to /join, not straight to the invite", async ({
    request,
  }) => {
    const { status, location } = await redirect(request, "/slack");
    expect(status).toBe(302);
    expect(location).toMatch(/\/join\?want=slack$/);
  });

  test("/email goes to /join", async ({ request }) => {
    const { status, location } = await redirect(request, "/email");
    expect(status).toBe(301);
    expect(location).toMatch(/\/join\?want=email$/);
  });

  test("/about goes to /codes", async ({ request }) => {
    const { status, location } = await redirect(request, "/about");
    expect(status).toBe(301);
    expect(location).toMatch(/\/codes$/);
  });

  test("/support goes to /sponsor", async ({ request }) => {
    const { status, location } = await redirect(request, "/support");
    expect(status).toBe(301);
    expect(location).toMatch(/\/sponsor$/);
  });

  for (const from of ["/groups/open-hack", "/groups/open-hack/"]) {
    test(`${from} (linked from old Meetup events) goes to /open-hack`, async ({
      request,
    }) => {
      const { status, location } = await redirect(request, from);
      expect(status).toBe(301);
      expect(location).toMatch(/\/open-hack$/);
    });
  }

  for (const from of ["/groups", "/groups/some-old-group"]) {
    test(`${from} goes to the list of meetups`, async ({ request }) => {
      const { status, location } = await redirect(request, from);
      expect(status).toBe(301);
      expect(location).toMatch(/\/#series$/);
    });
  }

  for (const from of ["/community", "/resources", "/start"]) {
    test(`old page ${from} goes to home`, async ({ request }) => {
      const { status, location } = await redirect(request, from);
      expect(status).toBe(301);
      expect(location).toMatch(/^(https?:\/\/[^/]+)?\/$/);
    });
  }

  test("/events goes to the upcoming list", async ({ request }) => {
    const { status, location } = await redirect(request, "/events");
    expect(status).toBe(301);
    expect(location).toMatch(/\/#upcoming$/);
  });

  test("old job pages go to /jobs", async ({ request }) => {
    const { status, location } = await redirect(request, "/jobs/some-old-job");
    expect(status).toBe(301);
    expect(location).toMatch(/\/jobs$/);
  });

  test("/jobs itself is not redirected", async ({ request }) => {
    const res = await request.get("/jobs", { maxRedirects: 0 });
    expect(res.status()).toBe(200);
  });
});
