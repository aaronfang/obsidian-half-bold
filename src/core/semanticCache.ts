export const SEMANTIC_CACHE_VERSION = "2";

export interface SemanticCacheEntry {
  version: string;
  textHash: string;
  model: string;
  scores: Array<{
    start: number;
    end: number;
    score: number;
    role?: string;
  }>;
  analyzedAt: number;
}

export type SemanticCacheStore = Record<string, SemanticCacheEntry>;

export interface SemanticSidecar {
  version: string;
  notePath: string;
  model: string;
  analyzedAt: number;
  blocks: Record<string, SemanticCacheEntry>;
  status?: "running" | "completed" | "partial" | "failed";
  blockCount?: number;
  analyzedBlocks?: number;
  failedBlocks?: number;
  lastUpdatedAt?: number;
}

export function createSemanticCacheKey(
  textHash: string,
  model: string,
): string {
  return `${model}:${textHash}`;
}

export function createSemanticSidecarPath(notePath: string): string {
  return `${notePath}.half-bold.semantic.json`;
}

export function getSemanticCacheEntry(
  store: SemanticCacheStore,
  key: string,
): SemanticCacheEntry | null {
  const entry = store[key];
  if (!entry || !entry.version.startsWith(`${SEMANTIC_CACHE_VERSION}:`)) {
    return null;
  }

  return entry;
}

export function hashTextSync(text: string): string {
  let hash = 2166136261;
  for (const char of text) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a-${(hash >>> 0).toString(16)}`;
}

export async function hashText(text: string): Promise<string> {
  return hashTextSync(text);
}
