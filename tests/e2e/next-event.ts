import type { Page } from "@playwright/test";

export const NOTHING_SCHEDULED =
  "the event feed has nothing upcoming, so there is no next date to show";

/**
 * Whether the build had an upcoming event. Between runs of a series the feed
 * can be empty, and the site then points the nav RSVP at the email signup.
 * Tests of the next date skip in that case, so an empty feed doesn't fail CI
 * and hold back the daily deploy. Call it after `page.goto`.
 */
export async function hasNextEvent(page: Page): Promise<boolean> {
  const href = await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "RSVP" })
    .getAttribute("href");
  return href !== "/join?want=email";
}
