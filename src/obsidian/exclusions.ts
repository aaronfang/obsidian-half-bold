import type { TextSegment } from "../core/types";

const EXCLUDED_SELECTOR = [
  "pre",
  "code",
  "svg",
  "math",
  "textarea",
  "input",
  "button",
  "[contenteditable='true']",
  "[contenteditable='']",
  ".math",
  ".math-block",
  ".math-inline",
  ".frontmatter",
  ".metadata-container",
  ".cm-editor",
  ".cm-content",
  "[data-half-bold]",
].join(",");

const BLOCK_SELECTOR = [
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "blockquote",
  "td",
  "th",
  "dt",
  "dd",
  ".callout-title",
  ".callout-content",
].join(",");

export interface TextBlock {
  root: HTMLElement;
  nodes: Text[];
  text: string;
}

export interface TextNodeSegment extends TextSegment {
  node: Text;
}

export function isExcludedTextNode(node: Text, root: HTMLElement): boolean {
  let current: HTMLElement | null = node.parentElement;
  while (current) {
    if (current.matches(EXCLUDED_SELECTOR)) {
      return true;
    }

    if (current === root) {
      return false;
    }

    current = current.parentElement;
  }

  return true;
}

export function collectTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();

  while (current) {
    const textNode = current as Text;
    if (textNode.nodeValue && !isExcludedTextNode(textNode, root)) {
      nodes.push(textNode);
    }
    current = walker.nextNode();
  }

  return nodes;
}

function findBlockRoot(node: Text, root: HTMLElement): HTMLElement {
  let current: HTMLElement | null = node.parentElement;
  while (current && current !== root) {
    if (current.matches(BLOCK_SELECTOR)) {
      return current;
    }
    current = current.parentElement;
  }

  return root;
}

export function collectTextBlocks(root: HTMLElement): TextBlock[] {
  const groupedNodes = new Map<HTMLElement, Text[]>();
  for (const node of collectTextNodes(root)) {
    const blockRoot = findBlockRoot(node, root);
    const nodes = groupedNodes.get(blockRoot) ?? [];
    nodes.push(node);
    groupedNodes.set(blockRoot, nodes);
  }

  return Array.from(groupedNodes.entries()).map(([blockRoot, nodes]) => ({
    root: blockRoot,
    nodes,
    text: nodes.map((node) => node.nodeValue ?? "").join(""),
  }));
}

export function mapSegmentsToTextNodes(
  block: TextBlock,
  segments: TextSegment[],
): TextNodeSegment[] {
  const mapped: TextNodeSegment[] = [];
  let nodeStart = 0;
  let segmentIndex = 0;

  for (const node of block.nodes) {
    const nodeText = node.nodeValue ?? "";
    const nodeEnd = nodeStart + nodeText.length;

    while (segmentIndex < segments.length && segments[segmentIndex].end <= nodeStart) {
      segmentIndex += 1;
    }

    for (let index = segmentIndex; index < segments.length; index += 1) {
      const segment = segments[index];
      if (segment.start >= nodeEnd) {
        break;
      }

      if (segment.end <= nodeStart || segment.start >= nodeEnd) {
        continue;
      }

      const start = Math.max(segment.start, nodeStart) - nodeStart;
      const end = Math.min(segment.end, nodeEnd) - nodeStart;
      if (start < end) {
        mapped.push({ node, start, end, kind: segment.kind });
      }
    }

    nodeStart = nodeEnd;
  }

  return mapped;
}
