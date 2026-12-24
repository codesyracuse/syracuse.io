import { defineCollection, reference, z } from "astro:content";
import { glob } from "astro/loaders";
import { PROVIDER_LABELS } from "./config/events";
import { WORK_MODES } from "./lib/jobs-csv";
import { loadJobRows } from "./lib/jobs-source";

const md = (base: string) =>
  glob({ pattern: "**/*.{md,mdx}", base: `./src/content/${base}` });

// One page per meetup series. The body is the series page prose.
const series = defineCollection({
  loader: md("series"),
  schema: z.object({
    name: z.string(),
    active: z.boolean().default(false),
    rhythm: z.string(),
    since: z
      .string()
      .regex(/^\d{4}-\d{2}$/, "YYYY-MM")
      .optional(),
    time: z.string(),
    venue: reference("venues"),
    summary: z.string(),
    // Substring (case-insensitive) or /regex/ matched against feed event titles.
    match: z.string(),
    seo_title: z.string(),
    seo_description: z.string(),
    // "Your first time" rows. A value of "TBD(mike)" renders as a visible placeholder.
    first_time: z.object({
      arrive: z.string(),
      find_us: z.string(),
      crowd: z.string(),
      food: z.string(),
      bring: z.string(),
    }),
    who_for: z.array(z.string()),
  }),
});

// Only venues we actually meet at; not a directory.
const venues = defineCollection({
  loader: md("venues"),
  schema: z.object({
    name: z.string(),
    // Street line only; pages add "Syracuse, NY" and the ZIP.
    address: z.string(),
    postal_code: z.string().optional(),
    neighborhood: z.string(),
    maps_url: z.string().url().optional(),
    notes: z.string().optional(),
  }),
});

const sponsors = defineCollection({
  loader: md("sponsors"),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      kind: z.enum(["host", "event", "annual"]),
      logo: image().optional(),
      url: z.string().url().optional(),
      series: z.array(z.string()).optional(),
      event_date: z.coerce.date().optional(),
      start: z.coerce.date().optional(),
      end: z.coerce.date().optional(),
    }),
});

// Rows come from the curated tab of the jobs spreadsheet at build time (see
// lib/jobs-source.ts); none are kept in this repo.
const jobs = defineCollection({
  loader: async () => (await loadJobRows()).map((job) => ({ ...job })),
  schema: z
    .object({
      title: z.string(),
      company: z.string(),
      location: z.string(),
      work_mode: z.enum(WORK_MODES).default("unknown"),
      url: z.string().url(),
      added: z.coerce.date(),
      long_distance: z.boolean().default(false),
      promoted: z.boolean().default(false),
      pay: z.string().default(""),
      clearance: z.string().default(""),
      posted: z
        .string()
        .transform((d) => (d ? new Date(d) : undefined))
        .optional(),
      job_type: z.string().default(""),
      description: z.string().default(""),
      company_url: z.string().default(""),
      company_bio: z.string().default(""),
      closed_on: z
        .string()
        .transform((d) => (d ? new Date(d) : undefined))
        .optional(),
      page_slug: z.string(),
    })
    .transform((job) => ({
      ...job,
      // A safety net if the weekly check stops: a role drops off 60 days
      // after it was added unless the sheet re-adds it.
      expires: new Date(job.added.getTime() + 60 * 86_400_000),
    })),
});

// One photo. `show` says where it appears: "home-lead", "home", "codes",
// "codes:lead", "sponsor", a series id ("open-hack") or
// "{series}:first-time".
const photos = defineCollection({
  loader: md("photos"),
  schema: ({ image }) =>
    z.object({
      src: image(),
      caption: z.string(),
      alt: z.string(),
      date: z.coerce.date(),
      // The photographer, when it isn't one of ours.
      credit: z.string().optional(),
      show: z.array(z.string()).default([]),
    }),
});

// Manual additions or overrides. Either an event that isn't on any platform,
// or extras for a feed event on the same day with the same title: more places
// to RSVP, and a note (the body) shown on the event's page.
const events = defineCollection({
  loader: md("events"),
  schema: z.object({
    title: z.string(),
    start: z.coerce.date(),
    end: z.coerce.date().optional(),
    location: z.string().optional(),
    url: z.string().url().optional(),
    series: z.string().optional(),
    // Where to RSVP, primary first. A url of "TBD(mike)" renders as a visible
    // placeholder until the listing exists.
    rsvp: z
      .array(
        z.object({
          provider: z
            .string()
            .refine((p) => p in PROVIDER_LABELS, "unknown provider"),
          url: z.union([z.string().url(), z.literal("TBD(mike)")]),
        })
      )
      .optional(),
  }),
});

export const collections = { series, venues, sponsors, jobs, photos, events };
