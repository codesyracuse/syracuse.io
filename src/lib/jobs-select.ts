import { calendarDay, localDateKey } from "./events/format";

interface JobLike {
  data: { expires: Date; promoted: boolean; added: Date; company: string };
}

/**
 * Unexpired jobs, promoted first, then newest. `expires` is a date-only value
 * and a job stays up through that whole calendar day in Syracuse.
 */
export function selectActiveJobs<T extends JobLike>(
  jobs: T[],
  now = new Date()
): T[] {
  const today = localDateKey(now);
  return jobs
    .filter(({ data }) => calendarDay(data.expires) >= today)
    .sort(
      (a, b) =>
        Number(b.data.promoted) - Number(a.data.promoted) ||
        b.data.added.getTime() - a.data.added.getTime() ||
        a.data.company.localeCompare(b.data.company)
    );
}
