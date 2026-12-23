// @ts-check
import { defineConfig, sessionDrivers } from "astro/config";

import cloudflare from "@astrojs/cloudflare";
import buildGuard from "./src/integrations/build-guard.mjs";

// https://astro.build/config
export default defineConfig({
  site: "https://syracuse.io",
  integrations: [buildGuard()],
  adapter: cloudflare({ imageService: "compile" }),
  // Every page is prerendered; a daily rebuild keeps events, jobs and sponsors current.
  output: "static",
  // /open-hack, not /open-hack/, to match the links and canonical URLs.
  trailingSlash: "never",
  build: { format: "file" },
  // The site has no sessions; an explicit driver stops the adapter from
  // adding a KV namespace binding to the Worker.
  session: { driver: sessionDrivers.memory() },
  redirects: {
    // Slack requests are reviewed by hand, so /slack goes to the form, not
    // the invite. A 302 so it can point elsewhere later; the rest are permanent.
    "/slack": { status: 302, destination: "/join?want=slack" },
    "/email": { status: 301, destination: "/join?want=email" },
    "/support": { status: 301, destination: "/sponsor" },
    "/about": { status: 301, destination: "/codes" },
    // Pages from earlier versions of the site.
    "/groups": { status: 301, destination: "/#series" },
    "/community": { status: 301, destination: "/" },
    "/resources": { status: 301, destination: "/" },
    "/start": { status: 301, destination: "/" },
    "/events": { status: 301, destination: "/#upcoming" },
  },
  // Dev and preview listen on every interface and answer to any hostname, so
  // the site can be opened from another machine (by IP, LAN name or Tailscale
  // name). Neither server runs in production.
  server: { host: true },
  vite: {
    server: { allowedHosts: true },
    preview: { allowedHosts: true },
  },
});
