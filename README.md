<h1 align="center">
  DawnUI
  <a href="https://github.com/csuyincs-creator/dawnui/stargazers"><img src="https://img.shields.io/github/stars/csuyincs-creator/dawnui?style=flat&amp;logo=github&amp;label=Stars&amp;color=ff8045" alt="GitHub Stars"></a>
</h1>

<p align="center">
  <b>495 个组件 · 9 个应用界面 · 2 个创意网站</b><br>
  495 components · 9 app interfaces · 2 creative websites
</p>

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/">在线体验 · Live</a>　·　
  <a href="#npm--cli">npm &amp; CLI</a>　·　
  <a href="#mcp">Agent 接入 · MCP</a>　·　
  <a href="skills/dawnui/SKILL.md">Skill</a>　·　
  <a href="#中文">中文</a>　·　
  <a href="#english">English</a>　·　
  <a href="https://dawnui.csuyincs.dpdns.org/insights/">访问数据 · Traffic</a>　·　
  <a href="https://dawnui.csuyincs.dpdns.org/works/">作品 · Works</a>　·　
  <a href="https://dawnui.csuyincs.dpdns.org/author/">作者 · Author</a>
</p>

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/"><img src="docs/readme/home.png" width="880" alt="DawnUI 浅色首页，导航下方可切换组件、应用和创意，首屏展示八个可交互组件 · DawnUI in light mode"></a>
</p>

## npm & CLI

在项目目录运行以下命令，从官网安装 DawnUI Free，搜索组件并导出第一个 HTML 文件。需要 Node.js 22.13+。

Run these commands in your project with Node.js 22.13+ to install DawnUI Free from the official site, search the library and export a component.

```sh
npm install https://dawnui.csuyincs.dpdns.org/downloads/dawnui-0.2.0.tgz
npx dawnui search "玻璃"
npx dawnui add cut-room
```

直接打开 `dawnui/cut-room.html` 即可离线体验和编辑。更多命令和 React 用法见[安装包说明](npm/README.md)。

Open `dawnui/cut-room.html` in your browser to try it offline. See the [package guide](npm/README.md) for more commands and React examples.

<details>
<summary>从源码打包 · Build from source</summary>

在仓库根目录运行 `npm run build:npm`，安装包生成在 `.npm-assets/`。

Run `npm run build:npm` from the repository root to create the archive in `.npm-assets/`.

</details>

## MCP

在支持远程 MCP 的客户端添加 **DawnUI**，选择 **Streamable HTTP**，认证选 **无**。无需克隆仓库或安装 Node.js。

Add **DawnUI** as a remote MCP server. Choose **Streamable HTTP** and **no authentication**. No local installation is required.

```text
https://mcp.csuyincs.dpdns.org/mcp
```

> 在 DawnUI 里找一个按住时逐渐碎纸、松手就能取消的删除按钮。先给我预览，再把完整 HTML 保存为 demo.html。
>
> Find a DawnUI delete button that shreds a document while I hold it and cancels when I release early. Show me the preview, then save the standalone HTML as demo.html.

[试用碎纸删除 · Try Cut Room](https://mcp.csuyincs.dpdns.org/registry/components/cut-room.html) · [接入指南 · Setup](docs/agents.md) · [服务状态 · Status](https://mcp.csuyincs.dpdns.org/)

<details>
<summary>四个只读工具 · Four read-only tools</summary>

| Tool | 用途 | Example |
| --- | --- | --- |
| `list_collections` | 查看合集、类型和许可 | `{}` |
| `search_components` | 按中英文关键词、合集或类型搜索 | `{"query":"碎纸删除","collection":"08"}` |
| `get_component` | 获取预览、完整文件地址和 SHA-256 | `{"id":"cut-room"}` |
| `read_component_source` | 分段读取 HTML，使用返回的 `next` 继续 | `{"id":"cut-room","offset":0}` |

</details>

## 中文

在 DawnUI 里，可以从一处交互开始，也可以从完整的网页往回看。试着拖动首页的黑胶唱片，再打开 THIRTY-THREE 唱片厂牌，看看同一个搓碟动作怎样用在网站首屏。

### [组件 · Components](https://dawnui.csuyincs.dpdns.org/components/)

495 个组件分为弹性、瞬间、机制、仪器、精简、构件、[维度](https://dawnui.csuyincs.dpdns.org/components/?set=10)、[手感](https://dawnui.csuyincs.dpdns.org/components/?set=14)、[智能](https://dawnui.csuyincs.dpdns.org/components/?set=15)、[默契](https://dawnui.csuyincs.dpdns.org/components/?set=16)、[直觉](https://dawnui.csuyincs.dpdns.org/components/?set=17)、[微缩](https://dawnui.csuyincs.dpdns.org/components/?set=miniature)、[刻度](https://dawnui.csuyincs.dpdns.org/components/?set=scale)、[轻巧](https://dawnui.csuyincs.dpdns.org/components/?set=light)十四个合集。按 11 种类型筛选，或用「问 MOSS」搜索。421 个可以动手操作，74 个自动演示。

<details>
<summary>09 智能 · 36 个 AI 交互组件 · AI interactions</summary>

从输入提示词、引用上下文到审批操作，「提问」「工作」「回答」三组各有 12 个组件。演示在浏览器本地运行，无需 API 密钥。

[![09 智能组件合集 · AI interactions](docs/readme/ai.png)](https://dawnui.csuyincs.dpdns.org/components/?set=15)

</details>

[3D 模型](https://dawnui.csuyincs.dpdns.org/components/?type=models)收录在「06 构件」。点一下 Codex 教授让他挥手，或拆开 MOSS 查看内部结构。可下载 GLB，也可复制完整 HTML 保留交互。

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/components/"><img src="docs/readme/components.png" width="880" alt="组件库的流体玻璃精选作品、筛选栏和组件网格 · Component library with featured glass cards"></a>
</p>

[微缩](https://dawnui.csuyincs.dpdns.org/components/?set=miniature)、[刻度](https://dawnui.csuyincs.dpdns.org/components/?set=scale)和[轻巧](https://dawnui.csuyincs.dpdns.org/components/?set=light)各有 36 件圆盘组件。可以操作微型机械臂、拨动测量仪表，或把日常控件带进自己的网页。

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/components/?set=miniature"><img src="docs/readme/miniature.png" width="880" alt="微缩合集的可交互圆盘组件 · Interactive dials in Miniature"></a>
</p>

**带走一个组件**　打开组件详情，点击「复制完整文件」，保存为 `.html` 即可单独运行。「维度」「默契」「直觉」已将 React 运行库内置到导出文件中，无需安装。

### [应用 · Applications](https://dawnui.csuyincs.dpdns.org/apps/)

打开[团队分析](https://dawnui.csuyincs.dpdns.org/apps/#analytics)，旋转任务图，选中一天查看交付量，再切换到热力图对比整周的变化。也可以在[折线速递](https://dawnui.csuyincs.dpdns.org/apps/#delivery)追踪包裹，在[航空旅行](https://dawnui.csuyincs.dpdns.org/apps/#air)挑选座位，或在[智能体运维](https://dawnui.csuyincs.dpdns.org/apps/#agents)中模拟审批。九个应用均支持中英文切换，使用演示数据。

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/apps/"><img src="docs/readme/apps.png" width="880" alt="九个可交互应用界面，首行依次为 AI 工作台、团队分析和创作者平台 · Nine interactive app interfaces"></a>
</p>

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/apps/#analytics"><img src="docs/readme/analytics.png" width="880" alt="团队分析的任务趋势与活跃热力图 · Team analytics"></a>
</p>

### [创意 · Creative](https://dawnui.csuyincs.dpdns.org/creative/)

- [THIRTY-THREE](https://dawnui.csuyincs.dpdns.org/creative/#thirty-three)　拖动黑胶唱片，松手看它靠惯性继续转动。点开专辑封面，用左右键切换。
- [VANTA](https://dawnui.csuyincs.dpdns.org/creative/#vanta)　放大外套上的雨珠和拉链，旋转斜挎包，再拆开看肩带、包体和前袋。

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/creative/"><img src="docs/readme/creative.png" width="880" alt="THIRTY-THREE 独立唱片厂牌与 VANTA 机能服饰 · Two interactive brand sites"></a>
</p>

### [过程灵感 · In Progress](https://dawnui.csuyincs.dpdns.org/process/)

从页脚进入画廊，或用索引浏览 12 个交互实验和 3 套图鉴。在[暗房](https://dawnui.csuyincs.dpdns.org/process/#darkroom)里叠印底片，在[智能家居](https://dawnui.csuyincs.dpdns.org/process/#home)里调节客厅温度、对比每日用电量，或打开 [Bento](https://dawnui.csuyincs.dpdns.org/process/#bento) 的天气主题，拨动雨夜油纸伞。这些作品单独计数。

<p align="center">
  <a href="https://dawnui.csuyincs.dpdns.org/process/"><img src="docs/readme/process.png" width="880" alt="过程灵感画廊中的褶影吊灯、列车与行李箱 · In Progress gallery"></a>
</p>

### [访问数据 · Traffic](https://dawnui.csuyincs.dpdns.org/insights/)

首页展示官网自 2026 年 12 月 20 日以来的访问次数、近七日趋势和累计浏览次数。点击查看分时数据、热门页面、来源、地区与设备。Cloudflare Web Analytics 每小时汇总，重复访问也会计入。

Explore hourly visits, page views, referrers and popular pages on the public dashboard. Visits include returning visitors. The independent [traffic Worker](docs/cloudflare.md#traffic) serves aggregate data only.

### [作品 · Works](https://dawnui.csuyincs.dpdns.org/works/)

<details>
<summary>展开作品页 · Videos and articles</summary>

[![视频和文章 · Videos and articles](docs/readme/works.png)](https://dawnui.csuyincs.dpdns.org/works/)

</details>

### Skill 与本地导出 · Local export

已克隆仓库时，在根目录用 Node.js 22.13+ 搜索并导出组件。命令直接读取本地索引，无需安装 npm 依赖。输出文件须使用新文件名。

From a checkout, run these commands with Node.js 22.13+ to search offline and export a standalone file. Choose an unused filename.

```sh
node skills/dawnui/scripts/dawnui.mjs search "碎纸删除" 08
node skills/dawnui/scripts/dawnui.mjs export cut-room ./demo.html
```

[安装 Skill · Install](docs/agents.md#skill) · [组件索引 · Registry](registry/index.json) · [Cloudflare 部署 · Deployment](docs/cloudflare.md)

### 本地运行

在仓库根目录启动静态服务器，打开 [localhost:5178](http://localhost:5178/)。仓库提供可直接预览的站点文件，创意网站包含打包好的前端依赖。

```sh
git clone https://github.com/csuyincs-creator/dawnui.git
cd dawnui
python3 -m http.server 5178
```

| 目录 · Directory | 内容 · Contents |
| --- | --- |
| `mcp/` · `skills/dawnui/` | 远程服务与本地工具 · MCP server and agent skill |
| `registry/` | 双语索引与独立 HTML · Bilingual index and standalone HTML files |
| `components/` | 组件搜索、筛选与单文件导出 · Search, filter and export components |
| `apps/` · `creative/` | 应用和创意网站入口 · App and creative galleries |
| `process/` | 页脚的「过程灵感」收录[智能家居](https://dawnui.csuyincs.dpdns.org/process/#home)、摄影实验室、动效试作与三套图鉴 · In Progress includes Smart Home, Camera Lab (WebGL 2), motion studies and three collections |
| `web/` | 交互页面、预览图与资源 · Interactive pages, thumbnails and assets |
| `works/` · `author/` | 视频、文章与作者介绍 · Videos, articles and author profile |
| `lib/` · `site/` | 组件源码、共用样式、目录与作品数据 · Component source, styles and catalogues |

### 许可

DawnUI Free 的原创代码采用 [MIT 协议](LICENSE.md)，允许商用、修改和再分发。分发时请保留版权和许可声明。第三方字体、素材和依赖遵循各自的许可。

## English

Try dragging the record on the home page, then open THIRTY-THREE to see how the same gesture works at the scale of a full website.

- **[Components](https://dawnui.csuyincs.dpdns.org/components/)** — 495 interactions in fourteen sets, including 36 [Dimensions](https://dawnui.csuyincs.dpdns.org/components/?set=10) cards, 36 [Tactile](https://dawnui.csuyincs.dpdns.org/components/?set=14) controls, 36 [AI](https://dawnui.csuyincs.dpdns.org/components/?set=15) components, 36 [Rapport](https://dawnui.csuyincs.dpdns.org/components/?set=16) controls and 36 [Intuition](https://dawnui.csuyincs.dpdns.org/components/?set=17) tools. Filter by type or search with Ask MOSS. Try 421 hands-on components and watch 74 animated demos. Open a component and choose **Copy full file** to save it as a standalone HTML page. Dimensions, Rapport and Intuition exports include the React runtime. The [3D models](https://dawnui.csuyincs.dpdns.org/components/?type=models) in Blocks support GLB downloads and offline interaction.
- **[Applications](https://dawnui.csuyincs.dpdns.org/apps/)** — Rotate the task graph in [Team Analytics](https://dawnui.csuyincs.dpdns.org/apps/#analytics), select a day, then compare deliveries across the week in the heatmap. Track a parcel in [Fold Express](https://dawnui.csuyincs.dpdns.org/apps/#delivery), choose a seat in [Dawn Air](https://dawnui.csuyincs.dpdns.org/apps/#air) or review a request in [Agent Operations](https://dawnui.csuyincs.dpdns.org/apps/#agents). All nine demos support English and Chinese and use sample data.
- **[Creative](https://dawnui.csuyincs.dpdns.org/creative/)** — Spin the vinyl and browse album art at THIRTY-THREE. Inspect the fabric and take apart a 3D sling bag at VANTA.

- **[In Progress](https://dawnui.csuyincs.dpdns.org/process/)** — Browse 12 studies and three collections in the gallery or index. Layer negatives in the [Darkroom](https://dawnui.csuyincs.dpdns.org/process/#darkroom), adjust the thermostat and compare daily energy use in [Smart Home](https://dawnui.csuyincs.dpdns.org/process/#home), or move a paper umbrella in the rain in [Bento](https://dawnui.csuyincs.dpdns.org/process/#bento). These works are counted separately.

To run the site locally, follow the [setup steps](#本地运行) above. The static site includes the bundled libraries for the creative demos.

Connect your agent via [remote MCP](#mcp) or [install the Skill](docs/agents.md#skill). The [standalone HTML exports](registry/components/) work offline.

### License

DawnUI Free’s original code is available under the [MIT License](LICENSE.md), including commercial use, modification and redistribution. Keep the copyright and license notices when distributing copies. Third-party fonts, assets and dependencies retain their own licenses.

---

<p align="center">
  Made by <b>清晨方白晓</b> · Fang Baixiao in the morning<br>
  <a href="https://github.com/csuyincs-creator/dawnui">GitHub</a> ·
  <a href="https://dawnui.csuyincs.dpdns.org/">Live</a> ·
  <a href="LICENSE.md">License</a>
</p>

<p align="center"><sub>微信支付 · WeChat Pay</sub></p>
<h3 align="center">请我喝杯咖啡 · Buy me a coffee</h3>

<p align="center">如果 DawnUI 帮你省了点时间，可以请我喝杯咖啡。完全随意，都很感谢。<br>
If DawnUI saved you some time, you can treat me to a coffee. Entirely optional, always appreciated.</p>

<p align="center"><img src="site/tip-qr.png" width="220" alt="WeChat Pay code for 清晨方白晓 / 清晨方白晓的微信收款码"></p>

<p align="center"><sub>用微信扫一扫。在手机微信里，长按二维码即可识别。<br>
Scan with WeChat. In WeChat on your phone, long-press the code.</sub></p>

## Star History

<p align="center">
  <a href="https://www.star-history.com/?repos=csuyincs-creator%2Fdawnui&amp;type=date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=csuyincs-creator/dawnui&amp;type=date&amp;theme=dark">
      <img width="800" alt="DawnUI 的 GitHub Star 增长曲线 · DawnUI stars over time" src="https://api.star-history.com/chart?repos=csuyincs-creator/dawnui&amp;type=date">
    </picture>
  </a>
</p>
