import { describe, expect, it } from "vitest";
import { splitText } from "../src/core/textWalker";

describe("splitText", () => {
  it("emphasizes the first part of English words", () => {
    expect(splitText("Hello world!", { depth: 0.6 })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 5, kind: "secondary" },
      { start: 6, end: 9, kind: "primary" },
      { start: 9, end: 11, kind: "secondary" },
    ]);
  });

  it("keeps one- and two-letter words fully emphasized", () => {
    expect(splitText("I am OK", { depth: 0.6 })).toEqual([
      { start: 0, end: 1, kind: "primary" },
      { start: 2, end: 4, kind: "primary" },
      { start: 5, end: 7, kind: "primary" },
    ]);
  });

  it("groups Chinese words into larger reading units in smart mode", () => {
    expect(splitText("视频讲解Codex的基础应用教程", { depth: 0.6 })).toEqual([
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
    expect(splitText("我与你", { depth: 0.6 })).toEqual([
      { start: 0, end: 2, kind: "primary" },
      { start: 2, end: 3, kind: "secondary" },
    ]);
  });

  it("keeps a fixed four-character fallback available", () => {
    expect(splitText("这是一个中文阅读测试。", {
      depth: 0.6,
      chineseSegmentation: "fixed",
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
    expect(splitText("Version 2.0!", { depth: 0.6 })).toEqual([
      { start: 0, end: 5, kind: "primary" },
      { start: 5, end: 7, kind: "secondary" },
    ]);
  });

  it("skips every other word when skipInterval is one", () => {
    expect(splitText("one two three", { depth: 0.6, skipInterval: 1 })).toEqual([
      { start: 0, end: 2, kind: "primary" },
      { start: 2, end: 3, kind: "secondary" },
      { start: 8, end: 11, kind: "primary" },
      { start: 11, end: 13, kind: "secondary" },
    ]);
  });

  it("keeps producing segments at the end of a long article", () => {
    const text = "reading ".repeat(5000) + "end";
    const segments = splitText(text, { depth: 0.6 });

    expect(segments.length).toBeGreaterThan(5000);
    expect(segments.at(-1)?.end).toBe(text.length);
  });

  it("handles accented Latin letters as one word", () => {
    expect(splitText("Café naïve", { depth: 0.6 })).toEqual([
      { start: 0, end: 3, kind: "primary" },
      { start: 3, end: 4, kind: "secondary" },
      { start: 5, end: 8, kind: "primary" },
      { start: 8, end: 10, kind: "secondary" },
    ]);
  });
});
