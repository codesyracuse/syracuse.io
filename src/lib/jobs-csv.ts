/**
 * The job board's rows come from a CSV export of a curated spreadsheet tab.
 * Pure functions here so unit tests can cover them without a build.
 */

export const WORK_MODES = ["onsite", "hybrid", "remote", "unknown"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export interface JobRow {
  id: string;
  title: string;
  company: string;
  location: string;
  work_mode: WorkMode;
  url: string;
  /** YYYY-MM-DD: the day the role was first listed here. */
  added: string;
  long_distance: boolean;
  promoted: boolean;
  /** A community member is happy to chat about the role. */
  community_contact: boolean;
  /** Their Slack handle ("@name"), or "" to point people to #jobs. */
  contact_handle: string;
}

const REQUIRED = ["title", "company", "location", "url", "added"] as const;

// More than this and something upstream is wrong (the whole tracker, not the
// curated tab, was published).
export const MAX_JOBS = 150;

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines in quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

const yes = (v: string | undefined) =>
  ["yes", "y", "true", "1", "x"].includes((v ?? "").trim().toLowerCase());

const no = (v: string) =>
  ["", "no", "n", "false", "0", "-"].includes(v.trim().toLowerCase());

/**
 * The community_contact cell: blank or "no" for none, "yes" for "ask in
 * #jobs", or a Slack handle. Anything else (a full name, an email address, a
 * link) still counts as a contact but shows no handle, so only a Slack
 * handle ever reaches the page.
 */
export function contactFrom(value: string | undefined): {
  community_contact: boolean;
  contact_handle: string;
} {
  const v = (value ?? "").trim();
  if (no(v)) return { community_contact: false, contact_handle: "" };
  if (yes(v)) return { community_contact: true, contact_handle: "" };
  const handle = /^@?([a-z0-9][a-z0-9._-]{0,79})$/i.exec(v);
  return {
    community_contact: true,
    contact_handle: handle ? `@${handle[1]}` : "",
  };
}

/** A stable id from the listing URL, so a row keeps its id when edited. */
function idFor(url: string): string {
  let h = 5381;
  for (let i = 0; i < url.length; i++)
    h = ((h << 5) + h + url.charCodeAt(i)) | 0;
  return `job-${(h >>> 0).toString(36)}`;
}

/**
 * Turns the CSV into job rows. Throws when the header is wrong (the URL
 * points at the wrong tab, or at a sign-in page); skips single rows that are
 * incomplete or link somewhere other than an http(s) page.
 */
export function rowsToJobs(rows: string[][]): JobRow[] {
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((name) => !header.includes(name));
  if (missing.length) {
    throw new Error(`Jobs CSV is missing columns: ${missing.join(", ")}`);
  }
  const col = (r: string[], name: string) => {
    const i = header.indexOf(name);
    return i === -1 ? "" : (r[i] ?? "").trim();
  };

  const seen = new Set<string>();
  const jobs: JobRow[] = [];
  for (const r of rows.slice(1)) {
    const url = col(r, "url");
    const added = col(r, "added");
    const job = {
      title: col(r, "title"),
      company: col(r, "company"),
      location: col(r, "location"),
      url,
      added,
    };
    if (Object.values(job).some((v) => v === "")) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(added)) continue;
    const id = idFor(url);
    if (seen.has(id)) continue;
    seen.add(id);

    const mode = col(r, "work_mode")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    jobs.push({
      id,
      ...job,
      work_mode: (WORK_MODES as readonly string[]).includes(mode)
        ? (mode as WorkMode)
        : "unknown",
      long_distance: yes(col(r, "long_distance")),
      promoted: yes(col(r, "promoted")),
      ...contactFrom(col(r, "community_contact")),
    });
  }
  if (jobs.length > MAX_JOBS) {
    throw new Error(
      `Jobs CSV has ${jobs.length} rows, over ${MAX_JOBS}; is the right tab published?`
    );
  }
  return jobs;
}
