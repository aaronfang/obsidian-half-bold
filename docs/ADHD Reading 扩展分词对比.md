# ADHD Reading 扩展分词对比

> 调研日期：2026-08-08
> 目标：检查本机安装的 `ADHD Reading` Chrome 扩展，并将其文本切分策略与本项目对比。

## 1. 本机安装位置

Chrome 使用的是 `Default` Profile，扩展信息如下：

- 名称：`ADHD Reading`
- Extension ID：`dgihjimekmhphkbnnnomcbemhinmhmeg`
- 版本：`1.0.1`
- 安装目录：

```text
~/Library/Application Support/Google/Chrome/Default/Extensions/dgihjimekmhphkbnnnomcbemhinmhmeg/1.0.1_0
```

和分词/强调相关的文件：

```text
utils/segmentation.js
utils/bionic-fade.js
utils/semantic-engine.js
config/stopwords.js
content/index.js
content/style.css
```

## 2. 扩展的实际策略

### 2.1 分词

扩展先按 Unicode Script 将文本分成语言片段，再在片段内部切词：

- Latin、Cyrillic、Greek：使用 Unicode 正则，保留撇号、连字符和短横线；
- 中文、日文、韩文、泰文、阿拉伯文、希伯来文：优先使用 `Intl.Segmenter`；
- 日文直接使用字符级回退；
- 韩文和泰文在分词结果过少时回退到字符级；
- token 明确区分 `word`、`space`、`symbol`，空格和符号不会被当成单词强调。

扩展的分词代码还会把“前半部分强调”与“语义重点强调”分成两条路径。语义模式会使用停用词、词长、大小写、词频、密度、相邻间隔等因素挑选重点词。

### 2.2 Bionic Fade

`utils/bionic-fade.js` 的前半部分计算有几个值得借鉴的细节：

- 以 Unicode code point 遍历字符，而不是直接按 UTF-16 下标计算词长；
- 字母和数字参与比例计算；
- 撇号、连字符、短横线保留在词内部，但不计入比例；
- 使用 `round(total * ratio)`，并确保正比例下至少保留一个可见字符；
- 尾部还可以继续拆成中间淡化区和末尾更淡化区。

## 3. 与本项目原实现的差异

原来的 `src/core/textWalker.ts` 使用：

```text
/\p{Script=Han}+|[\p{L}\p{M}]+/gu
```

这会带来几个问题：

1. `\p{L}` 同时匹配拉丁字母和汉字，`AI驱动` 可能被视为一个连续 token；
2. 数字不会参与英文/产品名 token，例如 `GPT-4`、`v2.0` 会被拆散或直接遗漏；
3. 撇号和连字符不会保留在英文词内部，例如 `can't`、`mother-in-law`；
4. 通过正则 match index 和 `Array.from()` 混合计算时，包含 emoji 或扩展汉字的文本容易出现 offset 风险；
5. `mapSegmentsToTextNodes()` 对每个文本节点重复扫描全部 segment，长段落的映射成本偏高。

## 4. 本次已实现的优化

### 4.1 按文字运行区间切分

`textWalker.ts` 现在先扫描文本运行区间：

- Han 运行区间进入中文分词/固定分组；
- 非 Han 运行区间按 Script 和单词边界处理；
- 不再让 Latin 与 Han 因为都属于 `Letter` 而意外合并；
- 保留 UTF-16 offset，保证最终可以直接用于 DOM `Range`。

### 4.2 更完整的非中文 token

现在可以正确处理：

- `can't`
- `GPT-4`
- `v2.0`
- 带重音符号的词，例如 `Café`
- 拉丁、Cyrillic、Greek、Arabic、Hebrew 等不同 Script 的连续文字

纯数字和纯符号仍然不会产生强调范围；数字只有在包含字母时才作为同一 token 的组成部分。

### 4.3 中文智能分词按 Han 运行区间执行

`Intl.Segmenter` 不再直接处理整段中英文混合文本，而是只处理 Han 运行区间。这样可以：

- 避免英文产品名和中文粘成一个 token；
- 保留现有“智能分词后重新组合为较自然阅读单元”的行为；
- 在 `Intl.Segmenter` 不可用时继续使用固定字数回退。

### 4.4 文本节点映射降复杂度

`src/obsidian/exclusions.ts` 的 `mapSegmentsToTextNodes()` 现在使用递进的 segment 游标，并在 segment 已经位于当前节点之后时提前停止。

这避免了“每个文本节点都从第一个 segment 开始扫描”，对包含多个 inline 节点的长段落更友好。

## 5. 验证

新增并覆盖了以下边界：

- 中英文混排：`AI驱动`、`Codex驱动`
- contractions 和连字符词：`can't`、`GPT-4`
- 小数/版本号：`v2.0`
- emoji 位于单词前时的 offset
- 原有中文智能/固定分组、skip interval、重音字母和长文本测试

当前验证结果：

```text
14 tests passed
typecheck passed
```

## 6. 后续可选优化

这些能力在 `ADHD Reading` 中存在，但本次没有直接搬入 Obsidian：

1. **语义重点模式**：停用词、词频、标题大小写、重点词密度和相邻间隔；
2. **三段式淡化**：前半段、中间淡化段、尾部更淡化段；
3. **空闲时间批处理**：使用 `requestIdleCallback` 分批处理节点；
4. **首屏优先**：先处理可视区域附近节点；
5. **动态页面增量处理**：MutationObserver 只把新增或变化的文本节点加入队列。

对当前 Obsidian 插件而言，优先级建议是：

1. 先保留目前的 CSS Custom Highlight 主路径；
2. 如果超长笔记出现卡顿，再把 `collectTextBlocks()` 和 renderer 改为 idle 分批；
3. 如果需要更接近 ADHD Reading 的效果，再单独增加 semantic emphasis 设置，而不要让语义模式替换现有 half-bold 算法。

## 7. v0.2.0 当前优化状态

> 状态记录日期：2026-08-09

### 7.1 Semantic Emphasis

新增两种强调模式：

- `Semantic`：只强调部分高价值词或短语，选中的词完整加粗；
- `Classic`：保留逐词、逐中文阅读单元的前半部分强调。

规则语义模式会考虑：

- 中英文停用词；
- 中文虚词；
- 词长；
- 技术术语；
- 大写缩写和数字字母混合词；
- 词频；
- 候选词之间的间隔和密度。

Semantic 模式使用独立的 `semantic` 和 `semantic-secondary` 范围，因此重点词不会再次被切成前半/后半，未选中文字仍然可以使用 Faded opacity。

### 7.2 本地 Ollama 分析

支持通过本机 Ollama 对本地 token 候选进行结构化语义评分：

```text
默认地址：http://127.0.0.1:11434
默认模型：qwen3:8b
```

插件先用确定性分词器生成候选 ID、文本和 offset，LLM 只返回候选 ID、score 和 role；最终 DOM Range 仍由本地 offset 生成。

### 7.3 文件列表右键分析

分析入口位于 Obsidian 文件列表的 Markdown 文件右键菜单：

```text
分析文章语义 / Analyze semantic emphasis
```

执行时会直接读取选中的 Markdown 文件，不依赖当前 Reading View，并跳过 frontmatter、代码块、空段落和图片等非正文内容。分析期间会显示进度、缓存复用数和失败数；状态栏显示 `Half Bold: analyzing ...` 或 `Half Bold: ready`。

### 7.4 文章级 sidecar 缓存

语义结果保存为文章旁的 sidecar，而不是持续写入插件 `data.json`：

```text
<note>.md.half-bold.semantic.json
```

sidecar 包含文章路径、模型、段落 hash、token score、角色、分析状态、成功/失败段落数量和最后更新时间。状态包括：

```text
running
completed
partial
failed
```

文章未修改时复用 sidecar；sidecar 可以随文章通过 Obsidian Sync 或 iCloud 同步到其他设备。

### 7.5 缓存匹配修复

已修复此前导致“分析完成但看不到效果”的问题：

1. 分析端和渲染端使用了不同 hash 算法；
2. Markdown 原文和 Reading View 文本包含不同的 Markdown 标记。

现在两端统一规范化文本并计算同一种 hash，处理标题/列表前缀、WikiLink、Markdown 链接和图片、代码标记、转义字符和多余空白。

### 7.6 长文章批量分析

最初实现是每段一次 Ollama 请求，长文章会产生几十次串行请求。当前改为：

```text
每批 6 个段落调用一次 Ollama
```

批量响应使用 block ID 拆回各段落 sidecar，减少请求和模型调度开销。批量失败会记录状态并继续后续批次；Ollama 截断 JSON 会自动重试一次。

### 7.7 文章分析状态和实际应用

sidecar 会记录：

```text
running / completed / partial / failed
```

插件状态栏会显示：

```text
Half Bold: analyzing <note>
Half Bold: ready
```

当前文章完成渲染后会显示已应用的缓存段落数量。若 sidecar 不存在、模型不匹配或文本 hash 不匹配，插件会使用规则模式，不会误报为已经应用 LLM 结果。

### 7.8 当前验证状态

当前验证结果：

```text
23 tests passed
typecheck passed
build passed
```

发布包只包含：

```text
main.js
manifest.json
```
