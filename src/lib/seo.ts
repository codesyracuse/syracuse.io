import {
  CONTACT_EMAIL,
  DONATE_URL,
  GITHUB_URL,
  MEETUP_GROUP_URL,
  SITE_NAME,
  SITE_URL,
} from "./site";
import type { SiteEvent } from "./events";
import { descriptionHtml, parseDescription } from "./job-description";

/** One id for the nonprofit, so every page's structured data names the same thing. */
const ORG_ID = `${SITE_URL}/codes#organization`;

const ORGANIZER = {
  "@type": "Organization",
  "@id": ORG_ID,
  name: "CODE Syracuse (Coalition of Digital Engagement in Syracuse)",
  url: `${SITE_URL}/codes`,
};

/** schema.org NonprofitOrganization for CODE Syracuse, on home and /codes. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "NonprofitOrganization",
    "@id": ORG_ID,
    name: "Coalition of Digital Engagement in Syracuse",
    legalName: "Coalition of Digital Engagement in Syracuse, Inc.",
    alternateName: ["CODE Syracuse", "CODES", SITE_NAME],
    taxID: "85-2136324",
    foundingDate: "2020-07-01",
    url: `${SITE_URL}/codes`,
    logo: `${SITE_URL}/codesyracuse-icon.png`,
    description:
      "CODE Syracuse serves and grows the technology community in Syracuse, New York, through education, mentoring, and creating economic opportunity. It runs free, recurring meetups and connects people with each other and with local opportunities.",
    nonprofitStatus: "https://schema.org/Nonprofit501c3",
    areaServed: { "@type": "City", name: "Syracuse, NY" },
    email: CONTACT_EMAIL,
    sameAs: [SITE_URL, MEETUP_GROUP_URL, GITHUB_URL, DONATE_URL],
  };
}

/** schema.org WebSite for the home page, published by CODE Syracuse. */
export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    description: "Developer meetups in Syracuse, NY.",
    publisher: { "@id": ORG_ID },
  };
}

/** schema.org Event for an upcoming meetup. */
export function eventJsonLd(event: SiteEvent, pageUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    startDate: event.start.toISOString(),
    ...(event.end && { endDate: event.end.toISOString() }),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: event.venueName ?? event.location ?? "Syracuse, NY",
      address: {
        "@type": "PostalAddress",
        // Placeholders never go into structured data.
        ...(event.venueAddress &&
          !event.venueAddress.includes("TBD(mike)") && {
            streetAddress: event.venueAddress,
          }),
        ...(event.venuePostalCode && { postalCode: event.venuePostalCode }),
        addressLocality: "Syracuse",
        addressRegion: "NY",
        addressCountry: "US",
      },
    },
    // The event's own page when it has one; it links to every RSVP option.
    url: event.pagePath
      ? `${SITE_URL}${event.pagePath}`
      : (event.url ?? pageUrl),
    isAccessibleForFree: true,
    organizer: ORGANIZER,
  };
}

interface JobPostingData {
  title: string;
  company: string;
  company_url: string;
  location: string;
  pay: string;
  clearance: string;
  posted?: Date;
  job_type: string;
  description: string;
  closed_on?: Date;
}

const EMPLOYMENT_TYPES: Record<string, string> = {
  "full-time": "FULL_TIME",
  "part-time": "PART_TIME",
  contract: "CONTRACTOR",
  temporary: "TEMPORARY",
  internship: "INTERN",
};

// Google turns away postings with an incomplete description. Shorter than
// this is a summary, not a description.
const MIN_DESCRIPTION = 400;

/**
 * schema.org JobPosting, which makes a role's page eligible for Google's job
 * search. Undefined once the role has closed, and unless we have everything Google requires: the date the
 * employer posted it (never the day we listed it), a full description and a
 * "City, ST" location. Pay is part of the description but not baseSalary,
 * which Google only accepts from the employer.
 * https://developers.google.com/search/docs/appearance/structured-data/job-posting
 */
export function jobPostingJsonLd(job: JobPostingData, pageUrl: string) {
  const place = job.location.match(/^(.+),\s*([A-Z]{2})$/);
  if (
    job.closed_on ||
    !job.posted ||
    !place ||
    job.description.length < MIN_DESCRIPTION
  ) {
    return undefined;
  }
  const facts = [
    job.pay && `Pay: ${job.pay}`,
    job.clearance && `Requirements: ${job.clearance}`,
  ].filter(Boolean) as string[];
  const types = job.job_type
    .split(",")
    .map((t) => EMPLOYMENT_TYPES[t.trim()])
    .filter(Boolean);
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: descriptionHtml([
      ...parseDescription(job.description),
      ...(facts.length ? [{ type: "list" as const, items: facts }] : []),
    ]),
    datePosted: job.posted.toISOString().slice(0, 10),
    ...(types.length && { employmentType: types }),
    hiringOrganization: {
      "@type": "Organization",
      name: job.company,
      ...(job.company_url && { sameAs: job.company_url }),
    },
    jobLocation: {
      "@type": "Place",
      address: {
        "@type": "PostalAddress",
        addressLocality: place[1],
        addressRegion: place[2],
        addressCountry: "US",
      },
    },
    // People apply on the employer's site.
    directApply: false,
    url: pageUrl,
  };
}
