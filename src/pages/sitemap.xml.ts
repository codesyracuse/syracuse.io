import type { APIRoute } from "astro";
import { getUpcomingEvents } from "../lib/events";
import { getActiveSeries } from "../lib/series";
import { SITE_URL } from "../lib/site";

export const GET: APIRoute = async () => {
  const [series, events] = await Promise.all([
    getActiveSeries(),
    getUpcomingEvents(),
  ]);
  const paths = [
    "/",
    ...series.map((s) => `/${s.id}`),
    ...events.flatMap((e) => (e.pagePath ? [e.pagePath] : [])),
    "/join",
    "/codes",
    "/sponsor",
    "/jobs",
    "/code-of-conduct",
    "/privacy",
  ];
  const urls = paths.map((p) => `  <url><loc>${SITE_URL}${p}</loc></url>`);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
