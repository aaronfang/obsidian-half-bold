export type SegmentKind = "primary" | "secondary" | "semantic" | "semantic-secondary";
export type ChineseSegmentationMode = "smart" | "fixed";
export type EmphasisMode = "semantic" | "classic";

export interface TextSegment {
  start: number;
  end: number;
  kind: SegmentKind;
}

export interface TextToken {
  start: number;
  end: number;
  text: string;
  isCjk: boolean;
}

export interface SemanticScore {
  start: number;
  end: number;
  score: number;
  role?: string;
}

export interface SplitTextOptions {
  depth?: number;
  skipInterval?: number;
  cjkChunkSize?: number;
  chineseSegmentation?: ChineseSegmentationMode;
  emphasisMode?: EmphasisMode;
  semanticDensity?: number;
  semanticScores?: SemanticScore[];
  semanticModel?: string;
  semanticSidecar?: {
    version: string;
    notePath: string;
    model: string;
    analyzedAt: number;
    blocks: Record<string, {
      version: string;
      textHash: string;
      model: string;
      scores: SemanticScore[];
      analyzedAt: number;
    }>;
    status?: "running" | "completed" | "partial" | "failed";
    blockCount?: number;
    analyzedBlocks?: number;
    failedBlocks?: number;
    lastUpdatedAt?: number;
  };
}
