import { calendarDay, localDateKey } from "./events/format";

interface JobLike {
  data: {
    expires: Date;
    promoted: boolean;
    added: Date;
    company: string;
    closed_on?: Date;
  };
}

/**
 * The spreadsheet decides when a closed job comes down, at the weekly refresh.
 * This is a safety net if a refresh is missed.
 */
const CLOSED_DAYS = 10;

/** The last day a closed job can stay up; `closed_on` is a date-only value. */
function lastClosedDay(closedOn: Date): string {
  return calendarDay(new Date(closedOn.getTime() + CLOSED_DAYS * 86_400_000));
}

/**
 * Unexpired jobs, promoted first, then newest. `expires` is a date-only value
 * and a job stays up through that whole calendar day in Syracuse. A closed
 * job comes after the open ones, and stays until its row is taken off the
 * board or CLOSED_DAYS have passed.
 */
export function selectActiveJobs<T extends JobLike>(
  jobs: T[],
  now = new Date()
): T[] {
  const today = localDateKey(now);
  return jobs
    .filter(
      ({ data }) =>
        calendarDay(data.expires) >= today &&
        (!data.closed_on || lastClosedDay(data.closed_on) >= today)
    )
    .sort(
      (a, b) =>
        Number(!!a.data.closed_on) - Number(!!b.data.closed_on) ||
        Number(b.data.promoted) - Number(a.data.promoted) ||
        b.data.added.getTime() - a.data.added.getTime() ||
        a.data.company.localeCompare(b.data.company)
    );
}
