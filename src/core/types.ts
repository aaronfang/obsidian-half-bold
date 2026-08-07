export type SegmentKind = "primary" | "secondary";
export type ChineseSegmentationMode = "smart" | "fixed";

export interface TextSegment {
  start: number;
  end: number;
  kind: SegmentKind;
}

export interface SplitTextOptions {
  depth?: number;
  skipInterval?: number;
  cjkChunkSize?: number;
  chineseSegmentation?: ChineseSegmentationMode;
}
