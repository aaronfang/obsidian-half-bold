# Half Bold

Half Bold 是一个 Obsidian 阅读辅助插件，面向 ADHD 用户和容易产生阅读压力的用户。

插件会在 Markdown 阅读视图中强调中文阅读单元和英文单词的前半部分，同时降低后半部分的视觉干扰，帮助视线更快找到每个阅读单元的起点。

## 功能

- 支持中文和英文混合内容
- 英文单词前半部分强调，后半部分淡化
- 中文使用智能分词，并重新组合为较自然的阅读单元
- 支持固定字数中文分组回退模式
- 支持 Semantic 语义强调：只强调部分高价值词，减少连续视觉条纹
- 支持 Classic 逐词半粗模式
- 可选连接本机 Ollama，使用本地 LLM 分析文章语义
- 语义结果按文章保存为 `.half-bold.semantic.json` sidecar
- 支持长文章和 Obsidian 增量渲染
- 优先使用 CSS Custom Highlight，不修改原始 Markdown Preview DOM
- 不支持 CSS Highlight API 时自动使用 Classic 兼容模式
- 自动排除以下内容：
  - 代码块和行内代码
  - 数学块和行内数学
  - YAML/frontmatter
  - 输入控件
  - CodeMirror 编辑器区域
  - 插件元数据区域
- 提供命令面板命令和 Ribbon 图标开关
- 支持设置持久化
- 规则分词和渲染在本地完成；Ollama 模式只连接用户配置的本机 Ollama 地址

## 当前限制

- 当前版本只处理 Markdown **Reading View**
- Live Preview 和 Source Mode 暂不支持
- `Intl.Segmenter` 的中文分词依赖 Obsidian 使用的 Electron/Chromium 环境
- 专业术语、产品名和新词可能需要使用固定分组模式，或后续通过自定义词表优化
- Ollama 语义分析需要本机运行 Ollama；其他设备可以读取已同步的 sidecar，但不能直接调用 Mac 的 `127.0.0.1`

## 安装

### 从 GitHub Release 安装

打开 [Releases](https://github.com/aaronfang/obsidian-half-bold/releases)，下载目标版本中的：

- `main.js`
- `manifest.json`

在目标 Vault 中创建插件目录：

```text
<Vault>/.obsidian/plugins/half-bold/
```

将两个文件放入该目录，最终结构如下：

```text
<Vault>/.obsidian/plugins/half-bold/
├── main.js
└── manifest.json
```

然后：

1. 重启 Obsidian，或重新加载插件列表
2. 打开「设置 → 第三方插件」
3. 启用 `Half Bold`
4. 打开一篇笔记并切换到 Reading View

> 不建议把正在开发的插件目录直接放在 iCloud Vault 中跨设备同步。iCloud 可能将
> JavaScript/CSS 文件变成按需下载的 `dataless` 占位文件，Obsidian 会在启动加载插件时
> 等待文件读取并提示插件加载超时。
>
> 发布包现在只依赖 `main.js` 和 `manifest.json`；样式源文件位于仓库的 `src/styles.css`，
> 并在构建时内嵌到 `main.js`。发布目录中不应存在 `styles.css`，否则 Obsidian 仍会尝试
> 自动读取它。

### 多设备同步建议

插件的 `main.js` 是 Obsidian 启动时必须读取的文件，因此任何云盘方案都必须保证它在本机
已经下载完成。最稳妥的方案是使用 Obsidian Sync；它会在设备上保留本地 Vault 副本，并且
可以在 Sync 设置中分别打开 **Installed community plugins list** 和
**Active community plugin list**。

如果继续使用 iCloud：

1. 在每台 Mac 上对 `iCloud Drive/Obsidian/<Vault>` 选择「始终保留下载」；
2. 较旧 macOS 上关闭 iCloud 的「优化 Mac 存储」；
3. 在另一台设备打开 Vault 前，先确认 iCloud 已完成同步；
4. 确认插件目录中只有 `main.js`、`manifest.json` 和 Obsidian 生成的 `data.json`，
   不要保留旧的 `styles.css`；
5. 只在一台设备上启用插件，等待 `.obsidian/community-plugins.json` 同步完成后，再在
   其他设备重新加载插件列表。

可以在 macOS 上检查插件文件是否仍是 iCloud 占位文件：

```bash
ls -lO "<Vault>/.obsidian/plugins/half-bold"
```

如果输出包含 `dataless` 或 `compressed`，先在 Finder 中选择「下载」或「始终保留下载」，
再启动 Obsidian。

### 从源码构建

要求：

- Node.js
- npm

克隆仓库并安装依赖：

```bash
git clone https://github.com/aaronfang/obsidian-half-bold.git
cd obsidian-half-bold
npm install
```

运行测试和类型检查：

```bash
npm test
npm run typecheck
```

构建插件：

```bash
npm run build
```

构建完成后，将以下文件复制到 Vault 插件目录：

```text
main.js
manifest.json
```

## 使用方法

### 开启和关闭

可以通过以下方式切换：

- 点击左侧 Ribbon 中的粗体图标
- 打开命令面板，执行 `切换 Half Bold / Toggle Half Bold`
- 在插件设置中修改启用开关

刷新当前阅读视图：

```text
刷新 Half Bold / Refresh Half Bold
```

### 插件设置

打开「设置 → 第三方插件 → Half Bold」，可以调整：

#### 强调比例

Classic 模式下控制每个英文单词或中文阅读单元中保持强调的比例。默认值为 `0.35`。

#### 强调模式

- `Semantic`：只强调部分高价值词或短语，选中的词完整加粗；
- `Classic`：对每个英文单词或中文阅读单元强调前半部分。

#### 语义分析器

- `Heuristic`：使用本地停用词、词长、技术术语和密度规则；
- `Ollama`：从文件列表右键分析 Markdown 文章，使用本机 Ollama 模型评分。

分析结果保存到文章旁：

```text
<note>.md.half-bold.semantic.json
```

文章未修改时会复用缓存，分析进度和完成状态会显示在 Notice 和状态栏中。

#### 淡化透明度

控制未强调文字的可见程度。数值越低，后半部分越不突出。

#### 强调粗细

控制强调文字的描边和视觉落点强度。

#### 跳过间隔

每处理一个阅读单元后跳过的单元数量。

- `0`：处理全部单元
- `1`：处理一个、跳过一个
- 更大的值：减少视觉强调密度

#### 中文分词

- `智能分词 / Smart`：使用原生 `Intl.Segmenter` 识别中文词语，再合并为较自然的阅读单元
- `固定字数回退 / Fixed`：使用固定字数分组，适合智能分词结果不符合预期的内容

#### 渲染方式

- `自动 / Auto`：优先使用 CSS Custom Highlight
- `Modern`：使用不改写 DOM 的 CSS Highlight 渲染
- `Classic`：使用兼容性更好的 DOM 包装渲染

通常建议保持 `Auto`。

## 典型测试文本

可以使用下面的内容检查插件是否工作：

```text
This is an English sentence for testing Half Bold.
这是一个用于测试 Half Bold 的中文句子。
视频讲解 Codex 的基础应用教程，并介绍本地文件处理流程。
```

请确认笔记处于 Reading View，而不是 Live Preview。

## 开发结构

```text
src/
├── core/
│   ├── textWalker.ts       # 中英文文本分词和阅读单元计算
│   └── types.ts            # 核心类型
├── obsidian/
│   ├── exclusions.ts       # 阅读视图节点收集与排除规则
│   └── previewScanner.ts   # Reading View 扫描
├── renderers/
│   ├── highlightRenderer.ts # CSS Custom Highlight 渲染
│   ├── classicRenderer.ts   # Classic 兼容渲染
│   └── renderer.ts          # 渲染器接口
├── compatibility.ts        # 浏览器能力检测
├── main.ts                 # 插件入口和生命周期
└── settings.ts             # 设置页
```

## 隐私

Half Bold 的规则分词、缓存匹配和渲染均在本地 Obsidian 环境中完成。启用 Ollama 时，文章内容会发送到用户配置的本机 Ollama 服务，不会发送到 Half Bold 自有服务器或第三方云端 API。

## 许可证

当前仓库尚未指定开源许可证。如需公开分发，建议后续补充合适的 License 文件。
