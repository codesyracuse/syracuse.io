import type { APIRoute } from "astro";
import { getUpcomingEvents } from "../lib/events";
import { getActiveJobs, jobPath } from "../lib/jobs";
import { localDateKey } from "../lib/events/format";
import { getActiveSeries } from "../lib/series";
import { SITE_URL } from "../lib/site";

export const GET: APIRoute = async () => {
  const [series, events, jobs] = await Promise.all([
    getActiveSeries(),
    getUpcomingEvents(),
    getActiveJobs(),
  ]);
  // Pages that show event details or current jobs change with each daily
  // build, so they carry today's date. The rest change only by hand and carry
  // none, rather than a date that would be wrong.
  const daily = [
    "/",
    ...series.map((s) => `/${s.id}`),
    ...events.flatMap((e) => (e.pagePath ? [e.pagePath] : [])),
    // An empty jobs page isn't worth a crawl.
    ...(jobs.length ? ["/jobs"] : []),
  ];
  const fixed = [
    "/join",
    "/codes",
    "/sponsor",
    "/code-of-conduct",
    "/privacy",
    ...jobs.flatMap((j) => (j.data.closed_on ? [] : (jobPath(j.data) ?? []))),
  ];
  const today = localDateKey(new Date());
  const urls = [
    ...daily.map(
      (p) =>
        `  <url><loc>${SITE_URL}${p}</loc><lastmod>${today}</lastmod></url>`
    ),
    ...fixed.map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
