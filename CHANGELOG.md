# 变更日志

本文件记录所有对外可见的变更，格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [Unreleased]

### 计划中

- CSV 导出（当前仅支持 `.ics` 日历导出与 JSON 凭据导出）
- 邮箱验证与找回密码
- 多实例部署所需的共享限流存储与消息总线

## [1.4.0] - 2026-12-24

以「纸 · 墨 · 朱红」设计系统为基线重构全站界面与交互，补齐排班结果的多视图呈现与分账合计的独立口径。

### 新增

- **设计系统**：重写全站色彩令牌（纸色底、墨色字、朱红品牌色、玉绿确认色，亮暗两套对等）与圆角阶梯（按钮 6 / 8 / 10、徽标 4、标签 6、卡片 12）；新增几何品牌标识 `BrandMark`（三轨归一的朱红方章），重绘 `logo.svg`、`favicon.svg`、`og.png` 与各尺寸应用图标；顶栏收口为 64px 吸顶，页脚改为四列导航。规范全文见 [docs/DESIGN.md](docs/DESIGN.md)。
- **基础组件**：新增 `Alert`、`Verdict` 结论横幅、`ErrorPanel`、`BarList`、`PairwiseMatrix`、`ColumnChart`、`ScoreRing`、`Segmented`、`CopyButton` 与带 `line` / `segment` 变体的 `Tabs`；`Modal` 统一为头部 / 正文 / 底部三段结构。
- **排班结果视图**：新增矩阵视图与按日查看切换，可一键复制纯文本班表；矩阵表格支持键盘聚焦后滚动，并附颜色图例。
- **分账与排班编辑器**：成员行改为紧凑行式，支出改为两行式子卡，参与人选择改为方形复选标签并支持全选 / 清空。
- **法务页目录**：隐私政策、服务条款与数据与 Cookie 说明页增加本页目录与章节锚点。

### 变更

- **营销与公开页**：首页首屏、场景网格、算法图解、定价对比表与常见问题、数据洞察、登录 / 注册、404 与法务页按新设计系统重排；定价三档卡片高度与功能列表对齐，洞察页方法分布改用柱状图。
- **决策全链路**：发起向导、单选 / 赞成 / 排序 / 评分 / 预算 / 是/否六种投票表单、实时结果、结果页（胜者卡、两两对比矩阵、计算过程、决定卡、完整性哈希）与凭据复核页全部重做；投票卡片在提交后即时同步已投状态与未投人数，预算项显示占比，评分面板直读打分状态。
- **工作台、空间与账号**：工作台、个人中心、空间首页与空间管理按新信息层级重排为卡片分区。
- **文档**：新增 `docs/DESIGN.md`；README 与 docs 质量基线更新为 361 例（引擎 90 + API/集成 104 + 前端 167），覆盖率行 94.73% / 分支 82.68% / 函数 93.89%。

### 修复

- **表单内按钮误提交**：`Button` / `IconButton` 默认 `type="button"`，修复在投票表单中点击预算步进、评分等非提交按钮会直接提交选票的问题。
- **分账合计口径**：结果页将「总支出」与「转账合计 · 共 N 笔」分列，转账合计按最少转账笔数方案的实际转账求和，不再与总支出混用。
- **空间动态标题**：`GET /api/me/activity` 关联返回目标标题，修复最近动态缺少决策 / 分账 / 排班名称的问题。
- **可访问性与对比度**：修复班表矩阵滚动区无法键盘聚焦、定价页按钮嵌套与触控目标不足、404 页与辅助文字对比度不足，以及移动端若干横向溢出。

### 测试

- 后端 194 例（新增空间动态标题 2 例）；前端单元测试 167 例（15 个文件，新增品牌标识、数据组件与布局用例）；前端构建通过。
- 前端 QA：smoke 59 项、axe 34 个页面状态 0 违例（含 `wcag22a` / `wcag22aa`）、e2e 15 项全部通过。

## [1.3.0] - 2026-12-20

### 新增

- **空间管理接口**：新增 `PATCH /api/spaces/:id`，仅 owner / admin 可调用，可修改空间名称（2–30 字）与用途（`dorm` / `family` / `club` / `team` / `class` / `other`），返回更新后的空间对象。
- **排班修改接口**：原 `POST /api/schedules/:id/solve` 替换为 `PATCH /api/schedules/:id`，请求体 `{ title?, payload? }`；`payload` 缺省时取库内原值重算，标题不超过 60 字，成功返回 200 `{ schedule }`。
- **站点可发现性**：新增 `GET /robots.txt` 与 `GET /sitemap.xml`；入口 HTML 注入 canonical 与 `og:url` 绝对地址。公开地址优先取 `DINGLE_PUBLIC_URL`，未设置时按可信代理协议与 Host 合法性校验推导，非法值回退 `http://localhost`。
- **前端测试体系**：接入 Vitest 5 + Testing Library（jsdom）前端单元测试，当前基线 160 例；Vite 构建以 `manualChunks` 拆出 `react-vendor`；ESLint 接入 `eslint-plugin-jsx-a11y` 检查 web TSX。
- **分享与图标资源**：`og.png`（1200×630）、`icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`（180×180），manifest `theme_color` 为 `#faf7f2`，补充 og / Twitter 元数据与 LD+JSON 的 `url` / `image` / `publisher` 字段。
- **可访问性收口**：对话框经门户挂载到 `body`，带 `aria-modal`、`aria-labelledby`，背景 `inert`，滚动锁引用计数，焦点陷阱、Esc 关闭与焦点归还；UserMenu 与单选组按 WAI-ARIA APG 的 Menu Button / Radio Group 支持方向键、Home / End 与 roving tabindex；Tabs 关联 `aria-controls` / `aria-labelledby`；交互控件边框令牌对比度 ≥3:1，`focus-visible` 为 2px 品牌色，全部交互触控目标 ≥24px。

### 变更

- **邀请码格式**：改为 `J` 加 12 位大写十六进制（6 个随机字节，总长 13 位，48 bit 随机性）；种子数据中的固定邀请码保持可用。
- **响应压缩**：响应 JSON 超过 1024B 且客户端接受 gzip 时返回 `Content-Encoding: gzip` 并附带 `Vary: Accept-Encoding`。
- **请求体类型校验**：非空请求体的 `Content-Type` 不是 `application/json` 时返回 415 `UNSUPPORTED_MEDIA_TYPE`（「请求体需为 application/json」）；请求体不是合法 JSON 返回 400（「请求体不是合法 JSON」）。
- **代理信任默认值**：`DINGLE_TRUST_PROXY` 默认 `0`；经可信反向代理部署时设 `1`，直连保持 `0`；Compose 配置显式写为 `0`。
- **限流口径**：加入决策 20 次 / 60 秒 / IP；本人数据导出 10 次 / 60 秒 / 用户；注销账号 3 次 / 60 秒 / 用户；单决策参与者上限 200 人，超出返回 409。
- **健康检查**：数据库探针失败时返回 503 `{ ok: false, db: 'error', ... }`。
- **软 404**：未知前端路径回退 `index.html`，但响应状态为 404 并带 `X-Robots-Tag: noindex`；带扩展名的缺失资源按静态资源 404 处理；未知 `/api` 路径返回 JSON 404。
- **输入清洗**：`cleanText` 去除 C0 / DEL 控制符，单行归一、多行保留换行，应用于名字、标题、描述、选项等文本字段；参与者身份以 `(decision_id, COALESCE(user_id, guest_key))` 唯一表达式索引防重复加入。
- **统计聚合**：空间列表与统计改批量聚合（`batchSpaceStats`），公开样例摘要按 `GROUP BY` 聚合。
- **环境变量**：新增 `DINGLE_EVENT_RETENTION_DAYS`（默认 180，事件表在启动时与每日定时清理）、`DINGLE_FAIRNESS_DP_BUDGET_MS`（默认 400，公平分配零和分组 DP 预算）、`DINGLE_PUBLIC_URL`（可选）；`.env.example` 同步。
- **前端基础库**：退出登录清理游客身份；需要登录的接口在未登录时做 SPA 跳转；`fetchBlob` 复用统一的超时与取消语义；空响应抛出 `BAD_RESPONSE`。
- **QA 脚本**：a11y 规则标签包含 `wcag22a` / `wcag22aa`；冒烟检查 robots / sitemap / 软 404 / 安全头 / 健康字段；e2e 覆盖空间设置改名流程；QA 编排脚本在退出时清理信号与进程。
- **工程口径**：`verify` 顺序为 lint → format:check → typecheck → 后端测试 → 前端单测 → 构建；CI 依赖审计 `npm audit --audit-level=high` 失败即阻断，当前依赖树 0 告警（Vitest 5.1.2）；新增独立 Docker 构建任务（镜像标签 `dingle:ci`）；Dependabot 覆盖 npm、github-actions 与 docker。
- **测试隔离**：API 集成测试使用独立临时数据库、临时静态目录（`DINGLE_DIST`）与随机端口，不依赖仓库预先构建的 `dist/`，干净克隆后可直接运行。
- **依赖升级**：测试环境 `jsdom` 26.1.0 → 31.3.0（`parse5` 7.3.0 → 8.1.1），修复 `GHSA-wp8c-jm64-5g84` 高危告警；`npm audit --audit-level=high` 0 告警。

### 修复

- **眼红判定修正**：物品分配中自有物品为空时，自有位次按 `+∞` 处理；仅当偏好清单包含被分配给他人的物品时才判眼红；补充 2 个眼红回归用例。
- **分配结论口径**：物品分配说明按「零眼红（envy-free）/ 存在眼红」表述。
- **求解入参隔离**：求解入口对入参深拷贝，不再改写调用方传入的对象。
- **校验文案**：面向用户的校验文案全中文，不暴露内部标识或英文键名。

### 安全

- **安全响应头**：新增 `Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Resource-Policy: same-origin`，`Permissions-Policy` 增加 `interest-cohort=()`；移除 `X-Powered-By`。
- **HSTS 示例**：nginx 443 示例配置补充 `Strict-Transport-Security: max-age=63072000; includeSubDomains`。

### 性能

- **布局稳定性**：在 1440×900、冷缓存、4 倍 CPU 降速、PerformanceObserver 口径下，CLS 为 `/` 0.012、`/pricing` 0.001、`/insights` 0.040，均低于 0.1。

### 文档

- README、接口契约、算法说明、部署与运行手册、安全说明与合规文本按 1.3.0 当前实现同步修订。

## 1.2.0 - 2026-12-17

### 修复

- **排班槽位缺省需求**：时间段未填写 `need` 时按 1 处理，不再产出空班表。
- **已结束决策拒绝加入**：已关闭或已取消的决策拒绝新参与者加入，返回 422。
- **邀请码冲突重试**：邀请码生成遇到唯一约束冲突时自动重试，避免建空间时偶发失败。
- **分账求解预算**：最优分组子集 DP 增加 400ms 求解预算；超时回落贪心轧平，结果中标记 `optimalTransfers=false`。
- **落地页动画兜底**：reveal 动画不再依赖 JS 观察器，带有超时兜底，动画未触发时内容直接可见。
- **暗色主题卡片反色**：修正暗色主题下墨色卡片被反色的问题。
- **窄屏键位栏适配**：空间页键位栏在 390px 宽度下完成适配，不再溢出。
- **法务清单补全**：隐私与 Cookie 说明中补全 localStorage 用途清单。
- **种子账号提示**：修正示例数据播种脚本中的账号提示文案。

### 变更

- **文案打磨**：注册流程、公开洞察与定价页文案统一润色。
- **QA 产物目录**：Web QA 报告输出目录改为 `qa-reports/`。
- **Docker 镜像标签**：Compose 镜像标签对齐 1.2.0。

## 1.1.0 - 2026-12-16

后端加固、引擎算法口径修正、前端架构拆分、可访问性与 QA 自动化同步收口。

### 后端加固

- 决策关闭纳入事务：事务内重载状态、带 `status = 'open'` 条件更新，并发关闭只有一方生效；审计事件随同一事务落库。
- 选票按决策与参与者唯一约束覆盖写，改票递增 `revision`，并发首票不再撞唯一约束。
- 决策、分账、排班归属校验统一口径：资源不存在或按所有者隐藏返回 404；已登录但角色或可见性不足返回 403；未登录返回 401。
- 输入规模上限：排班成员与时间段各 ≤50，最小/最大班次为 0–50 整数，需求人数在 1–成员数区间；请求体剥离原型污染危险键，限制嵌套深度与数组长度。
- 限流按登录、游客创建、投票、复核等场景独立分桶；SSE 单通道 100 订阅上限，超限返回 429，断连清理后通道随空集合回收。
- 可观测性：每请求分配 `X-Request-Id`，记录访问日志，≥1000ms 标记慢请求；未处理错误输出堆栈。
- 全站安全响应头（CSP、`X-Content-Type-Options`、`frame-ancestors 'none'` 等）；写接口校验 `Origin`，缺失时回退校验 `Referer`。

### 引擎算法修正

- 六种投票计票、Condorcet/Schulze 排序与并列打破、法定人数与通过门槛口径由引擎回归用例固化。
- 公平分配：最大余数法分摊合计精确到分；分账转账、物品序列独裁与眼红检验结论由引擎用例覆盖。
- 排班求解：不可用、班次上限、技能要求、连续上班天数等硬约束不被违反；求解时限超时返回当前最优解，并标注未满足的硬约束与软约束项。
- 完整性哈希：确定性序列化 + SHA-256，改动任何一张票都能在复核环节被检出。

### 前端架构拆分与状态分支

- 页面壳收敛在 `web/src/App.tsx`：路由表、顶栏、页脚、会话 Provider、离线提示与 Toast 宿主；页面按 `React.lazy` + `Suspense` 分包。
- 业务域按目录拆分：`decision/`、`split/`、`schedule/`、`new/`、`verify/`；域内再分类型、草稿、校验、视图与 hooks。
- 数据层覆盖加载、空态、无权限、已截止、已取消等状态分支；动作提交带进行中锁，避免双击穿透。
- SSE 断线进入离线态，指数退避重连；页面隐藏时暂停重连，重新可见后恢复；组件卸载时关闭连接并丢弃未完成请求。

### 可访问性

- 对话框焦点进入、焦点陷阱、Esc 关闭与焦点归还；表单错误以 `role="alert"` 播报，label 与控件通过 `useId` 关联。
- 图表与横向滚动容器补 `role`、`aria-label` 与键盘可达。

### QA 自动化

- 新增 `scripts/qa/` Web QA 流水线：smoke 冒烟、a11y 扫描、e2e 流程，统一命令 `npm run qa:web`。
- 自动化测试扩至 159 例：算法引擎 80 例，API/集成 79 例。

### 文档同步

- README、接口契约、算法说明、部署与运行手册按当前代码口径核对修订；新增架构文档与发布流程文档。

## 1.0.0 - 2026-12-16

首个可对外发布的版本：六种社会选择算法、公平分配、约束排班、空间协作与实时结果。

### 新增

- **决策算法**：单选、批准投票、排序（Schulze / Condorcet）、评分、预算分配、是/否，附带解释文本与两两对比矩阵。
- **公平分配**：AA 分账（最少转账方案）、权重分摊、物品分配（序列独裁 + 眼红检验）、房租分摊。
- **约束排班**：可用性矩阵 + 最少/最多班次 + 连续上班上限，求解时限内输出班表、负载、违规与缺口。
- **协作与实时**：空间、邀请码、游客身份、SSE 实时推送计票与结果。
- **结果可信**：确定性序列化 + SHA-256 完整性哈希，提供离线复核页与 `.ics` 导出。
- **工程能力**：零第三方依赖后端、单进程部署、Dockerfile 与 nginx 示例、备份/恢复脚本与校验工具、并发压测脚本。
- **质量基线**：118 例自动化测试（算法 52 + API/安全/集成 66）、TypeScript `strict` 全开、ESLint 0 告警、CI 全流程校验。
- **文档**：接口契约、算法说明、部署与运行手册、安全说明、合规文本（隐私政策 / 服务条款 / 数据与 Cookie）。

### 工程化与无障碍

- 新增 MIT 许可证、贡献指南、安全策略、行为准则、Issue/PR 模板与 GitHub Actions CI，`npm run verify` 一条命令跑完 lint、格式、类型、测试与构建。
- 前端类型收紧到 `strict` 全开并清除全部 `any`：决策、分账、排班三大流程都改用显式 DTO（`pages/split/types.ts`、`pages/schedule/types.ts`），接口层默认返回 `unknown`，由调用处收窄。
- 接入 ESLint 9 扁平配置与 Prettier，全库 0 error / 0 warning、格式一致；`.editorconfig`、`.nvmrc` 固定 Node 22。
- 可访问性：路由在明/暗主题下 axe-core 扫描 0 违规；两两对比矩阵改为原生 `<table>`（带 `caption` 与行列表头），修掉 `<dt>/<dd>` 游离在 `<dl>` 之外、按钮套按钮、ARIA grid 结构不完整等问题；正文与徽章颜色调整后对比度全部达到 4.5:1。

### 修复

- 演示排班的日期与星期错位一天：种子数据用 `toISOString()` 取 UTC 日期、却用本地时间算星期，东八区凌晨生成时会差一天；改为按本地日历日生成。
- `/insights` 按日统计改用服务器本地自然日聚合，避免东八区用户在凌晨投的票被算到前一天。
- 备份/恢复脚本因 shell 引号截断无法执行，改为 Node 实现（`deploy/sqlite-tools.mjs`），支持快照与完整性校验。
- 每条 SQL 重复 `prepare` 导致的请求放大，加入语句缓存后单请求耗时从 35ms 降至 2ms。
- 静态资源每次请求重复 `stat` 文件，改为内存缓存（24MB / 3s TTL），首页 p50 从 41.4ms 降至 8.0ms。
- 决策列表查询静默吞异常，改为记录日志；启动时新增存储延迟自检（>0.5ms 告警）。
- 窄屏（375px）下决策详情与结果页右侧内容被裁切 51px，修正网格轨道 `minmax(0,1fr)` 与 `min-width:0`。
- 匿名等级 `pseudo` 被归一化为 `none` 导致参与者名单泄露，补齐别名映射。
- 关闭决策接口未校验空间成员身份，非成员可读取标题与结果，已加成员校验。
- 重复访问邀请链接会重复写入「加入空间」事件并误报成功，改为幂等并区分提示。

### 安全

- 会话 Cookie 采用 `HttpOnly` + `SameSite=Lax`，HTTPS 下自动加 `Secure`。
- 口令使用 `scrypt` 加盐哈希；登录、注册、投票、复核接口均有限流。
- 全站参数化 SQL；统一安全响应头（CSP、`X-Content-Type-Options`、`Referrer-Policy` 等）。

[Unreleased]: https://github.com/W-SING-HUNG/dingle/compare/v1.4.0...HEAD
[1.4.0]: https://github.com/W-SING-HUNG/dingle/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/W-SING-HUNG/dingle/compare/v1.2.0...v1.3.0
