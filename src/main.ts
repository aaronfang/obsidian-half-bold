import { EventRef, Notice, Plugin } from "obsidian";
import { getPreferredRenderMode } from "./compatibility";
import type { SplitTextOptions } from "./core/types";
import { getReadingViewRoots } from "./obsidian/previewScanner";
import { ClassicRenderer } from "./renderers/classicRenderer";
import { HighlightRenderer, supportsHighlightApi } from "./renderers/highlightRenderer";
import type { Renderer } from "./renderers/renderer";
import {
  DEFAULT_SETTINGS,
  HalfBoldSettingTab,
  type HalfBoldSettings,
  type SettingsController,
} from "./settings";

declare const __HALF_BOLD_STYLES__: string;

export default class HalfBoldPlugin extends Plugin implements SettingsController {
  settings: HalfBoldSettings = { ...DEFAULT_SETTINGS };

  private readonly highlightRenderer = new HighlightRenderer();
  private readonly classicRenderer = new ClassicRenderer();
  private activeRenderer: Renderer | null = null;
  private renderTimer: number | null = null;
  private previewObserver: MutationObserver | null = null;
  private hasShownFallbackNotice = false;

  async onload(): Promise<void> {
    const storedData = await this.loadData();
    this.settings = normalizeSettings(storedData);
    this.addStyle();
    this.applyCssVariables();

    this.addRibbonIcon("bold", "切换 Half Bold / Toggle Half Bold", () => {
      void this.toggleEnabled();
    });

    this.addCommand({
      id: "toggle-half-bold",
      name: "切换 Half Bold / Toggle Half Bold",
      callback: () => {
        void this.toggleEnabled();
      },
    });

    this.addCommand({
      id: "refresh-half-bold",
      name: "刷新 Half Bold / Refresh Half Bold",
      callback: () => this.refreshRendering(),
    });

    this.addSettingTab(new HalfBoldSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.scheduleRender()));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.scheduleRender()));
    const previewRenderEvents = this.app.workspace as unknown as {
      on(name: "markdown-preview-render", callback: () => void): EventRef;
    };
    this.registerEvent(previewRenderEvents.on("markdown-preview-render", () => this.scheduleRender()));
    this.registerMarkdownPostProcessor(() => {
      if (this.settings.enabled) {
        this.scheduleRender();
      }
    });
    this.scheduleRender();
  }

  onunload(): void {
    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
      this.renderTimer = null;
    }

    this.previewObserver?.disconnect();
    this.previewObserver = null;
    this.activeRenderer?.clear();
    this.highlightRenderer.clear();
    this.classicRenderer.clear();
    this.removeStyle();
    this.clearCssVariables();
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
    this.applyCssVariables();
  }

  refreshRendering(): void {
    this.applyCssVariables();
    this.scheduleRender();
  }

  private async toggleEnabled(): Promise<void> {
    this.settings.enabled = !this.settings.enabled;
    await this.saveSettings();
    this.refreshRendering();
    new Notice(this.settings.enabled
      ? "Half Bold 已启用 / enabled"
      : "Half Bold 已关闭 / disabled");
  }

  private scheduleRender(): void {
    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
    }

    this.renderTimer = window.setTimeout(() => {
      this.renderTimer = null;
      this.renderCurrentViews();
    }, 80);
  }

  private renderCurrentViews(): void {
    this.previewObserver?.disconnect();
    this.previewObserver = null;
    this.activeRenderer?.clear();
    this.activeRenderer = null;

    if (!this.settings.enabled) {
      return;
    }

    const roots = getReadingViewRoots(this.app.workspace);
    if (roots.length === 0) {
      return;
    }

    let renderMode = getPreferredRenderMode(this.settings.renderMode);
    if (this.settings.renderMode === "modern" && !supportsHighlightApi()) {
      renderMode = "classic";
      if (!this.hasShownFallbackNotice) {
        new Notice("当前 Obsidian 不支持 CSS Highlight，已切换兼容模式。/");
        this.hasShownFallbackNotice = true;
      }
    }

    const renderer = renderMode === "modern" ? this.highlightRenderer : this.classicRenderer;
    renderer.render(roots, this.getSplitOptions());
    this.activeRenderer = renderer;

    if (renderMode === "modern") {
      this.observePreviewRoots(roots);
    }
  }

  private observePreviewRoots(roots: HTMLElement[]): void {
    if (typeof MutationObserver === "undefined") {
      return;
    }

    this.previewObserver = new MutationObserver(() => this.scheduleRender());
    for (const root of roots) {
      this.previewObserver.observe(root, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    }
  }

  private getSplitOptions(): SplitTextOptions {
    return {
      depth: this.settings.highlightDepth,
      skipInterval: this.settings.skipInterval,
      cjkChunkSize: 4,
      chineseSegmentation: this.settings.chineseSegmentation,
    };
  }

  private applyCssVariables(): void {
    const root = document.documentElement;
    const shadowRadius = Math.min(0.1, Math.max(0.01, this.settings.saccadeBoldness * 0.02));
    const strokeWidth = Math.min(0.06, Math.max(0.012, this.settings.saccadeBoldness * 0.012));
    root.style.setProperty("--half-bold-faded-opacity", String(this.settings.fadedOpacity));
    root.style.setProperty("--half-bold-primary-weight", String(400 + this.settings.saccadeBoldness * 100));
    root.style.setProperty("--half-bold-stroke-width", `${strokeWidth}em`);
    root.style.setProperty("--half-bold-ink-shadow", `0 0 ${shadowRadius}em currentColor`);
  }

  private clearCssVariables(): void {
    const root = document.documentElement;
    root.style.removeProperty("--half-bold-faded-opacity");
    root.style.removeProperty("--half-bold-primary-weight");
    root.style.removeProperty("--half-bold-stroke-width");
    root.style.removeProperty("--half-bold-ink-shadow");
  }

  private addStyle(): void {
    const style = document.createElement("style");
    style.id = "half-bold-styles";
    style.textContent = __HALF_BOLD_STYLES__;
    document.head.appendChild(style);
    this.register(() => style.remove());
  }

  private removeStyle(): void {
    document.getElementById("half-bold-styles")?.remove();
  }
}

function normalizeSettings(data: unknown): HalfBoldSettings {
  const stored = data && typeof data === "object"
    ? data as Partial<HalfBoldSettings>
    : {};

  return {
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : DEFAULT_SETTINGS.enabled,
    highlightDepth: clampNumber(stored.highlightDepth, 0.1, 1, DEFAULT_SETTINGS.highlightDepth),
    fadedOpacity: clampNumber(stored.fadedOpacity, 0.1, 1, DEFAULT_SETTINGS.fadedOpacity),
    saccadeBoldness: clampNumber(stored.saccadeBoldness, 1, 5, DEFAULT_SETTINGS.saccadeBoldness),
    skipInterval: clampNumber(stored.skipInterval, 0, 5, DEFAULT_SETTINGS.skipInterval),
    renderMode: stored.renderMode === "modern" || stored.renderMode === "classic"
      ? stored.renderMode
      : DEFAULT_SETTINGS.renderMode,
    chineseSegmentation: stored.chineseSegmentation === "fixed" ? "fixed" : "smart",
  };
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, value));
}
