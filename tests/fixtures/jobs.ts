import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { localDateKey } from "../../src/lib/events/format";

/** In the sheet's plain-text format; see src/lib/job-description.ts. */
const DESCRIPTION = `This made-up company needs an engineer to write software for its made-up products. You'd work with a small team <in Syracuse> & talk to customers.

## What you'd do
- Design, build and test features from start to finish
- Review other people's code and have yours reviewed
- Keep the services running, and fix them when they stop

## What they ask for
- A few years of experience building software
- Comfort with at least one programming language

## Good to know
- The team meets in the office twice a week`;

/**
 * Writes a made-up jobs CSV for the e2e build, shaped like the published
 * sheet tab. Dates are relative to today so the roles never age out of the
 * board's 60-day window. Real listings are never committed.
 */
export function writeJobsFixture(
  dir = join(tmpdir(), "syracuse-io-tests")
): string {
  const day = (offset: number) =>
    new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);
  const today = localDateKey(new Date());
  const rows = [
    [
      "title",
      "company",
      "location",
      "work_mode",
      "url",
      "added",
      "long_distance",
      "promoted",
      "pay",
      "clearance",
      "posted",
      "job_type",
      "description",
      "company_url",
      "company_bio",
      "closed_on",
    ],
    [
      "Senior Software Engineer",
      "Example Robotics",
      "Syracuse, NY",
      "hybrid",
      "https://example.com/jobs/robotics-senior",
      day(20),
      "no",
      "yes",
      "$110k-$140k",
      "",
      day(25),
      "full-time",
      DESCRIPTION,
      "https://example.com/",
      "Example Robotics is a made-up company that builds robots for tests.",
      "",
    ],
    [
      "Software Engineer, Platform",
      "Salt City Widgets",
      "Syracuse, NY",
      "onsite",
      "https://example.com/jobs/widgets-platform",
      day(2),
      "no",
      "",
      "$95k-$120k",
      "US citizens only",
      "",
      "",
      DESCRIPTION,
      "",
      "",
      "",
    ],
    [
      "Software Engineer II (Payments, Billing)",
      "Erie Canal Data",
      "Liverpool, NY",
      "remote",
      "https://example.com/jobs/erie-payments",
      day(15),
      "no",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "Embedded Software Engineer",
      "Mohawk Valley Systems",
      "Rome, NY",
      "unknown",
      "https://example.com/jobs/mohawk-embedded",
      day(10),
      "yes",
      "",
      "",
      "Secret clearance",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    // Closed today, so still up with a tag whatever day the tests run.
    [
      "Senior Firmware Engineer",
      "Limestone Labs",
      "Syracuse, NY",
      "onsite",
      "https://example.com/jobs/limestone-firmware",
      day(1),
      "no",
      "yes",
      "$100k-$130k",
      "",
      day(30),
      "full-time",
      DESCRIPTION,
      "",
      "",
      today,
    ],
    [
      "Web Developer",
      "Onondaga Outfitters",
      "Syracuse, NY",
      "onsite",
      "https://example.com/jobs/outfitters-web",
      day(12),
      "no",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      today,
    ],
    [
      "Software Engineer (closed last week)",
      "Long Gone Co",
      "Syracuse, NY",
      "onsite",
      "https://example.com/jobs/long-gone",
      day(30),
      "no",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      day(8),
    ],
    [
      "Software Engineer (stale)",
      "Old Listing Co",
      "Syracuse, NY",
      "onsite",
      "https://example.com/jobs/stale",
      day(70),
      "no",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "Software Engineer (bad link)",
      "Broken Co",
      "Syracuse, NY",
      "onsite",
      "javascript:alert(1)",
      day(1),
      "no",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
  ];
  // Quote every field, as Google's CSV export does when it needs to.
  const quote = (v: string) => `"${v.replace(/"/g, '""')}"`;
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "jobs-fixture.csv");
  writeFileSync(
    path,
    rows.map((r) => r.map(quote).join(",")).join("\n") + "\n"
  );
  return path;
}
