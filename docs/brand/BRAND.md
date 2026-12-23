# CODE Syracuse brand guide

Status: working version, December 2026. Mike Vormwald (board president) chose the marks and palette below. Treat anything marked **Open** as undecided and ask before building on it.

Open `preview.png` first. It shows every logo, both lockups on light and dark, and the palette.

## 1. Names

| Thing | Write it as | Notes |
| --- | --- | --- |
| The nonprofit | CODE Syracuse | In prose. |
| The nonprofit's wordmark | `codesyracuse` | One word, lowercase, no space. |
| The community and website | syracuse.io | Lowercase, always with the dot. |
| CODES | Avoid in new work | Legacy shorthand. It never appears in a logo. |

How they relate: syracuse.io is the community face (events, Slack, the site). CODE Syracuse is the nonprofit that runs it (donors, sponsors, legal). On the site, a line such as "syracuse.io is run by CODE Syracuse, a 501(c)(3) nonprofit" is enough.

Do not link to or mention `codesyracuse.org`. The organization no longer controls that domain.

## 2. Logos

All files are in `logos/` as SVG. The wordmarks are outlined, so they need no font. PNG exports are in `png/`.

| File | Use |
| --- | --- |
| `codesyracuse-icon.svg` | Primary mark for the nonprofit. Square tile, three orange bands, cream disc, a C made of three bars. |
| `codesyracuse-lockup-light.svg` / `-dark.svg` | Icon plus `codesyracuse`. Light is for paper backgrounds, dark for espresso. |
| `codesyracuse-wordmark-light.svg` / `-dark.svg` | Wordmark alone. |
| `syracuseio-mark.svg` | Secondary mark, used for syracuse.io. Round disc with code brackets. It is the organization's earlier logo, redrawn. |
| `syracuseio-lockup-light.svg` / `-dark.svg` | Brackets plus `syracuse.io`. |
| `syracuseio-wordmark-light.svg` / `-dark.svg` | Wordmark alone. |
| `*-mono-dark.svg` / `*-mono-light.svg` | One-color versions, for stamps, embossing, or single-ink print. |

Rules:

- On the syracuse.io website, the brackets mark is the site logo and favicon. The codesyracuse icon appears where the nonprofit is named: footer, about page, sponsor and donate pages.
- Square mark for the nonprofit, round mark for the community. Never put the brackets in a square or the C in a circle.
- Clear space: at least a quarter of the icon's width on every side.
- Minimum size: 24px for either icon. Below 32px prefer the brackets mark, whose shapes are simpler.
- Do not recolor, add gradients or shadows, rotate, outline, or stretch the marks. Do not redraw the wordmark in another typeface.
- Do not place the full-color icon on orange, amber or ember backgrounds. Use paper, sand, cream or espresso.

Where the bars come from: the organization's original avatar was a banded square with a white disc holding three bars. The new icon keeps that structure, changes blue to orange, and rearranges the bars into a C.

## 3. Color

Tokens are in `tokens.css` (CSS custom properties, prefix `--cs-`) and `tokens.json`.

| Token | Hex | Role |
| --- | --- | --- |
| paper | `#F6EEDF` | Default page background. |
| cream | `#F3E9D7` | Text and shapes on dark backgrounds. |
| sand | `#EADCC4` | Alternate background, panels, borders. |
| amber | `#E9A32B` | Top band. Accent text on espresso. Fill on light. |
| orange | `#E2711D` | Middle band. The main accent, as a fill. |
| ember | `#C4501B` | Bottom band. The brackets disc. |
| rust | `#A93F16` | Links and accent text on light backgrounds. |
| brown | `#5A3420` | Secondary dark surface. |
| muted | `#6B4A36` | Secondary text on light backgrounds. |
| espresso | `#2B1A12` | Body text. Dark background. |

Contrast (WCAG ratio). Body text needs 4.5, large text and shapes need 3.

| Pair | Ratio | Use for |
| --- | --- | --- |
| espresso on paper | 14.5 | Any text |
| muted on paper | 6.9 | Any text |
| rust on paper | 5.3 | Any text, links |
| ember on paper | 4.0 | Large text and shapes only |
| orange on paper | 2.8 | Fills only, never text |
| amber on paper | 1.9 | Fills only, never text or thin lines |
| cream on espresso | 13.9 | Any text |
| amber on espresso | 7.7 | Any text |
| orange on espresso | 5.3 | Any text |
| ember on espresso | 3.6 | Large text and shapes only |
| espresso on amber | 7.7 | Any text |
| espresso on orange | 5.3 | Any text |
| cream on ember | 3.9 | Large text and shapes only |

Rules:

- The page is mostly paper and espresso. Orange family colors are accents, roughly a tenth of any screen.
- Text on an orange or amber fill is espresso, not white or cream.
- This is burnt orange and brown, deliberately darker than Syracuse University's orange. Do not brighten it.
- No teal, blue, purple or green. No gradients between the oranges: the three bands are flat with hard edges.

## 4. Type

- **JetBrains Mono, weight 700**: the wordmarks, navigation, labels, buttons, dates, small caps style headings. Weight 500 for smaller mono labels. It is on Google Fonts and Fontsource.
- **Body face: Open.** The stalled redesign branch of the site has a typeface Mike liked. Keep it unless it clashes with JetBrains Mono. If you must choose, pick a plain, sturdy text face and show Mike two options. Do not default to Inter or a system font stack without asking.
- Wordmark coloring in running HTML, when the SVG is not used: `code` in rust and `syracuse` in espresso on light; `code` in amber and `syracuse` in cream on dark. For `syracuse.io`, the `.io` takes the accent.

## 5. Graphic devices

Use these to make pages recognizable. Pick one per section, not all at once.

- **Three bands**: flat stripes of amber, orange, ember, in that order from the top. Good for a page top edge, section dividers, the side of a card, a footer. Horizontal only.
- **Bars**: short rounded bars in the weight of the C's strokes. Good for list markers, loading states, a rule under a heading.
- **Brackets**: the `</>` glyph from the secondary mark, with rounded line ends. Use sparingly. It is a logo, not decoration.

## 6. Imagery

- Real photos from Open Hack and other meetups. People in a room are the proof of the organization's main claim, which is that it has met every month since April 2014.
- No stock photography, no AI-generated images, no abstract 3D shapes, no illustrations of developers at laptops.
- If no photo exists for a spot, use type and the bands. Leave a labeled placeholder for Mike to fill; do not invent an image.

## 7. Voice

- Candid and direct. Say what the group is and what happens at an event. No hype.
- Lead with consistency, not size: a small group that has shown up every month for more than a decade.
- First person plural is fine. One human runs most of this and the site can say so.

## 8. Website direction (syracuse.io)

What Mike has said he wants:

- The job of the site: establish that this is the place for developer meetups in Syracuse, and route people to the touch points (the meetups, the Slack, the email list).
- Sharp looking and information dense. Rows of real information over big empty marketing sections.
- Monospace details are welcome. Developer-themed gimmicks are not: he pulled back from a snow counter and similar "fluff".
- The primary call to action is "Start here →", not "Join the Slack".
- A card saying a human runs this, with a direct contact for questions that feel too small for public Slack.
- He disliked two earlier attempts: one that felt like a sports schedule, and one that was plain minimal typography.

Earlier homepage order he worked from: hero, stats strip, next events, who is hiring, sponsors (three slots at most), who is building, where to work, start card. Treat it as a starting point.

Facts you may use as real content. Check the numbers with Mike before publishing; they are from October 2026.

- Meetups have run monthly since April 2014. Open Hack is the main one: a casual social coding night.
- About 1,577 Meetup members and 766 Slack members.
- Around 2016 to 2018 the CTO of Density hired three people he met at Open Hack.
- CODE Syracuse is a 501(c)(3). Its formal mission is to serve and grow the technology community in Syracuse, New York through education, mentoring, and economic opportunity creation.
- The mentorship program, SyracuseJS and Women in Coding are no longer running. Do not describe them as current or promise them.

## 9. What to avoid

These are the habits that make a site look machine-made. None of them belong here.

- A centered hero with a big headline, a subhead and two buttons, followed by three feature cards with icons.
- Gradient backgrounds, glows, glass effects, soft drop shadows on everything.
- Cards with a colored left border. Pill badges on every heading. Emoji as icons.
- Rounded corners larger than 12px on panels (the logo tile is the only very round square).
- Invented statistics, testimonials, logos of companies that are not sponsors, or placeholder Latin.
- Fade-in-on-scroll animation on every block.
- A purple, blue or teal accent, or pure white and pure black. The lightest color is paper and the darkest is espresso.
