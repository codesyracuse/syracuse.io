import { readFileSync } from "node:fs";
import typography from "@tailwindcss/typography";
import plugin from "tailwindcss/plugin";

// Colors come from the brand kit so there is one place to change them.
const brand = JSON.parse(
  readFileSync(new URL("./docs/brand/tokens.json", import.meta.url), "utf8")
);

// Role colors: what a color is for, as a [light, dark] pair of kit colors.
// Pages use these names for anything that sits on the page background, so it
// follows the visitor's light or dark setting. The header, hero and footer
// are espresso in both and keep the kit names (bg-espresso, text-cream).
const roles = {
  page: ["paper", "espresso"], // page background
  band: ["sand", "brown"], // alternate background
  ink: ["espresso", "cream"], // text, rules, card borders
  soft: ["muted", "cream"], // secondary text; cream at 70% in dark
  link: ["rust", "amber"], // links and accent text
};
const SOFT_ALPHA_DARK = "0.7";

const channels = (name) =>
  brand.color[name]
    .match(/[0-9a-f]{2}/gi)
    .map((hex) => parseInt(hex, 16))
    .join(" ");
const roleVars = (mode) => ({
  ...Object.fromEntries(
    Object.entries(roles).map(([role, pair]) => [
      `--role-${role}`,
      channels(pair[mode]),
    ])
  ),
  "--role-soft-alpha": mode === 1 ? SOFT_ALPHA_DARK : "1",
  "color-scheme": mode === 1 ? "dark" : "light",
});
const roleColors = Object.fromEntries(
  Object.keys(roles).map((role) => [
    role,
    role === "soft"
      ? "rgb(var(--role-soft) / calc(var(--role-soft-alpha) * <alpha-value>))"
      : `rgb(var(--role-${role}) / <alpha-value>)`,
  ])
);
const role = (name) =>
  name === "soft"
    ? "rgb(var(--role-soft) / var(--role-soft-alpha))"
    : `rgb(var(--role-${name}))`;

// Rules and row separators: ink at 20%, the same as `border-ink/20`.
const hairline = "rgb(var(--role-ink) / 0.2)";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  // Dark mode comes from the role colors above, not from dark: variants;
  // "class" (never added) keeps stray ones inert.
  darkMode: "class",
  theme: {
    extend: {
      // paper, cream, sand, amber, orange, ember, rust, brown, muted, espresso,
      // plus the roles: page, band, ink, soft, link.
      colors: { ...brand.color, ...roleColors },
      maxWidth: {
        site: "1040px",
      },
      typography: () => ({
        DEFAULT: {
          css: {
            "--tw-prose-body": role("ink"),
            "--tw-prose-headings": role("ink"),
            "--tw-prose-links": role("link"),
            "--tw-prose-links-hover": role("ink"),
            "--tw-prose-bold": role("ink"),
            "--tw-prose-bullets": brand.color.ember,
            "--tw-prose-counters": role("soft"),
            "--tw-prose-hr": hairline,
            "--tw-prose-quotes": role("ink"),
            "--tw-prose-quote-borders": hairline,
            "--tw-prose-lead": role("soft"),
            "--tw-prose-captions": role("soft"),
            "--tw-prose-code": role("ink"),
            "--tw-prose-th-borders": hairline,
            "--tw-prose-td-borders": hairline,
          },
        },
      }),
      fontFamily: {
        mono: ["var(--cs-font-mono)"],
        sans: [
          '"Archivo Variable"',
          "system-ui",
          "-apple-system",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [
    typography,
    // Light by default, dark when the visitor's system asks, light on paper.
    plugin(({ addBase }) =>
      addBase({
        ":root": roleVars(0),
        "@media (prefers-color-scheme: dark)": { ":root": roleVars(1) },
        "@media print": { ":root": roleVars(0) },
      })
    ),
  ],
};
