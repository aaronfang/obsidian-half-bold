import type { SplitTextOptions } from "../core/types";

export interface Renderer {
  render(roots: HTMLElement[], options: SplitTextOptions): void;
  clear(): void;
}
