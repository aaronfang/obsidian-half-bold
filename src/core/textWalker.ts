import type {
  ChineseSegmentationMode,
  EmphasisMode,
  SplitTextOptions,
  TextToken,
  TextSegment,
} from "./types";
import { selectSemanticTokenIndexes } from "./semanticEmphasis";
import { createSemanticCacheKey, getSemanticCacheEntry, hashTextSync } from "./semanticCache";
import { normalizeSemanticText } from "./semanticText";

const DEFAULT_DEPTH = 0.6;
const DEFAULT_CJK_CHUNK_SIZE = 4;

const HAN_PATTERN = /^\p{Script=Han}$/u;
const MARK_PATTERN = /^\p{M}$/u;
const LETTER_PATTERN = /^\p{L}$/u;
const NUMBER_PATTERN = /^\p{N}$/u;
const WORD_CORE_PATTERN = /^[\p{L}\p{M}\p{N}]$/u;
const WORD_JOINERS = new Set(["'", "’", "-", "–", "."]);

const SCRIPT_PATTERNS = [
  { name: "latin", pattern: /^\p{Script=Latin}$/u },
  { name: "cyrillic", pattern: /^\p{Script=Cyrillic}$/u },
  { name: "greek", pattern: /^\p{Script=Greek}$/u },
  { name: "arabic", pattern: /^\p{Script=Arabic}$/u },
  { name: "hebrew", pattern: /^\p{Script=Hebrew}$/u },
  { name: "hangul", pattern: /^\p{Script=Hangul}$/u },
  { name: "thai", pattern: /^\p{Script=Thai}$/u },
] as const;

type ScriptName = (typeof SCRIPT_PATTERNS)[number]["name"];

interface Character {
  text: string;
  start: number;
  end: number;
  isHan: boolean;
  isMark: boolean;
  isLetter: boolean;
  isNumber: boolean;
  isWordCore: boolean;
  script: ScriptName | null;
}

export interface TokenizeTextOptions {
  chineseSegmentation?: ChineseSegmentationMode;
  cjkChunkSize?: number;
}

type Token = TextToken;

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

function countTextUnits(text: string): number {
  return Array.from(text).length;
}

function getScriptName(char: string): ScriptName | null {
  for (const { name, pattern } of SCRIPT_PATTERNS) {
    if (pattern.test(char)) {
      return name;
    }
  }

  return null;
}

function scanCharacters(text: string): Character[] {
  const characters: Character[] = [];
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
      script: getScriptName(character),
    });
  }

  return characters;
}

function isWordLike(character: Character | undefined): boolean {
  return Boolean(character?.isLetter || character?.isNumber || character?.isMark);
}

function canJoinWord(
  characters: Character[],
  index: number,
  currentScript: ScriptName | null,
): boolean {
  const joiner = characters[index];
  const previous = characters[index - 1];
  const next = characters[index + 1];

  if (
    !joiner ||
    !previous ||
    !next ||
    !isWordLike(previous) ||
    !isWordLike(next) ||
    previous.isHan ||
    next.isHan
  ) {
    return false;
  }

  if (joiner.text === ".") {
    return previous.isNumber && next.isNumber;
  }

  if (previous.isLetter && next.isLetter) {
    return (
      currentScript === null ||
      next.script === null ||
      next.script === currentScript
    );
  }

  return true;
}

function isHanText(text: string): boolean {
  const characters = Array.from(text);
  return characters.length > 0 && characters.every((character) => HAN_PATTERN.test(character));
}

function splitCjkRun(
  start: number,
  text: string,
  mode: ChineseSegmentationMode,
  chunkSize: number,
  semantic: boolean,
): Token[] {
  if (mode === "fixed") {
    return splitFixedCjkRun(start, text, chunkSize);
  }

  const segmenter = getChineseSegmenter();
  if (!segmenter) {
    return splitFixedCjkRun(start, text, chunkSize);
  }

  const words: Token[] = [];
  for (const item of segmenter.segment(text)) {
    if (
      !item.segment ||
      item.isWordLike === false ||
      !isHanText(item.segment)
    ) {
      continue;
    }

    words.push({
      start: item.index,
      end: item.index + item.segment.length,
      text: item.segment,
      isCjk: true,
    });
  }

  const segmented = semantic ? words : groupChineseWords(words, text, chunkSize);
  return segmented.map((token) => ({
    ...token,
    start: token.start + start,
    end: token.end + start,
  }));
}

function splitFixedCjkRun(start: number, text: string, chunkSize: number): Token[] {
  const tokens: Token[] = [];
  const characters = Array.from(text);

  for (let index = 0, offset = 0; index < characters.length; index += chunkSize) {
    const chunk = characters.slice(index, index + chunkSize).join("");
    tokens.push({
      start: start + offset,
      end: start + offset + chunk.length,
      text: chunk,
      isCjk: true,
    });
    offset += chunk.length;
  }

  return tokens;
}

function groupChineseWords(words: Token[], text: string, targetSize: number): Token[] {
  if (words.length === 0) {
    return [];
  }

  let remainingLength = words.reduce((total, word) => total + countTextUnits(word.text), 0);
  let groupsRemaining = Math.min(
    words.length,
    Math.max(1, Math.ceil(remainingLength / targetSize)),
  );
  const grouped: Token[] = [];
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
      isCjk: true,
    });
    remainingLength -= groupLength;
    wordIndex = endIndex;
    groupsRemaining -= 1;
  }

  return grouped;
}

function collectNonCjkToken(
  characters: Character[],
  startIndex: number,
): { token: Token | null; nextIndex: number } {
  const first = characters[startIndex];
  if (!first?.isWordCore || first.isHan) {
    return { token: null, nextIndex: startIndex + 1 };
  }

  let index = startIndex;
  let endIndex = startIndex;
  let currentScript: ScriptName | null = null;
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
        if (
          currentScript !== null &&
          character.script !== null &&
          character.script !== currentScript &&
          hasLetter
        ) {
          break;
        }
        currentScript = currentScript ?? character.script;
        hasLetter = true;
      }

      endIndex = index + 1;
      index += 1;
      continue;
    }

    if (
      WORD_JOINERS.has(character.text) &&
      canJoinWord(characters, index, currentScript)
    ) {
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
      isCjk: false,
    },
    nextIndex: Math.max(index, endIndex),
  };
}

function collectTokens(
  text: string,
  mode: ChineseSegmentationMode,
  cjkChunkSize: number,
  semantic: boolean,
): Token[] {
  const characters = scanCharacters(text);
  const tokens: Token[] = [];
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
        semantic,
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

export function tokenizeText(
  text: string,
  options: TokenizeTextOptions = {},
): TextToken[] {
  return collectTokens(
    text,
    options.chineseSegmentation ?? "smart",
    Math.max(2, normalizeInteger(options.cjkChunkSize, DEFAULT_CJK_CHUNK_SIZE)),
    true,
  );
}

function splitToken(token: Token, depth: number): TextSegment[] {
  const characters = Array.from(token.text);
  const countableLength = token.isCjk
    ? characters.length
    : characters.filter((character) => LETTER_PATTERN.test(character) || NUMBER_PATTERN.test(character)).length;
  const primaryLength = token.isCjk
    ? characters.length === 1
      ? 1
      : characters.length === 2
        ? 1
        : Math.max(1, Math.ceil(characters.length * depth))
    : countableLength <= 2
      ? countableLength
      : Math.max(1, Math.ceil(countableLength * depth));

  if (primaryLength === 0) {
    return [];
  }

  let primaryText: string;
  if (token.isCjk) {
    primaryText = characters.slice(0, primaryLength).join("");
  } else {
    let countable = 0;
    const primaryCharacters: string[] = [];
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
  const segments: TextSegment[] = [{
    start: token.start,
    end: primaryEnd,
    kind: "primary",
  }];

  if (primaryEnd < token.end) {
    segments.push({
      start: primaryEnd,
      end: token.end,
      kind: "secondary",
    });
  }

  return segments;
}

function emphasizeWholeToken(token: Token): TextSegment {
  return {
    start: token.start,
    end: token.end,
    kind: "semantic",
  };
}

function fadeSemanticRange(start: number, end: number): TextSegment | null {
  if (end <= start) {
    return null;
  }

  return {
    start,
    end,
    kind: "semantic-secondary",
  };
}

function applySemanticSkipInterval(
  indexes: Set<number>,
  skipInterval: number,
): Set<number> {
  if (skipInterval <= 0) {
    return indexes;
  }

  const kept = new Set<number>();
  [...indexes]
    .sort((left, right) => left - right)
    .forEach((index, selectedIndex) => {
      if (selectedIndex % (skipInterval + 1) === 0) {
        kept.add(index);
      }
    });
  return kept;
}

function buildSemanticSegments(
  text: string,
  tokens: Token[],
  selectedIndexes: Set<number>,
): TextSegment[] {
  const segments: TextSegment[] = [];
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

export function splitText(text: string, options: SplitTextOptions = {}): TextSegment[] {
  if (text.length === 0) {
    return [];
  }

  const depth = clampDepth(options.depth ?? DEFAULT_DEPTH);
  const skipInterval = normalizeInteger(options.skipInterval, 0);
  const cjkChunkSize = Math.max(
    2,
    normalizeInteger(options.cjkChunkSize, DEFAULT_CJK_CHUNK_SIZE),
  );
  const mode = options.chineseSegmentation ?? "smart";
  const emphasisMode: EmphasisMode = options.emphasisMode ?? "semantic";
  const segments: TextSegment[] = [];
  const tokens = collectTokens(text, mode, cjkChunkSize, emphasisMode === "semantic");
  const stride = skipInterval + 1;
  const cachedScores = options.semanticScores
    ?? (() => {
      if (options.semanticSidecar?.blocks) {
        const sidecarKey = createSemanticCacheKey(
          hashTextSync(normalizeSemanticText(text)),
          options.semanticModel ?? options.semanticSidecar.model,
        );
        return getSemanticCacheEntry(options.semanticSidecar.blocks, sidecarKey)?.scores;
      }

      return undefined;
    })();
  const semanticIndexes = emphasisMode === "semantic"
    ? applySemanticSkipInterval(
      selectSemanticTokenIndexes(
        tokens,
        options.semanticDensity ?? 0.25,
        cachedScores,
      ),
      skipInterval,
    )
    : null;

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
