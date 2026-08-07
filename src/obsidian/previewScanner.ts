import type { Workspace } from "obsidian";

interface PreviewViewLike {
  contentEl?: HTMLElement;
  getMode?: () => string;
}

export function getReadingViewRoots(workspace: Workspace): HTMLElement[] {
  const roots: HTMLElement[] = [];

  for (const leaf of workspace.getLeavesOfType("markdown")) {
    const view = leaf.view as unknown as PreviewViewLike;
    if (view.getMode?.() !== "preview" || !view.contentEl) {
      continue;
    }

    const root = view.contentEl.querySelector<HTMLElement>(".markdown-preview-view") ?? view.contentEl;
    if (!roots.includes(root)) {
      roots.push(root);
    }
  }

  return roots;
}
