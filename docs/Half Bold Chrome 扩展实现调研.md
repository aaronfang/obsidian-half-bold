# Half Bold Chrome 扩展实现调研

> 调研日期：2026-08-07
> 
> 目标：为在 Obsidian 中复刻 Half Bold 的阅读辅助功能提供实现依据。

## 1. 本机安装位置

已确认本机 Chrome 默认 Profile 安装了目标扩展：

- 扩展名称：`Half Bold: Speed Reading & Dyslexic Font for ADHD`
- Extension ID：`ndgbjebkdbfehipdojkdldkddgggbdoj`
- 版本：`2.0.4`
- 安装目录：

`C:\Users\aaronfang\AppData\Local\Google\Chrome\User Data\Default\Extensions\ndgbjebkdbfehipdojkdldkddgggbdoj\2.0.4_0`

本次分析的是 Chrome 下载的编译产物，不是开发源码。主要文件：

- `manifest.json`：Manifest V3 清单
- `speedflow.51d5e7d9.js`：网页 Content Script 和核心格式化引擎，约 40 KB
- `static/background/index.js`：Service Worker，约 19 KB
- `sidepanel.b7741352.js`：React/Plasmo 侧边栏，约 4.5 MB
- `tabs/reader.ecf26751.js`：独立 Reader/编辑器/文件转换器，约 4.5 MB
- `tabs/reader.02177658.css`：Reader 样式
- `assets/fonts/`：Fast Sans、Fast Serif、Fast Mono 以及 OpenDyslexic 等字体

## 2. 扩展整体架构

### Manifest V3

`manifest.json` 声明：

- `manifest_version: 3`
- Service Worker：`static/background/index.js`
- Content Script：`speedflow.51d5e7d9.js`
- `matches: ["<all_urls>"]`
- `all_frames: true`
- 权限：`storage`、`sidePanel`、`activeTab`、`tabs`
- 侧边栏入口：`sidepanel.html`
- 快捷键：`Alt+B`，命令名为 `toggle-reader`
- Web Accessible Resources：网页可访问字体和图标资源

Chrome 官方文档说明，静态 `content_scripts` 会在匹配 URL 的页面自动注入；`all_frames: true` 会让满足匹配条件的 iframe 也获得脚本。详见：[Content scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts)。

### 组件职责

```text
Service Worker
  ├─ 管理快捷键、工具栏 badge、侧边栏打开
  ├─ 读取全局配置并计算当前 tab 状态
  └─ 向各 tab 的 Content Script 发送 TOGGLE_MODE

Content Script（每个页面/frame）
  ├─ 读取 chrome.storage.local 配置
  ├─ 创建 CSS 样式
  ├─ FlowEngine 遍历文本并产生 Range
  ├─ Modern：CSS Custom Highlight API
  └─ Classic：插入 sf-text/sf-bold/sf-faded 元素

Side Panel
  ├─ 阅读模式和样式设置
  ├─ 当前网站的局部设置
  ├─ TXT/DOCX/EPUB 转换
  └─ Fast Font 下载

Reader Tab
  ├─ 独立阅读/编辑页面
  ├─ IndexedDB 保存内容和阅读器设置
  └─ 使用同一套速度阅读配置
```

侧边栏由 `chrome.sidePanel` 提供；Chrome 官方文档要求 Manifest V3 中声明 `sidePanel` 权限，并可通过 `openPanelOnActionClick` 让点击扩展图标打开侧边栏。详见：[Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)。

## 3. 核心算法：单词前半段强调

### 文本切分

`TextWalker` 使用 Unicode 正则：

```text
/\p{L}+/gu
```

因此它处理的是连续字母片段，而不是任意空白分隔的字符串。数字、标点通常不进入强调范围。

默认强调比例来自 `highlightDepth: 0.6`。精确计算为：

```text
highlightLength = max(1, ceil(wordLength * depth))
```

长度不超过 2 的单词直接全部强调。例如，在默认配置下：

- 5 个字母：前 3 个强调，后 2 个淡化
- 8 个字母：前 5 个强调，后 3 个淡化
- 1～2 个字母：全部强调

每个单词被拆为两类范围：`primary` 和 `secondary`。`skipInterval` 大于 0 时，按单词计数跳过部分单词。

### 排除内容

默认排除：

- `SCRIPT`、`STYLE`、`NOSCRIPT`
- `TEXTAREA`、`INPUT`
- `PRE`、`CODE`
- `contenteditable`
- SVG、图片、图标类节点
- 已处理的 `sf-text`、`sf-bold`、`sf-faded`

另有网站特定排除规则，例如 LinkedIn、Google Play Books、YouTube、Notion、Grammarly。

### Modern Mode：不改 DOM

`HighlightAPIRenderer`：

1. 为单词前半段创建 `Range`；
2. 将强调范围放入 `Highlight`；
3. 通过 `CSS.highlights.set("saccade", highlight)` 注册；
4. 将剩余范围注册到 `saccade-faded`；
5. 用 `::highlight(saccade)` 和 `::highlight(saccade-faded)` 设置样式。

此模式不插入 `<span>` 或自定义元素，因此保留原始 DOM，适合 Gmail、React 等动态页面。

W3C CSS Custom Highlight API 定义了 `Highlight`、`CSS.highlights` 和 `::highlight()` 的关系，并明确说明该机制不会创建或改写 DOM 元素。详见：[CSS Custom Highlight API](https://drafts.csswg.org/css-highlight-api-1/)。

### Classic Mode：改写文本节点

`DomMutationRenderer`：

1. 使用 `TreeWalker` 找文本节点；
2. 记录每个 Range 的起止 offset；
3. 将原始文本替换为：

```text
<sf-text data-sf>
  原始未强调部分
  <sf-bold>单词前半段</sf-bold>
  <sf-faded>单词后半段</sf-faded>
</sf-text>
```

4. `MutationObserver` 监听动态页面新增或修改的文本；
5. `IntersectionObserver` 只处理接近可视区域的元素；
6. 处理和清理都按批次执行，以降低卡顿；
7. 关闭时将 `sf-text` 替换回纯文本并 `normalize()` 父节点。

该模式是真实 DOM 包装，兼容性较好，但可能影响翻译、选择、站点脚本和 DOM 结构。默认配置中的 `allowTranslation` 为 `false`，Classic 模式会加上 `translate="no"` 和 `notranslate`。

## 4. 实际样式和设置

默认配置位于打包模块 `storageTypes` 中：

```text
isEnabled: false
mode: "global"
highlightDepth: 0.6
skipInterval: 0
fadedOpacity: 0.8
lineHeight: 1
fontSizeBoost: 0
saccadeStyle: "bold"
saccadeColor: "inherit"
saccadeFadedColor: "inherit"
saccadeBoldness: 3
renderMode: "classic"
enableIframes: true
allowTranslation: false
siteExclusions: []
siteConfigs: {}
```

支持的强调风格：

- `bold`：字体粗细 400/600/700/800/900；强度 3～5 还会增加细微 `text-shadow`
- `highlight`：背景色高亮，文字变黑
- `underline`
- `dotted`
- `dashed`

侧边栏实际包含：

- Modern / Classic 模式
- Strength：强调比例
- Opacity：未强调文字的透明度
- Weight：粗体权重
- Line Height
- Skip：跳过间隔
- Ink / Fade 颜色
- 全局设置或仅当前网站设置
- 网站排除规则
- Preset、导入/导出设置
- Reading、Editor、Converter、Fast Fonts 四个功能页

一个值得注意的事实：虽然产品页面把 Modern Mode 描述为新的标准模式，但安装包的 `DEFAULT_CONFIG.renderMode` 实际是 `"classic"`。

## 5. 配置和通信

`StorageManager` 使用 `@plasmohq/storage`，底层区域为 `chrome.storage.local`，主键为：

```text
speed-flow-config
```

旧版本配置键 `prefStore` 会迁移到新结构。配置变化通过 storage watcher 广播到 Content Script。

修改设置时，Side Panel：

1. 保存新的全局配置；
2. 读取当前 hostname 的 site config；
3. 调用 `chrome.tabs.sendMessage(..., {type: "APPLY_CONFIG", config})`；
4. Content Script 根据变化决定只更新 CSS，还是先清理后重新处理 DOM；
5. Service Worker 更新工具栏 badge。

快捷键 `Alt+B` 会反转全局 `isEnabled`，再向所有 tab 发送 `{type: "TOGGLE_MODE"}`。

Chrome 官方文档确认 `chrome.storage.local` 可从 Service Worker、Content Script 和扩展页面使用，并支持 `onChanged` 监听。详见：[chrome.storage](https://developer.chrome.com/docs/extensions/reference/api/storage) 和 [消息传递](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)。

## 6. Reader、文件转换和字体

### 文件转换

Reader 使用：

- TXT：读取文本并将换行转成 `<br>`
- DOCX：使用 `mammoth` 转换为 HTML
- EPUB：使用 `epubjs` 读取 spine、章节、图片和链接

转换后的内容保存到 IndexedDB：

```text
数据库：speedflow-reader
对象仓库：reader
键：text、title、metadata、localSettings、viewerSettings
```

### 字体

扩展包内有：

- `Fast_Sans.ttf`
- `Fast_Serif.ttf`
- `Fast_Mono.ttf`
- `Fast_OpenDyslexic/*.otf`
- Kindle 版本的 Fast Sans、Fast Serif、Fast OpenDyslexic

静态分析显示，`speedflow.51d5e7d9.js` 中没有 `font-family` 或 `FontFace` 逻辑；网页 Content Script 主要负责强调/淡化，不负责给任意网页切换字体。字体主要由 Reader 的预览和 Fast Fonts 功能使用，并可下载为桌面字体或 Kindle ZIP。

因此，产品名中的 “Dyslexic Font” 不等于网页格式化引擎会自动给每个网站换字体。

## 7. 隐私和网络调用静态检查

已检查 `manifest.json`、Content Script、Service Worker、Side Panel 和 Reader：

- Content Script 没有发现 `fetch` 或 `XMLHttpRequest`；
- 没有发现向自有 API 上传阅读文本的代码；
- `AffiliateManager.getCountry()` 只根据本地 `localStorage`、时区和浏览器语言判断国家；
- Side Panel 的 `fetch` 主要用于读取扩展包内的字体资源，再生成下载文件；
- 打包代码中的外部 URL 主要是官网、反馈、说明页、CloudConvert/PDF2Go 链接和开源依赖许可证链接。

这属于静态代码结论，不能替代运行时网络面板验证。Chrome Web Store 页面另有开发者隐私声明：[Chrome Web Store 页面](https://chromewebstore.google.com/detail/half-bold-speed-reading-d/ndgbjebkdbfehipdojkdldkddgggbdoj)。

## 8. Obsidian 插件复刻建议

建议不要把 Chrome 扩展完整搬进 Obsidian，而是复用核心算法、拆开渲染层：

1. **纯算法层**：输入文本节点或 Markdown 字符串，输出字母范围 `(start, end, type)`；实现 Unicode 字母识别、`ceil(length * depth)`、短词规则和 skip interval。
2. **阅读视图渲染层**：优先使用 `Range + CSS.highlights`，不改写 Obsidian Preview DOM；开关时只增删 `CSS.highlights` 注册项。
3. **实时预览渲染层**：不要直接包裹 CodeMirror 的 DOM；使用 CodeMirror 6 decorations，或者只在当前编辑器未激活时处理 Preview DOM。
4. **排除层**：排除代码块、数学块、frontmatter、链接 URL、标签、输入控件和插件自身节点。
5. **设置层**：先实现 `enabled`、`highlightDepth`、`fadedOpacity`、`saccadeBoldness`、`renderMode`、`skipInterval`；字体和 DOCX/EPUB Reader 可以作为后续独立功能。
6. **兼容性探针**：启动时检测 `CSS.highlights`、`Highlight` 和 `Range`；不支持时回退到 span 包装，但默认应优先使用不改 DOM 的路径。

### 最小可行版本

第一版只需：

- 命令面板命令和 ribbon 开关；
- Obsidian 阅读视图的半粗体/淡化；
- 亮度、强调比例、粗细设置；
- 代码块和数学块排除；
- 当前文件或全局开关；
- CSS Custom Highlight API，不做文档转换和字体下载。

## 来源索引

- 本机扩展 `manifest.json`、`speedflow.51d5e7d9.js`、`static/background/index.js`、`sidepanel.b7741352.js`、`tabs/reader.ecf26751.js`
- [Half Bold 官方网站](https://halfbold.vercel.app/)
- [Half Bold 速度阅读模式说明](https://halfbold.vercel.app/features/speed-reading)
- [Chrome Web Store 官方页面](https://chromewebstore.google.com/detail/half-bold-speed-reading-d/ndgbjebkdbfehipdojkdldkddgggbdoj)
- [Chrome Content Scripts](https://developer.chrome.com/docs/extensions/reference/manifest/content-scripts)
- [Chrome Side Panel API](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
- [Chrome Storage API](https://developer.chrome.com/docs/extensions/reference/api/storage)
- [Chrome Extension Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
- [W3C CSS Custom Highlight API](https://drafts.csswg.org/css-highlight-api-1/)
