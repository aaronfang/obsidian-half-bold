import { collectTextBlocks, mapSegmentsToTextNodes } from "../obsidian/exclusions";
import { splitText } from "../core/textWalker";
import type { SplitTextOptions, TextSegment } from "../core/types";
import type { Renderer } from "./renderer";

const MARKER_ATTRIBUTE = "data-half-bold";

export class ClassicRenderer implements Renderer {
  private roots: HTMLElement[] = [];

  render(roots: HTMLElement[], options: SplitTextOptions): void {
    this.clear();
    this.roots = roots;

    for (const root of roots) {
      for (const block of collectTextBlocks(root)) {
        const segmentsByNode = new Map<Text, TextSegment[]>();
        const segments = splitText(block.text, options);
        for (const mappedSegment of mapSegmentsToTextNodes(block, segments)) {
          const nodeSegments = segmentsByNode.get(mappedSegment.node) ?? [];
          nodeSegments.push({
            start: mappedSegment.start,
            end: mappedSegment.end,
            kind: mappedSegment.kind,
          });
          segmentsByNode.set(mappedSegment.node, nodeSegments);
        }

        for (const node of block.nodes) {
          const nodeSegments = segmentsByNode.get(node);
          if (!nodeSegments || nodeSegments.length === 0 || !node.parentNode) {
            continue;
          }

          const text = node.nodeValue ?? "";
          node.parentNode.replaceChild(this.createReplacement(node, text, nodeSegments), node);
        }
      }
    }
  }

  clear(): void {
    for (const root of this.roots) {
      const markedNodes = root.querySelectorAll<HTMLElement>(`[${MARKER_ATTRIBUTE}]`);
      markedNodes.forEach((markedNode) => {
        const parent = markedNode.parentNode;
        markedNode.replaceWith(root.ownerDocument.createTextNode(markedNode.textContent ?? ""));
        parent?.normalize();
      });
    }

    this.roots = [];
  }

  private createReplacement(node: Text, text: string, segments: TextSegment[]): DocumentFragment {
    const fragment = node.ownerDocument.createDocumentFragment();
    let cursor = 0;

    for (const segment of segments) {
      if (segment.start > cursor) {
        fragment.append(node.ownerDocument.createTextNode(text.slice(cursor, segment.start)));
      }

      const marked = node.ownerDocument.createElement("span");
      marked.setAttribute(MARKER_ATTRIBUTE, segment.kind);
      marked.className = `half-bold-${segment.kind}`;
      marked.textContent = text.slice(segment.start, segment.end);
      fragment.append(marked);
      cursor = segment.end;
    }

    if (cursor < text.length) {
      fragment.append(node.ownerDocument.createTextNode(text.slice(cursor)));
    }

    return fragment;
  }
}
