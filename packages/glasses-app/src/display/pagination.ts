import { TEXT_CONTAINER_MAX_BYTES, CHARS_PER_LINE } from "@evencode/shared";

/**
 * Paginate text for the G2 display.
 * UTF-8 byte-based (max 999 bytes per page), word boundary aware.
 */
export function paginateText(text: string): string[] {
  if (!text) return [""];

  const lines = wrapText(text, CHARS_PER_LINE);
  const pages: string[] = [];
  let currentPage = "";

  for (const line of lines) {
    const candidate = currentPage ? currentPage + "\n" + line : line;
    const byteLength = new TextEncoder().encode(candidate).length;

    if (byteLength > TEXT_CONTAINER_MAX_BYTES && currentPage) {
      pages.push(currentPage);
      currentPage = line;
    } else {
      currentPage = candidate;
    }
  }

  if (currentPage) {
    pages.push(currentPage);
  }

  return pages.length > 0 ? pages : [""];
}

function wrapText(text: string, maxWidth: number): string[] {
  const result: string[] = [];

  for (const paragraph of text.split("\n")) {
    if (paragraph === "") {
      result.push("");
      continue;
    }

    const words = paragraph.split(/\s+/);
    let line = "";

    for (const word of words) {
      if (line.length + word.length + 1 > maxWidth && line) {
        result.push(line);
        line = word;
      } else {
        line = line ? line + " " + word : word;
      }
    }

    if (line) result.push(line);
  }

  return result;
}
