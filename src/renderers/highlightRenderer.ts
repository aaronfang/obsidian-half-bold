import { collectTextBlocks, mapSegmentsToTextNodes } from "../obsidian/exclusions";
import { splitText } from "../core/textWalker";
import type { SplitTextOptions } from "../core/types";
import type { Renderer } from "./renderer";

interface HighlightCollection {
  add(range: Range): void;
}

type HighlightConstructor = new (...ranges: Range[]) => HighlightCollection;

interface HighlightRegistry {
  set(name: string, highlight: HighlightCollection): void;
  delete(name: string): boolean;
}

interface HighlightEnvironment {
  CSS?: {
    highlights?: HighlightRegistry;
  };
  Highlight?: HighlightConstructor;
}

export const PRIMARY_HIGHLIGHT_NAME = "half-bold-primary";
export const SECONDARY_HIGHLIGHT_NAME = "half-bold-secondary";
export const SEMANTIC_HIGHLIGHT_NAME = "half-bold-semantic";
export const SEMANTIC_SECONDARY_HIGHLIGHT_NAME = "half-bold-semantic-secondary";

function getEnvironment(): HighlightEnvironment {
  return globalThis as unknown as HighlightEnvironment;
}

export function supportsHighlightApi(): boolean {
  const environment = getEnvironment();
  return Boolean(environment.CSS?.highlights && environment.Highlight && typeof Range !== "undefined");
}

export class HighlightRenderer implements Renderer {
  render(roots: HTMLElement[], options: SplitTextOptions): void {
    this.clear();

    const environment = getEnvironment();
    const registry = environment.CSS?.highlights;
    const Highlight = environment.Highlight;
    if (!registry || !Highlight) {
      return;
    }

    const primaryRanges: Range[] = [];
    const secondaryRanges: Range[] = [];
    const semanticRanges: Range[] = [];
    const semanticSecondaryRanges: Range[] = [];

    for (const root of roots) {
      for (const block of collectTextBlocks(root)) {
        const segments = splitText(block.text, options);
        for (const segment of mapSegmentsToTextNodes(block, segments)) {
          const range = createRange(segment.node, segment.start, segment.end);
          if (segment.kind === "primary") {
            primaryRanges.push(range);
          } else if (segment.kind === "secondary") {
            secondaryRanges.push(range);
          } else if (segment.kind === "semantic-secondary") {
            semanticSecondaryRanges.push(range);
          } else {
            semanticRanges.push(range);
          }
        }
      }
    }

    registry.set(PRIMARY_HIGHLIGHT_NAME, createHighlight(Highlight, primaryRanges));
    registry.set(SECONDARY_HIGHLIGHT_NAME, createHighlight(Highlight, secondaryRanges));
    registry.set(SEMANTIC_HIGHLIGHT_NAME, createHighlight(Highlight, semanticRanges));
    registry.set(
      SEMANTIC_SECONDARY_HIGHLIGHT_NAME,
      createHighlight(Highlight, semanticSecondaryRanges),
    );
  }

  clear(): void {
    const registry = getEnvironment().CSS?.highlights;
    registry?.delete(PRIMARY_HIGHLIGHT_NAME);
    registry?.delete(SECONDARY_HIGHLIGHT_NAME);
    registry?.delete(SEMANTIC_HIGHLIGHT_NAME);
    registry?.delete(SEMANTIC_SECONDARY_HIGHLIGHT_NAME);
  }
}

function createRange(node: Text, start: number, end: number): Range {
  const range = node.ownerDocument.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  return range;
}

function createHighlight(Highlight: HighlightConstructor, ranges: Range[]): HighlightCollection {
  const highlight = new Highlight();
  ranges.forEach((range) => highlight.add(range));
  return highlight;
}
