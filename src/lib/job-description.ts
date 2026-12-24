/**
 * A role's description is one cell of the jobs sheet, in plain text: blank
 * lines between paragraphs, "## " before a heading and "- " before a list
 * item. The first paragraph is the summary. Pure functions, unit tested.
 */

export type DescriptionBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

export function parseDescription(text: string): DescriptionBlock[] {
  const blocks: DescriptionBlock[] = [];
  // False after a blank line, so the next line of text starts a paragraph.
  let open = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const last = blocks.at(-1);
    if (!line) {
      open = false;
    } else if (line.startsWith("## ")) {
      blocks.push({ type: "heading", text: line.slice(3).trim() });
      open = false;
    } else if (line.startsWith("- ")) {
      const item = line.slice(2).trim();
      if (last?.type === "list") last.items.push(item);
      else blocks.push({ type: "list", items: [item] });
      open = false;
    } else if (open && last?.type === "paragraph") {
      last.text += ` ${line}`;
    } else {
      blocks.push({ type: "paragraph", text: line });
      open = true;
    }
  }
  return blocks;
}

/** The first paragraph, cut at a word to fit a search result. */
export function metaDescription(text: string, max = 155): string {
  const first = parseDescription(text).find((b) => b.type === "paragraph");
  const summary = first?.type === "paragraph" ? first.text : "";
  if (summary.length <= max) return summary;
  const cut = summary.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:.]+$/, "")}…`;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The same description as HTML, for structured data. */
export function descriptionHtml(blocks: DescriptionBlock[]): string {
  return blocks
    .map((b) => {
      switch (b.type) {
        case "heading":
          return `<p><strong>${escapeHtml(b.text)}</strong></p>`;
        case "paragraph":
          return `<p>${escapeHtml(b.text)}</p>`;
        case "list":
          return `<ul>${b.items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
      }
    })
    .join("");
}
