# What syracuse.io is for

syracuse.io is the front door to Syracuse's tech community: recurring meetups, a local Slack, and a monthly email. The meetups have run every month since April 2014. The nonprofit behind it aims to break even and connect people.

This page says what the site is for and how to judge a change to it. How the site is built is in `CLAUDE.md`. How it looks is in `docs/brand/`. The copy, the navigation and the page structure are whatever the site currently has; they change over time and nothing here fixes them.

## Three jobs, in priority order

1. **Prove consistency.** Show that this happens every month, reliably, and when the next one is. Consistency is the authority signal.
2. **Route people into a touch point.** RSVP to a meetup, join the Slack, or get the monthly email. Every page ends in one of these.
3. **Make supporting it easy.** Credit hosts and sponsors with dignity, and explain where the money goes.

The audience is people who care about software and technology in and around Syracuse. That includes developers, but also students, career-switchers, designers, hobbyists and the curious. Write for all of them.

## Principles

- **The schedule is the brand.** The next date is the hero, not a slogan.
- **Nothing that can look empty.** No stat counters, no directories, no sections that render with zero items. If a collection is empty, its section doesn't render at all.
- **Nothing to maintain that nobody will maintain.** Events come from a feed and jobs from a spreadsheet. Everything else is a short markdown file Mike edits a few times a year.
- **The event platform is an implementation detail.** Adding or dropping one means changing a line of config, not touching pages.
- **Plainspoken and local.** No developer in-jokes, AI jargon, or tech-startup gloss.

## A change is good if

- Someone landing from a search for "Syracuse developer meetup" still sees the next date and an RSVP button above the fold on a phone (375×667).
- Every page has one clear next action.
- The site still meets Google Ad Grants' expectations: HTTPS, a clear mission, several pages of real content, and conversion tracking on RSVP and signup clicks.
- Mike can add a sponsor or a new series by adding one markdown file.

## Quality bar

- Lighthouse 95+ in all four categories, on mobile.
- Works with JavaScript disabled, except for the form on `/join`.
- Under 20 KB of JavaScript on home, not counting analytics.
- One h1 per page. A series page has "Syracuse" and the kind of meetup in its title and h1, because it is the ad landing page for that series.
- Real event photos only.
- No carousels, animated counters or scroll effects. Respect `prefers-reduced-motion`.
