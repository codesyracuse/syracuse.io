# Design

**Direction:** sharp and plain. Color, type and logos come from the brand kit in `docs/brand/` (`BRAND.md`, `tokens.css`); this file covers how the site uses them. Reference mockups: `reference/index.html` and `reference/open-hack.html` (open them in a browser; they show layout and structure, in the brand palette but without the logos, webfont or bands).

**Organizing idea:** the schedule is the brand. The next date is the largest thing on the home and series pages.

## Color

Only the brand tokens: `paper`, `cream`, `sand`, `amber`, `orange`, `ember`, `rust`, `brown`, `muted`, `espresso`. A lighter tint is an opacity on a token, never a new color.

- Page background `paper`; text `espresso`; secondary text `muted`.
- Header, hero and footer are `espresso` with `cream` text; secondary text there is cream at 70%.
- Links and accent text on paper are `rust`. Accent text on espresso is `amber`: the day name in the hero date.
- Filled buttons are `orange` with `espresso` text.
- One mid-page band and the closing contact strip are `sand`.
- Hairlines between rows are espresso at 20%.

## Type

- JetBrains Mono (self-hosted, weights 500 and 700): dates, times, venues, nav, buttons, eyebrows, captions, footer, section headings and the big hero dates. Mono is for data and labels, not a costume.
- Prose and page titles: `system-ui` stack, weight 800 for titles, tight negative letter-spacing on big sizes. The brand guide leaves the body face open.
- Section headings: mono 700, uppercase, letter-spacing 0.04em, sitting on a 2px espresso rule.
- Eyebrows: mono, 12px, uppercase, letter-spacing 0.14em.

## Components

- **Card:** 2px espresso border, 4px radius, no fill. Cards that are links get `box-shadow: 4px 4px 0` in ember; static cards don't.
- **Buttons:** mono, 3px radius. Primary = orange fill, espresso text. Ghost (on espresso) = 1px cream border at 40%. Outline (on paper or sand) = 1px espresso border. Min height 44px.
- **Event row:** mono date (`TUE 11·10`), series name in sans 700, mono venue/time in muted, rust "RSVP →". Hairline between rows; the whole row is the link.
- **Dark header + hero** (espresso), then the three bands (amber, orange, ember), once per page; body on paper; one sand band for "Three ways in"; dark footer.
- **Lists:** short rounded bars in ember as markers.

## Drop from the redesign branch

- Prompt line in the hero, box-drawing pane titles (`┤ SECTION ├`), tmux statusbar, snowball counter
- Stats strip
- The "If it could appear in a terminal, it's mono" framing in copy. Mono is used for data, not as a costume.

## Layout

- Max content width ~1040px, 24px gutter.
- Mobile first: the hero (series, date, venue, RSVP) fits above the fold at 375×667. Flex rows wrap; event-row meta wraps under the title on small screens.
- No carousels, animated counters, or scroll effects. Respect `prefers-reduced-motion`.

## Photography

- Real event photos only; 3:2 crop; mono caption (`Open Hack · 09·08`).
- Section hidden until there are photos.

## Avoid

Stock photos, gradients, emoji in UI, stat counters, any color outside the brand tokens. See also section 9 of `docs/brand/BRAND.md`.
