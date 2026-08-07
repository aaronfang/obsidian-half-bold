import type {
  ChineseSegmentationMode,
  SplitTextOptions,
  TextSegment,
} from "./types";

const DEFAULT_DEPTH = 0.6;
const DEFAULT_CJK_CHUNK_SIZE = 4;
const TOKEN_PATTERN = /\p{Script=Han}+|[\p{L}\p{M}]+/gu;
const HAN_ONLY_PATTERN = /^\p{Script=Han}+$/u;
const HAN_CHARACTER_PATTERN = /^\p{Script=Han}$/u;
const LETTER_PATTERN = /\p{L}/u;

interface Token {
  start: number;
  end: number;
  text: string;
  isCjk: boolean;
}

interface SegmenterItem {
  segment: string;
  index: number;
  isWordLike?: boolean;
}

interface Segmenter {
  segment(text: string): Iterable<SegmenterItem>;
}

interface SegmenterConstructor {
  new (locales?: string | string[], options?: { granularity: "word" }): Segmenter;
  supportedLocalesOf(locales: string[]): string[];
}

interface IntlEnvironment {
  Segmenter?: SegmenterConstructor;
}

let chineseSegmenter: Segmenter | null | undefined;

function getChineseSegmenter(): Segmenter | null {
  if (chineseSegmenter !== undefined) {
    return chineseSegmenter;
  }

  const intl = (globalThis as unknown as { Intl?: IntlEnvironment }).Intl;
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

function clampDepth(depth: number): number {
  return Math.min(1, Math.max(0, depth));
}

function normalizeInteger(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback;
  }

  return Math.max(0, Math.floor(value as number));
}

function splitCjkRun(start: number, text: string, chunkSize: number): Token[] {
  const tokens: Token[] = [];
  const characters = Array.from(text);
  let offset = 0;

  for (let index = 0; index < characters.length; index += chunkSize) {
    const chunk = characters.slice(index, index + chunkSize).join("");
    const chunkStart = start + offset;
    offset += chunk.length;
    tokens.push({
      start: chunkStart,
      end: chunkStart + chunk.length,
      text: chunk,
      isCjk: true,
    });
  }

  return tokens;
}

function collectFixedTokens(text: string, cjkChunkSize: number): Token[] {
  const tokens: Token[] = [];
  TOKEN_PATTERN.lastIndex = 0;

  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const tokenText = match[0];
    const start = match.index ?? 0;
    if (HAN_ONLY_PATTERN.test(tokenText)) {
      tokens.push(...splitCjkRun(start, tokenText, cjkChunkSize));
    } else {
      tokens.push({ start, end: start + tokenText.length, text: tokenText, isCjk: false });
    }
  }

  return tokens;
}

function groupChineseWords(words: Token[], text: string, targetSize: number): Token[] {
  if (words.length === 0) {
    return [];
  }

  let remainingLength = words.reduce((total, word) => total + word.text.length, 0);
  let groupsRemaining = Math.min(words.length, Math.max(1, Math.ceil(remainingLength / targetSize)));
  const grouped: Token[] = [];
  let wordIndex = 0;

  while (wordIndex < words.length) {
    const targetLength = Math.ceil(remainingLength / groupsRemaining);
    let groupLength = 0;
    let endIndex = wordIndex;

    while (endIndex < words.length) {
      const nextLength = words[endIndex].text.length;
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
    grouped.push({ start, end, text: text.slice(start, end), isCjk: true });
    remainingLength -= groupLength;
    wordIndex = endIndex;
    groupsRemaining -= 1;
  }

  return grouped;
}

function collectSmartTokens(text: string, cjkChunkSize: number): Token[] | null {
  const segmenter = getChineseSegmenter();
  if (!segmenter) {
    return null;
  }

  const tokens: Token[] = [];
  const pendingChineseWords: Token[] = [];

  const flushChineseWords = (): void => {
    tokens.push(...groupChineseWords(pendingChineseWords, text, cjkChunkSize));
    pendingChineseWords.length = 0;
  };

  for (const item of segmenter.segment(text)) {
    const itemText = item.segment;
    if (!itemText || item.isWordLike === false) {
      flushChineseWords();
      continue;
    }

    const start = item.index;
    const end = start + itemText.length;
    if (HAN_ONLY_PATTERN.test(itemText)) {
      pendingChineseWords.push({ start, end, text: itemText, isCjk: true });
      continue;
    }

    flushChineseWords();
    if (LETTER_PATTERN.test(itemText)) {
      tokens.push({ start, end, text: itemText, isCjk: false });
    }
  }

  flushChineseWords();
  return tokens;
}

function collectTokens(
  text: string,
  mode: ChineseSegmentationMode,
  cjkChunkSize: number,
): Token[] {
  if (mode === "fixed") {
    return collectFixedTokens(text, cjkChunkSize);
  }

  return collectSmartTokens(text, cjkChunkSize) ?? collectFixedTokens(text, cjkChunkSize);
}

function splitToken(token: Token, depth: number): TextSegment[] {
  const characters = Array.from(token.text);
  const primaryLength = token.isCjk
    ? characters.length === 1
      ? 1
      : characters.length === 2
        ? 1
        : Math.max(1, Math.ceil(characters.length * depth))
    : characters.length <= 2
      ? characters.length
      : Math.max(1, Math.ceil(characters.length * depth));
  const primaryText = characters.slice(0, primaryLength).join("");
  const primaryEnd = token.start + primaryText.length;
  const segments: TextSegment[] = [{ start: token.start, end: primaryEnd, kind: "primary" }];

  if (primaryEnd < token.end) {
    segments.push({ start: primaryEnd, end: token.end, kind: "secondary" });
  }

  return segments;
}

export function splitText(text: string, options: SplitTextOptions = {}): TextSegment[] {
  if (text.length === 0) {
    return [];
  }

  const depth = clampDepth(options.depth ?? DEFAULT_DEPTH);
  const skipInterval = normalizeInteger(options.skipInterval, 0);
  const cjkChunkSize = Math.max(2, normalizeInteger(options.cjkChunkSize, DEFAULT_CJK_CHUNK_SIZE));
  const mode = options.chineseSegmentation ?? "smart";
  const segments: TextSegment[] = [];
  const tokens = collectTokens(text, mode, cjkChunkSize);
  const stride = skipInterval + 1;

  tokens.forEach((token, index) => {
    if (index % stride !== 0) {
      return;
    }

    segments.push(...splitToken(token, depth));
  });

  return segments;
}
