import { readFileSync } from "node:fs";
import typography from "@tailwindcss/typography";

// Colors come from the brand kit so there is one place to change them.
const brand = JSON.parse(
  readFileSync(new URL("./docs/brand/tokens.json", import.meta.url), "utf8")
);

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  // The site is light-only; "class" (never added) keeps stray dark: variants inert.
  darkMode: "class",
  theme: {
    extend: {
      // paper, cream, sand, amber, orange, ember, rust, brown, muted, espresso.
      colors: brand.color,
      maxWidth: {
        site: "1040px",
      },
      typography: () => ({
        DEFAULT: {
          css: {
            "--tw-prose-body": brand.color.espresso,
            "--tw-prose-headings": brand.color.espresso,
            "--tw-prose-links": brand.color.rust,
            "--tw-prose-links-hover": brand.color.espresso,
            "--tw-prose-bold": brand.color.espresso,
            "--tw-prose-bullets": brand.color.ember,
            "--tw-prose-counters": brand.color.muted,
            "--tw-prose-hr": brand.color.sand,
            "--tw-prose-quotes": brand.color.espresso,
            "--tw-prose-quote-borders": brand.color.sand,
            "--tw-prose-lead": brand.color.muted,
            "--tw-prose-captions": brand.color.muted,
            "--tw-prose-code": brand.color.espresso,
            "--tw-prose-th-borders": brand.color.sand,
            "--tw-prose-td-borders": brand.color.sand,
          },
        },
      }),
      fontFamily: {
        mono: ["var(--cs-font-mono)"],
        sans: [
          "system-ui",
          "-apple-system",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [typography],
};
