# Web 前端部署（Cloudflare Pages）

## C 端生产发布

账号和 Pages 项目均为 `lyraora-web`，生产分支为 `main`，构建目录为 `dist-client`。正式入口为 `https://www.lyraora.com`，Pages 地址为 `https://lyraora-web.pages.dev`。DNS 和证书独立于代码发布，首次切换时应先确认自定义域名已激活。保留用户站 functions。

- 在前端仓库使用 Wrangler 授权并激活 `lyraora-web` 配置。部署脚本通过账号名称查找唯一的账号 ID，并检查 Pages 项目域名。旧的项目、分支或账号覆盖值会中止部署。不要提交凭据或账号 ID。
- 运行 `pnpm run deploy:pages:dry-run` 核实账号和目标。运行 `pwsh -File scripts/deploy-web.ps1 -DryRun` 额外检查架构、国际化和生产构建。
- 本地发布执行 `pwsh -File scripts/deploy-web.ps1`，完成后校验正式域名版本、入口资源及聊天脚本。只需构建上传时执行 `pnpm run deploy:pages`。正式域名未激活时，校验失败不代表上传失败，先检查 Pages 部署记录。
- 推送到 main 只触发 GitHub Actions 质量检查。生产发布需手动执行上述命令，无需配置 GitHub 部署密钥。
- C 端默认使用 `https://api.xiaodongding.dpdns.org`，管理入口为 `https://admin.lyraora.com`。旧的 xiaod 项目不再接收 C 端发布。回退时在新项目的生产部署历史中选择已验证版本。
- 变更发布逻辑时运行 `node --test scripts/pages-target.test.mjs`。

## 管理端独立发布

管理站使用独立的 dinqor-admin 账号、同名 Pages 项目及 main 分支。设置 VITE_ADMIN_ORIGIN=https://admin.lyraora.com、VITE_ADMIN_API_ORIGIN=https://dinqor-admin-gateway.dinqor.workers.dev 和 VITE_WORKSPACE_ORIGIN（已生效的用户站地址）。运行 pnpm build:admin，在不包含 functions 的目录单独发布 dist-admin。admin.lyraora.com 为该 Pages 项目的自定义域名，DNS 在 lyraora.com 所在账号以灰云 CNAME 指向 dinqor-admin.pages.dev；管理网关 Worker（dinqor 账号 dinqor-admin-gateway）的 ADMIN_SITE_ORIGIN 必须同步为 https://admin.lyraora.com，否则管理登录会被 Origin 校验拒绝。

## 管理端同源 API（2026-12-15）

`build:admin` 将 `VITE_ADMIN_ORIGIN` 作为浏览器 API 基址，`VITE_ADMIN_API_ORIGIN` 仅作为管理站 Pages Worker 固定上游，不可配置为用户 API 或管理站自己。`dist-admin` 必须同时发布 `_worker.js` 和 `_routes.json`，不要套用用户站 `functions/`。发布前执行 `node --test scripts/admin-edge.test.mjs`。仅 `/api/auth/*` 和 `/api/admin/*` 可转发，跨站请求不放行，预览站只允许无凭据的公开短信配置 GET。用户站构建、支付和聊天不经过该代理。管理站仍使用 Bearer 和原有 Core 身份服务，不支持 Cookie 身份；独立身份上线时必须一起切换会话契约。
