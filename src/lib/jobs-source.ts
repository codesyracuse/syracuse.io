import { parseCsv, rowsToJobs, type JobRow } from "./jobs-csv";

/**
 * Where the job board's rows live. JOBS_CSV_URL is the published CSV of the
 * curated tab of the jobs spreadsheet; job data is never committed to this
 * repo. A value that isn't an http(s) URL is read as a local file path, which
 * the tests use for a fixture. Unset, the board is empty and hidden.
 */
export function jobsSource(): string | undefined {
  const env =
    typeof process !== "undefined"
      ? process.env.JOBS_CSV_URL
      : (import.meta.env.JOBS_CSV_URL as string | undefined);
  return env?.trim() || undefined;
}

export async function loadJobRows(source = jobsSource()): Promise<JobRow[]> {
  if (!source) return [];

  let body: string;
  if (/^https?:\/\//i.test(source)) {
    const res = await fetch(source, { signal: AbortSignal.timeout(20_000) });
    // Throwing fails the build, so the previous deploy keeps serving rather
    // than an empty board going live.
    if (!res.ok) throw new Error(`Jobs CSV returned ${res.status}`);
    body = await res.text();
  } else {
    const { readFile } = await import("node:fs/promises");
    body = await readFile(source, "utf8");
  }
  // An unpublished sheet answers with an HTML page.
  if (/^\s*</.test(body)) {
    throw new Error(
      "Jobs CSV URL returned HTML, not CSV; is the tab published?"
    );
  }
  return rowsToJobs(parseCsv(body));
}
