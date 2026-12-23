import {
  CONTACT_EMAIL,
  DONATE_URL,
  GITHUB_URL,
  MEETUP_GROUP_URL,
  SITE_NAME,
  SITE_URL,
} from "./site";
import type { SiteEvent } from "./events";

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
