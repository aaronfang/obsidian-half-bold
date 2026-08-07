import { App, PluginSettingTab, Setting } from "obsidian";
import type { Plugin as ObsidianPlugin } from "obsidian";
import type { ChineseSegmentationMode } from "./core/types";

export type RenderMode = "auto" | "modern" | "classic";

export interface HalfBoldSettings {
  enabled: boolean;
  highlightDepth: number;
  fadedOpacity: number;
  saccadeBoldness: number;
  skipInterval: number;
  renderMode: RenderMode;
  chineseSegmentation: ChineseSegmentationMode;
}

export const DEFAULT_SETTINGS: HalfBoldSettings = {
  enabled: false,
  highlightDepth: 0.6,
  fadedOpacity: 0.8,
  saccadeBoldness: 3,
  skipInterval: 0,
  renderMode: "auto",
  chineseSegmentation: "smart",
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
      .setName("强调比例 / Highlight depth")
      .setDesc("每个英文单词或中文阅读单元中保持强调的比例。默认 0.6。")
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
      .setName("淡化透明度 / Faded opacity")
      .setDesc("未强调部分的可见程度；数值越低，视觉干扰越少。")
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
      .setDesc("增强前半部分的视觉落点。")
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
