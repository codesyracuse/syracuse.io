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
  /** As the posting states it, like "$92k–$160k". Empty when it doesn't. */
  pay: string;
  /** Clearance or citizenship the posting asks for. Empty when none. */
  clearance: string;
  /** YYYY-MM-DD the employer posted it, or empty when their page doesn't say. */
  posted: string;
  /** "full-time", or several with commas: "part-time, temporary". */
  job_type: string;
  /** Our write-up of the posting; see lib/job-description.ts for the format. */
  description: string;
  company_url: string;
  company_bio: string;
  /** YYYY-MM-DD the employer's listing was found gone, or empty while it's open. */
  closed_on: string;
  /** The last part of the role's address, /jobs/{slug}. */
  page_slug: string;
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

/** Pay as shown on the site. Text with no figure in it ("competitive") is dropped. */
function payText(v: string): string {
  if (!/\d/.test(v)) return "";
  return v.replace(/\s+/g, " ").replace(/ ?- ?(?=\$?\d)/g, "–");
}

/** A stable id from the listing URL, so a row keeps its id when edited. */
function idFor(url: string): string {
  let h = 5381;
  for (let i = 0; i < url.length; i++)
    h = ((h << 5) + h + url.charCodeAt(i)) | 0;
  return `job-${(h >>> 0).toString(36)}`;
}

/** "Hidden Level Inc.", "Full Stack Engineer" -> "hidden-level-full-stack-engineer" */
export function jobSlug(company: string, title: string): string {
  const name = company.replace(/,?\s+(inc|llc|corp|n\.a)\.?$/i, "");
  return `${name} ${title}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Addresses come from the company and title, so correcting a link doesn't
 * move the page. When two roles share both, the older one keeps the plain
 * address and the other gets its id on the end. A closed role gives way to an
 * open one, so a reposted role isn't stuck with the longer address.
 */
function addSlugs(jobs: Omit<JobRow, "page_slug">[]): JobRow[] {
  const taken = new Set<string>();
  const slugs = new Map<string, string>();
  const order = [...jobs].sort(
    (a, b) =>
      Number(a.closed_on !== "") - Number(b.closed_on !== "") ||
      a.added.localeCompare(b.added)
  );
  for (const job of order) {
    const plain = jobSlug(job.company, job.title) || job.id;
    const slug = taken.has(plain) ? `${plain}-${job.id.slice(4)}` : plain;
    taken.add(slug);
    slugs.set(job.id, slug);
  }
  return jobs.map((job) => ({ ...job, page_slug: slugs.get(job.id)! }));
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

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
  const jobs: Omit<JobRow, "page_slug">[] = [];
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
    if (!ISO_DAY.test(added)) continue;
    // A closed role with a date we can't read is left off, never shown as open.
    const closedOn = col(r, "closed_on");
    if (closedOn && !ISO_DAY.test(closedOn)) continue;
    const id = idFor(url);
    if (seen.has(id)) continue;
    seen.add(id);

    const mode = col(r, "work_mode")
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    const posted = col(r, "posted");
    const companyUrl = col(r, "company_url");
    jobs.push({
      id,
      ...job,
      work_mode: (WORK_MODES as readonly string[]).includes(mode)
        ? (mode as WorkMode)
        : "unknown",
      long_distance: yes(col(r, "long_distance")),
      promoted: yes(col(r, "promoted")),
      pay: payText(col(r, "pay")),
      clearance: col(r, "clearance").replace(/\s+/g, " "),
      posted: ISO_DAY.test(posted) ? posted : "",
      job_type: col(r, "job_type").toLowerCase(),
      description: col(r, "description"),
      company_url: /^https?:\/\//i.test(companyUrl) ? companyUrl : "",
      company_bio: col(r, "company_bio"),
      closed_on: closedOn,
    });
  }
  if (jobs.length > MAX_JOBS) {
    throw new Error(
      `Jobs CSV has ${jobs.length} rows, over ${MAX_JOBS}; is the right tab published?`
    );
  }
  return addSlugs(jobs);
}
