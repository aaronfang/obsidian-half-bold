"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => HalfBoldPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian2 = require("obsidian");

// src/obsidian/exclusions.ts
var EXCLUDED_SELECTOR = [
  "pre",
  "code",
  "svg",
  "math",
  "textarea",
  "input",
  "button",
  "[contenteditable='true']",
  "[contenteditable='']",
  ".math",
  ".math-block",
  ".math-inline",
  ".frontmatter",
  ".metadata-container",
  ".cm-editor",
  ".cm-content",
  "[data-half-bold]"
].join(",");
var BLOCK_SELECTOR = [
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "li",
  "blockquote",
  "td",
  "th",
  "dt",
  "dd",
  ".callout-title",
  ".callout-content"
].join(",");
function isExcludedTextNode(node, root) {
  let current = node.parentElement;
  while (current) {
    if (current.matches(EXCLUDED_SELECTOR)) {
      return true;
    }
    if (current === root) {
      return false;
    }
    current = current.parentElement;
  }
  return true;
}
function collectTextNodes(root) {
  const nodes = [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    const textNode = current;
    if (textNode.nodeValue && !isExcludedTextNode(textNode, root)) {
      nodes.push(textNode);
    }
    current = walker.nextNode();
  }
  return nodes;
}
function findBlockRoot(node, root) {
  let current = node.parentElement;
  while (current && current !== root) {
    if (current.matches(BLOCK_SELECTOR)) {
      return current;
    }
    current = current.parentElement;
  }
  return root;
}
function collectTextBlocks(root) {
  const groupedNodes = /* @__PURE__ */ new Map();
  for (const node of collectTextNodes(root)) {
    const blockRoot = findBlockRoot(node, root);
    const nodes = groupedNodes.get(blockRoot) ?? [];
    nodes.push(node);
    groupedNodes.set(blockRoot, nodes);
  }
  return Array.from(groupedNodes.entries()).map(([blockRoot, nodes]) => ({
    root: blockRoot,
    nodes,
    text: nodes.map((node) => node.nodeValue ?? "").join("")
  }));
}
function mapSegmentsToTextNodes(block, segments) {
  const mapped = [];
  let nodeStart = 0;
  for (const node of block.nodes) {
    const nodeText = node.nodeValue ?? "";
    const nodeEnd = nodeStart + nodeText.length;
    for (const segment of segments) {
      if (segment.end <= nodeStart || segment.start >= nodeEnd) {
        continue;
      }
      const start = Math.max(segment.start, nodeStart) - nodeStart;
      const end = Math.min(segment.end, nodeEnd) - nodeStart;
      if (start < end) {
        mapped.push({ node, start, end, kind: segment.kind });
      }
    }
    nodeStart = nodeEnd;
  }
  return mapped;
}

// src/core/textWalker.ts
var DEFAULT_DEPTH = 0.6;
var DEFAULT_CJK_CHUNK_SIZE = 4;
var TOKEN_PATTERN = /\p{Script=Han}+|[\p{L}\p{M}]+/gu;
var HAN_ONLY_PATTERN = /^\p{Script=Han}+$/u;
var LETTER_PATTERN = /\p{L}/u;
var chineseSegmenter;
function getChineseSegmenter() {
  if (chineseSegmenter !== void 0) {
    return chineseSegmenter;
  }
  const intl = globalThis.Intl;
  const Segmenter = intl?.Segmenter;
  if (!Segmenter) {
    chineseSegmenter = null;
    return chineseSegmenter;
  }
  try {
    const locales = Segmenter.supportedLocalesOf(["zh-CN", "zh"]);
    chineseSegmenter = new Segmenter(locales[0] ?? "zh-CN", { granularity: "word" });
  } catch {
    chineseSegmenter = null;
  }
  return chineseSegmenter;
}
function clampDepth(depth) {
  return Math.min(1, Math.max(0, depth));
}
function normalizeInteger(value, fallback) {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}
function splitCjkRun(start, text, chunkSize) {
  const tokens = [];
  const characters = Array.from(text);
  let offset = 0;
  for (let index = 0; index < characters.length; index += chunkSize) {
    const chunk = characters.slice(index, index + chunkSize).join("");
    const chunkStart = start + offset;
    offset += chunk.length;
    tokens.push({
      start: chunkStart,
      end: chunkStart + chunk.length,
      text: chunk,
      isCjk: true
    });
  }
  return tokens;
}
function collectFixedTokens(text, cjkChunkSize) {
  const tokens = [];
  TOKEN_PATTERN.lastIndex = 0;
  for (const match of text.matchAll(TOKEN_PATTERN)) {
    const tokenText = match[0];
    const start = match.index ?? 0;
    if (HAN_ONLY_PATTERN.test(tokenText)) {
      tokens.push(...splitCjkRun(start, tokenText, cjkChunkSize));
    } else {
      tokens.push({ start, end: start + tokenText.length, text: tokenText, isCjk: false });
    }
  }
  return tokens;
}
function groupChineseWords(words, text, targetSize) {
  if (words.length === 0) {
    return [];
  }
  let remainingLength = words.reduce((total, word) => total + word.text.length, 0);
  let groupsRemaining = Math.min(words.length, Math.max(1, Math.ceil(remainingLength / targetSize)));
  const grouped = [];
  let wordIndex = 0;
  while (wordIndex < words.length) {
    const targetLength = Math.ceil(remainingLength / groupsRemaining);
    let groupLength = 0;
    let endIndex = wordIndex;
    while (endIndex < words.length) {
      const nextLength = words[endIndex].text.length;
      if (endIndex > wordIndex && groupLength + nextLength > targetLength) {
        break;
      }
      groupLength += nextLength;
      endIndex += 1;
      if (groupLength >= targetLength) {
        break;
      }
    }
    const start = words[wordIndex].start;
    const end = words[endIndex - 1].end;
    grouped.push({ start, end, text: text.slice(start, end), isCjk: true });
    remainingLength -= groupLength;
    wordIndex = endIndex;
    groupsRemaining -= 1;
  }
  return grouped;
}
function collectSmartTokens(text, cjkChunkSize) {
  const segmenter = getChineseSegmenter();
  if (!segmenter) {
    return null;
  }
  const tokens = [];
  const pendingChineseWords = [];
  const flushChineseWords = () => {
    tokens.push(...groupChineseWords(pendingChineseWords, text, cjkChunkSize));
    pendingChineseWords.length = 0;
  };
  for (const item of segmenter.segment(text)) {
    const itemText = item.segment;
    if (!itemText || item.isWordLike === false) {
      flushChineseWords();
      continue;
    }
    const start = item.index;
    const end = start + itemText.length;
    if (HAN_ONLY_PATTERN.test(itemText)) {
      pendingChineseWords.push({ start, end, text: itemText, isCjk: true });
      continue;
    }
    flushChineseWords();
    if (LETTER_PATTERN.test(itemText)) {
      tokens.push({ start, end, text: itemText, isCjk: false });
    }
  }
  flushChineseWords();
  return tokens;
}
function collectTokens(text, mode, cjkChunkSize) {
  if (mode === "fixed") {
    return collectFixedTokens(text, cjkChunkSize);
  }
  return collectSmartTokens(text, cjkChunkSize) ?? collectFixedTokens(text, cjkChunkSize);
}
function splitToken(token, depth) {
  const characters = Array.from(token.text);
  const primaryLength = token.isCjk ? characters.length === 1 ? 1 : characters.length === 2 ? 1 : Math.max(1, Math.ceil(characters.length * depth)) : characters.length <= 2 ? characters.length : Math.max(1, Math.ceil(characters.length * depth));
  const primaryText = characters.slice(0, primaryLength).join("");
  const primaryEnd = token.start + primaryText.length;
  const segments = [{ start: token.start, end: primaryEnd, kind: "primary" }];
  if (primaryEnd < token.end) {
    segments.push({ start: primaryEnd, end: token.end, kind: "secondary" });
  }
  return segments;
}
function splitText(text, options = {}) {
  if (text.length === 0) {
    return [];
  }
  const depth = clampDepth(options.depth ?? DEFAULT_DEPTH);
  const skipInterval = normalizeInteger(options.skipInterval, 0);
  const cjkChunkSize = Math.max(2, normalizeInteger(options.cjkChunkSize, DEFAULT_CJK_CHUNK_SIZE));
  const mode = options.chineseSegmentation ?? "smart";
  const segments = [];
  const tokens = collectTokens(text, mode, cjkChunkSize);
  const stride = skipInterval + 1;
  tokens.forEach((token, index) => {
    if (index % stride !== 0) {
      return;
    }
    segments.push(...splitToken(token, depth));
  });
  return segments;
}

// src/renderers/highlightRenderer.ts
var PRIMARY_HIGHLIGHT_NAME = "half-bold-primary";
var SECONDARY_HIGHLIGHT_NAME = "half-bold-secondary";
function getEnvironment() {
  return globalThis;
}
function supportsHighlightApi() {
  const environment = getEnvironment();
  return Boolean(environment.CSS?.highlights && environment.Highlight && typeof Range !== "undefined");
}
var HighlightRenderer = class {
  render(roots, options) {
    this.clear();
    const environment = getEnvironment();
    const registry = environment.CSS?.highlights;
    const Highlight = environment.Highlight;
    if (!registry || !Highlight) {
      return;
    }
    const primaryRanges = [];
    const secondaryRanges = [];
    for (const root of roots) {
      for (const block of collectTextBlocks(root)) {
        const segments = splitText(block.text, options);
        for (const segment of mapSegmentsToTextNodes(block, segments)) {
          const range = createRange(segment.node, segment.start, segment.end);
          if (segment.kind === "primary") {
            primaryRanges.push(range);
          } else {
            secondaryRanges.push(range);
          }
        }
      }
    }
    registry.set(PRIMARY_HIGHLIGHT_NAME, createHighlight(Highlight, primaryRanges));
    registry.set(SECONDARY_HIGHLIGHT_NAME, createHighlight(Highlight, secondaryRanges));
  }
  clear() {
    const registry = getEnvironment().CSS?.highlights;
    registry?.delete(PRIMARY_HIGHLIGHT_NAME);
    registry?.delete(SECONDARY_HIGHLIGHT_NAME);
  }
};
function createRange(node, start, end) {
  const range = node.ownerDocument.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  return range;
}
function createHighlight(Highlight, ranges) {
  const highlight = new Highlight();
  ranges.forEach((range) => highlight.add(range));
  return highlight;
}

// src/compatibility.ts
function getPreferredRenderMode(mode) {
  if (mode === "classic") {
    return "classic";
  }
  if (mode === "modern") {
    return supportsHighlightApi() ? "modern" : "classic";
  }
  return supportsHighlightApi() ? "modern" : "classic";
}

// src/obsidian/previewScanner.ts
function getReadingViewRoots(workspace) {
  const roots = [];
  for (const leaf of workspace.getLeavesOfType("markdown")) {
    const view = leaf.view;
    if (view.getMode?.() !== "preview" || !view.contentEl) {
      continue;
    }
    const root = view.contentEl.querySelector(".markdown-preview-view") ?? view.contentEl;
    if (!roots.includes(root)) {
      roots.push(root);
    }
  }
  return roots;
}

// src/renderers/classicRenderer.ts
var MARKER_ATTRIBUTE = "data-half-bold";
var ClassicRenderer = class {
  constructor() {
    this.roots = [];
  }
  render(roots, options) {
    this.clear();
    this.roots = roots;
    for (const root of roots) {
      for (const block of collectTextBlocks(root)) {
        const segmentsByNode = /* @__PURE__ */ new Map();
        const segments = splitText(block.text, options);
        for (const mappedSegment of mapSegmentsToTextNodes(block, segments)) {
          const nodeSegments = segmentsByNode.get(mappedSegment.node) ?? [];
          nodeSegments.push({
            start: mappedSegment.start,
            end: mappedSegment.end,
            kind: mappedSegment.kind
          });
          segmentsByNode.set(mappedSegment.node, nodeSegments);
        }
        for (const node of block.nodes) {
          const nodeSegments = segmentsByNode.get(node);
          if (!nodeSegments || nodeSegments.length === 0 || !node.parentNode) {
            continue;
          }
          const text = node.nodeValue ?? "";
          node.parentNode.replaceChild(this.createReplacement(node, text, nodeSegments), node);
        }
      }
    }
  }
  clear() {
    for (const root of this.roots) {
      const markedNodes = root.querySelectorAll(`[${MARKER_ATTRIBUTE}]`);
      markedNodes.forEach((markedNode) => {
        const parent = markedNode.parentNode;
        markedNode.replaceWith(root.ownerDocument.createTextNode(markedNode.textContent ?? ""));
        parent?.normalize();
      });
    }
    this.roots = [];
  }
  createReplacement(node, text, segments) {
    const fragment = node.ownerDocument.createDocumentFragment();
    let cursor = 0;
    for (const segment of segments) {
      if (segment.start > cursor) {
        fragment.append(node.ownerDocument.createTextNode(text.slice(cursor, segment.start)));
      }
      const marked = node.ownerDocument.createElement("span");
      marked.setAttribute(MARKER_ATTRIBUTE, segment.kind);
      marked.className = `half-bold-${segment.kind}`;
      marked.textContent = text.slice(segment.start, segment.end);
      fragment.append(marked);
      cursor = segment.end;
    }
    if (cursor < text.length) {
      fragment.append(node.ownerDocument.createTextNode(text.slice(cursor)));
    }
    return fragment;
  }
};

// src/settings.ts
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  enabled: false,
  highlightDepth: 0.6,
  fadedOpacity: 0.8,
  saccadeBoldness: 3,
  skipInterval: 0,
  renderMode: "auto",
  chineseSegmentation: "smart"
};
var HalfBoldSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian.Setting(containerEl).setName("\u542F\u7528 Half Bold / Enable Half Bold").setDesc("\u5728 Markdown \u9605\u8BFB\u89C6\u56FE\u4E2D\u5F3A\u8C03\u6BCF\u4E2A\u9605\u8BFB\u5355\u5143\u7684\u524D\u534A\u90E8\u5206\u3002").addToggle((toggle) => toggle.setValue(this.plugin.settings.enabled).onChange(async (value) => {
      this.plugin.settings.enabled = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u5F3A\u8C03\u6BD4\u4F8B / Highlight depth").setDesc("\u6BCF\u4E2A\u82F1\u6587\u5355\u8BCD\u6216\u4E2D\u6587\u9605\u8BFB\u5355\u5143\u4E2D\u4FDD\u6301\u5F3A\u8C03\u7684\u6BD4\u4F8B\u3002\u9ED8\u8BA4 0.6\u3002").addSlider((slider) => slider.setLimits(0.1, 1, 0.05).setValue(this.plugin.settings.highlightDepth).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.highlightDepth = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u6DE1\u5316\u900F\u660E\u5EA6 / Faded opacity").setDesc("\u672A\u5F3A\u8C03\u90E8\u5206\u7684\u53EF\u89C1\u7A0B\u5EA6\uFF1B\u6570\u503C\u8D8A\u4F4E\uFF0C\u89C6\u89C9\u5E72\u6270\u8D8A\u5C11\u3002").addSlider((slider) => slider.setLimits(0.1, 1, 0.05).setValue(this.plugin.settings.fadedOpacity).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.fadedOpacity = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u5F3A\u8C03\u7C97\u7EC6 / Ink strength").setDesc("\u589E\u5F3A\u524D\u534A\u90E8\u5206\u7684\u89C6\u89C9\u843D\u70B9\u3002").addSlider((slider) => slider.setLimits(1, 5, 1).setValue(this.plugin.settings.saccadeBoldness).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.saccadeBoldness = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u8DF3\u8FC7\u95F4\u9694 / Skip interval").setDesc("\u6BCF\u5904\u7406\u4E00\u4E2A\u9605\u8BFB\u5355\u5143\u540E\u8DF3\u8FC7\u591A\u5C11\u4E2A\u5355\u5143\u30020 \u8868\u793A\u5168\u90E8\u5904\u7406\u3002").addSlider((slider) => slider.setLimits(0, 5, 1).setValue(this.plugin.settings.skipInterval).setDynamicTooltip().onChange(async (value) => {
      this.plugin.settings.skipInterval = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u4E2D\u6587\u5206\u8BCD / Chinese segmentation").setDesc("Smart \u4F7F\u7528 Intl.Segmenter \u8BC6\u522B\u5E38\u89C1\u4E2D\u6587\u8BCD\u8BED\uFF1BFixed \u4F7F\u7528\u56FA\u5B9A\u5B57\u6570\u56DE\u9000\u3002").addDropdown((dropdown) => dropdown.addOptions({
      smart: "\u667A\u80FD\u5206\u8BCD / Smart",
      fixed: "\u56FA\u5B9A\u5B57\u6570\u56DE\u9000 / Fixed"
    }).setValue(this.plugin.settings.chineseSegmentation).onChange(async (value) => {
      this.plugin.settings.chineseSegmentation = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
    new import_obsidian.Setting(containerEl).setName("\u6E32\u67D3\u65B9\u5F0F / Render mode").setDesc("Auto \u4F18\u5148\u4F7F\u7528\u4E0D\u6539\u5199 DOM \u7684 CSS Highlight API\u3002").addDropdown((dropdown) => dropdown.addOptions({
      auto: "\u81EA\u52A8 / Auto",
      modern: "Modern\uFF08CSS Highlight\uFF09",
      classic: "Classic\uFF08\u517C\u5BB9\u6A21\u5F0F\uFF09"
    }).setValue(this.plugin.settings.renderMode).onChange(async (value) => {
      this.plugin.settings.renderMode = value;
      await this.plugin.saveSettings();
      this.plugin.refreshRendering();
    }));
  }
};

// src/main.ts
var HalfBoldPlugin = class extends import_obsidian2.Plugin {
  constructor() {
    super(...arguments);
    this.settings = { ...DEFAULT_SETTINGS };
    this.highlightRenderer = new HighlightRenderer();
    this.classicRenderer = new ClassicRenderer();
    this.activeRenderer = null;
    this.renderTimer = null;
    this.previewObserver = null;
    this.hasShownFallbackNotice = false;
  }
  async onload() {
    const storedData = await this.loadData();
    this.settings = normalizeSettings(storedData);
    this.addStyle();
    this.applyCssVariables();
    this.addRibbonIcon("bold", "\u5207\u6362 Half Bold / Toggle Half Bold", () => {
      void this.toggleEnabled();
    });
    this.addCommand({
      id: "toggle-half-bold",
      name: "\u5207\u6362 Half Bold / Toggle Half Bold",
      callback: () => {
        void this.toggleEnabled();
      }
    });
    this.addCommand({
      id: "refresh-half-bold",
      name: "\u5237\u65B0 Half Bold / Refresh Half Bold",
      callback: () => this.refreshRendering()
    });
    this.addSettingTab(new HalfBoldSettingTab(this.app, this));
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.scheduleRender()));
    this.registerEvent(this.app.workspace.on("layout-change", () => this.scheduleRender()));
    const previewRenderEvents = this.app.workspace;
    this.registerEvent(previewRenderEvents.on("markdown-preview-render", () => this.scheduleRender()));
    this.registerMarkdownPostProcessor(() => {
      if (this.settings.enabled) {
        this.scheduleRender();
      }
    });
    this.scheduleRender();
  }
  onunload() {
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
  async saveSettings() {
    await this.saveData(this.settings);
    this.applyCssVariables();
  }
  refreshRendering() {
    this.applyCssVariables();
    this.scheduleRender();
  }
  async toggleEnabled() {
    this.settings.enabled = !this.settings.enabled;
    await this.saveSettings();
    this.refreshRendering();
    new import_obsidian2.Notice(this.settings.enabled ? "Half Bold \u5DF2\u542F\u7528 / enabled" : "Half Bold \u5DF2\u5173\u95ED / disabled");
  }
  scheduleRender() {
    if (this.renderTimer !== null) {
      window.clearTimeout(this.renderTimer);
    }
    this.renderTimer = window.setTimeout(() => {
      this.renderTimer = null;
      this.renderCurrentViews();
    }, 80);
  }
  renderCurrentViews() {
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
        new import_obsidian2.Notice("\u5F53\u524D Obsidian \u4E0D\u652F\u6301 CSS Highlight\uFF0C\u5DF2\u5207\u6362\u517C\u5BB9\u6A21\u5F0F\u3002/");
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
  observePreviewRoots(roots) {
    if (typeof MutationObserver === "undefined") {
      return;
    }
    this.previewObserver = new MutationObserver(() => this.scheduleRender());
    for (const root of roots) {
      this.previewObserver.observe(root, {
        childList: true,
        characterData: true,
        subtree: true
      });
    }
  }
  getSplitOptions() {
    return {
      depth: this.settings.highlightDepth,
      skipInterval: this.settings.skipInterval,
      cjkChunkSize: 4,
      chineseSegmentation: this.settings.chineseSegmentation
    };
  }
  applyCssVariables() {
    const root = document.documentElement;
    const shadowRadius = Math.min(0.1, Math.max(0.01, this.settings.saccadeBoldness * 0.02));
    const strokeWidth = Math.min(0.06, Math.max(0.012, this.settings.saccadeBoldness * 0.012));
    root.style.setProperty("--half-bold-faded-opacity", String(this.settings.fadedOpacity));
    root.style.setProperty("--half-bold-primary-weight", String(400 + this.settings.saccadeBoldness * 100));
    root.style.setProperty("--half-bold-stroke-width", `${strokeWidth}em`);
    root.style.setProperty("--half-bold-ink-shadow", `0 0 ${shadowRadius}em currentColor`);
  }
  clearCssVariables() {
    const root = document.documentElement;
    root.style.removeProperty("--half-bold-faded-opacity");
    root.style.removeProperty("--half-bold-primary-weight");
    root.style.removeProperty("--half-bold-stroke-width");
    root.style.removeProperty("--half-bold-ink-shadow");
  }
  addStyle() {
    const style = document.createElement("style");
    style.id = "half-bold-styles";
    style.textContent = "::highlight(half-bold-primary) {\n  color: var(--text-normal);\n  -webkit-text-stroke-color: currentColor;\n  -webkit-text-stroke-width: var(--half-bold-stroke-width, 0.02em);\n  text-shadow: var(--half-bold-ink-shadow, 0 0 0.06em currentColor);\n}\n\n::highlight(half-bold-secondary) {\n  color: color-mix(\n    in srgb,\n    var(--text-normal) calc(var(--half-bold-faded-opacity, 0.8) * 100%),\n    transparent\n  );\n}\n\n.half-bold-primary {\n  color: var(--text-normal);\n  font-weight: var(--half-bold-primary-weight, 700);\n  text-shadow: var(--half-bold-ink-shadow, 0 0 0.04em currentColor);\n}\n\n.half-bold-secondary {\n  color: var(--text-normal);\n  opacity: var(--half-bold-faded-opacity, 0.8);\n}\n";
    document.head.appendChild(style);
    this.register(() => style.remove());
  }
  removeStyle() {
    document.getElementById("half-bold-styles")?.remove();
  }
};
function normalizeSettings(data) {
  const stored = data && typeof data === "object" ? data : {};
  return {
    enabled: typeof stored.enabled === "boolean" ? stored.enabled : DEFAULT_SETTINGS.enabled,
    highlightDepth: clampNumber(stored.highlightDepth, 0.1, 1, DEFAULT_SETTINGS.highlightDepth),
    fadedOpacity: clampNumber(stored.fadedOpacity, 0.1, 1, DEFAULT_SETTINGS.fadedOpacity),
    saccadeBoldness: clampNumber(stored.saccadeBoldness, 1, 5, DEFAULT_SETTINGS.saccadeBoldness),
    skipInterval: clampNumber(stored.skipInterval, 0, 5, DEFAULT_SETTINGS.skipInterval),
    renderMode: stored.renderMode === "modern" || stored.renderMode === "classic" ? stored.renderMode : DEFAULT_SETTINGS.renderMode,
    chineseSegmentation: stored.chineseSegmentation === "fixed" ? "fixed" : "smart"
  };
}
function clampNumber(value, min, max, fallback) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, value));
}
