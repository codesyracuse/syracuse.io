/** The "what's public about them" part of the review page. */
import type { Lookup, Profile } from "./lookup";

export function html(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function link(url: string, label: string): string {
  return `<a href="${html(url)}" target="_blank" rel="noopener noreferrer">${html(label)}</a>`;
}

function card(source: string, p: Profile, why = ""): string {
  const name = p.name || `${source} photo`;
  return [
    '<div class="profile">',
    p.avatar && `<img src="${html(p.avatar)}" alt="" width="80" height="80">`,
    "<div>",
    `<strong>${p.url ? link(p.url, name) : html(name)}</strong> (${html([source, why].filter(Boolean).join(": "))})`,
    ...p.facts.map((f) => `<br>${html(f)}`),
    p.links.length > 0 &&
      `<br>${p.links.map((l) => link(l.url, l.label)).join(" · ")}`,
    "</div></div>",
  ]
    .filter(Boolean)
    .join("");
}

export function lookupHtml(email: string, l: Lookup): string {
  const out: string[] = ["<h2>What's public about this address</h2>"];
  const github = typeof l.github === "object" ? l.github : null;
  const gravatar = typeof l.gravatar === "object" ? l.gravatar : null;

  if (gravatar) out.push(card("Gravatar", gravatar));
  if (github?.profile) out.push(card("GitHub", github.profile, github.why));
  else if (github) out.push(`<p>GitHub: ${html(github.why)}.</p>`);

  const empty = [
    l.gravatar === "none" && "Gravatar",
    l.github === "none" && "GitHub",
  ].filter(Boolean);
  if (empty.length > 0) {
    out.push(
      `<p>Nothing on ${empty.join(" or ")}, which is common and no reason to deny.</p>`
    );
  }
  if (l.gravatar === "failed") out.push("<p>Couldn't check Gravatar.</p>");
  if (l.github === "failed") out.push("<p>Couldn't check GitHub.</p>");
  if (l.github === "off") {
    out.push("<p>GitHub wasn't checked: GITHUB_TOKEN isn't set.</p>");
  }

  const { domain, personal, disposable, mail } = l.domain;
  if (disposable === true) {
    out.push(
      `<p><strong>${html(domain)} is a throwaway email service.</strong></p>`
    );
  } else if (!personal) {
    // Their own or their employer's site, when the domain is a plain hostname.
    const site = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)
      ? link(`https://${domain}`, domain)
      : html(domain);
    out.push(`<p>Email domain: ${site}</p>`);
  }
  if (mail === "no") {
    out.push(
      `<p><strong>${html(domain)} has no mail server listed, so email to them will probably bounce.</strong></p>`
    );
  }
  if (disposable === "failed" || mail === "failed") {
    out.push("<p>Couldn't fully check the email domain.</p>");
  }

  const google = (q: string) =>
    `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  const name = github?.profile?.name || gravatar?.name;
  const searches = [link(google(`"${email}"`), "Google the address")];
  if (name) {
    searches.push(
      link(google(`"${name}" Syracuse`), "Google the name"),
      link(
        `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(name)}`,
        "LinkedIn"
      )
    );
  }
  out.push(`<p>Search: ${searches.join(" · ")}</p>`);
  out.push(
    "<p><small>These are hints. Anyone can type someone else's address.</small></p>"
  );
  return `<section>${out.join("\n")}</section>`;
}
