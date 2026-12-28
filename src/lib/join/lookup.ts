/**
 * What's public about an email address, to help a reviewer decide on a /join
 * request (src/lib/join/review.ts). Runs when the review page is opened, and
 * nothing it finds is stored.
 *
 * - Gravatar gets a SHA-256 hash of the address.
 * - GitHub gets the address itself, in a search for a public profile or public
 *   commits that carry it. Needs GITHUB_TOKEN.
 * - Cloudflare's DNS gets the domain, to see whether it can receive mail.
 * - The list of disposable domains is downloaded whole and checked here.
 *
 * All of it is a hint. Anyone can type someone else's address, and a commit's
 * author email can be faked. Each check fails on its own and they share one
 * deadline, so a slow service never keeps the reviewer from the buttons.
 */

type Fetch = typeof fetch;

export const LOOKUP_TIMEOUT_MS = 4000;

const DISPOSABLE_LIST =
  "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf";

/** Mail providers anyone can sign up with, so the domain says nothing. */
const PERSONAL = new Set([
  "aol.com",
  "att.net",
  "comcast.net",
  "duck.com",
  "fastmail.com",
  "gmail.com",
  "gmx.com",
  "googlemail.com",
  "hey.com",
  "hotmail.com",
  "icloud.com",
  "live.com",
  "mac.com",
  "me.com",
  "msn.com",
  "outlook.com",
  "pm.me",
  "proton.me",
  "protonmail.com",
  "rr.com",
  "twcny.rr.com",
  "verizon.net",
  "yahoo.com",
  "ymail.com",
]);

export interface Profile {
  name: string;
  url: string;
  avatar: string;
  /** Short facts in display order: job, location, bio and so on. */
  facts: string[];
  links: { label: string; url: string }[];
}

/** "none" means we looked and found nothing; "failed" means we couldn't look. */
export type Found<T> = T | "none" | "failed";

export interface GitHubMatch {
  /** Missing when commits carry the address but no account claims it. */
  profile?: Profile;
  /** How the address led here, for the reviewer to weigh. */
  why: string;
}

export interface DomainCheck {
  domain: string;
  personal: boolean;
  disposable: Found<true>;
  mail: "yes" | "no" | "failed";
}

export interface Lookup {
  gravatar: Found<Profile>;
  github: Found<GitHubMatch> | "off";
  domain: DomainCheck;
}

type Json = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const list = (v: unknown): Json[] => (Array.isArray(v) ? (v as Json[]) : []);

/** Only http(s) links from someone's profile reach the page. */
function webUrl(text: string): string {
  if (!text) return "";
  try {
    const url = new URL(
      /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
    );
    return /^https?:$/.test(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

async function attempt<T>(
  what: string,
  run: () => Promise<Found<T>>
): Promise<Found<T>> {
  try {
    return await run();
  } catch (err) {
    // The error's name only: a message could carry the address.
    console.error(
      `join: ${what} lookup failed`,
      err instanceof Error ? err.name : ""
    );
    return "failed";
  }
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function gravatar(
  email: string,
  fetchImpl: Fetch,
  signal: AbortSignal
): Promise<Found<Profile>> {
  const hash = await sha256(email.trim().toLowerCase());
  // d=404 answers 404 instead of a stand-in picture.
  const avatar = `https://gravatar.com/avatar/${hash}?s=160&d=404`;
  const [picture, profile] = await Promise.all([
    fetchImpl(avatar, { signal }),
    fetchImpl(`https://api.gravatar.com/v3/profiles/${hash}`, { signal }),
  ]);
  const p = profile.ok ? ((await profile.json()) as Json) : null;
  if (!picture.ok && !p) {
    return picture.status === 404 && profile.status === 404 ? "none" : "failed";
  }
  return {
    name: str(p?.display_name),
    url: webUrl(str(p?.profile_url)),
    avatar: picture.ok ? avatar : "",
    facts: [
      [str(p?.job_title), str(p?.company)].filter(Boolean).join(", "),
      str(p?.location),
      str(p?.description),
    ].filter(Boolean),
    links: list(p?.verified_accounts)
      .filter((a) => a.is_hidden !== true)
      .map((a) => ({
        label: str(a.service_label) || "Link",
        url: webUrl(str(a.url)),
      }))
      .filter((l) => l.url),
  };
}

async function github(
  email: string,
  token: string,
  fetchImpl: Fetch,
  signal: AbortSignal
): Promise<Found<GitHubMatch>> {
  // A quote would end the quoted search term early.
  if (email.includes('"')) return "none";
  const get = async (path: string): Promise<Json> => {
    const res = await fetchImpl(`https://api.github.com/${path}`, {
      signal,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        // GitHub refuses requests without one, and Workers don't add it.
        "User-Agent": "syracuse.io",
      },
    });
    if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
    return (await res.json()) as Json;
  };
  const q = (text: string) => encodeURIComponent(text);

  const [users, commits] = await Promise.all([
    get(`search/users?per_page=1&q=${q(`"${email}" in:email`)}`),
    get(`search/commits?per_page=20&q=${q(`author-email:"${email}"`)}`),
  ]);

  const total = Number(commits.total_count) || 0;
  const wrote = `${total} public commit${total === 1 ? "" : "s"} with this address`;
  let login = str(list(users.items)[0]?.login);
  let why = "public profile lists this address";
  if (login) {
    if (total) why += `, ${wrote}`;
  } else {
    if (!total) return "none";
    why = wrote;
    // The account most of those commits belong to.
    const counts = new Map<string, number>();
    for (const c of list(commits.items)) {
      const l = str((c.author as Json | null)?.login);
      if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
    }
    login = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    if (!login) return { why: `${wrote}, not tied to an account` };
  }

  const u = await get(`users/${q(login)}`);
  const joined = str(u.created_at).slice(0, 4);
  const repos = Number(u.public_repos) || 0;
  const blog = webUrl(str(u.blog));
  return {
    why,
    profile: {
      name: str(u.name) || login,
      url: `https://github.com/${q(login)}`,
      avatar: webUrl(str(u.avatar_url)),
      facts: [
        str(u.company),
        str(u.location),
        str(u.bio),
        [
          joined && `on GitHub since ${joined}`,
          `${repos} public repo${repos === 1 ? "" : "s"}`,
        ]
          .filter(Boolean)
          .join(", "),
      ].filter(Boolean),
      links: blog ? [{ label: "Website", url: blog }] : [],
    },
  };
}

async function isDisposable(
  domain: string,
  fetchImpl: Fetch,
  signal: AbortSignal
): Promise<Found<true>> {
  const res = await fetchImpl(DISPOSABLE_LIST, { signal });
  if (!res.ok) throw new Error(`list returned ${res.status}`);
  const domains = new Set((await res.text()).split(/\s+/));
  // The list covers subdomains too: check a.b.com, then b.com.
  const parts = domain.split(".");
  for (let i = 0; i < parts.length - 1; i++) {
    if (domains.has(parts.slice(i).join("."))) return true;
  }
  return "none";
}

async function takesMail(
  domain: string,
  fetchImpl: Fetch,
  signal: AbortSignal
): Promise<Found<true>> {
  const res = await fetchImpl(
    `https://cloudflare-dns.com/dns-query?type=MX&name=${encodeURIComponent(domain)}`,
    { signal, headers: { Accept: "application/dns-json" } }
  );
  if (!res.ok) throw new Error(`DNS returned ${res.status}`);
  const dns = (await res.json()) as Json;
  if (dns.Status === 3) return "none"; // no such domain
  if (dns.Status !== 0) throw new Error(`DNS status ${dns.Status}`);
  // "0 ." is how a domain says it takes no mail (RFC 7505).
  return list(dns.Answer).some(
    (a) => a.type === 15 && !/^\d+ \.$/.test(str(a.data))
  )
    ? true
    : "none";
}

export async function lookUp(
  email: string,
  githubToken: string | undefined,
  fetchImpl: Fetch,
  timeoutMs = LOOKUP_TIMEOUT_MS
): Promise<Lookup> {
  const signal = AbortSignal.timeout(timeoutMs);
  const domain = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  const personal = PERSONAL.has(domain);
  const [g, gh, disposable, mail] = await Promise.all([
    attempt("Gravatar", () => gravatar(email, fetchImpl, signal)),
    githubToken
      ? attempt("GitHub", () => github(email, githubToken, fetchImpl, signal))
      : ("off" as const),
    personal
      ? ("none" as const)
      : attempt("disposable domain", () =>
          isDisposable(domain, fetchImpl, signal)
        ),
    personal
      ? (true as const)
      : attempt("mail server", () => takesMail(domain, fetchImpl, signal)),
  ]);
  return {
    gravatar: g,
    github: gh,
    domain: {
      domain,
      personal,
      disposable,
      mail: mail === true ? "yes" : mail === "none" ? "no" : "failed",
    },
  };
}
