"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => HalfBoldPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/obsidian/exclusions.ts
var EXCLUDED_SELECTOR = [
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
  "[data-half-bold]"
].join(",");
var BLOCK_SELECTOR = [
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
  ".callout-content"
].join(",");
function isExcludedTextNode(node, root) {
  let current = node.parentElement;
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
function collectTextNodes(root) {
  const nodes = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const textNode = current;
    if (textNode.nodeValue && !isExcludedTextNode(textNode, root)) {
      nodes.push(textNode);
    }
    current = walker.nextNode();
  }
  return nodes;
}
function findBlockRoot(node, root) {
  let current = node.parentElement;
  while (current && current !== root) {
    if (current.matches(BLOCK_SELECTOR)) {
      return current;
    }
    current = current.parentElement;
  }
  return root;
}
function collectTextBlocks(root) {
  const groupedNodes = /* @__PURE__ */ new Map();
  for (const node of collectTextNodes(root)) {
    const blockRoot = findBlockRoot(node, root);
    const nodes = groupedNodes.get(blockRoot) ?? [];
    nodes.push(node);
    groupedNodes.set(blockRoot, nodes);
  }
  return Array.from(groupedNodes.entries()).map(([blockRoot, nodes]) => ({
    root: blockRoot,
    nodes,
    text: nodes.map((node) => node.nodeValue ?? "").join("")
  }));
}
function mapSegmentsToTextNodes(block, segments) {
  const mapped = [];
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

// src/core/semanticEmphasis.ts
var ENGLISH_STOPWORDS = /* @__PURE__ */ new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "been",
  "being",
  "but",
  "by",
  "can",
  "could",
  "did",
  "do",
  "does",
  "for",
  "from",
  "had",
  "has",
  "have",
  "he",
  "her",
  "here",
  "hers",
  "him",
  "his",
  "how",
  "i",
  "if",
  "in",
  "into",
  "is",
  "it",
  "its",
  "me",
  "might",
  "my",
  "no",
  "not",
  "of",
  "on",
  "or",
  "our",
  "ours",
  "she",
  "should",
  "so",
  "than",
  "that",
  "the",
  "their",
  "theirs",
  "them",
  "there",
  "these",
  "they",
  "this",
  "those",
  "to",
  "us",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "will",
  "with",
  "without",
  "would",
  "you",
  "your",
  "yours"
]);
var CHINESE_STOPWORDS = /* @__PURE__ */ new Set([
  "\u7684",
  "\u4E86",
  "\u662F",
  "\u5728",
  "\u5C31",
  "\u90FD",
  "\u800C",
  "\u53CA",
  "\u4E0E",
  "\u7740",
  "\u6216",
  "\u4E00\u4E2A",
  "\u6CA1\u6709",
  "\u6211\u4EEC",
  "\u4F60\u4EEC",
  "\u4ED6\u4EEC",
  "\u5979\u4EEC",
  "\u5B83\u4EEC",
  "\u4EE5\u53CA",
  "\u5E76",
  "\u5BF9",
  "\u4E3A",
  "\u88AB",
  "\u628A",
  "\u8FD9",
  "\u90A3",
  "\u4E5F",
  "\u8FD8",
  "\u8981",
  "\u4F1A"
]);
var CHINESE_STOPWORD_CHARACTERS = new Set(
  Array.from(CHINESE_STOPWORDS).flatMap((word) => Array.from(word))
);
var TECHNICAL_TERMS = /* @__PURE__ */ new Set([
  "ai",
  "api",
  "app",
  "css",
  "dom",
  "epub",
  "html",
  "http",
  "https",
  "js",
  "json",
  "markdown",
  "obsidian",
  "pdf",
  "plugin",
  "react",
  "typescript",
  "javascript",
  "github",
  "electron",
  "chatgpt",
  "codex",
  "stripe",
  "resend",
  "twilio",
  "database",
  "frontend",
  "backend",
  "vibe",
  "coding",
  "toggle",
  "\u7CFB\u7EDF",
  "\u529F\u80FD",
  "\u9700\u6C42",
  "\u5F00\u53D1",
  "\u5E94\u7528",
  "\u4EE3\u7801",
  "\u7F16\u7A0B",
  "\u9879\u76EE",
  "\u914D\u7F6E",
  "\u63A5\u53E3",
  "\u670D\u52A1",
  "\u6D41\u7A0B",
  "\u8BBE\u8BA1",
  "\u6D4B\u8BD5",
  "\u5B9E\u73B0",
  "\u751F\u6210",
  "\u5904\u7406",
  "\u7BA1\u7406",
  "\u6743\u9650",
  "\u652F\u4ED8",
  "\u8BED\u97F3",
  "\u6279\u91CF",
  "\u90E8\u7F72",
  "\u63D2\u4EF6",
  "\u6570\u636E\u5E93",
  "\u6A21\u578B",
  "\u9605\u8BFB",
  "\u5206\u8BCD",
  "\u5F3A\u8C03",
  "\u6E32\u67D3",
  "\u7EC4\u4EF6",
  "\u5BA2\u6237\u7AEF",
  "\u670D\u52A1\u5668"
]);
var NUMBER_ONLY_PATTERN = /^\p{N}+$/u;
function normalizeToken(token) {
  const normalized = token.text.toLocaleLowerCase();
  return token.isCjk ? normalized.replace(/们$/u, "") : normalized;
}
function isChineseStopword(normalized) {
  return CHINESE_STOPWORDS.has(normalized) || Array.from(normalized).every((character) => CHINESE_STOPWORDS.has(character));
}
function isStopword(token, normalized) {
  return token.isCjk ? isChineseStopword(normalized) : ENGLISH_STOPWORDS.has(normalized);
}
function isUppercaseWord(text) {
  const upper = text.toLocaleUpperCase();
  const lower = text.toLocaleLowerCase();
  return upper === text && lower !== text;
}
function isTitleCaseWord(text) {
  const first = Array.from(text)[0];
  return Boolean(
    first && first.toLocaleUpperCase() === first && first.toLocaleLowerCase() !== first
  );
}
function hasTechnicalShape(text, normalized) {
  if (TECHNICAL_TERMS.has(normalized)) {
    return true;
  }
  if (/\p{N}/u.test(text) && /\p{L}/u.test(text)) {
    return true;
  }
  if (isUppercaseWord(text) && text.length >= 2) {
    return true;
  }
  return /(?:api|sdk|ui|ux|css|html|js|db|http|sql)$/iu.test(text);
}
function isEligible(token, normalized) {
  if (!normalized || NUMBER_ONLY_PATTERN.test(normalized) || isStopword(token, normalized)) {
    return false;
  }
  const length = Array.from(token.text).length;
  if (token.isCjk && length === 1 && CHINESE_STOPWORD_CHARACTERS.has(normalized)) {
    return false;
  }
  return length >= 2 || hasTechnicalShape(token.text, normalized);
}
function scoreToken(token, normalized, frequency) {
  const length = Array.from(token.text).length;
  let score = 1;
  if (length >= 5) {
    score += 1;
  }
  if (length >= 8) {
    score += 2;
  }
  if (token.isCjk && length >= 4) {
    score += 1;
  }
  if (hasTechnicalShape(token.text, normalized)) {
    score += 3;
  }
  if (!token.isCjk && isUppercaseWord(token.text)) {
    score += 2;
  } else if (!token.isCjk && isTitleCaseWord(token.text)) {
    score += 1;
  }
  score += 1 / frequency;
  return score;
}
function isNearby(index, selected, gap) {
  for (const selectedIndex of selected) {
    if (Math.abs(selectedIndex - index) <= gap) {
      return true;
    }
  }
  return false;
}
function selectSemanticTokenIndexes(tokens, density = 0.25, semanticScores) {
  if (tokens.length === 0) {
    return /* @__PURE__ */ new Set();
  }
  const frequency = /* @__PURE__ */ new Map();
  const candidates = [];
  tokens.forEach((token, index) => {
    const normalized = normalizeToken(token);
    if (!isEligible(token, normalized)) {
      return;
    }
    frequency.set(normalized, (frequency.get(normalized) ?? 0) + 1);
    const externalScore = semanticScores?.find(
      (score) => score.start === token.start && score.end === token.end
    )?.score ?? 0;
    if (semanticScores && externalScore <= 0) {
      return;
    }
    candidates.push({
      index,
      normalized,
      score: externalScore ?? 0
    });
  });
  if (candidates.length === 0) {
    return /* @__PURE__ */ new Set();
  }
  candidates.forEach((candidate) => {
    if (semanticScores) {
      return;
    }
    candidate.score = scoreToken(
      tokens[candidate.index],
      candidate.normalized,
      frequency.get(candidate.normalized) ?? 1
    );
  });
  candidates.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return left.index - right.index;
  });
  const clampedDensity = Math.min(1, Math.max(0, density));
  const target = Math.min(
    candidates.length,
    Math.max(1, Math.round(tokens.length * clampedDensity))
  );
  const selected = /* @__PURE__ */ new Set();
  const selectedNormalized = /* @__PURE__ */ new Map();
  for (let gap = 2; gap >= 0 && selected.size < target; gap -= 1) {
    for (const candidate of candidates) {
      if (selected.size >= target) {
        break;
      }
      if (selected.has(candidate.index) || isNearby(candidate.index, selected, gap)) {
        continue;
      }
      if ((selectedNormalized.get(candidate.normalized) ?? 0) >= 1) {
        continue;
      }
      selected.add(candidate.index);
      selectedNormalized.set(
        candidate.normalized,
        (selectedNormalized.get(candidate.normalized) ?? 0) + 1
      );
    }
  }
  return selected;
}

// src/core/semanticCache.ts
var SEMANTIC_CACHE_VERSION = "2";
function createSemanticCacheKey(textHash, model) {
  return `${model}:${textHash}`;
}
function createSemanticSidecarPath(notePath) {
  return `${notePath}.half-bold.semantic.json`;
}
function getSemanticCacheEntry(store, key) {
  const entry = store[key];
  if (!entry || !entry.version.startsWith(`${SEMANTIC_CACHE_VERSION}:`)) {
    return null;
  }
  return entry;
}
function hashTextSync(text) {
  let hash = 2166136261;
  for (const char of text) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16)}`;
}
async function hashText(text) {
  return hashTextSync(text);
}

// src/core/semanticText.ts
function normalizeSemanticText(text) {
  return text.replace(/!\[\[[^\]]+\]\]/gu, "").replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/gu, "$2").replace(/\[\[([^\]]+)\]\]/gu, "$1").replace(/!\[([^\]]*)\]\([^)]*\)/gu, "$1").replace(/\[([^\]]+)\]\([^)]*\)/gu, "$1").replace(/<[^>]+>/gu, "").replace(/(```|~~~)/gu, "").replace(/[`*_~]/gu, "").replace(/\\([\\`*_[\]{}()#+.!|>~-])/gu, "$1").replace(/^\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s+)/u, "").replace(/\s+/gu, " ").trim();
}

// src/core/textWalker.ts
var DEFAULT_DEPTH = 0.6;
var DEFAULT_CJK_CHUNK_SIZE = 4;
var HAN_PATTERN = /^\p{Script=Han}$/u;
var MARK_PATTERN = /^\p{M}$/u;
var LETTER_PATTERN = /^\p{L}$/u;
var NUMBER_PATTERN = /^\p{N}$/u;
var WORD_CORE_PATTERN = /^[\p{L}\p{M}\p{N}]$/u;
var WORD_JOINERS = /* @__PURE__ */ new Set(["'", "\u2019", "-", "\u2013", "."]);
var SCRIPT_PATTERNS = [
  { name: "latin", pattern: /^\p{Script=Latin}$/u },
  { name: "cyrillic", pattern: /^\p{Script=Cyrillic}$/u },
  { name: "greek", pattern: /^\p{Script=Greek}$/u },
  { name: "arabic", pattern: /^\p{Script=Arabic}$/u },
  { name: "hebrew", pattern: /^\p{Script=Hebrew}$/u },
  { name: "hangul", pattern: /^\p{Script=Hangul}$/u },
  { name: "thai", pattern: /^\p{Script=Thai}$/u }
];
var chineseSegmenter;
function getChineseSegmenter() {
  if (chineseSegmenter !== void 0) {
    return chineseSegmenter;
  }
  const intl = globalThis.Intl;
  const Segmenter = intl?.Segmenter;
  if (!Segmenter) {
    chineseSegmenter = null;
    return chineseSegmenter;
  }
  try {
    const locales = Segmenter.supportedLocalesOf(["zh-CN", "zh"]);
    chineseSegmenter = new Segmenter(locales[0] ?? "zh-CN", { granularity: "word" });
  } catch {
    chineseSegmenter = null;
  }
  return chineseSegmenter;
}
function clampDepth(depth) {
  return Math.min(1, Math.max(0, depth));
}
function normalizeInteger(value, fallback) {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}
function countTextUnits(text) {
  return Array.from(text).length;
}
function getScriptName(char) {
  for (const { name, pattern } of SCRIPT_PATTERNS) {
    if (pattern.test(char)) {
      return name;
    }
  }
  return null;
}
function scanCharacters(text) {
  const characters = [];
  let offset = 0;
  for (const character of text) {
    const start = offset;
    const end = start + character.length;
    offset = end;
    characters.push({
      text: character,
      start,
      end,
      isHan: HAN_PATTERN.test(character),
      isMark: MARK_PATTERN.test(character),
      isLetter: LETTER_PATTERN.test(character),
      isNumber: NUMBER_PATTERN.test(character),
      isWordCore: WORD_CORE_PATTERN.test(character),
      script: getScriptName(character)
    });
  }
  return characters;
}
function isWordLike(character) {
  return Boolean(character?.isLetter || character?.isNumber || character?.isMark);
}
function canJoinWord(characters, index, currentScript) {
  const joiner = characters[index];
  const previous = characters[index - 1];
  const next = characters[index + 1];
  if (!joiner || !previous || !next || !isWordLike(previous) || !isWordLike(next) || previous.isHan || next.isHan) {
    return false;
  }
  if (joiner.text === ".") {
    return previous.isNumber && next.isNumber;
  }
  if (previous.isLetter && next.isLetter) {
    return currentScript === null || next.script === null || next.script === currentScript;
  }
  return true;
}
function isHanText(text) {
  const characters = Array.from(text);
  return characters.length > 0 && characters.every((character) => HAN_PATTERN.test(character));
}
function splitCjkRun(start, text, mode, chunkSize, semantic) {
  if (mode === "fixed") {
    return splitFixedCjkRun(start, text, chunkSize);
  }
  const segmenter = getChineseSegmenter();
  if (!segmenter) {
    return splitFixedCjkRun(start, text, chunkSize);
  }
  const words = [];
  for (const item of segmenter.segment(text)) {
    if (!item.segment || item.isWordLike === false || !isHanText(item.segment)) {
      continue;
    }
    words.push({
      start: item.index,
      end: item.index + item.segment.length,
      text: item.segment,
      isCjk: true
    });
  }
  const segmented = semantic ? words : groupChineseWords(words, text, chunkSize);
  return segmented.map((token) => ({
    ...token,
    start: token.start + start,
    end: token.end + start
  }));
}
function splitFixedCjkRun(start, text, chunkSize) {
  const tokens = [];
  const characters = Array.from(text);
  for (let index = 0, offset = 0; index < characters.length; index += chunkSize) {
    const chunk = characters.slice(index, index + chunkSize).join("");
    tokens.push({
      start: start + offset,
      end: start + offset + chunk.length,
      text: chunk,
      isCjk: true
    });
    offset += chunk.length;
  }
  return tokens;
}
function groupChineseWords(words, text, targetSize) {
  if (words.length === 0) {
    return [];
  }
  let remainingLength = words.reduce((total, word) => total + countTextUnits(word.text), 0);
  let groupsRemaining = Math.min(
    words.length,
    Math.max(1, Math.ceil(remainingLength / targetSize))
  );
  const grouped = [];
  let wordIndex = 0;
  while (wordIndex < words.length) {
    const targetLength = Math.ceil(remainingLength / groupsRemaining);
    let groupLength = 0;
    let endIndex = wordIndex;
    while (endIndex < words.length) {
      const nextLength = countTextUnits(words[endIndex].text);
      if (endIndex > wordIndex && groupLength + nextLength > targetLength) {
        break;
      }
      groupLength += nextLength;
      endIndex += 1;
      if (groupLength >= targetLength) {
        break;
      }
    }
    const start = words[wordIndex].start;
    const end = words[endIndex - 1].end;
    grouped.push({
      start,
      end,
      text: text.slice(start, end),
      isCjk: true
    });
    remainingLength -= groupLength;
    wordIndex = endIndex;
    groupsRemaining -= 1;
  }
  return grouped;
}
function collectNonCjkToken(characters, startIndex) {
  const first = characters[startIndex];
  if (!first?.isWordCore || first.isHan) {
    return { token: null, nextIndex: startIndex + 1 };
  }
  let index = startIndex;
  let endIndex = startIndex;
  let currentScript = null;
  let hasLetter = false;
  while (index < characters.length) {
    const character = characters[index];
    if (character.isHan) {
      break;
    }
    if (character.isWordCore) {
      if (character.isMark) {
        if (endIndex === startIndex) {
          index += 1;
          continue;
        }
      } else if (character.isLetter) {
        if (currentScript !== null && character.script !== null && character.script !== currentScript && hasLetter) {
          break;
        }
        currentScript = currentScript ?? character.script;
        hasLetter = true;
      }
      endIndex = index + 1;
      index += 1;
      continue;
    }
    if (WORD_JOINERS.has(character.text) && canJoinWord(characters, index, currentScript)) {
      endIndex = index + 1;
      index += 1;
      continue;
    }
    break;
  }
  if (!hasLetter || endIndex <= startIndex) {
    return { token: null, nextIndex: Math.max(index, startIndex + 1) };
  }
  const start = characters[startIndex].start;
  const end = characters[endIndex - 1].end;
  return {
    token: {
      start,
      end,
      text: characters.slice(startIndex, endIndex).map((character) => character.text).join(""),
      isCjk: false
    },
    nextIndex: Math.max(index, endIndex)
  };
}
function collectTokens(text, mode, cjkChunkSize, semantic) {
  const characters = scanCharacters(text);
  const tokens = [];
  let index = 0;
  while (index < characters.length) {
    const character = characters[index];
    if (character.isHan) {
      const startIndex = index;
      while (index < characters.length && characters[index].isHan) {
        index += 1;
      }
      const runStart = characters[startIndex].start;
      const runEnd = characters[index - 1].end;
      tokens.push(...splitCjkRun(
        runStart,
        text.slice(runStart, runEnd),
        mode,
        cjkChunkSize,
        semantic
      ));
      continue;
    }
    const result = collectNonCjkToken(characters, index);
    if (result.token) {
      tokens.push(result.token);
    }
    index = result.nextIndex;
  }
  return tokens;
}
function tokenizeText(text, options = {}) {
  return collectTokens(
    text,
    options.chineseSegmentation ?? "smart",
    Math.max(2, normalizeInteger(options.cjkChunkSize, DEFAULT_CJK_CHUNK_SIZE)),
    true
  );
}
function splitToken(token, depth) {
  const characters = Array.from(token.text);
  const countableLength = token.isCjk ? characters.length : characters.filter((character) => LETTER_PATTERN.test(character) || NUMBER_PATTERN.test(character)).length;
  const primaryLength = token.isCjk ? characters.length === 1 ? 1 : characters.length === 2 ? 1 : Math.max(1, Math.ceil(characters.length * depth)) : countableLength <= 2 ? countableLength : Math.max(1, Math.ceil(countableLength * depth));
  if (primaryLength === 0) {
    return [];
  }
  let primaryText;
  if (token.isCjk) {
    primaryText = characters.slice(0, primaryLength).join("");
  } else {
    let countable = 0;
    const primaryCharacters = [];
    for (const character of characters) {
      if (countable >= primaryLength) {
        break;
      }
      primaryCharacters.push(character);
      if (LETTER_PATTERN.test(character) || NUMBER_PATTERN.test(character)) {
        countable += 1;
      }
    }
    primaryText = primaryCharacters.join("");
  }
  const primaryEnd = token.start + primaryText.length;
  const segments = [{
    start: token.start,
    end: primaryEnd,
    kind: "primary"
  }];
  if (primaryEnd < token.end) {
    segments.push({
      start: primaryEnd,
      end: token.end,
      kind: "secondary"
    });
  }
  return segments;
}
function emphasizeWholeToken(token) {
  return {
    start: token.start,
    end: token.end,
    kind: "semantic"
  };
}
function fadeSemanticRange(start, end) {
  if (end <= start) {
    return null;
  }
  return {
    start,
    end,
    kind: "semantic-secondary"
  };
}
function applySemanticSkipInterval(indexes, skipInterval) {
  if (skipInterval <= 0) {
    return indexes;
  }
  const kept = /* @__PURE__ */ new Set();
  [...indexes].sort((left, right) => left - right).forEach((index, selectedIndex) => {
    if (selectedIndex % (skipInterval + 1) === 0) {
      kept.add(index);
    }
  });
  return kept;
}
function buildSemanticSegments(text, tokens, selectedIndexes) {
  const segments = [];
  let cursor = 0;
  tokens.forEach((token, index) => {
    const leading = fadeSemanticRange(cursor, token.start);
    if (leading) {
      segments.push(leading);
    }
    if (selectedIndexes.has(index)) {
      segments.push(emphasizeWholeToken(token));
    } else {
      const faded = fadeSemanticRange(token.start, token.end);
      if (faded) {
        segments.push(faded);
      }
    }
    cursor = token.end;
  });
  const trailing = fadeSemanticRange(cursor, text.length);
  if (trailing) {
    segments.push(trailing);
  }
  return segments;
}
function splitText(text, options = {}) {
  if (text.length === 0) {
    return [];
  }
  const depth = clampDepth(options.depth ?? DEFAULT_DEPTH);
  const skipInterval = normalizeInteger(options.skipInterval, 0);
  const cjkChunkSize = Math.max(
    2,
    normalizeInteger(options.cjkChunkSize, DEFAULT_CJK_CHUNK_SIZE)
  );
  const mode = options.chineseSegmentation ?? "smart";
  const emphasisMode = options.emphasisMode ?? "semantic";
  const segments = [];
  const tokens = collectTokens(text, mode, cjkChunkSize, emphasisMode === "semantic");
  const stride = skipInterval + 1;
  const cachedScores = options.semanticScores ?? (() => {
    if (options.semanticSidecar?.blocks) {
      const sidecarKey = createSemanticCacheKey(
        hashTextSync(normalizeSemanticText(text)),
        options.semanticModel ?? options.semanticSidecar.model
      );
      return getSemanticCacheEntry(options.semanticSidecar.blocks, sidecarKey)?.scores;
    }
    return void 0;
  })();
  const semanticIndexes = emphasisMode === "semantic" ? applySemanticSkipInterval(
    selectSemanticTokenIndexes(
      tokens,
      options.semanticDensity ?? 0.25,
      cachedScores
    ),
    skipInterval
  ) : null;
  if (semanticIndexes) {
    return buildSemanticSegments(text, tokens, semanticIndexes);
  }
  tokens.forEach((token, index) => {
    if (index % stride !== 0) {
      return;
    }
    segments.push(...splitToken(token, depth));
  });
  return segments;
}

// src/renderers/highlightRenderer.ts
var PRIMARY_HIGHLIGHT_NAME = "half-bold-primary";
var SECONDARY_HIGHLIGHT_NAME = "half-bold-secondary";
var SEMANTIC_HIGHLIGHT_NAME = "half-bold-semantic";
var SEMANTIC_SECONDARY_HIGHLIGHT_NAME = "half-bold-semantic-secondary";
function getEnvironment() {
  return globalThis;
}
function supportsHighlightApi() {
  const environment = getEnvironment();
  return Boolean(environment.CSS?.highlights && environment.Highlight && typeof Range !== "undefined");
}
var HighlightRenderer = class {
  render(roots, options) {
    this.clear();
    const environment = getEnvironment();
    const registry = environment.CSS?.highlights;
    const Highlight = environment.Highlight;
    if (!registry || !Highlight) {
      return;
    }
    const primaryRanges = [];
    const secondaryRanges = [];
    const semanticRanges = [];
    const semanticSecondaryRanges = [];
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
      createHighlight(Highlight, semanticSecondaryRanges)
    );
  }
  clear() {
    const registry = getEnvironment().CSS?.highlights;
    registry?.delete(PRIMARY_HIGHLIGHT_NAME);
    registry?.delete(SECONDARY_HIGHLIGHT_NAME);
    registry?.delete(SEMANTIC_HIGHLIGHT_NAME);
    registry?.delete(SEMANTIC_SECONDARY_HIGHLIGHT_NAME);
  }
};
function createRange(node, start, end) {
  const range = node.ownerDocument.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  return range;
}
function createHighlight(Highlight, ranges) {
  const highlight = new Highlight();
  ranges.forEach((range) => highlight.add(range));
  return highlight;
}

// src/compatibility.ts
function getPreferredRenderMode(mode) {
  if (mode === "classic") {
    return "classic";
  }
  if (mode === "modern") {
    return supportsHighlightApi() ? "modern" : "classic";
  }
  return supportsHighlightApi() ? "modern" : "classic";
}

// src/core/localSemanticAnalyzer.ts
var DEFAULT_OLLAMA_ENDPOINT = "http://127.0.0.1:11434";
var DEFAULT_OLLAMA_MODEL = "qwen3:8b";
var SEMANTIC_PROMPT_VERSION = "semantic-v1";
var MAX_RESPONSE_ITEMS = 24;
var LocalSemanticAnalysisError = class extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
    this.name = "LocalSemanticAnalysisError";
  }
};
function buildSemanticCandidates(text) {
  return tokenizeText(text).map((token, index) => ({
    id: `t${index}`,
    text: token.text,
    start: token.start,
    end: token.end
  }));
}
async function analyzeBatchWithOllama(inputs, options) {
  if (inputs.length === 0) {
    return /* @__PURE__ */ new Map();
  }
  const prompt = buildBatchPrompt(inputs);
  const parsed = await requestOllamaJson(
    prompt,
    options,
    4096,
    Math.min(96, Math.max(MAX_RESPONSE_ITEMS, inputs.length * 12))
  );
  const result = /* @__PURE__ */ new Map();
  const candidatesById = /* @__PURE__ */ new Map();
  inputs.forEach((input) => {
    input.candidates.forEach((candidate) => {
      candidatesById.set(`${input.blockId}:${candidate.id}`, candidate);
    });
  });
  const scoresByBlock = /* @__PURE__ */ new Map();
  for (const item of parsed.items ?? []) {
    if (!item.id) {
      continue;
    }
    const separator = item.id.indexOf(":");
    if (separator <= 0) {
      continue;
    }
    const blockId = item.id.slice(0, separator);
    const candidateId = item.id.slice(separator + 1);
    const candidate = candidatesById.get(`${blockId}:${candidateId}`);
    const score = Number(item.score);
    if (!candidate || !Number.isFinite(score)) {
      continue;
    }
    const scores = scoresByBlock.get(blockId) ?? [];
    scores.push({
      start: candidate.start,
      end: candidate.end,
      score: Math.min(1, Math.max(0, score)),
      role: typeof item.role === "string" ? item.role : void 0
    });
    scoresByBlock.set(blockId, scores);
  }
  for (const input of inputs) {
    result.set(input.blockId, {
      version: `${SEMANTIC_CACHE_VERSION}:${SEMANTIC_PROMPT_VERSION}`,
      textHash: "",
      model: options.model,
      scores: scoresByBlock.get(input.blockId) ?? [],
      analyzedAt: Date.now()
    });
  }
  return result;
}
async function requestOllamaJson(prompt, options, numPredict, maxItems) {
  let parsed = null;
  let lastParseError = null;
  for (let attempt = 0; attempt < 2 && !parsed; attempt += 1) {
    let response;
    try {
      response = await fetch(`${options.endpoint.replace(/\/+$/u, "")}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: options.signal,
        body: JSON.stringify({
          model: options.model,
          stream: false,
          think: false,
          format: {
            type: "object",
            properties: {
              items: {
                type: "array",
                maxItems,
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    score: { type: "number" },
                    role: { type: "string" }
                  },
                  required: ["id", "score"]
                }
              }
            },
            required: ["items"]
          },
          options: {
            temperature: 0,
            num_predict: attempt === 0 ? numPredict : 4096
          },
          prompt: attempt === 0 ? prompt : `${prompt}
Previous output was incomplete. Return a shorter compact JSON response with at most ${maxItems} items.`
        })
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new LocalSemanticAnalysisError(
        `\u65E0\u6CD5\u8FDE\u63A5 Ollama\uFF08${options.endpoint}\uFF09\u3002\u8BF7\u786E\u8BA4 Ollama \u6B63\u5728\u8FD0\u884C\u3002${message ? ` ${message}` : ""}`,
        "connection"
      );
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new LocalSemanticAnalysisError(
        `Ollama \u8BF7\u6C42\u5931\u8D25\uFF1AHTTP ${response.status}${detail ? `\uFF0C${detail.slice(0, 160)}` : ""}`,
        "http",
        response.status
      );
    }
    const payload = await response.json();
    try {
      parsed = parseResponse(payload.response ?? "");
    } catch (error) {
      lastParseError = error;
    }
  }
  if (!parsed) {
    const detail = lastParseError instanceof Error ? lastParseError.message : "\u672A\u77E5 JSON \u9519\u8BEF";
    throw new LocalSemanticAnalysisError(
      `Ollama \u8FD4\u56DE\u7684 JSON \u4E0D\u5B8C\u6574\u6216\u65E0\u6548\uFF1A${detail}`,
      "invalid-json"
    );
  }
  return parsed;
}
function buildBatchPrompt(inputs) {
  const passages = inputs.map((input) => ({
    block: input.blockId,
    text: input.text,
    candidates: input.candidates.map((candidate) => ({
      id: `${input.blockId}:${candidate.id}`,
      text: candidate.text
    }))
  }));
  return [
    "You are a reading-assistance semantic emphasis ranker.",
    'Return JSON only: {"items":[{"id":"blockId:candidateId","score":0.0,"role":"..."}]} .',
    "Rank candidates independently inside each block.",
    "Prefer technical terms, named entities, concepts, actions, important nouns and meaningful phrases.",
    "Avoid stopwords, pronouns, conjunctions, generic auxiliary words, punctuation and pure numbers.",
    "Return at most 12 items per block. Omit candidates with scores below 0.45.",
    "Do not invent IDs. Scores must be between 0 and 1.",
    "",
    `Blocks: ${JSON.stringify(passages)}`
  ].join("\n");
}
function parseResponse(response) {
  const trimmed = response.trim();
  if (!trimmed) {
    return { items: [] };
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) {
      throw new Error("Ollama returned invalid JSON");
    }
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

// src/obsidian/previewScanner.ts
function getReadingViewRoots(workspace) {
  const roots = [];
  for (const leaf of workspace.getLeavesOfType("markdown")) {
    const view = leaf.view;
    if (view.getMode?.() !== "preview" || !view.contentEl) {
      continue;
    }
    const root = view.contentEl.querySelector(".markdown-preview-view") ?? view.contentEl;
    if (!roots.includes(root)) {
      roots.push(root);
    }
  }
  return roots;
}

// src/renderers/classicRenderer.ts
var MARKER_ATTRIBUTE = "data-half-bold";
var ClassicRenderer = class {
  constructor() {
    this.roots = [];
  }
  render(roots, options) {
    this.clear();
    this.roots = roots;
    for (const root of roots) {
      for (const block of collectTextBlocks(root)) {
        const segmentsByNode = /* @__PURE__ */ new Map();
        const segments = splitText(block.text, options);
        for (const mappedSegment of mapSegmentsToTextNodes(block, segments)) {
          const nodeSegments = segmentsByNode.get(mappedSegment.node) ?? [];
          nodeSegments.push({
            start: mappedSegment.start,
            end: mappedSegment.end,
            kind: mappedSegment.kind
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
  clear() {
    for (const root of this.roots) {
      const markedNodes = root.querySelectorAll(`[${MARKER_ATTRIBUTE}]`);
      markedNodes.forEach((markedNode) => {
        const parent = markedNode.parentNode;
        markedNode.replaceWith(root.ownerDocument.createTextNode(markedNode.textContent ?? ""));
        parent?.normalize();
      });
    }
    this.roots = [];
  }
  createReplacement(node, text, segments) {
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
};

// src/settings.ts
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  enabled: false,
  highlightDepth: 0.35,
  fadedOpacity: 0.8,
  saccadeBoldness: 2,
  skipInterval: 0,
  renderMode: "auto",
  chineseSegmentation: "smart",
  emphasisMode: "semantic",
  semanticDensity: 0.25,
  semanticProvider: "heuristic",
  ollamaEndpoint: "http://127.0.0.1:11434",
  ollamaModel: "qwen3:8b"
};
var HalfBoldSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian.Setting(containerEl).setName("\u542F\u7528 Half Bold / Enable Half Bold").setDesc("\u5728 Markdown \u9605\u8BFB\u89C6\u56FE\u4E2D\u5F3A\u8C03\u6BCF\u4E2A\u9605\u8BFB\u5355\u5143\u7684\u524D\u534A\u90E8\u5206\u3002").addToggle((toggle) => toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
      this.plugin.settings.enabled = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u5F3A\u8C03\u6A21\u5F0F / Emphasis mode").setDesc("Semantic \u53EA\u5F3A\u8C03\u90E8\u5206\u9AD8\u4EF7\u503C\u8BCD\uFF1BClassic \u5BF9\u6BCF\u4E2A\u5355\u8BCD\u6216\u9605\u8BFB\u5355\u5143\u5F3A\u8C03\u524D\u534A\u90E8\u5206\u3002").addDropdown((dropdown) => dropdown.addOptions({
      semantic: "\u8BED\u4E49\u5F3A\u8C03 / Semantic",
      classic: "\u9010\u8BCD\u534A\u7C97 / Classic"
    }).setValue(this.plugin.settings.emphasisMode).onChange(async (value) => {
      this.plugin.settings.emphasisMode = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u5F3A\u8C03\u6BD4\u4F8B / Highlight depth").setDesc("Classic \u6A21\u5F0F\u4E0B\u6BCF\u4E2A\u82F1\u6587\u5355\u8BCD\u6216\u4E2D\u6587\u9605\u8BFB\u5355\u5143\u4E2D\u4FDD\u6301\u5F3A\u8C03\u7684\u6BD4\u4F8B\u3002\u9ED8\u8BA4 0.35\u3002").addSlider((slider) => slider.setLimits(0.1, 1, 0.05).setValue(this.plugin.settings.highlightDepth).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.highlightDepth = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u8BED\u4E49\u5F3A\u8C03\u5BC6\u5EA6 / Semantic density").setDesc("Semantic \u6A21\u5F0F\u4E0B\u88AB\u9009\u4E3A\u91CD\u70B9\u7684\u8BCD\u8BED\u6BD4\u4F8B\uFF1B\u6570\u503C\u8D8A\u4F4E\uFF0C\u89C6\u89C9\u6761\u7EB9\u8D8A\u5C11\u3002").addSlider((slider) => slider.setLimits(0.1, 0.5, 0.05).setValue(this.plugin.settings.semanticDensity).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.semanticDensity = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u8BED\u4E49\u5206\u6790\u5668 / Semantic analyzer").setDesc("Heuristic \u4F7F\u7528\u672C\u5730\u89C4\u5219\uFF1BOllama \u4F7F\u7528\u672C\u673A\u6A21\u578B\uFF0C\u9700\u5148\u6267\u884C\u201C\u5206\u6790\u5F53\u524D\u6587\u7AE0\u8BED\u4E49\u201D\u3002").addDropdown((dropdown) => dropdown.addOptions({
      heuristic: "\u672C\u5730\u89C4\u5219 / Heuristic",
      ollama: "\u672C\u5730 Ollama / Ollama"
    }).setValue(this.plugin.settings.semanticProvider).onChange(async (value) => {
      this.plugin.settings.semanticProvider = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("Ollama \u6A21\u578B / Ollama model").setDesc("\u53EF\u4F7F\u7528 qwen3:8b\u3001qwen3:14b\u3001qwen3-vl:8b \u6216 tinyllama:latest\u3002").addText((text) => text.setPlaceholder("qwen3:8b").setValue(this.plugin.settings.ollamaModel).onChange(async (value) => {
      this.plugin.settings.ollamaModel = value.trim() || "qwen3:8b";
      await this.plugin.saveSettings();
    }));
    new import_obsidian.Setting(containerEl).setName("Ollama \u5730\u5740 / Ollama endpoint").setDesc("\u9ED8\u8BA4 http://127.0.0.1:11434\u3002").addText((text) => text.setPlaceholder("http://127.0.0.1:11434").setValue(this.plugin.settings.ollamaEndpoint).onChange(async (value) => {
      this.plugin.settings.ollamaEndpoint = value.trim() || "http://127.0.0.1:11434";
      await this.plugin.saveSettings();
    }));
    new import_obsidian.Setting(containerEl).setName("\u6DE1\u5316\u900F\u660E\u5EA6 / Faded opacity").setDesc("\u63A7\u5236\u672A\u5F3A\u8C03\u6587\u5B57\u7684\u53EF\u89C1\u7A0B\u5EA6\uFF1BSemantic \u6A21\u5F0F\u4E0B\u672A\u9009\u4E2D\u7684\u8BCD\u4E5F\u4F1A\u4F7F\u7528\u6B64\u900F\u660E\u5EA6\u3002").addSlider((slider) => slider.setLimits(0.1, 1, 0.05).setValue(this.plugin.settings.fadedOpacity).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.fadedOpacity = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u5F3A\u8C03\u7C97\u7EC6 / Ink strength").setDesc("\u589E\u5F3A\u91CD\u70B9\u8BCD\u6216\u524D\u534A\u90E8\u5206\u7684\u89C6\u89C9\u843D\u70B9\uFF1B1\uFF5E5 \u7684\u5DEE\u5F02\u5DF2\u6269\u5927\u3002").addSlider((slider) => slider.setLimits(1, 5, 1).setValue(this.plugin.settings.saccadeBoldness).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.saccadeBoldness = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u8DF3\u8FC7\u95F4\u9694 / Skip interval").setDesc("\u6BCF\u5904\u7406\u4E00\u4E2A\u9605\u8BFB\u5355\u5143\u540E\u8DF3\u8FC7\u591A\u5C11\u4E2A\u5355\u5143\u30020 \u8868\u793A\u5168\u90E8\u5904\u7406\u3002").addSlider((slider) => slider.setLimits(0, 5, 1).setValue(this.plugin.settings.skipInterval).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.skipInterval = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u4E2D\u6587\u5206\u8BCD / Chinese segmentation").setDesc("Smart \u4F7F\u7528 Intl.Segmenter \u8BC6\u522B\u5E38\u89C1\u4E2D\u6587\u8BCD\u8BED\uFF1BFixed \u4F7F\u7528\u56FA\u5B9A\u5B57\u6570\u56DE\u9000\u3002").addDropdown((dropdown) => dropdown.addOptions({
      smart: "\u667A\u80FD\u5206\u8BCD / Smart",
      fixed: "\u56FA\u5B9A\u5B57\u6570\u56DE\u9000 / Fixed"
    }).setValue(this.plugin.settings.chineseSegmentation).onChange(async (value) => {
      this.plugin.settings.chineseSegmentation = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u6E32\u67D3\u65B9\u5F0F / Render mode").setDesc("Auto \u4F18\u5148\u4F7F\u7528\u4E0D\u6539\u5199 DOM \u7684 CSS Highlight API\u3002").addDropdown((dropdown) => dropdown.addOptions({
      auto: "\u81EA\u52A8 / Auto",
      modern: "Modern\uFF08CSS Highlight\uFF09",
      classic: "Classic\uFF08\u517C\u5BB9\u6A21\u5F0F\uFF09"
    }).setValue(this.plugin.settings.renderMode).onChange(async (value) => {
      this.plugin.settings.renderMode = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
  }
};

// src/main.ts
var HalfBoldPlugin = class extends import_obsidian2.Plugin {
  constructor() {
    super(...arguments);
    this.settings = { ...DEFAULT_SETTINGS };
    this.highlightRenderer = new HighlightRenderer();
    this.classicRenderer = new ClassicRenderer();
    this.activeRenderer = null;
    this.renderTimer = null;
    this.previewObserver = null;
    this.hasShownFallbackNotice = false;
    this.analysisInProgress = false;
    this.analysisProgressNotice = null;
    this.loadedSemanticSidecars = /* @__PURE__ */ new Map();
    this.analysisStatusEl = null;
  }
  async onload() {
    const storedData = await this.loadData();
    this.settings = normalizeSettings(storedData);
    if (storedData && typeof storedData === "object" && "semanticCache" in storedData) {
      await this.saveData(this.settings);
    }
    this.addStyle();
    this.applyCssVariables();
    this.analysisStatusEl = this.addStatusBarItem();
    this.analysisStatusEl.setText("Half Bold: ready");
    this.addRibbonIcon("bold", "\u5207\u6362 Half Bold / Toggle Half Bold", () => {
      void this.toggleEnabled();
    });
    this.addCommand({
      id: "toggle-half-bold",
      name: "\u5207\u6362 Half Bold / Toggle Half Bold",
      callback: () => {
        void this.toggleEnabled();
      }
    });
    this.addCommand({
      id: "refresh-half-bold",
      name: "\u5237\u65B0 Half Bold / Refresh Half Bold",
      callback: () => this.refreshRendering()
    });
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (!(file instanceof import_obsidian2.TFile) || file.extension !== "md") {
        return;
      }
      menu.addItem((item) => {
        item.setTitle("\u5206\u6790\u6587\u7AE0\u8BED\u4E49 / Analyze semantic emphasis").setIcon("brain").onClick(() => {
          void this.analyzeFile(file);
        });
      });
    }));
    this.addSettingTab(new HalfBoldSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
      void this.loadSemanticSidecarForActiveFile();
      this.scheduleRender();
    }));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.scheduleRender()));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof import_obsidian2.TFile && file.path.endsWith(".half-bold.semantic.json")) {
        void this.loadSemanticSidecarForActiveFile();
      }
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (file.path.endsWith(".half-bold.semantic.json")) {
        this.loadedSemanticSidecars.delete(
          file.path.replace(/\.half-bold\.semantic\.json$/u, "")
        );
        this.scheduleRender();
      }
    }));
    const previewRenderEvents = this.app.workspace;
    this.registerEvent(previewRenderEvents.on("markdown-preview-render", () => this.scheduleRender()));
    this.registerMarkdownPostProcessor(() => {
      if (this.settings.enabled) {
        this.scheduleRender();
      }
    });
    this.scheduleRender();
    void this.loadSemanticSidecarForActiveFile();
  }
  onunload() {
    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
      this.renderTimer = null;
    }
    this.previewObserver?.disconnect();
    this.previewObserver = null;
    this.activeRenderer?.clear();
    this.highlightRenderer.clear();
    this.classicRenderer.clear();
    this.removeStyle();
    this.clearCssVariables();
  }
  async saveSettings() {
    await this.saveData(this.settings);
    this.applyCssVariables();
  }
  refreshRendering() {
    this.applyCssVariables();
    this.scheduleRender();
  }
  async toggleEnabled() {
    this.settings.enabled = !this.settings.enabled;
    await this.saveSettings();
    this.refreshRendering();
    new import_obsidian2.Notice(this.settings.enabled ? "Half Bold \u5DF2\u542F\u7528 / enabled" : "Half Bold \u5DF2\u5173\u95ED / disabled");
  }
  scheduleRender() {
    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
    }
    this.renderTimer = window.setTimeout(() => {
      this.renderTimer = null;
      this.renderCurrentViews();
    }, 80);
  }
  renderCurrentViews() {
    this.previewObserver?.disconnect();
    this.previewObserver = null;
    this.activeRenderer?.clear();
    this.activeRenderer = null;
    if (!this.settings.enabled) {
      return;
    }
    const roots = getReadingViewRoots(this.app.workspace);
    if (roots.length === 0) {
      return;
    }
    let renderMode = getPreferredRenderMode(this.settings.renderMode);
    if (this.settings.renderMode === "modern" && !supportsHighlightApi()) {
      renderMode = "classic";
      if (!this.hasShownFallbackNotice) {
        new import_obsidian2.Notice("\u5F53\u524D Obsidian \u4E0D\u652F\u6301 CSS Highlight\uFF0C\u5DF2\u5207\u6362\u517C\u5BB9\u6A21\u5F0F\u3002/");
        this.hasShownFallbackNotice = true;
      }
    }
    const renderer = renderMode === "modern" ? this.highlightRenderer : this.classicRenderer;
    renderer.render(roots, this.getSplitOptions());
    this.activeRenderer = renderer;
    if (renderMode === "modern") {
      this.observePreviewRoots(roots);
    }
  }
  observePreviewRoots(roots) {
    if (typeof MutationObserver === "undefined") {
      return;
    }
    this.previewObserver = new MutationObserver(() => this.scheduleRender());
    for (const root of roots) {
      this.previewObserver.observe(root, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }
  }
  getSplitOptions() {
    return {
      depth: this.settings.highlightDepth,
      skipInterval: this.settings.skipInterval,
      cjkChunkSize: 4,
      chineseSegmentation: this.settings.chineseSegmentation,
      emphasisMode: this.settings.emphasisMode,
      semanticDensity: this.settings.semanticDensity,
      semanticModel: this.settings.ollamaModel,
      semanticSidecar: this.getCurrentSemanticSidecar()
    };
  }
  getCurrentSemanticSidecar() {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      return void 0;
    }
    return this.loadedSemanticSidecars.get(file.path);
  }
  async loadSemanticSidecarForActiveFile() {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      return;
    }
    const sidecarPath = (0, import_obsidian2.normalizePath)(createSemanticSidecarPath(file.path));
    const sidecar = this.app.vault.getAbstractFileByPath(sidecarPath);
    if (!(sidecar instanceof import_obsidian2.TFile)) {
      this.loadedSemanticSidecars.delete(file.path);
      this.scheduleRender();
      return;
    }
    try {
      const raw = await this.app.vault.cachedRead(sidecar);
      const parsed = JSON.parse(raw);
      if (parsed.notePath === file.path) {
        this.loadedSemanticSidecars.set(file.path, parsed);
      }
    } catch {
      this.loadedSemanticSidecars.delete(file.path);
    }
    this.scheduleRender();
  }
  async analyzeFile(file) {
    if (this.analysisInProgress) {
      new import_obsidian2.Notice("\u8BED\u4E49\u5206\u6790\u6B63\u5728\u8FDB\u884C\u4E2D\uFF0C\u8BF7\u7A0D\u5019\u3002");
      return;
    }
    this.settings.semanticProvider = "ollama";
    await this.saveSettings();
    const source = await this.app.vault.cachedRead(file);
    const blocks = extractMarkdownBlocks(source);
    if (blocks.length === 0) {
      new import_obsidian2.Notice(`\u6587\u7AE0\u201C${file.basename}\u201D\u6CA1\u6709\u53EF\u5206\u6790\u7684\u6587\u5B57\u6BB5\u843D\u3002`);
      return;
    }
    const model = this.settings.ollamaModel || DEFAULT_OLLAMA_MODEL;
    const endpoint = this.settings.ollamaEndpoint || DEFAULT_OLLAMA_ENDPOINT;
    const sidecarPath = (0, import_obsidian2.normalizePath)(createSemanticSidecarPath(file.path));
    const existingSidecar = this.app.vault.getAbstractFileByPath(sidecarPath);
    let sidecar = existingSidecar instanceof import_obsidian2.TFile ? await this.readSidecar(existingSidecar, file.path, model) : {
      version: "2",
      notePath: file.path,
      model,
      analyzedAt: Date.now(),
      blocks: {}
    };
    sidecar.status = "running";
    sidecar.blockCount = blocks.length;
    sidecar.lastUpdatedAt = Date.now();
    await this.writeSidecar(sidecarPath, sidecar);
    this.loadedSemanticSidecars.set(file.path, sidecar);
    let analyzed = 0;
    let skipped = 0;
    let failed = 0;
    const failures = [];
    this.analysisInProgress = true;
    this.analysisStatusEl?.setText(`Half Bold: analyzing ${file.basename}`);
    try {
      this.updateAnalysisProgress(0, blocks.length, 0, 0, 0);
      const pending = [];
      for (let index = 0; index < blocks.length; index += 1) {
        const text = blocks[index];
        const normalizedText = normalizeSemanticText(text);
        const textHash = await hashText(normalizedText);
        const key = createSemanticCacheKey(textHash, model);
        if (sidecar.blocks[key]) {
          skipped += 1;
          this.updateAnalysisProgress(index + 1, blocks.length, analyzed, skipped, failed);
          continue;
        }
        const candidates = buildSemanticCandidates(normalizedText);
        if (candidates.length === 0) {
          skipped += 1;
          this.updateAnalysisProgress(index + 1, blocks.length, analyzed, skipped, failed);
          continue;
        }
        pending.push({ index, text, normalizedText, textHash, key, candidates });
      }
      const batchSize = 6;
      for (let start = 0; start < pending.length; start += batchSize) {
        const batch = pending.slice(start, start + batchSize);
        try {
          const entries = await analyzeBatchWithOllama(
            batch.map((item) => ({
              blockId: `b${item.index}`,
              text: item.normalizedText,
              candidates: item.candidates
            })),
            { endpoint, model }
          );
          for (const item of batch) {
            const entry = entries.get(`b${item.index}`);
            if (!entry) {
              failed += 1;
              failures.push(`\u7B2C ${item.index + 1} \u6BB5\uFF1A\u6279\u91CF\u54CD\u5E94\u7F3A\u5C11\u7ED3\u679C`);
              continue;
            }
            entry.textHash = item.textHash;
            sidecar.blocks[item.key] = entry;
            analyzed += 1;
          }
        } catch (error) {
          failed += batch.length;
          const firstIndex = batch[0]?.index ?? 0;
          const lastIndex = batch[batch.length - 1]?.index ?? firstIndex;
          failures.push(`\u7B2C ${firstIndex + 1}-${lastIndex + 1} \u6BB5\uFF1A${formatAnalysisError(error)}`);
        }
        sidecar.analyzedAt = Date.now();
        sidecar.analyzedBlocks = analyzed;
        sidecar.failedBlocks = failed;
        sidecar.lastUpdatedAt = Date.now();
        await this.writeSidecar(sidecarPath, sidecar);
        this.loadedSemanticSidecars.set(file.path, sidecar);
        const lastCompleted = batch[batch.length - 1]?.index ?? blocks.length - 1;
        this.updateAnalysisProgress(
          Math.min(blocks.length, lastCompleted + 1),
          blocks.length,
          analyzed,
          skipped,
          failed
        );
        if (this.app.workspace.getActiveFile()?.path === file.path) {
          this.scheduleRender();
        }
      }
      await this.writeSidecar(sidecarPath, sidecar);
      this.loadedSemanticSidecars.set(file.path, sidecar);
      await this.saveSettings();
      this.refreshRendering();
      this.finishAnalysisProgress();
      sidecar.status = failed > 0 ? "partial" : "completed";
      sidecar.analyzedBlocks = analyzed;
      sidecar.failedBlocks = failed;
      sidecar.lastUpdatedAt = Date.now();
      await this.writeSidecar(sidecarPath, sidecar);
      this.loadedSemanticSidecars.set(file.path, sidecar);
      this.showSemanticAppliedStatus(file, sidecar);
      if (failed > 0) {
        new import_obsidian2.Notice(
          `\u201C${file.basename}\u201D\u5206\u6790\u5B8C\u6210\uFF0C\u4F46\u6709 ${failed} \u6BB5\u5931\u8D25\u3002\u65B0\u589E ${analyzed}\uFF0C\u590D\u7528 ${skipped}\u3002
${failures.slice(0, 2).join("\n")}`,
          1e4
        );
      } else {
        new import_obsidian2.Notice(`\u201C${file.basename}\u201D\u5206\u6790\u5B8C\u6210\uFF1A\u65B0\u589E ${analyzed} \u4E2A\u6BB5\u843D\u7F13\u5B58\uFF0C\u590D\u7528 ${skipped} \u4E2A\u7F13\u5B58\u3002`);
      }
    } catch (error) {
      sidecar.status = "failed";
      sidecar.failedBlocks = failed + 1;
      sidecar.lastUpdatedAt = Date.now();
      await this.writeSidecar(sidecarPath, sidecar).catch(() => void 0);
      this.loadedSemanticSidecars.set(file.path, sidecar);
      this.finishAnalysisProgress();
      new import_obsidian2.Notice(`Ollama \u5206\u6790\u5931\u8D25\uFF1A${formatAnalysisError(error)}`);
    } finally {
      this.analysisInProgress = false;
      this.analysisStatusEl?.setText("Half Bold: ready");
    }
  }
  updateAnalysisProgress(completed, total, analyzed, skipped, failed) {
    const percentage = total === 0 ? 100 : Math.round(completed / total * 100);
    const message = `\u6B63\u5728\u5206\u6790\u6587\u7AE0\u8BED\u4E49\u2026 ${completed}/${total}\uFF08${percentage}%\uFF09
\u65B0\u589E ${analyzed}\uFF0C\u7F13\u5B58 ${skipped}\uFF0C\u5931\u8D25 ${failed}`;
    if (this.analysisProgressNotice) {
      this.analysisProgressNotice.setMessage(message);
      return;
    }
    this.analysisProgressNotice = new import_obsidian2.Notice(message, 0);
  }
  finishAnalysisProgress() {
    this.analysisProgressNotice?.hide();
    this.analysisProgressNotice = null;
  }
  showSemanticAppliedStatus(file, sidecar) {
    if (this.app.workspace.getActiveFile()?.path !== file.path) {
      return;
    }
    const applied = Object.keys(sidecar.blocks).length;
    new import_obsidian2.Notice(
      `\u8BED\u4E49\u5F3A\u8C03\u5DF2\u5E94\u7528\uFF1A${applied} \u4E2A\u6BB5\u843D\u7F13\u5B58\uFF0C${sidecar.failedBlocks ?? 0} \u4E2A\u6BB5\u843D\u5931\u8D25\u3002`,
      5e3
    );
  }
  async readSidecar(file, notePath, model) {
    try {
      const parsed = JSON.parse(await this.app.vault.cachedRead(file));
      if (parsed.notePath === notePath && parsed.model === model && parsed.blocks) {
        return parsed;
      }
    } catch {
    }
    return {
      version: "2",
      notePath,
      model,
      analyzedAt: Date.now(),
      blocks: {}
    };
  }
  async writeSidecar(path, sidecar) {
    const payload = JSON.stringify(sidecar);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof import_obsidian2.TFile) {
      await this.app.vault.modify(existing, payload);
    } else {
      await this.app.vault.create(path, payload);
    }
  }
  applyCssVariables() {
    const root = document.documentElement;
    const intensity = Math.min(5, Math.max(1, Math.round(this.settings.saccadeBoldness)));
    const primaryWeight = 400 + intensity * 100;
    const strokeWidth = [3e-3, 6e-3, 0.01, 0.016, 0.024][intensity - 1];
    const shadowRadius = [0.01, 0.016, 0.024, 0.034, 0.048][intensity - 1];
    const semanticShadow = [8e-3, 0.012, 0.016, 0.022, 0.03][intensity - 1];
    root.style.setProperty("--half-bold-faded-opacity", String(this.settings.fadedOpacity));
    root.style.setProperty("--half-bold-primary-weight", String(primaryWeight));
    root.style.setProperty("--half-bold-stroke-width", `${strokeWidth}em`);
    root.style.setProperty("--half-bold-ink-shadow", `0 0 ${shadowRadius}em currentColor`);
    root.style.setProperty("--half-bold-semantic-shadow", `${semanticShadow}em 0 0 currentColor`);
  }
  clearCssVariables() {
    const root = document.documentElement;
    root.style.removeProperty("--half-bold-faded-opacity");
    root.style.removeProperty("--half-bold-primary-weight");
    root.style.removeProperty("--half-bold-stroke-width");
    root.style.removeProperty("--half-bold-ink-shadow");
    root.style.removeProperty("--half-bold-semantic-shadow");
  }
  addStyle() {
    const style = document.createElement("style");
    style.id = "half-bold-styles";
    style.textContent = "::highlight(half-bold-primary) {\n  color: var(--text-normal);\n  font-weight: var(--half-bold-primary-weight, 660);\n  -webkit-text-stroke-color: currentColor;\n  -webkit-text-stroke-width: var(--half-bold-stroke-width, 0.02em);\n  text-shadow: var(--half-bold-ink-shadow, 0 0 0.024em currentColor);\n}\n\n::highlight(half-bold-secondary) {\n  color: color-mix(\n    in srgb,\n    var(--text-normal) calc(var(--half-bold-faded-opacity, 0.8) * 100%),\n    transparent\n  );\n}\n\n::highlight(half-bold-semantic) {\n  color: var(--text-normal);\n  font-weight: var(--half-bold-primary-weight, 600);\n  text-shadow: var(--half-bold-semantic-shadow, 0.012em 0 0 currentColor);\n}\n\n::highlight(half-bold-semantic-secondary) {\n  color: color-mix(\n    in srgb,\n    var(--text-normal) calc(var(--half-bold-faded-opacity, 0.8) * 100%),\n    transparent\n  );\n}\n\n.half-bold-primary {\n  color: var(--text-normal);\n  font-weight: var(--half-bold-primary-weight, 660);\n  text-shadow: var(--half-bold-ink-shadow, 0 0 0.024em currentColor);\n}\n\n.half-bold-secondary {\n  color: var(--text-normal);\n  opacity: var(--half-bold-faded-opacity, 0.8);\n}\n\n.half-bold-semantic {\n  color: var(--text-normal);\n  font-weight: var(--half-bold-primary-weight, 600);\n  text-shadow: var(--half-bold-semantic-shadow, 0.012em 0 0 currentColor);\n}\n\n.half-bold-semantic-secondary {\n  color: var(--text-normal);\n  opacity: var(--half-bold-faded-opacity, 0.8);\n}\n";
    document.head.appendChild(style);
    this.register(() => style.remove());
  }
  removeStyle() {
    document.getElementById("half-bold-styles")?.remove();
  }
};
function formatAnalysisError(error) {
  return error instanceof Error ? error.message : String(error);
}
function normalizeSettings(data) {
  const stored = data && typeof data === "object" ? data : {};
  return {
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : DEFAULT_SETTINGS.enabled,
    highlightDepth: clampNumber(stored.highlightDepth, 0.1, 1, DEFAULT_SETTINGS.highlightDepth),
    fadedOpacity: clampNumber(stored.fadedOpacity, 0.1, 1, DEFAULT_SETTINGS.fadedOpacity),
    saccadeBoldness: clampNumber(stored.saccadeBoldness, 1, 5, DEFAULT_SETTINGS.saccadeBoldness),
    skipInterval: clampNumber(stored.skipInterval, 0, 5, DEFAULT_SETTINGS.skipInterval),
    renderMode: stored.renderMode === "modern" || stored.renderMode === "classic" ? stored.renderMode : DEFAULT_SETTINGS.renderMode,
    chineseSegmentation: stored.chineseSegmentation === "fixed" ? "fixed" : "smart",
    emphasisMode: stored.emphasisMode === "classic" ? "classic" : "semantic",
    semanticDensity: clampNumber(
      stored.semanticDensity,
      0.1,
      0.5,
      DEFAULT_SETTINGS.semanticDensity
    ),
    semanticProvider: stored.semanticProvider === "ollama" ? "ollama" : "heuristic",
    ollamaEndpoint: typeof stored.ollamaEndpoint === "string" && stored.ollamaEndpoint.trim() ? stored.ollamaEndpoint : DEFAULT_SETTINGS.ollamaEndpoint,
    ollamaModel: typeof stored.ollamaModel === "string" && stored.ollamaModel.trim() ? stored.ollamaModel : DEFAULT_SETTINGS.ollamaModel
  };
}
function extractMarkdownBlocks(markdown) {
  const blocks = [];
  let inFence = false;
  let paragraph = [];
  const flushParagraph = () => {
    const text = paragraph.join(" ").replace(/\s+/gu, " ").trim();
    if (text) {
      blocks.push(text);
    }
    paragraph = [];
  };
  for (const line of markdown.split(/\r?\n/u)) {
    if (/^\s*```/u.test(line) || /^\s*~~~?/u.test(line)) {
      flushParagraph();
      inFence = !inFence;
      continue;
    }
    if (inFence || /^\s*---+\s*$/u.test(line)) {
      flushParagraph();
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }
    if (/^\s*(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)/u.test(trimmed)) {
      flushParagraph();
      const item = trimmed.replace(/^#{1,6}\s+/u, "").replace(/^[-*+]\s+/u, "").replace(/^\d+[.)]\s+/u, "").trim();
      if (item) {
        blocks.push(item);
      }
      continue;
    }
    paragraph.push(trimmed);
  }
  flushParagraph();
  return blocks;
}
function clampNumber(value, min, max, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}
