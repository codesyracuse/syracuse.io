// Draws public/og.png (1200x630, the link-preview image) from the brand kit.
// Run it by hand after a brand or tagline change: node scripts/make-og.mjs
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const root = new URL("../", import.meta.url);
const read = (path, encoding = "utf8") =>
  readFileSync(new URL(path, root), encoding);

const { color, bands } = JSON.parse(read("docs/brand/tokens.json"));
const lockup = read("docs/brand/logos/syracuseio-lockup-dark.svg");
const font = read(
  "node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2",
  "base64"
);

const html = `<!doctype html>
<style>
  @font-face {
    font-family: "JetBrains Mono";
    font-weight: 700;
    src: url(data:font/woff2;base64,${font}) format("woff2");
  }
  * { margin: 0; box-sizing: border-box; }
  body {
    width: 1200px; height: 630px; display: flex; flex-direction: column;
    background: ${color.espresso}; color: ${color.cream};
    font: 700 62px/1.14 "JetBrains Mono", monospace; letter-spacing: -0.03em;
  }
  main { flex: 1; padding: 64px 80px 0; display: flex; flex-direction: column; justify-content: space-between; }
  svg { height: 104px; width: 408.5px; display: block; }
  p { padding-bottom: 60px; }
  em { font-style: normal; color: ${color.amber}; }
  i { display: block; height: 14px; }
</style>
<main>
  ${lockup}
  <p>Syracuse's developer<br>community. <em>Every month<br>since April 2014.</em></p>
</main>
${bands.map((band) => `<i style="background:${band}"></i>`).join("")}`;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
});
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: new URL("public/og.png", root).pathname });
await browser.close();
