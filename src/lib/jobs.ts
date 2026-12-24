import { getCollection, type CollectionEntry } from "astro:content";
import { selectActiveJobs } from "./jobs-select";

export type Job = CollectionEntry<"jobs">;

/**
 * The role's own page. Only a role we've written up has one; the board links
 * the rest straight to the employer's posting.
 */
export function jobPath(data: Job["data"]): string | undefined {
  return data.description ? `/jobs/${data.page_slug}` : undefined;
}

/** Attributes for a link to the employer's posting, tracked as a job_click. */
export function applyAttrs(data: Job["data"]) {
  return {
    href: data.url,
    rel: data.promoted ? "sponsored noopener" : "noopener",
    "data-track": "job_click",
    "data-company": data.company,
  };
}

export const MODE_LABELS: Record<string, string> = {
  onsite: "on-site",
  hybrid: "hybrid",
  remote: "remote",
};

/**
 * Unexpired jobs at build time, including ones that closed this week
 * (`closed_on`). If none, Jobs is hidden from the nav and home.
 */
export async function getActiveJobs(now = new Date()): Promise<Job[]> {
  return selectActiveJobs(await getCollection("jobs"), now);
}
