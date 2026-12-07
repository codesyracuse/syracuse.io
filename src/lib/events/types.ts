/** One place to RSVP for an event, e.g. its Meetup or Luma page. */
export interface RsvpLink {
  /** Key into PROVIDER_LABELS: "meetup", "luma". */
  provider: string;
  /** The event's page on that platform, or "TBD(mike)" while it's being set up. */
  url: string;
}

export interface FeedEvent {
  id: string;
  title: string;
  start: Date;
  end?: Date;
  location?: string;
  /** RSVP page on the event platform. */
  url?: string;
  provider: string;
  /** Series slug, once assigned. */
  series?: string;
  /**
   * Every place to RSVP, primary first. Set by dedupe from the merged entries
   * (a feed event's own URL, plus any links a manual entry adds).
   */
  rsvp?: RsvpLink[];
}
