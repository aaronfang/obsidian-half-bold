import { EventRef, Menu, Notice, Plugin, TFile, normalizePath } from "obsidian";
import { getPreferredRenderMode } from "./compatibility";
import type { SplitTextOptions } from "./core/types";
import {
  analyzeBatchWithOllama,
  buildSemanticCandidates,
  DEFAULT_OLLAMA_ENDPOINT,
  DEFAULT_OLLAMA_MODEL,
} from "./core/localSemanticAnalyzer";
import {
  createSemanticCacheKey,
  createSemanticSidecarPath,
  hashText,
} from "./core/semanticCache";
import type { SemanticSidecar } from "./core/semanticCache";
import { normalizeSemanticText } from "./core/semanticText";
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
  private analysisInProgress = false;
  private analysisProgressNotice: Notice | null = null;
  private readonly loadedSemanticSidecars = new Map<string, SemanticSidecar>();
  private analysisStatusEl: HTMLElement | null = null;

  async onload(): Promise<void> {
    const storedData = await this.loadData();
    this.settings = normalizeSettings(storedData);
    if (
      storedData
      && typeof storedData === "object"
      && "semanticCache" in storedData
    ) {
      await this.saveData(this.settings);
    }
    this.addStyle();
    this.applyCssVariables();
    this.analysisStatusEl = this.addStatusBarItem();
    this.analysisStatusEl.setText("Half Bold: ready");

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

    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (!(file instanceof TFile) || file.extension !== "md") {
        return;
      }

      menu.addItem((item) => {
        item
          .setTitle("分析文章语义 / Analyze semantic emphasis")
          .setIcon("brain")
          .onClick(() => {
            void this.analyzeFile(file);
          });
      });
    }));

    this.addSettingTab(new HalfBoldSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
      void this.loadSemanticSidecarForActiveFile();
      this.scheduleRender();
    }));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.scheduleRender()));
    this.registerEvent(this.app.vault.on("modify", (file) => {
      if (file instanceof TFile && file.path.endsWith(".half-bold.semantic.json")) {
        void this.loadSemanticSidecarForActiveFile();
      }
    }));
    this.registerEvent(this.app.vault.on("delete", (file) => {
      if (file.path.endsWith(".half-bold.semantic.json")) {
        this.loadedSemanticSidecars.delete(
          file.path.replace(/\.half-bold\.semantic\.json$/u, ""),
        );
        this.scheduleRender();
      }
    }));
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
    void this.loadSemanticSidecarForActiveFile();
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
      emphasisMode: this.settings.emphasisMode,
      semanticDensity: this.settings.semanticDensity,
      semanticModel: this.settings.ollamaModel,
      semanticSidecar: this.getCurrentSemanticSidecar(),
    };
  }

  private getCurrentSemanticSidecar(): SemanticSidecar | undefined {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      return undefined;
    }

    return this.loadedSemanticSidecars.get(file.path);
  }

  private async loadSemanticSidecarForActiveFile(): Promise<void> {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      return;
    }

    const sidecarPath = normalizePath(createSemanticSidecarPath(file.path));
    const sidecar = this.app.vault.getAbstractFileByPath(sidecarPath);
    if (!(sidecar instanceof TFile)) {
      this.loadedSemanticSidecars.delete(file.path);
      this.scheduleRender();
      return;
    }

    try {
      const raw = await this.app.vault.cachedRead(sidecar);
      const parsed = JSON.parse(raw) as SemanticSidecar;
      if (parsed.notePath === file.path) {
        this.loadedSemanticSidecars.set(file.path, parsed);
      }
    } catch {
      this.loadedSemanticSidecars.delete(file.path);
    }
    this.scheduleRender();
  }

  private async analyzeFile(file: TFile): Promise<void> {
    if (this.analysisInProgress) {
      new Notice("语义分析正在进行中，请稍候。");
      return;
    }

    this.settings.semanticProvider = "ollama";
    await this.saveSettings();

    const source = await this.app.vault.cachedRead(file);
    const blocks = extractMarkdownBlocks(source);

    if (blocks.length === 0) {
      new Notice(`文章“${file.basename}”没有可分析的文字段落。`);
      return;
    }

    const model = this.settings.ollamaModel || DEFAULT_OLLAMA_MODEL;
    const endpoint = this.settings.ollamaEndpoint || DEFAULT_OLLAMA_ENDPOINT;
    const sidecarPath = normalizePath(createSemanticSidecarPath(file.path));
    const existingSidecar = this.app.vault.getAbstractFileByPath(sidecarPath);
    let sidecar: SemanticSidecar = existingSidecar instanceof TFile
      ? await this.readSidecar(existingSidecar, file.path, model)
      : {
        version: "2",
        notePath: file.path,
        model,
        analyzedAt: Date.now(),
        blocks: {},
      };
    sidecar.status = "running";
    sidecar.blockCount = blocks.length;
    sidecar.lastUpdatedAt = Date.now();
    await this.writeSidecar(sidecarPath, sidecar);
    this.loadedSemanticSidecars.set(file.path, sidecar);
    let analyzed = 0;
    let skipped = 0;
    let failed = 0;
    const failures: string[] = [];
    this.analysisInProgress = true;
    this.analysisStatusEl?.setText(`Half Bold: analyzing ${file.basename}`);

    try {
      this.updateAnalysisProgress(0, blocks.length, 0, 0, 0);
      const pending: Array<{
        index: number;
        text: string;
        normalizedText: string;
        textHash: string;
        key: string;
        candidates: ReturnType<typeof buildSemanticCandidates>;
      }> = [];

      for (let index = 0; index < blocks.length; index += 1) {
        const text = blocks[index];
        const normalizedText = normalizeSemanticText(text);
        const textHash = await hashText(normalizedText);
        const key = createSemanticCacheKey(textHash, model);
        if (sidecar.blocks[key]) {
          skipped += 1;
          this.updateAnalysisProgress(index + 1, blocks.length, analyzed, skipped, failed);
          continue;
        }

        const candidates = buildSemanticCandidates(normalizedText);
        if (candidates.length === 0) {
          skipped += 1;
          this.updateAnalysisProgress(index + 1, blocks.length, analyzed, skipped, failed);
          continue;
        }

        pending.push({ index, text, normalizedText, textHash, key, candidates });
      }

      const batchSize = 6;
      for (let start = 0; start < pending.length; start += batchSize) {
        const batch = pending.slice(start, start + batchSize);
        try {
          const entries = await analyzeBatchWithOllama(
            batch.map((item) => ({
              blockId: `b${item.index}`,
              text: item.normalizedText,
              candidates: item.candidates,
            })),
            { endpoint, model },
          );
          for (const item of batch) {
            const entry = entries.get(`b${item.index}`);
            if (!entry) {
              failed += 1;
              failures.push(`第 ${item.index + 1} 段：批量响应缺少结果`);
              continue;
            }
            entry.textHash = item.textHash;
            sidecar.blocks[item.key] = entry;
            analyzed += 1;
          }
        } catch (error) {
          failed += batch.length;
          const firstIndex = batch[0]?.index ?? 0;
          const lastIndex = batch[batch.length - 1]?.index ?? firstIndex;
          failures.push(`第 ${firstIndex + 1}-${lastIndex + 1} 段：${formatAnalysisError(error)}`);
        }

        sidecar.analyzedAt = Date.now();
        sidecar.analyzedBlocks = analyzed;
        sidecar.failedBlocks = failed;
        sidecar.lastUpdatedAt = Date.now();
        await this.writeSidecar(sidecarPath, sidecar);
        this.loadedSemanticSidecars.set(file.path, sidecar);
        const lastCompleted = batch[batch.length - 1]?.index ?? blocks.length - 1;
        this.updateAnalysisProgress(
          Math.min(blocks.length, lastCompleted + 1),
          blocks.length,
          analyzed,
          skipped,
          failed,
        );
        if (this.app.workspace.getActiveFile()?.path === file.path) {
          this.scheduleRender();
        }
      }

      await this.writeSidecar(sidecarPath, sidecar);
      this.loadedSemanticSidecars.set(file.path, sidecar);
      await this.saveSettings();
      this.refreshRendering();
      this.finishAnalysisProgress();
      sidecar.status = failed > 0 ? "partial" : "completed";
      sidecar.analyzedBlocks = analyzed;
      sidecar.failedBlocks = failed;
      sidecar.lastUpdatedAt = Date.now();
      await this.writeSidecar(sidecarPath, sidecar);
      this.loadedSemanticSidecars.set(file.path, sidecar);
      this.showSemanticAppliedStatus(file, sidecar);
      if (failed > 0) {
        new Notice(
          `“${file.basename}”分析完成，但有 ${failed} 段失败。新增 ${analyzed}，复用 ${skipped}。\n${failures.slice(0, 2).join("\n")}`,
          10000,
        );
      } else {
        new Notice(`“${file.basename}”分析完成：新增 ${analyzed} 个段落缓存，复用 ${skipped} 个缓存。`);
      }
    } catch (error) {
      sidecar.status = "failed";
      sidecar.failedBlocks = failed + 1;
      sidecar.lastUpdatedAt = Date.now();
      await this.writeSidecar(sidecarPath, sidecar).catch(() => undefined);
      this.loadedSemanticSidecars.set(file.path, sidecar);
      this.finishAnalysisProgress();
      new Notice(`Ollama 分析失败：${formatAnalysisError(error)}`);
    } finally {
      this.analysisInProgress = false;
      this.analysisStatusEl?.setText("Half Bold: ready");
    }
  }

  private updateAnalysisProgress(
    completed: number,
    total: number,
    analyzed: number,
    skipped: number,
    failed: number,
  ): void {
    const percentage = total === 0 ? 100 : Math.round((completed / total) * 100);
    const message = `正在分析文章语义… ${completed}/${total}（${percentage}%）\n新增 ${analyzed}，缓存 ${skipped}，失败 ${failed}`;
    if (this.analysisProgressNotice) {
      this.analysisProgressNotice.setMessage(message);
      return;
    }

    this.analysisProgressNotice = new Notice(message, 0);
  }

  private finishAnalysisProgress(): void {
    this.analysisProgressNotice?.hide();
    this.analysisProgressNotice = null;
  }

  private showSemanticAppliedStatus(file: TFile, sidecar: SemanticSidecar): void {
    if (this.app.workspace.getActiveFile()?.path !== file.path) {
      return;
    }

    const applied = Object.keys(sidecar.blocks).length;
    new Notice(
      `语义强调已应用：${applied} 个段落缓存，${sidecar.failedBlocks ?? 0} 个段落失败。`,
      5000,
    );
  }

  private async readSidecar(
    file: TFile,
    notePath: string,
    model: string,
  ): Promise<SemanticSidecar> {
    try {
      const parsed = JSON.parse(await this.app.vault.cachedRead(file)) as SemanticSidecar;
      if (parsed.notePath === notePath && parsed.model === model && parsed.blocks) {
        return parsed;
      }
    } catch {
      // Recreate a corrupt or outdated sidecar below.
    }

    return {
      version: "2",
      notePath,
      model,
      analyzedAt: Date.now(),
      blocks: {},
    };
  }

  private async writeSidecar(path: string, sidecar: SemanticSidecar): Promise<void> {
    const payload = JSON.stringify(sidecar);
    const existing = this.app.vault.getAbstractFileByPath(path);
    if (existing instanceof TFile) {
      await this.app.vault.modify(existing, payload);
    } else {
      await this.app.vault.create(path, payload);
    }
  }

  private applyCssVariables(): void {
    const root = document.documentElement;
    const intensity = Math.min(5, Math.max(1, Math.round(this.settings.saccadeBoldness)));
    const primaryWeight = 400 + intensity * 100;
    const strokeWidth = [0.003, 0.006, 0.01, 0.016, 0.024][intensity - 1];
    const shadowRadius = [0.01, 0.016, 0.024, 0.034, 0.048][intensity - 1];
    const semanticShadow = [0.008, 0.012, 0.016, 0.022, 0.03][intensity - 1];
    root.style.setProperty("--half-bold-faded-opacity", String(this.settings.fadedOpacity));
    root.style.setProperty("--half-bold-primary-weight", String(primaryWeight));
    root.style.setProperty("--half-bold-stroke-width", `${strokeWidth}em`);
    root.style.setProperty("--half-bold-ink-shadow", `0 0 ${shadowRadius}em currentColor`);
    root.style.setProperty("--half-bold-semantic-shadow", `${semanticShadow}em 0 0 currentColor`);
  }

  private clearCssVariables(): void {
    const root = document.documentElement;
    root.style.removeProperty("--half-bold-faded-opacity");
    root.style.removeProperty("--half-bold-primary-weight");
    root.style.removeProperty("--half-bold-stroke-width");
    root.style.removeProperty("--half-bold-ink-shadow");
    root.style.removeProperty("--half-bold-semantic-shadow");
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

function formatAnalysisError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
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
    emphasisMode: stored.emphasisMode === "classic" ? "classic" : "semantic",
    semanticDensity: clampNumber(
      stored.semanticDensity,
      0.1,
      0.5,
      DEFAULT_SETTINGS.semanticDensity,
    ),
    semanticProvider: stored.semanticProvider === "ollama" ? "ollama" : "heuristic",
    ollamaEndpoint: typeof stored.ollamaEndpoint === "string" && stored.ollamaEndpoint.trim()
      ? stored.ollamaEndpoint
      : DEFAULT_SETTINGS.ollamaEndpoint,
    ollamaModel: typeof stored.ollamaModel === "string" && stored.ollamaModel.trim()
      ? stored.ollamaModel
      : DEFAULT_SETTINGS.ollamaModel,
  };
}

function extractMarkdownBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  let inFence = false;
  let paragraph: string[] = [];

  const flushParagraph = (): void => {
    const text = paragraph.join(" ").replace(/\s+/gu, " ").trim();
    if (text) {
      blocks.push(text);
    }
    paragraph = [];
  };

  for (const line of markdown.split(/\r?\n/u)) {
    if (/^\s*```/u.test(line) || /^\s*~~~?/u.test(line)) {
      flushParagraph();
      inFence = !inFence;
      continue;
    }

    if (inFence || /^\s*---+\s*$/u.test(line)) {
      flushParagraph();
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }

    if (/^\s*(#{1,6}\s+|[-*+]\s+|\d+[.)]\s+)/u.test(trimmed)) {
      flushParagraph();
      const item = trimmed
        .replace(/^#{1,6}\s+/u, "")
        .replace(/^[-*+]\s+/u, "")
        .replace(/^\d+[.)]\s+/u, "")
        .trim();
      if (item) {
        blocks.push(item);
      }
      continue;
    }

    paragraph.push(trimmed);
  }

  flushParagraph();
  return blocks;
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, value));
}
