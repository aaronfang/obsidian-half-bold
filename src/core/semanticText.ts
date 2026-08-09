export function normalizeSemanticText(text: string): string {
  return text
    .replace(/!\[\[[^\]]+\]\]/gu, "")
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/gu, "$2")
    .replace(/\[\[([^\]]+)\]\]/gu, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1")
    .replace(/<[^>]+>/gu, "")
    .replace(/(```|~~~)/gu, "")
    .replace(/[`*_~]/gu, "")
    .replace(/\\([\\`*_[\]{}()#+.!|>~-])/gu, "$1")
    .replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s+)/u, "")
    .replace(/\s+/gu, " ")
    .trim();
}
