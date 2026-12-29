# DinQorAI 前端架构

会话分享使用独立公开路由 `/share/:shareToken`，只读取 `/api/agent/conversations/shared/:shareToken`。工作台通过分享图标的锚点浮层生成链接，不以私有 `/app/:conversationId` 地址分享。私有会话加载区分 HTTP 403（无权访问）、404（不存在）与可重试服务错误；失败页面不提供发送和编辑入口，也不把传输错误写成助手消息。

管理对话消息默认使用只读对话视图：用户气泡、助手 Markdown、可折叠计划与文件元数据；长消息折叠，原文弹窗保留换行、制表符与空格，支持复制与 TXT 下载。记录视图及工具/事件分页继续保留。仅渲染诊断接口已返回并脱敏的数据，不代替用户发送或重跑。

管理后台 `/admin/agent-conversations` 默认分页列出用户对话，支持用户 ID、标题和状态筛选；用户列表和详情可直接进入该用户的对话。筛选与列表页码保存在 URL，查看对话及返回时保留。`/admin/agent-conversations?id=275` 提供管理员只读对话诊断，可粘贴会话链接、分页查看消息/工具执行/事件，并导出诊断 JSON。请求归 `features/admin/services`，复用统一 HTTP 客户端；Agent 和 Gateway 双重校验管理员身份。导出按捕获的记录 ID 上界分页读取，失败不生成残缺文件，含脱敏与截断标记；运行中的记录仍可能更新。

> 本文描述当前已落地的迁移状态和目标边界。目录迁移采用兼容出口渐进完成，不要求一次性移动所有历史文件。

## 技术栈

- React 19 + Vite 7
- React Router DOM 7
- Tailwind CSS 4 + CSS Modules
- i18next，支持中文（zh）和英文（en）
- Axios、SSE、Framer Motion、Three.js

## 核心依赖模型

```text
App
 ├── Features
 └── Shared

Feature ──> Shared
Feature ──> another Feature public API（可选，必须保持 DAG）
Shared ──X App / Feature

Feature API ──> src/api transport
```

App 负责应用组装、路由、Provider、Shell、运行时边界和跨 Feature 组合，不负责业务 API、业务 Store、业务规则或业务状态机。

## 当前目录结构

```text
src/
├── app/                         # 应用组装层
│   ├── layouts/
│   │   ├── MainLayout/          # 平台主站 Shell
│   │   └── WorkspaceLayout.jsx  # 工作台 Shell
│   ├── bootstrap/               # 全局启动期 UI 和域名边界
│   ├── errors/                 # ErrorBoundary、404 和运行时兜底
│   ├── providers/              # App 级 Provider 组合
│   ├── update/                 # chunk 更新与运行时刷新边界
│   ├── seo/                    # 路由级 SEO 组合
│   └── routing/                 # 路由配置、懒加载和路由边界
│
├── features/                    # 业务领域
│   ├── auth/
│   ├── authenticator/         # 工作台 2FA (TOTP) 验证器与二维码导入导出
│   ├── admin/
│   ├── agent/
│   ├── account/               # 账户积分等账户能力
│   ├── blog/
│   ├── htmlPreview/            # HTML/SVG 隔离预览能力及其业务接口
│   ├── components/              # 组件展示业务
│   ├── emailReminders/          # 已从 profile 独立迁移
│   ├── home/
│   ├── img2three/
│   ├── knowledge/
│   ├── modules/
│   ├── platformIntegrations/  # CSDN/Juejin 等外部发布平台
│   ├── profile/                 # 账户和平台授权，历史混合内容逐步迁移
│   ├── studio/
│   └── workspace/               # 工作台页面和壳组件
│
├── shared/
│   └── ui/
│       ├── primitives/          # Button 等基础控件
│       ├── overlays/            # Modal、ConfirmModal、RowActionsMenu、TourSpotlight
│       ├── forms/               # FormField、Select、TimezoneSelect、TimeInput
│       ├── data-display/        # DataTable、PhaseCard、SyntaxHighlighter、ContentLayout
│       ├── navigation/          # Pagination、SidebarLayout
│       ├── feedback/            # LoadingSpinner、Skeleton、Toast
│       ├── preview/             # BrowserWindow 等纯展示外壳
│       └── ...
│
├── shared/seo/                  # 与业务无关的页面级 SEO 元数据能力
├── shared/hooks/                # 无业务语义的 Hook；Toast Hook 也从这里消费
├── shared/lib/                  # cn、debounce、storage 等通用技术能力
│
├── api/                         # Transport Infrastructure
│   ├── auth/                    # 凭据存储与 401 恢复协调
│   ├── errors/                 # HTTP/业务错误归一化
│   ├── transfer/               # 上传、下载和进度处理
│   ├── index.js                 # Transport 兼容统一出口
│   ├── authChannel.js           # 跨标签鉴权广播
│   ├── http.js                 # Axios 客户端、拦截器与错误边界
│   └── httpMethods.js           # 请求方法、SSE、取消和传输门面
├── components/                  # 仅保留 Demo 沙箱用户代码的历史 CustomSelect 字符串别名
│   └── common/                  # 停止新增，业务代码不得导入
├── locales/                     # 中文与英文，暂时保持根级
├── styles/
├── config/
├── App.jsx
└── main.jsx
```

## Shared UI 分类

Shared UI 按用途分类，不把 Pattern / Composite 强行变成平级架构层：

```text
shared/ui/
├── primitives/
├── overlays/
├── forms/
├── data-display/
├── navigation/
├── feedback/
└── preview/
```

进入 Shared 必须满足：不理解业务 Entity、业务 API、业务权限、业务路由和业务 Store；同时属于明确的设计系统/技术能力，或已经有真实的跨 Feature 复用。未来可能复用不是迁移理由。

## API 分层

`src/api` 只负责传输能力：

```text
Axios client / interceptors
token injection / refresh coordination
retry / timeout / deduplication / abort
SSE transport
upload / download
HTTP error normalization
```

业务接口应跟随 Feature，例如：

```text
features/knowledge/api/knowledgeApi.js
features/agent/api/agentApi.js
features/blog/api/blogApi.js
features/htmlPreview/components/HtmlSandboxPreview.jsx
```

`HtmlSandboxPreview` 虽然表现为 UI，但它调用预览业务接口，因此归 `features/htmlPreview`；Shared 的 `CodeBlock` 只接受可选 `previewComponent`，通过能力注入保持依赖方向。

当前项目所有网络请求仍必须复用 `src/api/http.js` 导出的封装，禁止新增 Axios 实例或原生 `fetch` API 请求。

Transport 的职责按以下边界拆分：

```text
http.js
  Axios 实例、拦截器、错误提示与鉴权恢复接入
httpMethods.js
  get/post/put/patch/delete、SSE、取消、并发和上传下载方法门面
auth/refreshCoordinator.js
  401 队列、跨标签刷新协调、重试与登出广播
authChannel.js
  跨标签鉴权消息传输
```

这些文件仍然属于同一个根级 Transport 层；业务 Endpoint 不得回迁到 `src/api`。

## Feature Public API

Feature 入口只暴露明确 Capability，不使用全量 barrel export：

```js
export { KnowledgePicker } from "./components/KnowledgePicker";
export { useKnowledgeSelection } from "./hooks/useKnowledgeSelection";
```

Store、Repository、Service 实现、内部 Hook 和内部组件默认不公开。Feature 之间的依赖必须使用 public API，并保持单向无环。

## 迁移规则

1. `src/components/common` 停止新增；仓库内旧公共组件出口已清理，仅保留 Demo 沙箱对用户代码的字符串兼容别名。
2. 迁移组件的新路径必须在 `COMPONENTS.md` 登记。
3. 迁移期间旧路径可通过 deprecated re-export 兼容；当活动引用、测试和文档引用均为零时删除旧入口。
4. 当前已删除 `src/components/common` 中无活动引用的兼容出口，保留 `CustomSelect` 仅用于 Demo 沙箱解析用户代码中的历史导入字符串。
5. 不因代码行数机械拆分；按职责、生命周期、复用和变化原因拆分。
6. 新 Feature 只创建当前真实需要的目录，不创建空的架构模板目录。

## 应用级 Provider 和边界

全局 Toast Bridge、`ToastProvider`、鉴权 Provider、通知 Provider、SEO 路由边界和错误边界由 App 组装。Toast 的视觉组件和 Hook Contract 属于 Shared；Feature 可以提供自己的业务 Context 和 Hook，但不能反向依赖 App。

## 验证要求

架构迁移后至少检查：

```text
shared 是否依赖 app / feature
feature 是否依赖 app
cross-feature 是否使用 public API
feature graph 是否有环
旧路径兼容出口是否仍有效
lint / tests / build
```

仓库提供 `pnpm run check:architecture` 检查 Shared 反向依赖、Feature → App、跨 Feature deep import、Feature 环依赖以及绕过共享 Transport 的直接请求；`pnpm run check:i18n` 检查中文与英文资源的 key 完整性。

文档和代码必须同步维护。当前开发服务器端口以 `vite.config.js` 为准：`3000`。

最后更新：2026-09-22

## Agent PPT

Agent presentation cards restore owner-scoped durable tasks from the `presentation` URL parameter. The existing Agent model plans structured slide content; an independent pinned ppt-master renderer exports native editable PPTX and PNG previews. The Web side panel keeps chat available while providing thumbnails, fit-to-window preview, fullscreen, progress, cancellation, retry, downloads and single-page revision. See `docs/agent-presentations.md`.

## Admin operations

`/admin` opens `/admin/overview` inside the standalone AdminLayout and RequireAdmin.
The grouped sidebar owns navigation; content fills the remaining viewport. Each
lazy child has a Suspense boundary. Operations overview loads Core, Agent,
Payment and Content data independently. New pages include user details,
usage/quota ledger, orders, tasks and encrypted mail settings/logs. Feature
requests stay in adminService on the shared transport; useAdminResource binds
responses to request parameters and aborts on unmount. UI text is maintained in
Chinese and English. No synthetic metrics substitute for unavailable services.

## 图片能力配置

功能模型配置包含普通生图 `blog_agent_image` 和原生 GIF `blog_agent_gif` 两个能力。GIF 只使用 Images API，支持独立主备模型；模型测试对话提供帧数、帧间隔并以原始 GIF 展示结果，调用继续使用统一 HTTP 封装。

Agent DOCX attachments read original bytes through the authenticated content endpoint and render HTML with lazy-loaded docx-preview in the existing right panel. A sandboxed iframe isolates document styles, scripts and navigation; embedded images and fonts use data URLs. PDF attachments retain PDF preview; original downloads remain unchanged. Legacy binary DOC files offer original download. The server Word-to-PDF endpoint and PPT services remain available independently. Failures expose retry; switching or closing cancels requests and releases Blob URLs.
# 存储中心边界

管理页 /admin/storage 通过现有 RequireAdmin 和懒加载路由接入。features/admin/services/storageService
复用统一 HTTP 客户端，调用 Gateway→Agent 管理代理；浏览器不持有独立存储服务令牌。
页面管理空间、功能目录规则、真实 OSS 前缀、登记文件和审计，编辑规则只影响新上传。
文件删除需明确确认，目录删除仅允许空目录；未登记历史对象只读浏览。


服务治理中心 `/admin/services` 将构建清单的内置服务与 Core 动态登记的
HTTP 服务合并展示。`features/admin/components/ServiceRegistryPanel.jsx` 负责
动态登记、环境/状态筛选、暂停/停用/软注销和探测历史，复用 Drawer、
ConfirmModal、DataTable 和统一 HTTP 客户端。修改采用记录 revision 防止
覆盖其他管理员操作；保存期间使用同步锁并锁定关闭，卸载取消请求。
Core 的定时探测独立于页面运行；动态登记不修改网关路由和部署绑定。

域名管理 `/admin/domains` 包含域名商账号目录、域名关联和通知邮箱。
页面私有 `DomainProvidersDialog` 管理账号与可选密码；`DomainCredentialsDialog`
仅在管理员主动读取时获取密码，关闭销毁本地明文并中止请求。所有调用归
`features/admin/services/domainService.js`，使用统一 HTTP 客户端。域名选择具体
域名商账号后沿用控制台地址，可继承默认通知邮箱或单独指定收件人。


## 服务与业务设置边界

- `/admin/services?view=config&owner=core` 将服务登记、健康、绑定、运行参数及流量治理收在同一控制台；运行参数按服务切换，URL 保存当前视图和服务。
- `/admin/runtime-settings` 仅保留旧链接重定向，独立侧栏入口已移除。`shared` 旧链接进入存储兼容设置。
- `ServiceSettingsForm` 是 admin 内部表单，运行参数走 `/api/admin/runtime-settings/{owner}`，业务页面走 `/api/admin/settings/{owner}/{section}`。后端按 section 限制字段，前端不能越区保存或重置。
- 注册赠送与默认计费规则进入 `/admin/billing-rules`，从积分规则菜单及模型定价页进入。支付与发文平台接入各有业务入口；邮件、小程序、模型及搜索回退设置从原管理页进入。
- 存储中心 `/admin/storage` 管理空间、目录规则、文件，凭证维护移至云凭证中心；`/admin/storage-compatibility` 仅管理接管前的旧 OSS 位置与直连回退，不自动删除或改写历史对象。
- 现有加密记录、共享继承、修订号和审计沿用，各设置域共用原服务的修订号。保存冲突保留草稿；页面切换、返回及刷新均保护未保存编辑，保存中不能确认离开。

### Phone SMS login
LoginPage checks public SMS readiness and mounts the feature-owned SmsLoginForm only when configured. The form requires explicit agreement consent, discards challenges when the number changes, guards duplicate requests and aborts on unmount. authService reuses the platform token persistence and disables retry/auth-recovery for public SMS operations. Core PNVS credentials are selected in Cloud credentials; send budgets remain in Core business settings; no AURAL credentials or native SDK are copied.

### 云凭证中心

`/admin/cloud-credentials` 位于 RequireAdmin 下，懒加载 AdminCloudCredentialsPage。cloudCredentialService 使用统一 HTTP 封装，管理名称、提供商、引用、修订号及只写密钥；空间导入通过 Agent，旧号码认证导入通过 Core，浏览器不获取密钥。存储中心保留空间、规则、文件管理，凭证维护移至中心；号码认证业务设置保留签名、模板、限额并链接凭证中心。旧 OSS 兼容配置保持原作用。


管理端公共配置入口为 `/admin/services?view=config&owner=shared`，提供存储中心连接及 OSS、邮件共享页导航。存储使用方可成组选择全局连接或本地连接；OSS 与邮件页提供公共配置来源选择，切回全局会一次清除本组本地覆盖。所有值通过现有 adminService 保存，保留版本冲突、加密、审计与只写密钥机制。

存储与云凭证页面保留规范化 API 错误，并通过共享 Toast 显示失败原因；页面直接链接全局存储连接和 Agent 存储管理配置。useAdminResource 以 errorDetail 保留原始规范化错误，仍兼容原 error 布尔契约。

## 管理端独立发布

- `npm run build` → `dist`：原兼容站点，仅供回滚，不用于常规 Pages 发布。
- `npm run build:admin` → `dist-admin`：独立管理站，配置 `VITE_ADMIN_API_ORIGIN`（管理网关）、`VITE_ADMIN_ORIGIN`（固定管理站）和 `VITE_WORKSPACE_ORIGIN`（返回工作台）。预览域名重定向至正式管理入口，不扩大 CORS。复用 `RequireAdmin` 及原后台路由，不初始化 C 端通知、对话预取或主站域名跳转。独立域名需要重新登录。
- `npm run build:client` → `dist-client`：只发布用户站。`VITE_ADMIN_ORIGIN` 指定管理入口，未配置则 `/admin/*` 返回 404 页面，不带原查询参数跨域跳转。
- 三个构建由同一个仓库维护，独立生成和发布。不要把后端服务密钥写入任何 `VITE_*` 变量。先验证管理站和网关，再切用户站。

## 管理端同源 API（2026-12-15）

`build:admin` 将 `VITE_ADMIN_ORIGIN` 作为浏览器 API 基址，`VITE_ADMIN_API_ORIGIN` 仅作为管理站 Pages Worker 固定上游，不可配置为用户 API 或管理站自己。`dist-admin` 必须同时发布 `_worker.js` 和 `_routes.json`，不要套用用户站 `functions/`。发布前执行 `node --test scripts/admin-edge.test.mjs`。仅 `/api/auth/*` 和 `/api/admin/*` 可转发，跨站请求不放行，预览站只允许无凭据的公开短信配置 GET。用户站构建、支付和聊天不经过该代理。管理站仍使用 Bearer 和原有 Core 身份服务，不支持 Cookie 身份；独立身份上线时必须一起切换会话契约。

## Agent 会话工作区

`features/agent/hooks/useWorkspaceTabs` 归属当前聊天 Provider，维护标签、最近访问顺序、固定/临时预览和右栏收起状态；`useWorkspaceDocuments` 同步现有任务路由，等待浏览器导航被消费后再更新当前 PPT 地址。`WorkspaceAgentChat` 组合各业务面板并保护文章、知识库和 PPT 的编辑草稿。隐藏面板使用 React Activity 释放轮询与监听，切换会话后释放全部会话内状态。

PPT 摘录和文本解析集中在 `utils/presentationReferences.js`，输入框、历史消息、重新编辑和失败恢复共用该契约。服务仍走现有 HTTP 与消息接口；引用中的工具名不参与 `runtimeMentions`。标签和未提交草稿只保留在当前页面内存，刷新后根据 URL 重新加载服务端任务。
