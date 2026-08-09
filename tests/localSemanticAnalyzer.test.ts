import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyzeWithOllama,
  buildSemanticCandidates,
} from "../src/core/localSemanticAnalyzer";

describe("analyzeWithOllama", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("retries a truncated JSON response and returns validated candidate scores", async () => {
    const text = "Vibe Coding helps build software.";
    const candidates = buildSemanticCandidates(text);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        response: "{\"items\":[{\"id\":\"t0\",\"score\":0.9}",
      }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        response: JSON.stringify({
          items: [
            { id: "t0", score: 0.9, role: "concept" },
            { id: "unknown", score: 1 },
            { id: "t1", score: 0.7, role: "concept" },
          ],
        }),
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await analyzeWithOllama(
      { text, candidates },
      { endpoint: "http://127.0.0.1:11434", model: "qwen3:8b" },
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.scores).toEqual([
      { start: candidates[0].start, end: candidates[0].end, score: 0.9, role: "concept" },
      { start: candidates[1].start, end: candidates[1].end, score: 0.7, role: "concept" },
    ]);
  });

  it("reports an HTTP error without hiding the status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("model not found", { status: 404 }),
    ));

    await expect(analyzeWithOllama(
      { text: "API", candidates: buildSemanticCandidates("API") },
      { endpoint: "http://127.0.0.1:11434", model: "missing:model" },
    )).rejects.toThrow("HTTP 404");
  });
});
