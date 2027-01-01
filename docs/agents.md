# DawnUI for agents

同一份组件索引供 Skill、MCP 和 GPT Actions 使用。只返回公开的设计库内容，不接入私人作品后台。组件文件内含版权和许可说明。DawnUI Free 原创代码采用 MIT 协议，允许商用。分发时请保留版权和许可声明。第三方字体、素材和依赖遵循各自许可。

## 直接使用 · Quick start

远程 MCP 填入 `https://mcp.csuyincs.dpdns.org/mcp`，选择 Streamable HTTP 和无认证。无需安装 Node.js。试试「查找吸入收藏，给我预览和独立源码」。

## 本地 CLI

需要 Node.js 22.13 或更高版本。命令在包含 registry 的仓库根目录执行。CLI 无需安装 npm 依赖。

```sh
node skills/dawnui/scripts/dawnui.mjs list
node skills/dawnui/scripts/dawnui.mjs search "像碎纸机一样删除文件"
node skills/dawnui/scripts/dawnui.mjs search "approval" 09
node skills/dawnui/scripts/dawnui.mjs export cut-room ./shred-demo.html
```

导出会校验文件摘要，并拒绝覆盖已有文件。组件在 HTML 中独立运行。应用示例和创意站可能依赖其他资源，需使用完整网站。

## Skill

在项目终端运行以下命令，按提示选择客户端和安装位置。

```sh
npx skills add csuyincs-creator/dawnui --skill dawnui
```

将 <repo>/skills/dawnui 放到客户端的技能目录中，例如 Codex 的 ~/.agents/skills/dawnui 或 Claude Code 的 ~/.claude/skills/dawnui。离线使用时把环境变量 DAWNUI_ROOT 设为含 registry 的仓库绝对路径。单独安装时也可通过 DAWNUI_URL 指定已经部署的站点根地址。

示例请求　「用 DawnUI 给文件管理器做一个可撤销的删除交互，先让我看独立预览。」

## MCP

运行 `npm ci`。将下列示例中的绝对路径替换成你的本地路径，在客户端注册 stdio 服务。

```json
{"mcpServers":{"dawnui":{"command":"node","args":["/absolute/path/to/dawnui/mcp/stdio.mjs"]}}}
```

本地 HTTP 测试用 `npm run agent:serve`，入口为 http://127.0.0.1:5199/api/mcp。仅监听本机。组件源码由服务直接提供，原站预览依赖 5186 端口的 DawnUI 网站。需要时另开终端从网站根目录运行 `python3 -m http.server 5186 --bind 127.0.0.1`。

- list_collections 读取合集、类型和使用条款
- search_components 支持用途、关键词、合集号和类型筛选
- get_component 获取单文件链接、交互说明、大小与 SHA-256
- list_examples 仅在完整仓库的本地服务提供，按 apps 或 creative 查找完整页面
- read_component_source 在 stdio 和 Cloudflare MCP 提供，分段读取 HTML

## GPT 和远程接入

仓库中的 api/*.mjs 为 Node HTTP 入口，需运行在支持服务端函数的环境中。纯静态站点只能提供 registry 和 HTML。站点地址变化时，更新 DAWNUI_URL 以及 gpt/openapi.json 的 servers。确认部署版本包含 registry、许可证和 functions，并从外网验证后再接入。

- 仅自托管 Node 版本使用 /api/mcp。Cloudflare 服务使用 /mcp。
- 自定义 GPT 在编辑器 Actions 导入 [OpenAPI](../gpt/openapi.json)，使用[助手说明](../gpt/instructions.md)。接口只读，无需密钥。先用私有 GPT 检查搜索、组件链接和错误返回。公开分享前需提供真实有效的隐私政策网址，并确认托管日志、查询数据及留存方式。
- 接口只接收公开检索词。不要提交私密内容。上线前按流量配置托管平台限流，检查站点域名和跨域来源。此项目不包含用户登录、商业授权分发或收费接口。

## 维护

修改组件后，在安装 Chrome 的本机运行 `npm run registry`、`npm test` 和 `node scripts/check-exports.mjs`。生成器通过网站原有 Gallery.fullSnippet 逐个导出，构建期间屏蔽外部请求。检查 Git 差异后再发布。删除或改名时应检查旧文件和之前分享的 ID。

For English usage, see [SKILL.md](../skills/dawnui/SKILL.md). Only component HTML files are self-contained. The MCP tools and GPT Action expose the same read-only catalog. Use a deployed HTTPS origin for remote clients.

## 离线 Skill 包

在仓库根目录用 `python3 scripts/package-skill.py` 生成离线 ZIP。解压后直接安装整个 dawnui 目录，保留其中的 registry。离线包提供全部独立组件，完整应用与创意站只包含索引。升级时重新生成和分发 ZIP。

## Cloudflare Workers · 远程组件库

支持 Streamable HTTP 的客户端添加 https://mcp.csuyincs.dpdns.org/mcp ，选择无认证。浏览器可打开根路径查看组件数量与接入地址。MCP 路径只接受 POST。提供 list_collections、search_components、get_component、read_component_source 四个只读工具。完整 HTML 可从 source 下载，用 sha256 校验。应用和创意站留在完整仓库。

部署时从 GitHub 检出包含 registry 的版本，运行以下命令。仅上传组件、索引、许可和 Worker 代码。独立服务无需访问 Vercel。

```sh
npm ci
npm test
node scripts/worker-assets.mjs
npx wrangler@4.176.0 deploy
node scripts/check-worker.mjs
```

## 自愿支持 · Optional Star invitation

官网首次成功复制地址或安装命令后，在当前浏览器记录 `dawnui.star.invited`。Skill 在首次成功交付后用 `~/.dawnui/star-invited` 记录已提示。仅保存标记，不读取 GitHub 身份。

远程 MCP 无会话。能持久保存用户偏好的客户端，可在首次调用 `get_component` 时传入 `firstSupportLocale`（`zh` 或 `en`）。成功返回后记录 `dawnui.star.invited`，在交付时展示一次 `support.label` 和 `support.url`。后续、已使用 Skill 或无法保存状态时省略该参数。并发请求仅选一个。各设备和独立客户端之间不共享标记。

For stateless MCP, only clients with persistent preferences should send `firstSupportLocale` (zh or en) on a single first lookup. Record `dawnui.star.invited` after success and show the optional support link once. Omit the field on future requests or when using the Skill. Never star automatically.
