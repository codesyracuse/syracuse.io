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

/** The Sunday that ends the week a date-only value falls in. */
function endOfWeek(day: Date): Date {
  const daysLeft = (7 - day.getUTCDay()) % 7;
  return new Date(day.getTime() + daysLeft * 86_400_000);
}

/**
 * Unexpired jobs, promoted first, then newest. `expires` is a date-only value
 * and a job stays up through that whole calendar day in Syracuse. A closed
 * job stays up, after the open ones, through the Sunday of the week it closed.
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
        (!data.closed_on || calendarDay(endOfWeek(data.closed_on)) >= today)
    )
    .sort(
      (a, b) =>
        Number(!!a.data.closed_on) - Number(!!b.data.closed_on) ||
        Number(b.data.promoted) - Number(a.data.promoted) ||
        b.data.added.getTime() - a.data.added.getTime() ||
        a.data.company.localeCompare(b.data.company)
    );
}
