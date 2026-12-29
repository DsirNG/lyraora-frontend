# 组件能力目录

- `AgentConversationShare`（agent 内部）：会话右上角的分享图标，点击打开锚点浮层并通过服务端生成公开链接，支持复制、键盘关闭、视口边界限制与请求取消。`AgentConversationUnavailable` 区分无权访问、不存在、分享失效和临时加载失败；加载失败不渲染为助手回复。

- 工作台聊天图片与 GIF 使用 AgentImagePreviewProvider / AgentImagePreviewPanel，在右侧非模态预览；复用 PPT 面板响应式尺寸和图片解码加载态，支持关闭与 Escape，切换会话清空。

## 账户与对话管理

- `MiniSubscriptionPanel` / `MiniOrdersPanel`：从 `@features/account` 懒加载，提供与小程序一致的套餐、积分包、订单与退款能力；按当前账号隔离请求生命周期。
- `MiniPaymentQrModal`（account 内部）：生成绑定当前账号的短期小程序码，仅通过服务端订单核实到账，关闭或过期清理轮询。
- `RenameConversationModal`：位于 `features/workspace/components`，接收 `session`、`onSave(id, title)`、`onClose`；标题最多 100 字，保存时阻止重复提交和关闭，失败保留草稿。


## Agent 交互卡片

- `AgentThinkingOrb`（agent 内部）：复用 `@lyraora/ui/react` 的 `ThinkingOrb`，统一工作台思考与空回复占位，使用 working / 16px / 420 个点，与相邻文字居中对齐，跟随应用明暗主题，卸载清理主题监听。
- `AgentConversationTimeline` 的 `answerGeneration` 标识回复显示周期；`useAgentAnswerReveal` 对新回复按固定节奏显示文字，完成快照接替实时消息时继续显示剩余内容，历史恢复直接展示。`search_tools` / `load_tools` 内部发现步骤在历史与实时轨迹中均隐藏，实际工具记录保留。

- `AgentCommentary` 接收 `update`、`t` 和可选 `live`。模型的公开说明沿用回复语言，PPT 草稿页数、提交渲染与导出回执按界面语言显示。刷新时，`restoreProgressOrder` 在同一轮内按记录时间合并说明和工具结果，保留提问与最终答复的位置。
- `AgentConversationTimeline` 运行时展示与公开说明语言一致的活动标题 `activityTitle`，收到下一条实际事件后回到当前计划步骤或通用状态。`indexProgress` 在同一轮内省去计划中与独立说明完全一致的已完成备注，保留变更后的结论。仅有标题的摘要最多展示末两项，不打开空面板。素材库查询按实际匹配数量或失败状态展示中英文反馈。

- `AgentDocumentPreviewPanel` / `AgentArtifactPreviewPanel`：支持 `.docx`、`.pdf`、`.xlsx`、`.csv`/`.tsv`、图片、音频、ZIP 与离线 HTML 的右侧只读预览；表格通过懒加载的 `SpreadsheetPreview` + `spreadsheetParser.js`（复用 `jszip` 与纯 JS 公式求值）渲染多工作表标签、合并单元格、搜索过滤与常用汇总公式（`.csv`/`.tsv` 可切换源码）。
- `PresentationPreview`（agent 内部）：图片完成浏览器解码后才显示，等待时保留加载占位；切换签名 URL 重置状态，加载失败明确提示。PPT 页面编辑支持 canvas 文字元素，保留图片、SVG、颜色与坐标。
- `PresentationResultCard`：聊天消息内读取 PPT 任务的最新状态，等待、渲染和保存时自动更新；完成后显示交付提示及可编辑 PPTX 下载。点击图标或标题时通过可选的 `onOpen` 收起临时预览，再打开右侧 PPT。下载入口独立。与预览面板的修改、取消和重试同步，返回窗口时刷新状态和签名链接，卸载时取消请求与定时器。历史工具结果只作任务定位，不作为当前完成状态。
- `AgentPresentationDialog` 的 `visible` 控制当前对话的 PPT 面板。普通浏览按任务记住页码，未保存的编辑器使用 React `Activity` 保留，隐藏时断开轮询与监听。画布通过 `uploadSignal` 把上传绑定到草稿，保存时核对原始版本。切换对话时释放草稿。
- `AgentImagePreviewProvider` 提供会话内的 `useWorkspaceTabs` 状态：`openImage/openFile/openArtifact/openPost/openSubagent` 打开临时预览，`openPresentation/openDocument` 打开固定文档，`selectTab/closeTab/togglePin/togglePanel` 管理工作区。关闭当前标签按最近访问顺序返回；当前对话切换后释放状态。`WorkspacePanelTabs` 显示固定、临时和草稿标记，支持方向键、Home/End、Delete、双击固定和中键关闭；`RestoreWorkspacePanel` 恢复收起的右栏。编辑中的标签禁止关闭，仍可切换或收起。
- `AgentPresentationDialog` 接收 `selectedId/openIds/onClose/onMetadata`，按任务保留已打开的面板；`onReference` 接收页码、版本、标题、草稿标记和实际摘录，`visit/finishVisit` 消费来源跳转。`PresentationReferences` 在输入框和历史消息中显示可返回来源的引用，`onRemove` 仅用于待发送引用。引用沿用现有消息文本与运行中补充契约，不携带签名链接；整页不含备注，备注只在主动选中时发送。普通消息、历史编辑和失败恢复共用解析器，`runtimeMentions` 排除引用中的工具名。
- `WebResearchResultCard`（`src/features/agent/components/WebResearchResultCard.jsx`）接收 `tool`、`result` 和可选 `trace`、`defaultOpen`，展示查询词或网页标题及可折叠的安全来源链接，不渲染摘要或正文。实时与历史时间线用 `WebResearchGroup` 按相邻搜索和网页读取归组并统计次数，默认展开首条来源，保留进度、空态、错误与中断提示。
- `AudioToolResultCard`（`src/features/agent/components/AudioToolResultCard.jsx`）：接收 `tool`、`result`，由 `AgentResultCard` 分派 `read_audio` / `transcribe_music`；紧凑展示音频文件名、调式、BPM 拍速、拍号、音域、小节与音符数、可展开的小节和弦走向或语音转写/听感分析摘录，隐藏内部模型提示词。实时结果与历史恢复共用此组件。
- `HotTopicsCard`（`src/features/agent/components/HotTopicsCard.jsx`）：接收 `result`、`onPrompt(text): Promise<boolean>`、`disabled`，由 `AgentResultCard` 分派 `query_hot_topics`（`resultCardModel` 映射为 `hotTopics`）；展示今日爆款选题的平台/排名/热度、判定章（推荐发/借格式/慎蹭）、生命周期与排名变化、发法、评分与六项分解条、置信度及抓取时间，评分注明仅为排序参考。存选题走 `POST /api/hot-topics/saved`（http.js 封装 + 全局 toast，按钮级 loading，已保存禁用）；指定生成复用 `onPrompt` 把契约提示词送入对话；原帖为外链。空态与失败态均有兜底文案，实时结果与历史恢复共用此组件。卡片底部「查看全部榜单」以 react-router Link 跳 `/workspace/hot-topics`。
- `HotTopicsPage`（`src/features/agent/pages/HotTopicsPage.jsx`，经 `@features/agent` 懒加载导出）：爆款查看页，入口 `/workspace/hot-topics`（重定向到 `/app?view=hot-topics`，与 plans/publish 同模式），侧边栏岛屿导航「爆款选题」。五平台完整榜单（`GET /api/hot-topics/boards`，平台/判定筛选）与我的选题（`GET/DELETE /api/hot-topics/saved`，删除走 ConfirmModal）；存选题、评分拆解、判定章与卡片一致；指定生成复用 `?q=` 机制跳 `/workspace/agent` 自动发起对话。功能未启用（503）显示友好提示，初始加载用共享 `LoadingSpinner`。
- `PptCasesPage`（`src/features/agent/pages/PptCasesPage.jsx`，经 `@features/agent` 懒加载导出）：PPT 案例与提示词页，入口 `/workspace/ppt-cases`（重定向到 `/app?view=ppt-cases`），侧边栏「PPT 案例」。纯静态：案例清单在 `pptCasesData.js`，标题/风格/提示词在 i18n `agent.pptCases.items.<id>.*`（中英同步），封面在 `public/ppt-cases/<id>.webp`；按类型筛选，复制提示词，或「用它生成」跳 `/app?draft=` 预填输入框（不自动发送）。新增案例需同时补封面、清单与中英文文案。
- 管理台 `/workspace/admin/agent-web-search` 复用共享 Button、Modal、ConfirmModal、FormField、PasswordInput、CustomSelect 和 PageSkeleton；维护 Tavily 多密钥池（只写 API Key、优先级排序、逐条连通性测试、已用/剩余积分可视化）及全局开关与使用率百分比自动切换阈值。

- `AgentResultCard`（`src/features/agent/components/AgentResultCard.jsx`）：接收 `tool`、`result`、`onPrompt(text): Promise<boolean>`、`disabled`；统一呈现文章、系列、定时计划、邮件、知识、测验结果、记忆、子任务、发布结果及未知 MCP 结果。查看操作读取真实资源；写操作发送明确工具请求，服务端审批规则保持有效。异步按钮有同步锁、loading 和失败恢复。
- `QuizMessage` / `QuizCardStack` 支持 `disabled`、`answered`，分别锁定执行/审批中的卡片和已提交的历史卡片；`onSubmit` 返回 `false` 时保留答案供重试。
- `AgentConversationMessage` / `WorkspaceAgentConversationMessage` 支持 `children` 作为助手回复的交付内容，放在正文之后、操作栏与时间之前；PPT 卡片按轮次归属对应回复，实时完成与历史恢复使用相同规则。
- `WorkspaceAgentConversationMessage` 支持受控编辑：`editing`、`editValue`、`onEditChange`、`onEditCancel`、`onEditSubmit`；编辑时保留附件，支持 Escape 取消和 Ctrl/Cmd+Enter 发送，工作台重新发送时携带原消息附件。
- `AgentConversationTimeline` 的 `onRegenerateMessage(answerId)` 传入已保存的助手消息 ID，错误重试不传 ID。工作台按该消息定位原提问及附件；`useAgentConversation` 在卡片分组前按轮次合并历史与实时消息，返回 `failedSubmission` 及 `retryOpen`。`useAgentAttachments.restoreAttachments(files)` 仅在没有新附件时恢复已上传文件。
- `AgentConversationTimeline` 支持 `onCardPrompt`、`cardsDisabled`，对实时和恢复后的工具结果使用相同展示。`resultCardModel.js` 的工具覆盖、动作键和历史事件投影与小程序保持一致，契约回归测试检查两端覆盖。
- 图片、文件、步骤和审批继续复用 `ImageToolResult`、`ArtifactCard`、`PlanCard`、`AgentApprovalCard`；文件内容和审批参数可展开检查，未知工具有可查看详情的兜底结果卡。

- 个人设置中的语言与回复偏好复用 `src/features/profile/components/LanguagePreferencesPanel.jsx`；个人设置与工作台设置共用该面板。界面语言为中文 / English，Agent 回复偏好为自动 / 中文 / English；切换不重建对话或改变历史消息。

页面开发、重构或评审前先阅读本目录；优先复用已登记组件。新增通用组件或调整其公开 API 时，必须同步更新本文件。

## 迁移说明

共享 UI 新代码统一进入 `src/shared/ui`，按 `primitives`、`overlays`、`forms`、`data-display`、`navigation`、`feedback` 分类。`src/components/common` 已彻底清理移除。应用级布局归 `src/app`，业务组件归对应 `src/features`。

## 颜色与字体（Design Tokens）

单一真相源：[`src/styles/index.css`](src/styles/index.css) `@theme`（与 [`tailwind.config.js`](tailwind.config.js) 对齐）。

### 颜色原则

- **中性为主**：页面底、卡片、边框、正文用 `canvas` / `surface` / `border` / `ink*`。
- **主题色只做点缀**：`accent`（随明暗主题切换的中性强调色）仅用于头像、徽标、主 CTA、链接、焦点环、选中细态；禁止大面积 `bg-accent` / `bg-primary` 铺底。
- **新代码优先 `accent`**；`primary` 是 accent 的兼容别名，勿再扩展新的 `primary-*` 用法。
- **状态色**：`success` / `warning` / `danger` / `info`（可用 `*-soft` 底、`*-fg` 字）。

| Token                                                            | 用途                       |
| ---------------------------------------------------------------- | -------------------------- |
| `accent` / `accent-soft` / `accent-fg`                           | 单色主操作与强调           |
| `brand` / `brand-soft` / `brand-fg` / `focus-ring`               | 极细微品牌点缀、焦点与状态 |
| `ink` / `ink-secondary` / `ink-muted` / `ink-faint`              | 文字层级                   |
| `canvas` / `surface` / `surface-hover` / `surface-muted` / `surface-elevated` | 五层背景与浮层 |
| `border` / `border-strong` / `border-subtle` / `scrim`           | 透明描边与弹窗遮罩         |
| `success` / `warning` / `danger` / `info`                        | 语义状态                   |

禁止：业务里随意写 `sky-*`、`#36f`、硬编码灰阶 hex（演示页故意多彩的样本除外）。

### PC 端视觉与几何规范

- 桌面根字号固定为 `100%`，尊重浏览器字号设置；不随屏幕宽度放大整套控件。中文显式回退 PingFang SC / Microsoft YaHei。
- 颜色必须引用语义 token。`canvas` 是主内容面，`surface` 是侧栏/辅助面，`surface-hover` 是悬停面，`surface-muted` 是选中/激活面，`surface-elevated` 是浮层/弹窗/输入卡片面，`scrim` 是弹窗遮罩；不再给普通下拉选项和表单写死紫色。
- 按钮保持现有 32 / 36 / 40 / 44px 高度；普通输入框最小 40px（多行输入可增长），紧凑输入 36px。保持共享 Button / formStyles / CustomSelect 的尺寸一致。
- 几何 token：`radius-control` 12px、`radius-card` 16px、`radius-panel` 20px、`radius-dialog` 24px；菜单外层 12px + 内边距 4px，对应菜单项 8px 圆角。同心规则用于紧贴嵌套，不强制套到卡片中的独立按钮。
- 间距使用 4 / 8 / 12 / 16 / 24 / 32px；同组更紧、跨组更松。卡片以微透明细边框区分，浮层和弹窗使用 `shadow-subtle` / `shadow-float` / `shadow-dialog`，不叠加多层重阴影。
- 分页使用无边框 Chevron 前后翻页与中性浅底当前页（`aria-current="page"`），单页隐藏导航并保留条数/每页数量；避免把分页设计成主 CTA。
- 保留纯净中性灰明暗双主题、键盘操作和 reduced-motion；鼠标点击不出现多余焦点环，键盘 `:focus-visible` 使用克制的 `focus-ring`；错误、警告、成功仍使用语义状态色。

### 字体原则

- **全项目统一 `font-sans` / `font-chat` → Plus Jakarta Sans**（UI 与 Agent 对话一致，仅字号字重不同）
- 代码：`font-mono` → JetBrains Mono（仅代码块/行内代码使用，界面文字一律不用等宽字体）
- 字号 → 字重规范（`text-<token>` 自带字号、行高与默认字重，勿再写 `text-[9px]` / `text-[10px]` / `text-[11px]` / 裸 `text-sm font-bold`）：

| Token          | 字号 | 行高 | 字重 | 用途                   |
| -------------- | ---- | ---- | ---- | ---------------------- |
| `text-display` | 24px | 1.3  | 700  | 页面主标题             |
| `text-heading` | 18px | 1.35 | 700  | 区块标题               |
| `text-title`   | 16px | 1.4  | 600  | 卡片/面板标题          |
| `text-body`    | 14px | 1.5  | 400  | 正文（默认）           |
| `text-caption` | 12px | 1.45 | 400  | 辅助说明               |
| `text-micro`   | 11px | 1.4  | 400  | 表格标签、徽标、元信息 |

- 字重阶梯：`font-medium`(500) 辅助文字、`font-semibold`(600) 正文强调、`font-bold`(700) 标题。
- 标题、段落一律用 `div` / `span` + 上述 token 类名，不用 `h1-h6` / `p` 标签。

## 通用交互

| 组件                   | 路径                                         | 适用场景                                                       | 关键 API / 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------- | -------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CustomSelect`         | `@shared/ui/forms/CustomSelect`              | 单选枚举、状态和权限切换                                       | `options: { value, label }[]`、`value`、`onChange`、`size: md/sm/xs`（`sm` 为紧凑表单高度，匹配 `h-9`；`xs` 为小字号紧凑下拉，适合多列表单）、`disabled`、`portal`（开启后经 Portal 脱离 `overflow-hidden` 裁剪容器）；支持键盘、点击外部关闭与自动向上展开。禁止新写原生 `select`。旧路径 `@components/common/CustomSelect` 仅作兼容出口。 |
| `TimezoneSelect`       | `@shared/ui/forms/TimezoneSelect`            | 所有定时类功能（定时邮箱、定时发文等）的时区选择               | 基于 `CustomSelect`；`value`、`onChange`、`size: md/sm`；预置 10 个常用 IANA 时区并实时计算 UTC 偏移；`value` 不在预置列表时以原文展示（兼容历史数据）。禁止在业务里另写时区下拉或自由输入时区文本。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                                       |
| `FormField`            | `@shared/ui/forms/FormField`                 | 表单区块（label + 控件 + 可选提示）                            | `label`（为空则省略）、`htmlFor`、`hint`（辅助说明）、`className`（网格定位）、`children`。配合 `@shared/ui/forms/formStyles` 的 `formInputCls` / `formInputSmCls` 使用，禁止在业务里另写 label/input 样式常量。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                           |
| `PasswordInput`        | `@shared/ui/forms/PasswordInput`             | 登录改密与后台 API 密钥/凭据输入                               | 原生密码输入封装；`size: md/sm`、`leading`（前置图标）、`maskedHint`（未编辑时在下方展示已保存密钥的首尾脱敏摘要）、`wrapperClassName`、其余 props 透传给 `input`。内置右侧 `Eye` / `EyeOff` 本地输入显隐切换并隐藏浏览器原生重复眼睛图标，禁用态自动回退遮罩。                                                                                                                                                                                                                                                                                                 |
| `TimeInput`            | `@shared/ui/forms/TimeInput`                 | HH:mm 时间输入（定时触发时间等）                               | 原生 `type="time"` 封装；`size: md/sm`、`openOnClick`（点击整块呼出选择器）、其余 props 透传；`step` 固定 60。禁止新写 `type="time"` 裸输入。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                                                                                              |
| `CreatableMultiSelect` | `@shared/ui/forms/CreatableMultiSelect`      | 标签、多选项，且允许输入新项                                   | `value: string[]`、`onChange`、`options`、`placeholder`。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `Modal`                | `@shared/ui/overlays/Modal`                  | 确认、轻量弹窗与空间浮层                                       | `isOpen`、`onClose`、`title`、`footer`、`width`、`height`（默认 560px）、`bodyScrollable`（默认 true；设为 false 后由弹窗内容自行管理滚动）、`showBackdrop`（默认 true）、`chromeless`（默认 false；开启后隐藏默认标题栏与内边距，供自定义空间工作台/命令面板接管内部骨架）、`ariaLabel`；内置弹簧入场与退场动画、Portal、焦点管理与背景滚动锁定。旧路径仅作兼容出口。 |
| `Drawer`               | `@shared/ui/overlays/Drawer`                 | 详情查看、复杂配置表单、移动端抽屉导航                         | `isOpen`、`onClose`、`title`、`description`、`footer`、`side: 'right' \| 'left'`、`width`（默认 `max-w-xl`）、`bodyScrollable`、`closeOnOutsideClick`、`hideCloseButton`、`showBackdrop`；内置弹簧滑入/滑出过渡，Portal 脱离文档流，层级 `--z-drawer`（900，位于 Modal 之下，允许内部安全打开 ConfirmModal 与 Popover）。 |
| `ConfirmModal`         | `@shared/ui/overlays/ConfirmModal`           | 删除、退出登录等二次确认                                       | 基于 `Modal`；`isOpen`、`onClose`、`onConfirm`、`title`、`message`/`children`、`confirmText`、`cancelText`、`confirming`、`danger`（默认 true）。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                                                                                          |
| `Pagination`           | `@shared/ui/navigation/Pagination`           | 列表底部分页                                                   | `page`、`pageSize`、`total`、`pageSizeOptions`（默认 `[5,10,15,20]`）、`onPageChange`、`onPageSizeChange`、`disabled`、`hideWhenEmpty`；文案走 `common.pagination.*`。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                                                                     |
| `SegmentedTabs`        | `@shared/ui/navigation/SegmentedTabs`        | 空间化胶囊分段切换与筛选栏                                     | `items: { value, label, icon?, count?, disabled? }[]`、`value`、`onChange`、`ariaLabel`、`layoutId`、`mode: 'tablist' \| 'group'`（`tablist` 输出 `role="tab"` + `aria-selected`；`group` 输出按钮组 + `aria-pressed`）、`size: 'md' \| 'sm'`；内置弹簧滑块高亮与 reduced-motion 降级。 |
| `DataTable`            | `@shared/ui/data-display/DataTable`          | 分页列表（定时邮箱 / 博客管理 / 定时发文等）                   | `columns: { key, title, width, align, sticky?: 'left' \| 'right', render }[]`、`rows`、`loading`、`error`、`emptyTitle/emptyHint/emptyIcon`、`minWidth`、`paginationDisabled`、分页 props（仅 page/pageSize/total 有效时显示分页）；列表区自带最小高度（220px），表格体随容器高度滚动，操作列建议加 `sticky: 'right'`。**列表页布局铁律：页面容器必须 `flex h-full min-h-0 flex-col overflow-hidden`，把 DataTable 放在 `flex-1 min-h-0` 的包一层里，让表格占满剩余空间、由表格内部滚动（外层 `minWidth` 管横向滚动）**；禁止给页面容器加 `overflow-y-auto` 让整页滚动，表头会因此脱离视口。参考样板：`src/features/blog/pages/BlogPlans.jsx`。旧路径仅作兼容出口。 |
| `Toast`                | `@shared/ui/feedback/Toast`                  | 用户操作结果反馈                                               | Toast 视觉与 Context Contract 属于 Shared；全局 `ToastProvider` 由 `@app/providers/ToastProvider` 组装。优先由 `http.js` 处理请求错误；页面主动提示使用 `@shared/hooks/useToast` 或现有 Toast 上下文，勿自行造 toast。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                     |
| `DomainRedirectModal`  | `@app/bootstrap/DomainRedirectModal`         | 非官方域名 (dinqor.cn) 访问时的迁移提示弹窗                    | 自挂载组件；仅生产环境且 hostname 非 `dinqor.cn`/`www.dinqor.cn` 且非本地网段时展示，点击「前往 dinqor.cn」跳转新域名；文案走 `common.domainRedirect.*`。                                                                                                                                                                                                                                                                                                                                                                                                      |
| `LoadingSpinner`       | `@shared/ui/feedback/LoadingSpinner`         | 页面或局部加载态                                               | `fullScreen`、`text`、`size: sm/md/lg`。旧路径仅作兼容出口。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ErrorBoundary`        | `@app/errors/ErrorBoundary`                  | 路由或高风险子树兜底                                           | 使用在页面/模块边界，不替代请求错误处理。                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `NotFoundPage`         | `@app/errors/NotFoundPage`                   | `/404` 显式入口及全站未匹配路由兜底                            | 展示 404 状态、未匹配路径及返回工作台（`/app`）/ 返回上页操作；路由表已挂载 `/404`、`/admin/*` 及全局 `*`。                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `RowActionsMenu`       | `@shared/ui/overlays/RowActionsMenu`         | 列表行操作按钮组收敛为图标+浮框菜单                            | `actions: { key, label, icon, onClick, disabled, danger, loading }[]`，`size: sm/md/lg`、`align: left/right`；纯净扁平 Web 菜单（原生 `<button>` `h-8 text-caption font-normal`，零缩放/位移动画），Portal 挂载到 body 并做视口边界检查，点击外部 / Esc（恢复焦点）/ 外部滚动自动关闭，支持上下键与 Home/End 导航。旧路径仅作兼容出口。 |
| `Tooltip`              | `@shared/ui/overlays/Tooltip`                | 收起侧栏图标等轻量悬浮 UI 标签                                 | `content`、`shortcut`、`placement: 'right' \| 'top' \| 'bottom'`（默认 `'right'`）、`disabled`、`offset`（默认 `8`）、`className`；Portal 挂载至 body 脱离 `overflow-hidden` 裁剪，侧栏内自动对齐 `[data-sidebar-rail]` 外侧边缘，无边框轻量悬浮样式。 |
| `cn` / `twMerge`       | `@shared/ui/utils/cn`                        | 共享 Tailwind 类名合并工具                                      | 基于 `extendTailwindMerge`，显式注册自定义字号（`text-display/heading/title/body/caption/micro`）与圆角（`rounded-control/card/panel/dialog/menu/menu-item`），防止与颜色类冲突被误删。 |

## 内容与展示

| 组件                 | 路径                                | 适用场景                                     | 关键 API / 说明                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------- | ----------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CodeBlock`          | `@shared/ui/data-display/CodeBlock` | 代码展示；通过注入能力支持 HTML/SVG/ABC 预览切换 | `code` 或 `children`、`language`、`className`、`defaultMode: 'code' \| 'preview'`、`appearance: 'default' \| 'conversation'`、`previewComponent`；工具栏含语言标签、代码/预览切换、复制。业务预览能力由调用方注入。旧路径仅作兼容出口。                                                                                                                                                  |
| `HtmlSandboxPreview` | `@features/htmlPreview`             | 单文件 HTML / SVG 片段的沙箱预览             | `code`、`language`、`minHeight`（默认 280）、`maxHeight`（默认 1200）、`title`；默认由后端托管为独立 origin 页面（`POST /api/blog-html/previews` → iframe `src`），高度经 postMessage 按 origin 校验后自适应；API 不可用时回退 srcdoc + `sandbox="allow-scripts"` 断网沙箱。它拥有预览 API；`CodeBlock` 通过 `previewComponent` 注入，不让 Shared 直接依赖业务接口。旧路径仅作兼容出口。 |

## 布局

| 组件                  | 路径                                              | 适用场景                       | 关键 API / 说明                                                                                                                                                                            |
| --------------------- | ------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `WorkspaceShell`      | `@features/workspace/components/WorkspaceShell`   | PC 与移动端工作台的整页骨架    | `sidebar` 传入顶部/侧栏导航，`layout: 'top' \| 'sidebar'`（默认 `'sidebar'`，桌面端左右布局；`'top'` 为顶部导航），`mobileBottomNav` 可选传入 `< lg` 底部安全区 TabBar，`children` 作为中间 `flex-1 min-h-0` 主内容区插槽；保持 `h-dvh` 全屏高度与内容内部滚动。 |
| `WorkspaceMobileTabBar` | `@features/workspace/components/WorkspaceMobileTabBar` | 移动端工作台底部主导航（`< lg`） | `activeView`、`chatEnabled`、`hasRunningSession`、`onSelectView`；提供对话/图片/插件/文章/计划 5 个 52px 高热区标签与安全区 `pb-safe`。 |
| `WorkspaceSidebar`    | `@features/workspace/components/WorkspaceSidebar` | PC 工作台顶部/左侧导航与对话列表 | `layout: 'top' \| 'sidebar'`（默认 `'top'`；`'sidebar'` 时桌面端渲染可拖拽调宽的左侧栏并设最小/最大宽度与拖过下限自动收起，收起态呈等距正圆图标并通过 `Tooltip` 展示右侧悬浮标签，底部 `WorkspaceAccountMenu` 展开态与侧栏同宽、收起态向右贴边对齐）、`userInfo`、`sessions`、`activeConversationId`、`onNewConversation`、`onSelectConversation`、`onTogglePin`、`onOpenSettings`。 |
| `AdminLayout`         | `@features/admin/layout/AdminLayout`              | 管理后台应用 Shell             | 左侧分组导航（桌面固定 + 移动端 `Drawer` 抽屉）与右侧圆角主内容区。                                                                                                                        |

## 业务能力（优先复用现有页面片段）

| 能力              | 入口路径                                                              | 使用说明                                                                                                                                                   |
| ----------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 多平台账号绑定页 | `@features/platformIntegrations/components/PlatformConnectionsPanel` | 设置页中的双轨多平台绑定目录：CSDN / 掘金走云端代发轨（支持离线定时），其余 15 个高风控平台走浏览器扩展本地直发轨（本地探测登录态、免上传凭证）。 |
| 平台账号授权卡片 | `@features/platformIntegrations/components/LocalPlatformAuthorizationPanel` | 云端轨平台授权卡片；接收 `platform`、对应的 `service`、可选 `badgeLabel` 和授权成功后的 `extraActions`。本地轨卡片使用 `LocalTrackPlatformCard`。 |

## 基础服务与注册表

| 能力        | 路径        | 何时使用                                            |
| ----------- | ----------- | --------------------------------------------------- |
| HTTP 客户端 | `@api/http` | 所有网络请求和下载；禁止新建 axios 或使用 `fetch`。 |

## 小程序共享组件

小程序目录：`xander-lab-miniprogram/src`。页面优先使用以下基础能力；视觉基座统一从 `styles/tokens.scss` 取值，不在页面新增任意色值、字号或间距。

| 能力                 | 路径                                                     | 适用场景                            | 关键 API / 说明                                                                                                                                                      |
| -------------------- | -------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 小程序 Design Tokens | `xander-lab-miniprogram/src/styles/tokens.scss`          | 全部小程序页面与组件                | 提供 canvas / surface / ink / accent / semantic colors、4-32px 间距、11-24px 字阶与 44px 控件高度；禁止渐变。                                                        |
| `NavBar`             | `xander-lab-miniprogram/src/components/NavBar`           | 自定义导航栏页面                    | `title`、`showBack`、`onBack`、`left`、`background`、`color`；自动适配状态栏和小程序胶囊区域；胶囊旁不放置操作项；无上一级页面时返回键显示专属 icon 并兜底回对话页。 |
| `TabBar`             | `xander-lab-miniprogram/src/components/TabBar`           | 对话 / 计划 / 博客 / 我的四个主页面 | `active` 指定当前图标 key；内置底部安全区和 44px 点击区域。                                                                                                          |
| `Button`             | `xander-lab-miniprogram/src/components/ui/Button`        | 主操作、次操作、弱操作、危险操作    | `variant: primary / secondary / ghost / danger`、`size: md / sm`、`block`；其余原生 Taro Button 属性透传。                                                           |
| `PageState`          | `xander-lab-miniprogram/src/components/ui/PageState`     | 加载、空态、错误态                  | `kind: empty / loading / error`、`icon`、`title`、`description`、`action`；组件不内置业务文案。                                                                      |
| `SectionHeader`      | `xander-lab-miniprogram/src/components/ui/SectionHeader` | 页面区块标题和右侧操作              | `title`、`description`、`action`；透明布局，不创建额外卡片容器。                                                                                                     |
| `ListRow`            | `xander-lab-miniprogram/src/components/ui/ListRow`       | 设置项、菜单项、信息列表            | `leading`、`title`、`description`、`meta`、`trailing`、`onClick`；默认无卡片边框。                                                                                   |

## 开发决策顺序

1. 先在本目录按交互、布局和业务能力查找候选组件。
2. 阅读候选组件源码与同类页面的实际调用，确认 API 和样式边界。
3. 只有现有组件无法满足且无法合理扩展时，才新增组件；新增后更新本目录。
4. 样式一律使用上文 Design Tokens；评审时拒绝新增随意色值与任意字号。

AgentComposer 的可选 textActions 由 useAgentAttachments 返回，负责长文本转 TXT、编辑后重新上传。普通对话粘贴超过 10,000 字符自动转附件，正文上限 50,000 字符，单次最多 10 个附件。附件原文仅在当前草稿中用于编辑与恢复。

AgentComposer 共用一个主按钮。运行中空输入点击暂停，`canSteer` 允许发送文字补充；服务端确认停止后 `isPaused` 允许空输入点击继续，通过 `onSubmit("resume")` 在原会话发起续做。草稿优先，回车仅发送。`isSending`、`isCancelling` 期间禁用按钮。AgentComposer 的 `onSubmit` 在用户明确勾选后仅本次传递 `{ allowPaidEdit: true }`，修改草稿、发送后清除，默认不授权。AgentComposer 支持可选 `quickActions`（`key` / `icon` / `iconClassName`），首页可复用输入框展示不同任务入口。AgentArtifactPanel 支持 `editable`，在右侧编辑标题与 Markdown，通过 `onCreateDraft({ title, content })` 调用真实服务保存草稿（工作台保持当前对话，`draftPostId` 恢复已保存内容）；未开启时保持原预览行为。

工作区上下文：文章根据实际 `blog_generate` 工具结果展开；AgentArtifactPanel 的 `onEditingChange` 防止生成新文章时覆盖尚在编辑的内容，编辑支持摘要、分类、标签。发布面板仅支持当前 Workers 的 CSDN/掘金，以已保存的 `postId` 发起会话审批。记忆入口仅展示真实 `recall_memory` 返回的内容，文件入口复用附件上传服务。

- `Button` 支持 `debounceMs`（默认 0）：首次点击立即执行，指定间隔内拦截重复点击与表单默认提交；异步写入仍需业务级 pending 锁，并通过 `loading` 展示 spinner。
- `Modal` 固定高度受动态视口限制；主体使用 `min-h-0 flex-1` 内部滚动。多弹框共享背景滚动锁，只有最上层处理 Escape / Tab。

Agent 生图进度复用 `src/features/agent/components/AgentMessageParts.jsx` 的 `ImageToolProgressPanel`，接收 `message` 与 `progress`（0–100）展示预估进度；实时事件沿用 `tool_start` / `tool_progress` / `tool_result` / `tool_error`。

`ImageToolResult`（`src/features/agent/components/ImageToolResult.jsx`）接收 `url`、`title`、可选 `storageStatus`（`saving` / `failed`）；支持受限光栅 Data URL 临时预览和正式素材地址，复用 Modal 放大。临时 `image_preview` 在 `tool_result` 到达时被替换；上传失败时保留当前页面预览。

答题卡 `QuizCardStack` 支持 `submission`（原始 `submit_quiz` 结构），历史恢复时展示已提交答案与真实完成数量；`answered` 控制提交锁定。业务卡片字段统一通过 `cardFieldValue(field, t)` 本地化掌握度与布尔值，空字段不展示。

- `PresentationCanvas` / `PresentationCanvasEditor`（agent 内部）：作为 `canvas` 幻灯片（含新版内置骨架编译页）的浏览主画布、紧凑缩略图与编辑器，直接从 JSON 元素渲染文字、形状（含渐变与投影）、SVG 与图片。支持选择、拖动、缩放、文字/字体/颜色编辑、图层、上传替换、撤销重做；只有保存才调用原版本修订接口。历史非 canvas 页面继续兼容 PNG 预览。
- PPT 聊天交付由 `presentationTimeline` 按轮次归并：制作期间保留自然进度与活动状态，最终回复后显示唯一交付卡，重连结果按任务去重。

## Admin operational pages

- `AdminConversationMessages`（admin 内部）：只读消息回放；用户气泡、Markdown 回复、折叠计划和历史文件信息，复用共享 Button/Modal。原文按接口文本复制或下载 TXT，保留换行与制表符及脱敏/截断说明，不触发客户会话操作。

- `features/admin/components/OperationsUI.jsx` is admin-private composition:
  period selector, metric card, metadata status, retry panel, and daily chart
  with expandable accessible table. It is not a second shared UI system.
- `/admin/overview`, `/usage`, `/orders`, `/tasks`, `/mail`, `/users/:id` reuse
  Button, CustomSelect, FormField, DataTable, ConfirmModal and LoadingSpinner.
  Point grants retain an idempotency key on uncertain failures. Mail credentials
  remain write-only. MCP's existing panel uses the full content width in admin
  mode while retaining the user mode reading width.

- `AgentDocumentPreviewPanel`（agent 内部）：聊天文档附件复用右侧预览尺寸；按附件 ID 从已鉴权 API 读取字节并创建本地 Blob；DOCX 懒加载 docx-preview 转 HTML，在 sandbox iframe 内隔离样式和链接；普通 PDF 内嵌预览、文本以纯文本呈现，旧版 DOC 提供原件下载；下载始终保留原件，转换失败可重试，关闭释放 Blob URL，提供下载、关闭与 Escape；切换附件取消旧请求，切换会话清空。图片预览上下文同时协调文档，避免预览面板叠加。
- `ProjectKnowledgePanel`（`src/features/agent/components/ProjectKnowledgePanel.jsx`，经 `@features/agent` 导出）：项目知识库可视化目录树与文档审阅面板。在聊天页作为右侧可拖拽分栏展示，非聊天子视图回退右侧 `Drawer`；从侧边栏项目行、聊天顶部当前项目条和对话内 `projectDocument` 结果卡片三处打开。按 `/` 折叠渲染文档树、历史附件与图集，支持 Markdown 正文预览、历史版本切换、新建/编辑提案、一键确认/锁定/解除锁定，并自动解析文档表格与正文中的本人素材 ID（`assetId`）展示关联素材缩略图与大图预览。


## 管理台内部设置表单

`features/admin/components/ServiceSettingsForm` 按 `owner` 和 `section` 加载运行参数或单一业务设置域，支持 `onDirty` 通知、只写密钥、修订号冲突、失败草稿保留及共享值同步。由服务控制台和业务设置路由复用，不对其他 feature 导出。`SettingsNavigationGuard` 使用数据路由阻止未保存或保存中的离开，并注册刷新保护。

- `FileArtifactIcon`（agent 内部）：按文件名后缀或 format 选择用户提供的文件类型图标；聊天附件、文件交付和 PPT 交付共用。PPT 交付卡使用左侧图标与标题，不加载首页封面；点击仍打开右侧预览。小程序 `FileArtifactIcon` 使用同源高清透明 PNG。

- `AdminCloudCredentialsPage`（admin 内部）：云凭证元数据表格、只写 AccessKey 编辑、空间内嵌凭证导入、旧号码认证凭证导入与绑定选择；使用共享 DataTable、Modal、PasswordInput、ConfirmModal。并发写入按修订号校验，失败保留草稿；默认或被引用凭证禁止删除。存储中心空间编辑复用凭证列表，只保存引用。

工作台会话图片：conversationImages(timeline, steps) 投影历史和实时结果；ImageToolResult 的 group 属性渲染组内叠图和限高网格。GalleryEntry 与 AgentImagePreviewPanel 接收对话级 images；面板使用 chatRef 定位消息，跨组切换不滚动聊天。
组内网格和对话总览复用 ArchiveButton，传入按原顺序排列的 images；对话总览支持勾选子集，ZIP 按需加载，上限 256 MB。

原生图集：`NativeGallery`（`src/features/agent/components/NativeGallery.jsx`）由 `ArtifactMessage` 渲染 `kind=gallery` 的不可变快照。按序号请求鉴权图片，支持叠放、轮播、宫格、连续和对比，使用 `ArchiveButton` 打包，不持久化临时链接。

- ZipArtifact：对话中的 ZIP 交付附件通过 attachmentId 鉴权，Worker 索引、按需解压，图片复用 NativeGallery（items[].readBlob、originalButton），文本只读，原包不重打。

- 图集与 ZIP 右栏复用 Stage 的 children 渲染接口，支持缩放、拖动、底部缩略图、全屏和键盘翻页。

- `AgentSubagentGroup` / `AgentSubagentPanel`（agent 内部，`src/features/agent/components/`）：子智能体时间线分组与右侧检查器面板。连续 `delegate_subtask` 调用就地合并为无边框分组（汇总行显示各子智能体名称与状态，子行带固定色标并支持点击打开右侧分栏）；`AgentSubagentPanel` 与 `AgentImagePreviewProvider` 的 `subagent` / `openSubagent` 互斥联动，支持顶部标签页与 `+` / `←` 列表切换、右侧 `<Model · Effort>` 徽标、无边框 Markdown 阶段/结论流与可折叠工具调用分组。
