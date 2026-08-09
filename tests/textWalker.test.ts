import { describe, expect, it } from "vitest";
import { splitText } from "../src/core/textWalker";

describe("splitText", () => {
  it("emphasizes the first part of English words", () => {
    expect(splitText("Hello world!", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 5, kind: "secondary" },
      { start: 6, end: 9, kind: "primary" },
      { start: 9, end: 11, kind: "secondary" },
    ]);
  });

  it("keeps one- and two-letter words fully emphasized", () => {
    expect(splitText("I am OK", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 1, kind: "primary" },
      { start: 2, end: 4, kind: "primary" },
      { start: 5, end: 7, kind: "primary" },
    ]);
  });

  it("groups Chinese words into larger reading units in smart mode", () => {
    expect(splitText("视频讲解Codex的基础应用教程", {
      depth: 0.6,
      emphasisMode: "classic",
    })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 4, kind: "secondary" },
      { start: 4, end: 7, kind: "primary" },
      { start: 7, end: 9, kind: "secondary" },
      { start: 9, end: 11, kind: "primary" },
      { start: 11, end: 12, kind: "secondary" },
      { start: 12, end: 15, kind: "primary" },
      { start: 15, end: 16, kind: "secondary" },
    ]);
  });

  it("groups adjacent single Chinese characters into a reading unit", () => {
    expect(splitText("我与你", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 2, kind: "primary" },
      { start: 2, end: 3, kind: "secondary" },
    ]);
  });

  it("keeps a fixed four-character fallback available", () => {
    expect(splitText("这是一个中文阅读测试。", {
      depth: 0.6,
      chineseSegmentation: "fixed",
      emphasisMode: "classic",
    })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 4, kind: "secondary" },
      { start: 4, end: 7, kind: "primary" },
      { start: 7, end: 8, kind: "secondary" },
      { start: 8, end: 9, kind: "primary" },
      { start: 9, end: 10, kind: "secondary" },
    ]);
  });

  it("does not emphasize numbers or punctuation", () => {
    expect(splitText("Version 2.0!", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 5, kind: "primary" },
      { start: 5, end: 7, kind: "secondary" },
    ]);
  });

  it("skips every other word when skipInterval is one", () => {
    expect(splitText("one two three", {
      depth: 0.6,
      skipInterval: 1,
      emphasisMode: "classic",
    })).toEqual([
      { start: 0, end: 2, kind: "primary" },
      { start: 2, end: 3, kind: "secondary" },
      { start: 8, end: 11, kind: "primary" },
      { start: 11, end: 13, kind: "secondary" },
    ]);
  });

  it("keeps producing segments at the end of a long article", () => {
    const text = "reading ".repeat(5000) + "end";
    const segments = splitText(text, { depth: 0.6, emphasisMode: "classic" });

    expect(segments.length).toBeGreaterThan(5000);
    expect(segments.at(-1)?.end).toBe(text.length);
  });

  it("handles accented Latin letters as one word", () => {
    expect(splitText("Café naïve", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 4, kind: "secondary" },
      { start: 5, end: 8, kind: "primary" },
      { start: 8, end: 10, kind: "secondary" },
    ]);
  });

  it("keeps Han and Latin runs separate in mixed text", () => {
    expect(splitText("AI驱动", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 2, kind: "primary" },
      { start: 2, end: 3, kind: "primary" },
      { start: 3, end: 4, kind: "secondary" },
    ]);
  });

  it("keeps contractions and hyphenated alphanumeric words together", () => {
    expect(splitText("can't GPT-4", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 5, kind: "secondary" },
      { start: 6, end: 9, kind: "primary" },
      { start: 9, end: 11, kind: "secondary" },
    ]);
  });

  it("keeps offsets correct for astral characters before a word", () => {
    expect(splitText("😀 Hello", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 3, end: 6, kind: "primary" },
      { start: 6, end: 8, kind: "secondary" },
    ]);
  });

  it("does not split a mixed Han-Latin identifier into one word", () => {
    expect(splitText("Codex驱动", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 5, kind: "secondary" },
      { start: 5, end: 6, kind: "primary" },
      { start: 6, end: 7, kind: "secondary" },
    ]);
  });

  it("keeps digits attached to an alphanumeric word", () => {
    expect(splitText("GPT-4 v2.0", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 5, kind: "secondary" },
      { start: 6, end: 8, kind: "primary" },
      { start: 8, end: 10, kind: "secondary" },
    ]);
  });

  it("keeps script-specific words separate while preserving their accents", () => {
    expect(splitText("русский Ελλάδα", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 5, kind: "primary" },
      { start: 5, end: 7, kind: "secondary" },
      { start: 8, end: 12, kind: "primary" },
      { start: 12, end: 14, kind: "secondary" },
    ]);
  });

  it("does not emphasize pure numbers or symbols", () => {
    expect(splitText("123 C++ foo_bar", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 4, end: 5, kind: "primary" },
      { start: 8, end: 10, kind: "primary" },
      { start: 10, end: 11, kind: "secondary" },
      { start: 12, end: 14, kind: "primary" },
      { start: 14, end: 15, kind: "secondary" },
    ]);
  });

  it("keeps adjacent punctuation outside word ranges", () => {
    expect(splitText("Hello—world", { depth: 0.6, emphasisMode: "classic" })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 5, kind: "secondary" },
      { start: 6, end: 9, kind: "primary" },
      { start: 9, end: 11, kind: "secondary" },
    ]);
  });

  it("uses semantic emphasis for technical terms instead of every word", () => {
    expect(splitText("The API helps build a React plugin for Obsidian", {
      depth: 0.35,
      emphasisMode: "semantic",
      semanticDensity: 0.3,
    })).toEqual([
      { start: 0, end: 3, kind: "semantic-secondary" },
      { start: 3, end: 4, kind: "semantic-secondary" },
      { start: 4, end: 7, kind: "semantic" },
      { start: 7, end: 8, kind: "semantic-secondary" },
      { start: 8, end: 13, kind: "semantic-secondary" },
      { start: 13, end: 14, kind: "semantic-secondary" },
      { start: 14, end: 19, kind: "semantic-secondary" },
      { start: 19, end: 20, kind: "semantic-secondary" },
      { start: 20, end: 21, kind: "semantic-secondary" },
      { start: 21, end: 22, kind: "semantic-secondary" },
      { start: 22, end: 27, kind: "semantic" },
      { start: 27, end: 28, kind: "semantic-secondary" },
      { start: 28, end: 34, kind: "semantic-secondary" },
      { start: 34, end: 35, kind: "semantic-secondary" },
      { start: 35, end: 38, kind: "semantic-secondary" },
      { start: 38, end: 39, kind: "semantic-secondary" },
      { start: 39, end: 47, kind: "semantic" },
    ]);
  });

  it("uses faded semantic-secondary ranges for non-selected words", () => {
    expect(splitText("The API helps", {
      emphasisMode: "semantic",
      semanticDensity: 0.4,
    })).toEqual([
      { start: 0, end: 3, kind: "semantic-secondary" },
      { start: 3, end: 4, kind: "semantic-secondary" },
      { start: 4, end: 7, kind: "semantic" },
      { start: 7, end: 8, kind: "semantic-secondary" },
      { start: 8, end: 13, kind: "semantic-secondary" },
    ]);
  });

  it("does not emphasize a Chinese stopword-only sentence in semantic mode", () => {
    expect(splitText("的是", {
      emphasisMode: "semantic",
      semanticDensity: 0.5,
    })).toEqual([
      { start: 0, end: 2, kind: "semantic-secondary" },
    ]);
  });

  it("selects fewer semantic highlights as density decreases", () => {
    const segments = splitText("alpha beta gamma delta epsilon", {
      depth: 0.35,
      emphasisMode: "semantic",
      semanticDensity: 0.2,
    });

    expect(segments).toEqual([
      { start: 0, end: 5, kind: "semantic" },
      { start: 5, end: 6, kind: "semantic-secondary" },
      { start: 6, end: 10, kind: "semantic-secondary" },
      { start: 10, end: 11, kind: "semantic-secondary" },
      { start: 11, end: 16, kind: "semantic-secondary" },
      { start: 16, end: 17, kind: "semantic-secondary" },
      { start: 17, end: 22, kind: "semantic-secondary" },
      { start: 22, end: 23, kind: "semantic-secondary" },
      { start: 23, end: 30, kind: "semantic-secondary" },
    ]);
  });
});
