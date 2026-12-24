import { test, expect } from "@playwright/test";
import { selectActiveJobs } from "../../src/lib/jobs-select";
import {
  jobSlug,
  parseCsv,
  rowsToJobs,
  MAX_JOBS,
} from "../../src/lib/jobs-csv";
import {
  descriptionHtml,
  metaDescription,
  parseDescription,
} from "../../src/lib/job-description";
import { jobPostingJsonLd } from "../../src/lib/seo";
import { dateOnlyLabel } from "../../src/lib/events/format";

const NOW = new Date("2026-10-19T15:00:00Z"); // Mon Oct 19, 11am in Syracuse

function job(title: string, added: string, expires: string, promoted = false) {
  return {
    data: {
      title,
      company: title,
      added: new Date(added),
      expires: new Date(expires),
      promoted,
    },
  };
}

test.describe("selectActiveJobs", () => {
  test("drops jobs whose expiry day has passed", () => {
    const jobs = [
      job("old", "2026-09-01", "2026-10-18"),
      job("ok", "2026-10-01", "2026-10-31"),
    ];
    expect(selectActiveJobs(jobs, NOW).map((j) => j.data.title)).toEqual([
      "ok",
    ]);
  });

  test("keeps a job through the whole of its expiry day", () => {
    const today = job("today", "2026-10-05", "2026-10-19");
    expect(selectActiveJobs([today], NOW)).toHaveLength(1);
    // ...even late that evening in Syracuse (11:30pm EDT = 03:30Z next day).
    expect(
      selectActiveJobs([today], new Date("2026-10-20T03:30:00Z"))
    ).toHaveLength(1);
    // ...and gone the next day.
    expect(
      selectActiveJobs([today], new Date("2026-10-20T12:00:00Z"))
    ).toHaveLength(0);
  });

  test("promoted jobs come first, then newest first", () => {
    const jobs = [
      job("plain-old", "2026-10-01", "2026-11-30"),
      job("plain-new", "2026-10-15", "2026-11-30"),
      job("promoted-old", "2026-09-20", "2026-11-30", true),
    ];
    expect(selectActiveJobs(jobs, NOW).map((j) => j.data.title)).toEqual([
      "promoted-old",
      "plain-new",
      "plain-old",
    ]);
  });

  test("a closed job stays, after the open ones, for up to 10 days", () => {
    const closed = (title: string, day: string) => {
      const j = job(title, "2026-10-10", "2026-12-09", true);
      return { data: { ...j.data, closed_on: new Date(day) } };
    };
    const jobs = [
      closed("closed-first", "2026-10-15"),
      closed("closed-later", "2026-10-18"),
      job("open", "2026-10-01", "2026-11-30"),
    ];
    const titles = (now: string) =>
      selectActiveJobs(jobs, new Date(now)).map((j) => j.data.title);
    // Sunday Oct 25, late that evening in Syracuse.
    expect(titles("2026-10-26T03:30:00Z")).toEqual([
      "open",
      "closed-first",
      "closed-later",
    ]);
    // The next morning's build is past the first one's 10 days.
    expect(titles("2026-10-26T09:00:00Z")).toEqual(["open", "closed-later"]);
    expect(titles("2026-10-29T09:00:00Z")).toEqual(["open"]);
  });

  test("an empty list stays empty", () => {
    expect(selectActiveJobs([], NOW)).toEqual([]);
  });
});

const HEADER =
  "title,company,location,work_mode,url,added,long_distance,promoted";

test.describe("parseCsv", () => {
  test("handles quotes, doubled quotes, commas and newlines in fields", () => {
    const csv = 'a,b,c\r\n"x, y","say ""hi""","two\nlines"\n';
    expect(parseCsv(csv)).toEqual([
      ["a", "b", "c"],
      ["x, y", 'say "hi"', "two\nlines"],
    ]);
  });

  test("drops blank lines and a byte-order mark", () => {
    expect(parseCsv("\uFEFFa,b\n\n1,2\n,\n")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });
});

test.describe("rowsToJobs", () => {
  const rows = (...lines: string[]) => parseCsv([HEADER, ...lines].join("\n"));

  test("maps the curated tab's columns", () => {
    const [j] = rowsToJobs(
      rows(
        'Software Engineer,Acme,"Syracuse, NY",Hybrid,https://example.com/1,2026-12-08,yes,YES'
      )
    );
    expect(j).toMatchObject({
      title: "Software Engineer",
      company: "Acme",
      location: "Syracuse, NY",
      work_mode: "hybrid",
      url: "https://example.com/1",
      added: "2026-12-08",
      long_distance: true,
      promoted: true,
    });
    expect(j.id).toMatch(/^job-[0-9a-z]+$/);
  });

  test("defaults: unknown work mode, not long distance, not promoted", () => {
    const [j] = rowsToJobs(
      rows("SE,Acme,Syracuse,on-site,https://example.com/1,2026-12-08,,")
    );
    expect(j).toMatchObject({
      work_mode: "onsite",
      long_distance: false,
      promoted: false,
    });
    const [k] = rowsToJobs(
      rows("SE,Acme,Syracuse,somewhere,https://example.com/2,2026-12-08,no,")
    );
    expect(k.work_mode).toBe("unknown");
  });

  test("pay and clearance are optional and shown as the posting states them", () => {
    const withPay = (pay: string, clearance: string) =>
      rowsToJobs(
        parseCsv(
          `${HEADER},pay,clearance\nSE,Acme,Syracuse,onsite,https://example.com/1,2026-12-08,no,,"${pay}","${clearance}"`
        )
      )[0];
    expect(withPay("$67k-$124.4k", "Secret clearance")).toMatchObject({
      pay: "$67k–$124.4k",
      clearance: "Secret clearance",
    });
    expect(withPay("$20.14 - $28.15/hr", "").pay).toBe("$20.14–$28.15/hr");
    // Words with no figure say nothing, so they're left off.
    expect(withPay("competitive", "").pay).toBe("");
    // A tab without the columns still works.
    const [plain] = rowsToJobs(
      rows("SE,Acme,Syracuse,onsite,https://example.com/1,2026-12-08,no,")
    );
    expect(plain).toMatchObject({ pay: "", clearance: "" });
  });

  test("reads the day a role closed, and skips one it can't read", () => {
    const closed = (on: string) =>
      rowsToJobs(
        parseCsv(
          `${HEADER},closed_on\nSE,Acme,Syracuse,onsite,https://example.com/1,2026-12-08,no,,${on}`
        )
      );
    expect(closed("2026-12-23")[0].closed_on).toBe("2026-12-23");
    expect(closed("")[0].closed_on).toBe("");
    expect(closed("12/23/2026")).toEqual([]);
  });

  test("skips incomplete rows, non-web links, bad dates and duplicates", () => {
    const jobs = rowsToJobs(
      rows(
        ",Acme,Syracuse,onsite,https://example.com/1,2026-12-08,no,",
        "SE,Acme,Syracuse,onsite,javascript:alert(1),2026-12-08,no,",
        "SE,Acme,Syracuse,onsite,https://example.com/2,12/8/2026,no,",
        "SE,Acme,Syracuse,onsite,https://example.com/3,2026-12-08,no,",
        "SE again,Acme,Syracuse,onsite,https://example.com/3,2026-12-09,no,"
      )
    );
    expect(jobs.map((j) => j.url)).toEqual(["https://example.com/3"]);
  });

  test("an empty tab is an empty board", () => {
    expect(rowsToJobs([])).toEqual([]);
    expect(rowsToJobs(rows())).toEqual([]);
  });

  test("throws on the wrong columns, so a bad URL fails the build", () => {
    expect(() => rowsToJobs(parseCsv("status,title\nopen,SE"))).toThrow(
      /missing columns/
    );
  });

  test("throws when far more rows than a curated tab would hold", () => {
    const many = Array.from(
      { length: MAX_JOBS + 1 },
      (_, i) =>
        `SE,Acme,Syracuse,onsite,https://example.com/${i},2026-12-08,no,`
    );
    expect(() => rowsToJobs(rows(...many))).toThrow(/over/);
  });
});

test.describe("Job page addresses", () => {
  const rows = (...lines: string[]) =>
    rowsToJobs(parseCsv([HEADER, ...lines].join("\n")));

  test("come from the company and title", () => {
    expect(jobSlug("Hidden Level Inc.", "Full Stack Software Engineer")).toBe(
      "hidden-level-full-stack-software-engineer"
    );
    expect(jobSlug("Community Bank, N.A.", "AI Software Developer 2")).toBe(
      "community-bank-ai-software-developer-2"
    );
    expect(jobSlug("R&D Co", "Engineer (C++ / José's team)")).toBe(
      "r-and-d-co-engineer-c-joses-team"
    );
  });

  test("don't change when the link is corrected", () => {
    const [a] = rows("SE,Acme,Syracuse,,https://example.com/1,2026-12-08,no,");
    const [b] = rows("SE,Acme,Syracuse,,https://example.com/2,2026-12-08,no,");
    expect(a.page_slug).toBe(b.page_slug);
  });

  test("stay unique, and the older role keeps the plain one", () => {
    const [newer, older] = rows(
      "SE,Acme,Syracuse,,https://example.com/2,2026-12-12,no,",
      "SE,Acme,Syracuse,,https://example.com/1,2026-12-08,no,"
    );
    expect(older.page_slug).toBe("acme-se");
    expect(newer.page_slug).toMatch(/^acme-se-[0-9a-z]+$/);
  });

  test("a reposted role gets the plain one from the closed posting", () => {
    const [reposted, closed] = rowsToJobs(
      parseCsv(
        [
          `${HEADER},closed_on`,
          "SE,Acme,Syracuse,,https://example.com/2,2026-12-23,no,,",
          "SE,Acme,Syracuse,,https://example.com/1,2026-12-08,no,,2026-12-22",
        ].join("\n")
      )
    );
    expect(reposted.page_slug).toBe("acme-se");
    expect(closed.page_slug).toMatch(/^acme-se-[0-9a-z]+$/);
  });
});

test.describe("Job descriptions", () => {
  const TEXT =
    "One line,\nwrapped.\n\nSecond.\n\n## The work\n- Build <things>\n- Fix them\n\nLast.";

  test("parse into paragraphs, headings and lists", () => {
    expect(parseDescription(TEXT)).toEqual([
      { type: "paragraph", text: "One line, wrapped." },
      { type: "paragraph", text: "Second." },
      { type: "heading", text: "The work" },
      { type: "list", items: ["Build <things>", "Fix them"] },
      { type: "paragraph", text: "Last." },
    ]);
    expect(parseDescription("")).toEqual([]);
  });

  test("become escaped HTML", () => {
    expect(descriptionHtml(parseDescription(TEXT))).toBe(
      "<p>One line, wrapped.</p><p>Second.</p><p><strong>The work</strong></p><ul><li>Build &lt;things&gt;</li><li>Fix them</li></ul><p>Last.</p>"
    );
  });

  test("give a meta description from the first paragraph, cut at a word", () => {
    expect(metaDescription(TEXT)).toBe("One line, wrapped.");
    const long = metaDescription(`${"word, ".repeat(50)}\n\nNo.`);
    expect(long.length).toBeLessThanOrEqual(156);
    expect(long).toMatch(/word…$/);
  });
});

test.describe("jobPostingJsonLd", () => {
  const job = {
    title: "Software Engineer",
    company: "Acme",
    company_url: "https://example.com/",
    location: "East Syracuse, NY",
    pay: "$90k–$100k",
    clearance: "",
    posted: new Date("2026-12-01"),
    job_type: "part-time, temporary",
    description: "A full description. ".repeat(30),
  };

  test("has what Google requires, and pay only in the description", () => {
    const ld = jobPostingJsonLd(job, "https://syracuse.io/jobs/x")!;
    expect(ld).toMatchObject({
      "@type": "JobPosting",
      title: "Software Engineer",
      datePosted: "2026-12-01",
      employmentType: ["PART_TIME", "TEMPORARY"],
      hiringOrganization: { name: "Acme", sameAs: "https://example.com/" },
      jobLocation: {
        address: {
          addressLocality: "East Syracuse",
          addressRegion: "NY",
          addressCountry: "US",
        },
      },
    });
    expect(ld.description).toContain("Pay: $90k–$100k");
    expect(ld).not.toHaveProperty("baseSalary");
  });

  test("is left out once the role has closed", () => {
    expect(
      jobPostingJsonLd(
        { ...job, closed_on: new Date("2026-12-23") },
        "https://syracuse.io/jobs/x"
      )
    ).toBe(undefined);
  });

  test("is left out when a required fact is missing", () => {
    const url = "https://syracuse.io/jobs/x";
    expect(jobPostingJsonLd({ ...job, posted: undefined }, url)).toBe(
      undefined
    );
    expect(jobPostingJsonLd({ ...job, description: "Short." }, url)).toBe(
      undefined
    );
    expect(jobPostingJsonLd({ ...job, location: "Remote" }, url)).toBe(
      undefined
    );
  });
});

test("date-only labels don't slip a day in Syracuse time", () => {
  // `posted: 2026-10-01` parses as UTC midnight, which is Sep 30 in New York.
  expect(dateOnlyLabel(new Date("2026-10-01"))).toBe("Oct 1");
});
