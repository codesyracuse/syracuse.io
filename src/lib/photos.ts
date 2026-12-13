import { getCollection } from "astro:content";

/** Photos tagged for a slot (see `show` in content.config.ts), oldest first. */
export async function getPhotos(slot: string) {
  return (await getCollection("photos"))
    .filter((p) => p.data.show.includes(slot))
    .sort((a, b) => a.data.date.getTime() - b.data.date.getTime());
}

/** "Jul 2016". Photo dates are date-only YAML, so they are read as UTC. */
export function photoMonth(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}
