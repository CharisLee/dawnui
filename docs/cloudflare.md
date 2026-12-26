# DawnUI · Cloudflare 发布

官网 [dawnui.csuyincs.dpdns.org](https://dawnui.csuyincs.dpdns.org/) 仅使用 Workers Static Assets。组件服务位于 `https://mcp.csuyincs.dpdns.org/mcp`，支持 Streamable HTTP，无需密钥。两者使用独立部署和自定义域名，均不依赖 Vercel。仓库通过 vercel.json 禁用 Git 自动部署。

## 自动发布

在两个 Worker 的 Settings → Build 中分别绑定同一仓库 `csuyincs-creator/dawnui`，根目录均为仓库根目录，生产分支为 `main`，关闭其他分支的预览构建。构建凭据由 Cloudflare 管理。

| Worker | Build command | Deploy command |
| --- | --- | --- |
| dawnui-site | `npm test && npm run build:site` | `npx wrangler@4.176.0 deploy -c wrangler.site.jsonc` |
| dawnui-mcp | `npm test && npm run build:mcp` | `npx wrangler@4.176.0 deploy -c wrangler.jsonc` |

推送后两个构建各自运行，完成时间可能不同。等待两项成功后，在对应提交的工作区运行 `npm run check:release`。该命令将官网和 MCP 的 `/version.json` 与本地 HEAD 比对，也可以用 `npm run check:release -- <完整提交号>` 指定版本。再运行 `npm run check:site` 和 `npm run check:mcp` 验证网页和工具。若其中一项失败，检查对应 Worker 的构建日志并重试同一提交。

## 手动发布与回退

使用 Node.js 22.13+。先用 Wrangler 登录有权限的 Cloudflare 账号。其他维护者自建部署时需更换配置和源码中的域名。不要提交凭据。

```sh
export WORKERS_CI_COMMIT_SHA="$(git rev-parse HEAD)"
npm ci
npm test
npm run build:site
npm run build:mcp
npx wrangler@4.176.0 deploy -c wrangler.site.jsonc
npx wrangler@4.176.0 deploy -c wrangler.jsonc
npm run check:site
npm run check:mcp
```

组件变动时，先在安装 Chrome 的机器上运行 npm run registry，审查导出文件并纳入同一提交。两项服务发布后分别记录版本号。回退可在 Cloudflare 控制台选择对应服务的历史版本，或检出稳定提交后重新构建和部署。

官网发布目录由 scripts/site-assets.mjs 按白名单生成，包含目录路由与 404。MCP 发布目录由 scripts/worker-assets.mjs 校验摘要后生成。两者都不应包含作品后台快照、平台凭据或开发工作区。GPT Actions 的本地样例不随官网部署。

## Traffic

`dawnui-traffic` 独立于官网与 MCP，在每小时整点执行一次。官网从同源 `/insights/traffic.json` 获取 KV 汇总，打开页面不会启动采集。更新 GitHub 上的前端不会覆盖这条独立路由。修改采集逻辑后需另行部署该 Worker。

- 参照 `traffic-worker/wrangler.example.jsonc` 在仓库外配置自己的域名与 TRAFFIC 命名空间。保留精确路径，避免覆盖静态页。复制 collector.mjs 和 worker.mjs 到配置所在目录。自建站要在 collector.mjs 调整 HOST、START 及公开路径白名单。
- 在 Cloudflare 设置加密的 ACCOUNT_TAG、SITE_TAG 和 ANALYTICS_TOKEN。令牌仅需要目标账号的 Account Analytics Read 权限。敏感值不写入仓库、公开构建、前端或日志。
- 起始日为北京时间 2026-12-20。每小时更新一次 report，完整周经过一天延迟后合并到 closed-weeks。保留同一 KV 命名空间，重建前备份历史归档。查询失败时沿用最近成功结果。已排除识别出的机器人，来源和页面按白名单汇总，未列入的值归入其他。访问次数不等同于独立人数。
- 在仓库根目录执行 `node --test traffic-worker/worker.test.mjs`。发布后核对两次整点前后的 end 和 syncedAt、最近 24 小时与累计值。若超过 75 分钟未同步，检查 Cron、访问权限及 KV 配额。
