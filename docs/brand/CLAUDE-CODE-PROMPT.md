# Handing this to Claude Code

## 1. Put the kit in the repo

Copy this whole folder into the syracuse.io repository as `brand/`. Commit it before asking for any design work, so the logos and rules are files Claude Code can open, not something described in a chat.

## 2. Add this to the repo's CLAUDE.md

```
## Brand
- Brand rules, colors, type and logo files live in `brand/`. Read `brand/BRAND.md` and look at `brand/preview.png` before any UI or styling work.
- Use the color tokens in `brand/tokens.css`. Do not introduce new colors.
- Use the SVGs in `brand/logos/` as they are. Do not redraw or recolor them.
- Section 9 of BRAND.md lists patterns to avoid. Check your work against it before showing it.
- If BRAND.md marks something Open, ask instead of deciding.
```

## 3. First prompt: directions, not a build

Paste this as the first message. It asks for options before any real build, which is the step that keeps the result from being the default layout.

```
Read brand/BRAND.md and look at brand/preview.png. Then read the current site so you know what content and pages exist.

Do not rebuild the site yet. First make three static HTML mockups of the homepage in a scratch folder (design/a.html, b.html, c.html), each using brand/tokens.css and the real logos, each with real content from the current site and from section 8 of BRAND.md. No placeholder text.

The three must differ in structure, not just styling:
- A: an index. The page is mostly dense rows (events, links, who is hiring), like a well-set timetable or a terminal listing.
- B: a poster. One large typographic statement built around the three bands, then the practical information below it.
- C: your own idea, as long as it is not a centered hero followed by feature cards.

For each one, open it in a browser, take a screenshot at desktop and phone width, look at the screenshots, and fix what looks wrong or generic before showing me. Check each against section 9 of BRAND.md.

Then show me the three screenshots with two sentences each on what the idea is. I will pick one or combine them. Wait for that before building anything real.
```

## 4. Second prompt: build the chosen direction

```
Go with direction [A/B/C], with these changes: [your notes].

Build it into the real site. Work one page at a time, homepage first. After each page, screenshot it at desktop and phone width, compare it with the mockup and with brand/BRAND.md, and list anything that drifted before you fix it.

Keep the scratch mockups out of the production build.
```

## 5. What makes the difference

- **Real content first.** Generic layouts come from generic content. Give it the actual next event, the actual Slack link, an actual photo.
- **Constraints as files.** Tokens and SVGs in the repo get used. Colors described in a prompt get approximated.
- **Choose between options.** Reacting to three mockups is faster and gives a better result than describing what you want in the abstract.
- **Make it look at its own work.** The screenshot step catches most of the spacing, overflow and sameness problems.
- **Say what you dislike.** "This looks like a template" plus the specific part is more useful than "make it pop".
- **One signature element.** The three bands are yours. Use them in one strong place per page and nowhere else.
