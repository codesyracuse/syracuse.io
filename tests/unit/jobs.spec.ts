import { test, expect } from "@playwright/test";
import { selectActiveJobs } from "../../src/lib/jobs-select";
import {
  parseCsv,
  rowsToJobs,
  contactFrom,
  MAX_JOBS,
} from "../../src/lib/jobs-csv";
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
    // No community_contact column: no contact.
    expect(j).toMatchObject({ community_contact: false, contact_handle: "" });
  });

  test("reads the optional community_contact column", () => {
    const jobs = rowsToJobs(
      parseCsv(
        [
          `${HEADER},community_contact`,
          "SE,Acme,Syracuse,onsite,https://example.com/1,2026-12-08,no,,@dev-person",
          "SE,Acme,Syracuse,onsite,https://example.com/2,2026-12-08,no,,yes",
          "SE,Acme,Syracuse,onsite,https://example.com/3,2026-12-08,no,,",
        ].join("\n")
      )
    );
    expect(
      jobs.map((j) => [j.community_contact, j.contact_handle])
    ).toEqual([
      [true, "@dev-person"],
      [true, ""],
      [false, ""],
    ]);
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

test.describe("contactFrom", () => {
  test("blank or no means no contact", () => {
    for (const v of [undefined, "", "  ", "no", "N", "false", "0", "-"]) {
      expect(contactFrom(v)).toEqual({
        community_contact: false,
        contact_handle: "",
      });
    }
  });

  test("yes points people to #jobs without a handle", () => {
    expect(contactFrom("Yes")).toEqual({
      community_contact: true,
      contact_handle: "",
    });
  });

  test("a Slack handle is shown with one @", () => {
    expect(contactFrom("@dev.person").contact_handle).toBe("@dev.person");
    expect(contactFrom("dev_person").contact_handle).toBe("@dev_person");
  });

  test("names, emails and links never reach the page", () => {
    for (const v of [
      "Some Person",
      "someone@example.com",
      "https://www.linkedin.com/in/someone",
      "<b>hi</b>",
    ]) {
      expect(contactFrom(v)).toEqual({
        community_contact: true,
        contact_handle: "",
      });
    }
  });
});

test("date-only labels don't slip a day in Syracuse time", () => {
  // `posted: 2026-10-01` parses as UTC midnight, which is Sep 30 in New York.
  expect(dateOnlyLabel(new Date("2026-10-01"))).toBe("Oct 1");
});
