import type { SemanticScore } from "./types";
import type { SemanticCacheEntry } from "./semanticCache";
import { SEMANTIC_CACHE_VERSION } from "./semanticCache";
import { tokenizeText } from "./textWalker";

export const DEFAULT_OLLAMA_ENDPOINT = "http://127.0.0.1:11434";
export const DEFAULT_OLLAMA_MODEL = "qwen3:8b";
export const SEMANTIC_PROMPT_VERSION = "semantic-v1";
export const MAX_ANALYSIS_CHARS = 18000;
const MAX_RESPONSE_ITEMS = 24;

export type SemanticAnalysisErrorCode = "connection" | "http" | "invalid-json";

export class LocalSemanticAnalysisError extends Error {
  constructor(
    message: string,
    readonly code: SemanticAnalysisErrorCode,
    readonly status?: number,
  ) {
    super(message);
    this.name = "LocalSemanticAnalysisError";
  }
}

export interface SemanticCandidate {
  id: string;
  text: string;
  start: number;
  end: number;
}

export interface LocalSemanticAnalysisInput {
  text: string;
  candidates: SemanticCandidate[];
}

export interface LocalSemanticBatchInput {
  blockId: string;
  text: string;
  candidates: SemanticCandidate[];
}

export function buildSemanticCandidates(
  text: string,
): SemanticCandidate[] {
  return tokenizeText(text).map((token, index) => ({
    id: `t${index}`,
    text: token.text,
    start: token.start,
    end: token.end,
  }));
}

export interface LocalSemanticAnalyzerOptions {
  endpoint: string;
  model: string;
  signal?: AbortSignal;
}

interface OllamaResponse {
  response?: string;
}

interface OllamaScoreItem {
  id?: string;
  score?: number;
  role?: string;
}

interface OllamaScoreResponse {
  items?: OllamaScoreItem[];
}

export async function analyzeWithOllama(
  input: LocalSemanticAnalysisInput,
  options: LocalSemanticAnalyzerOptions,
): Promise<SemanticCacheEntry> {
  const prompt = buildPrompt(input);
  const parsed = await requestOllamaJson(
    prompt,
    options,
    Math.min(4096, Math.max(1024, input.candidates.length * 40)),
    MAX_RESPONSE_ITEMS,
  );
  return buildCacheEntry(input.candidates, parsed, options.model);
}

export async function analyzeBatchWithOllama(
  inputs: LocalSemanticBatchInput[],
  options: LocalSemanticAnalyzerOptions,
): Promise<Map<string, SemanticCacheEntry>> {
  if (inputs.length === 0) {
    return new Map();
  }

  const prompt = buildBatchPrompt(inputs);
  const parsed = await requestOllamaJson(
    prompt,
    options,
    4096,
    Math.min(96, Math.max(MAX_RESPONSE_ITEMS, inputs.length * 12)),
  );
  const result = new Map<string, SemanticCacheEntry>();
  const candidatesById = new Map<string, SemanticCandidate>();
  inputs.forEach((input) => {
    input.candidates.forEach((candidate) => {
      candidatesById.set(`${input.blockId}:${candidate.id}`, candidate);
    });
  });

  const scoresByBlock = new Map<string, SemanticScore[]>();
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
      role: typeof item.role === "string" ? item.role : undefined,
    });
    scoresByBlock.set(blockId, scores);
  }

  for (const input of inputs) {
    result.set(input.blockId, {
      version: `${SEMANTIC_CACHE_VERSION}:${SEMANTIC_PROMPT_VERSION}`,
      textHash: "",
      model: options.model,
      scores: scoresByBlock.get(input.blockId) ?? [],
      analyzedAt: Date.now(),
    });
  }

  return result;
}

async function requestOllamaJson(
  prompt: string,
  options: LocalSemanticAnalyzerOptions,
  numPredict: number,
  maxItems: number,
): Promise<OllamaScoreResponse> {
  let parsed: OllamaScoreResponse | null = null;
  let lastParseError: unknown = null;

  for (let attempt = 0; attempt < 2 && !parsed; attempt += 1) {
    let response: Response;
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
                    role: { type: "string" },
                  },
                  required: ["id", "score"],
                },
              },
            },
            required: ["items"],
          },
          options: {
            temperature: 0,
            num_predict: attempt === 0 ? numPredict : 4096,
          },
          prompt: attempt === 0
            ? prompt
            : `${prompt}\nPrevious output was incomplete. Return a shorter compact JSON response with at most ${maxItems} items.`,
        }),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new LocalSemanticAnalysisError(
        `无法连接 Ollama（${options.endpoint}）。请确认 Ollama 正在运行。${message ? ` ${message}` : ""}`,
        "connection",
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new LocalSemanticAnalysisError(
        `Ollama 请求失败：HTTP ${response.status}${detail ? `，${detail.slice(0, 160)}` : ""}`,
        "http",
        response.status,
      );
    }

    const payload = await response.json() as OllamaResponse;
    try {
      parsed = parseResponse(payload.response ?? "");
    } catch (error) {
      lastParseError = error;
    }
  }

  if (!parsed) {
    const detail = lastParseError instanceof Error ? lastParseError.message : "未知 JSON 错误";
    throw new LocalSemanticAnalysisError(
      `Ollama 返回的 JSON 不完整或无效：${detail}`,
      "invalid-json",
    );
  }

  return parsed;
}

function buildCacheEntry(
  candidates: SemanticCandidate[],
  parsed: OllamaScoreResponse,
  model: string,
): SemanticCacheEntry {
  const candidatesById = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const scores: SemanticScore[] = [];

  for (const item of parsed.items ?? []) {
    if (!item.id || !candidatesById.has(item.id)) {
      continue;
    }

    const candidate = candidatesById.get(item.id);
    const score = Number(item.score);
    if (!candidate || !Number.isFinite(score)) {
      continue;
    }

    scores.push({
      start: candidate.start,
      end: candidate.end,
      score: Math.min(1, Math.max(0, score)),
      role: typeof item.role === "string" ? item.role : undefined,
    });
  }

  return {
    version: `${SEMANTIC_CACHE_VERSION}:${SEMANTIC_PROMPT_VERSION}`,
    textHash: "",
    model,
    scores,
    analyzedAt: Date.now(),
  };
}

export function buildPrompt(input: LocalSemanticAnalysisInput): string {
  const passage = input.text.length > MAX_ANALYSIS_CHARS
    ? input.text.slice(0, MAX_ANALYSIS_CHARS)
    : input.text;
  const candidates = input.candidates.map((candidate) => ({
    id: candidate.id,
    text: candidate.text,
  }));

  return [
    "You are a reading-assistance semantic emphasis ranker.",
    "Return JSON only in the form {\"items\":[{\"id\":\"...\",\"score\":0.0,\"role\":\"...\"}]} .",
    "Score candidate words or phrases by how useful they are for quickly understanding the passage.",
    "Prefer technical terms, named entities, concepts, actions, important nouns and longer meaningful phrases.",
    "Avoid stopwords, pronouns, conjunctions, generic auxiliary words, punctuation and pure numbers.",
    `Do not invent IDs. Return at most ${MAX_RESPONSE_ITEMS} items. Omit candidates with scores below 0.45. Scores must be between 0 and 1.`,
    "",
    `Passage: ${passage}`,
    `Candidates: ${JSON.stringify(candidates)}`,
  ].join("\n");
}

export function buildBatchPrompt(inputs: LocalSemanticBatchInput[]): string {
  const passages = inputs.map((input) => ({
    block: input.blockId,
    text: input.text,
    candidates: input.candidates.map((candidate) => ({
      id: `${input.blockId}:${candidate.id}`,
      text: candidate.text,
    })),
  }));

  return [
    "You are a reading-assistance semantic emphasis ranker.",
    "Return JSON only: {\"items\":[{\"id\":\"blockId:candidateId\",\"score\":0.0,\"role\":\"...\"}]} .",
    "Rank candidates independently inside each block.",
    "Prefer technical terms, named entities, concepts, actions, important nouns and meaningful phrases.",
    "Avoid stopwords, pronouns, conjunctions, generic auxiliary words, punctuation and pure numbers.",
    "Return at most 12 items per block. Omit candidates with scores below 0.45.",
    "Do not invent IDs. Scores must be between 0 and 1.",
    "",
    `Blocks: ${JSON.stringify(passages)}`,
  ].join("\n");
}

function parseResponse(response: string): OllamaScoreResponse {
  const trimmed = response.trim();
  if (!trimmed) {
    return { items: [] };
  }

  try {
    return JSON.parse(trimmed) as OllamaScoreResponse;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) {
      throw new Error("Ollama returned invalid JSON");
    }

    return JSON.parse(trimmed.slice(start, end + 1)) as OllamaScoreResponse;
  }
}
