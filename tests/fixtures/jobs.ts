import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
