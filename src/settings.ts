import { App, PluginSettingTab, Setting } from "obsidian";
import type { Plugin as ObsidianPlugin } from "obsidian";
import type { ChineseSegmentationMode, EmphasisMode } from "./core/types";

export type RenderMode = "auto" | "modern" | "classic";

export interface HalfBoldSettings {
  enabled: boolean;
  highlightDepth: number;
  fadedOpacity: number;
  saccadeBoldness: number;
  skipInterval: number;
  renderMode: RenderMode;
  chineseSegmentation: ChineseSegmentationMode;
  emphasisMode: EmphasisMode;
  semanticDensity: number;
  semanticProvider: "heuristic" | "ollama";
  ollamaEndpoint: string;
  ollamaModel: string;
}

export const DEFAULT_SETTINGS: HalfBoldSettings = {
  enabled: false,
  highlightDepth: 0.35,
  fadedOpacity: 0.8,
  saccadeBoldness: 2,
  skipInterval: 0,
  renderMode: "auto",
  chineseSegmentation: "smart",
  emphasisMode: "semantic",
  semanticDensity: 0.25,
  semanticProvider: "heuristic",
  ollamaEndpoint: "http://127.0.0.1:11434",
  ollamaModel: "qwen3:8b",
};

export interface SettingsController {
  settings: HalfBoldSettings;
  saveSettings(): Promise<void>;
  refreshRendering(): void;
}

export class HalfBoldSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ObsidianPlugin & SettingsController) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("启用 Half Bold / Enable Half Bold")
      .setDesc("在 Markdown 阅读视图中强调每个阅读单元的前半部分。")
      .addToggle((toggle) => toggle
        .setValue(this.plugin.settings.enabled)
        .onChange(async (value) => {
          this.plugin.settings.enabled = value;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("强调模式 / Emphasis mode")
      .setDesc("Semantic 只强调部分高价值词；Classic 对每个单词或阅读单元强调前半部分。")
      .addDropdown((dropdown) => dropdown
        .addOptions({
          semantic: "语义强调 / Semantic",
          classic: "逐词半粗 / Classic",
        })
        .setValue(this.plugin.settings.emphasisMode)
        .onChange(async (value) => {
          this.plugin.settings.emphasisMode = value as EmphasisMode;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("强调比例 / Highlight depth")
      .setDesc("Classic 模式下每个英文单词或中文阅读单元中保持强调的比例。默认 0.35。")
      .addSlider((slider) => slider
        .setLimits(0.1, 1, 0.05)
        .setValue(this.plugin.settings.highlightDepth)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.highlightDepth = value;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("语义强调密度 / Semantic density")
      .setDesc("Semantic 模式下被选为重点的词语比例；数值越低，视觉条纹越少。")
      .addSlider((slider) => slider
        .setLimits(0.1, 0.5, 0.05)
        .setValue(this.plugin.settings.semanticDensity)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.semanticDensity = value;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("语义分析器 / Semantic analyzer")
      .setDesc("Heuristic 使用本地规则；Ollama 使用本机模型，需先执行“分析当前文章语义”。")
      .addDropdown((dropdown) => dropdown
        .addOptions({
          heuristic: "本地规则 / Heuristic",
          ollama: "本地 Ollama / Ollama",
        })
        .setValue(this.plugin.settings.semanticProvider)
        .onChange(async (value) => {
          this.plugin.settings.semanticProvider = value as "heuristic" | "ollama";
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("Ollama 模型 / Ollama model")
      .setDesc("可使用 qwen3:8b、qwen3:14b、qwen3-vl:8b 或 tinyllama:latest。")
      .addText((text) => text
        .setPlaceholder("qwen3:8b")
        .setValue(this.plugin.settings.ollamaModel)
        .onChange(async (value) => {
          this.plugin.settings.ollamaModel = value.trim() || "qwen3:8b";
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Ollama 地址 / Ollama endpoint")
      .setDesc("默认 http://127.0.0.1:11434。")
      .addText((text) => text
        .setPlaceholder("http://127.0.0.1:11434")
        .setValue(this.plugin.settings.ollamaEndpoint)
        .onChange(async (value) => {
          this.plugin.settings.ollamaEndpoint = value.trim() || "http://127.0.0.1:11434";
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("淡化透明度 / Faded opacity")
      .setDesc("控制未强调文字的可见程度；Semantic 模式下未选中的词也会使用此透明度。")
      .addSlider((slider) => slider
        .setLimits(0.1, 1, 0.05)
        .setValue(this.plugin.settings.fadedOpacity)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.fadedOpacity = value;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("强调粗细 / Ink strength")
      .setDesc("增强重点词或前半部分的视觉落点；1～5 的差异已扩大。")
      .addSlider((slider) => slider
        .setLimits(1, 5, 1)
        .setValue(this.plugin.settings.saccadeBoldness)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.saccadeBoldness = value;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("跳过间隔 / Skip interval")
      .setDesc("每处理一个阅读单元后跳过多少个单元。0 表示全部处理。")
      .addSlider((slider) => slider
        .setLimits(0, 5, 1)
        .setValue(this.plugin.settings.skipInterval)
        .setDynamicTooltip()
        .onChange(async (value) => {
          this.plugin.settings.skipInterval = value;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("中文分词 / Chinese segmentation")
      .setDesc("Smart 使用 Intl.Segmenter 识别常见中文词语；Fixed 使用固定字数回退。")
      .addDropdown((dropdown) => dropdown
        .addOptions({
          smart: "智能分词 / Smart",
          fixed: "固定字数回退 / Fixed",
        })
        .setValue(this.plugin.settings.chineseSegmentation)
        .onChange(async (value) => {
          this.plugin.settings.chineseSegmentation = value as ChineseSegmentationMode;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));

    new Setting(containerEl)
      .setName("渲染方式 / Render mode")
      .setDesc("Auto 优先使用不改写 DOM 的 CSS Highlight API。")
      .addDropdown((dropdown) => dropdown
        .addOptions({
          auto: "自动 / Auto",
          modern: "Modern（CSS Highlight）",
          classic: "Classic（兼容模式）",
        })
        .setValue(this.plugin.settings.renderMode)
        .onChange(async (value) => {
          this.plugin.settings.renderMode = value as RenderMode;
          await this.plugin.saveSettings();
          this.plugin.refreshRendering();
        }));
  }
}
