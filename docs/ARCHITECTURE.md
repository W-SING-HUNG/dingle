# 架构说明

本文以仓库当前代码为准，描述系统分层、数据模型、关键数据流、前端目录约定、实时推送与重连策略、安全边界与部署形态。接口字段与选票格式见 [CONTRACT.md](CONTRACT.md)；算法性质口径见 [ENGINE.md](ENGINE.md)。

## 1. 分层总览

```mermaid
flowchart TB
    subgraph Web["web/ 前端（React 19 + TypeScript + Vite）"]
        Pages["页面与业务组件"]
        Lib["前端基础库 lib/"]
        UI["设计系统 ui/"]
        Pages --> Lib --> UI
    end

    subgraph Server["server/ 后端（Node 22 原生，零第三方运行时依赖）"]
        Routes["路由层 routes/"]
        Service["服务层 service/"]
        Engine["算法引擎 engine/"]
        SSE["SSE 广播 sse.js"]
        DB[("SQLite 单文件 WAL db.js")]
        Routes --> Service --> Engine
        Routes --> SSE
        Service --> DB
    end

    subgraph QA["scripts/qa 质量门禁"]
        Runner["run.mjs 编排"]
        Smoke["smoke.mjs 冒烟"]
        A11y["a11y.mjs 可访问性"]
        E2E["e2e.mjs 端到端"]
        Runner --> Smoke
        Runner --> A11y
        Runner --> E2E
    end

    Web -->|HTTP / JSON + Cookie| Routes
    Web -->|SSE 长连接| SSE
```

### 各层职责

- **前端 `web/src/`**：页面壳、路由、会话与主题、业务页面与设计系统；不持有服务端可信判定，所有权限与可见性由后端复核。
- **路由层 `server/routes/`**：认证、空间、决策、分账、排班、洞察、个人中心七组路由；负责参数读取、可见性与归属校验、响应组装。
- **服务层 `server/service/`**：决策与空间的业务规则，包括设置归一化、可见性判定、参与者与选票查询、列表批量预取与空间统计批量聚合（`batchSpaceStats`、公开样例 `GROUP BY` 聚合）、DTO 组装。
- **算法引擎 `server/engine/`**：纯函数、可单测；`rank.js` 计票与解释，`fairness.js` 分账分摊分配，`schedule.js` 排班求解，`hash.js` 确定性序列化与 SHA-256。
- **数据层 `server/db.js`**：`node:sqlite` 连接、建表、语句缓存、事务、审计事件写入。
- **实时层 `server/sse.js`**：按决策 id 维护订阅者集合，心跳与事件广播。
- **质量门禁 `scripts/qa/`**：`run.mjs` 编排 smoke、a11y、e2e 三套检查，`lib.mjs` 提供共享辅助；对应命令 `npm run qa:web`。

## 2. 数据模型

数据库为 SQLite 单文件（WAL 模式，`foreign_keys = ON`，`busy_timeout = 4000`）。金额存整数分，时间存 ISO 字符串。

### 表清单

| 表              | 主键                  | 主要字段                                                                                                                                                                 | 说明                                           |
| --------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| `users`         | `id`                  | `email` 唯一、`name`、`pass_hash`、`avatar`、`plan`、`created_at`                                                                                                        | 注册账号；口令只存 scrypt 散列                 |
| `sessions`      | `token`               | `user_id`、`created_at`、`expires_at`                                                                                                                                    | 会话令牌落库只存 SHA-256 摘要                  |
| `guests`        | `key`                 | `name`、`created_at`                                                                                                                                                     | 游客身份 Cookie 对应的匿名参与者               |
| `spaces`        | `id`                  | `name`、`purpose`、`owner_id`、`created_at`                                                                                                                              | 宿舍 / 家庭 / 社团 / 团队 / 班级 / 其他        |
| `space_members` | `(space_id, user_id)` | `role`、`joined_at`                                                                                                                                                      | 成员关系与角色（`owner` / `admin` / `member`） |
| `invites`       | `code`                | `space_id`、`created_by`、`expires_at`、`max_uses`、`uses`                                                                                                               | 空间邀请码                                     |
| `decisions`     | `id`                  | `space_id`、`owner_id`、`title`、`description`、`method`、`options_json`、`settings_json`、`status`、`deadline`、`created_at`、`closed_at`、`canceled_at`、`result_json` | 决策主表；结果写入 `result_json`               |
| `participants`  | `id`                  | `decision_id`、`user_id`、`guest_key`、`name`、`weight`、`joined_at`                                                                                                     | 决策参与者                                     |
| `ballots`       | `id`                  | `decision_id`、`participant_id`、`payload_json`、`revision`、`created_at`、`updated_at`                                                                                  | 选票；`(decision_id, participant_id)` 唯一     |
| `splits`        | `id`                  | `owner_id`、`space_id`、`kind`、`title`、`payload_json`、`result_json`、时间戳                                                                                           | 分账与公平分配方案                             |
| `schedules`     | `id`                  | `owner_id`、`space_id`、`title`、`payload_json`、`result_json`、时间戳                                                                                                   | 排班表                                         |
| `events`        | `id` 自增             | `at`、`actor`、`kind`、`ref_type`、`ref_id`、`data_json`                                                                                                                 | 审计与动态事件流；写入失败不阻断主流程         |

### 索引

高频查询路径建索引：决策按所有者 / 空间、参与者按决策 / 用户、选票按决策 / 参与者、事件按引用 / 参与者、成员按用户、分账与排班按所有者。参与者身份以 `(decision_id, COALESCE(user_id, guest_key))` 唯一表达式索引约束，防止同一身份重复加入。语句按 SQL 文本缓存，上限 256 条，按插入顺序淘汰最旧条目。审计事件按 `DINGLE_EVENT_RETENTION_DAYS`（默认 180 天）在启动时与每日定时清理。

## 3. 关键数据流

### 投票 → 计票 → 结果 → 凭据哈希 → 离线复核

1. **进入与参与**：参与者经链接或邀请码进入决策；未登录身份由游客 Cookie 标记。加入决策时写入 `participants`。
2. **提交选票**：`PUT /api/decisions/:id/ballot` 按 `(decision_id, participant_id)` 唯一约束写入；重复提交覆盖 payload 并递增 `revision`。
3. **关闭决策**：`POST /api/decisions/:id/close` 在事务内重载当前状态；状态仍为 `open` 才重算，结果写入 `result_json`，审计事件随同一事务落库；`UPDATE` 带 `status = 'open'` 条件守卫，并发关闭只有一方生效。
4. **引擎计票**：`computeResult` 汇总参与者与选票，交引擎 `tally` 输出排名、两两对比矩阵、解释文本与法定人数 / 通过门槛结论。
5. **凭据哈希**：结果经确定性序列化（`stableStringify`）后计算 SHA-256 指纹（`contentHash`），写入凭据；凭据可导出为 JSON。
6. **离线复核**：复核页粘贴或上传凭据，按相同口径重算并比对哈希；哈希一致即说明结果与选票未被改动。改动任何一张票，哈希都会变化。

### 分账与排班数据流

- **分账分配**：`splits` 保存输入 `payload_json` 与求解结果 `result_json`；预览接口只算不存。引擎按类型分别走 `computeBill`（分账）、`computeShare`（权重分摊）、`computeAssign`（物品分配）、`computeRent`（房租分摊）。
- **排班**：`schedules` 保存输入与求解结果；`solveSchedule` 在可用性、班次上限、技能、连续上班天数等硬约束内求可行方案，按负载均衡目标排序；800ms 时限超时返回当前最优解并标注未满足项。日历导出为 `.ics`。

## 4. 前端目录与页面壳约定

### 页面壳

- `web/src/App.tsx` 是唯一页面壳：路由表 `ROUTES`、顶栏 `TopBar`、页脚 `Footer`、会话 Provider、离线提示与 Toast 宿主都收敛在这里。
- 路由切换后焦点落到主内容区（`main#main`，配合跳转链接使用）。
- 页面组件按 `React.lazy` + `Suspense` 分包，避免全部页面打进单包。

### 目录约定

| 目录                     | 内容                                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `pages/decision/`        | 投票与结果：选票表单、结果预览、参与者卡片、决策卡片画布、结果明细、离线复核                                                 |
| `pages/split/`           | 分账分配：草稿、编辑器、只读视图、结果面板、类型定义                                                                         |
| `pages/schedule/`        | 排班：草稿、编辑器工具栏、只读视图、结果面板、类型定义                                                                       |
| `pages/new/`             | 新建决策：草稿、选项编辑、设置编辑、模板、校验                                                                               |
| `pages/decision/verify/` | 凭据解析、复核 Hook、结果卡片                                                                                                |
| `pages/legal/`           | 法务页面：隐私政策、服务条款、数据与 Cookie 说明                                                                             |
| `pages/marketing/`       | 落地页模块：算法图解、演示组件、模块可视化、动画与聊天插画                                                                   |
| `lib/`                   | 请求 `api`、会话 `session`、路由 `router`、格式化 `format`、hooks、主题 `theme`、提示 `toast`、下载 `download`、ID 工具 `id` |
| `ui/`                    | 设计系统：`core`、`layout`、`data`、`Icon`                                                                                   |
| `styles/`                | 设计令牌 `tokens`、基础样式 `base`、组件样式 `components`                                                                    |

### 状态分支

业务数据层统一处理加载、空态、无权限、已截止、已取消等分支；动作提交带进行中锁，避免双击穿透；所有请求带 `AbortController`，卸载或切换路由后丢弃未完成结果。

### 前端测试、构建与可访问性

- 前端单元测试使用 Vitest + Testing Library（jsdom），覆盖页面逻辑、草稿校验与工具库；ESLint 接入 `eslint-plugin-jsx-a11y` 检查 TSX。
- 构建以 Vite `manualChunks` 拆出 `react-vendor` 依赖包；页面按路由 `React.lazy` 分包。
- 可访问性按 WAI-ARIA APG 收口：对话框门户挂载、焦点陷阱、Esc 关闭与焦点归还、背景 `inert` 与滚动锁引用计数；菜单按钮与单选组支持方向键 / Home / End 与 roving tabindex；标签页关联 `aria-controls` / `aria-labelledby`；控件边框令牌对比度 ≥3:1，`focus-visible` 为 2px 品牌色，触控目标 ≥24px。
- 公开资源含 `og.png`（1200×630）、`icon-192.png`、`icon-512.png`、`apple-touch-icon.png`（180×180）与 manifest；入口 HTML 注入 canonical、`og:url` 绝对地址与 LD+JSON 元数据。
- 请求基础库：退出登录清理游客身份；需要登录的接口在未登录时做 SPA 跳转；`fetchBlob` 复用统一的超时与取消语义；空响应抛出 `BAD_RESPONSE`。
- 布局稳定性（CLS，1440×900、冷缓存、4 倍 CPU 降速、PerformanceObserver）：`/` 0.012、`/pricing` 0.001、`/insights` 0.040，均低于 0.1。

## 5. SSE 与重连策略

### 服务端

- 按决策 id 维护订阅者集合（`Map<decisionId, Set<res>>`）。
- 单通道上限 100 连接；超限在写响应头 / 首帧之前返回 429，不先定 200 再抛错。
- 首帧下发 `retry: 3000`；每 25s 发送一次 `: ping` 心跳。
- 连接在 `close` / `error` 时清理；集合为空后删除通道条目。

### 前端

- 使用 `EventSource` 订阅 `/api/decisions/:id/stream`。
- 断线进入 `offline` 态，按指数退避重连：基础间隔 1s，上限 15s，最多重试 5 次。
- 页面隐藏时不重连，重新可见后恢复；组件卸载时关闭连接并清理定时器与请求控制器。

## 6. 安全边界

### 会话与口令

- 口令用 scrypt 加盐哈希，不存明文，不存可逆哈希；账号不存在时也走一次散列计算，避免用响应时序枚举邮箱。
- 会话令牌落库只存 SHA-256 摘要；Cookie 为 `HttpOnly` + `SameSite=Lax`，`Secure` 属性由 `DINGLE_COOKIE_SECURE` 与可信代理配置共同决定。

### 限流

- 登录、游客创建、投票、凭据导出与复核各自独立计数；复核接口同 IP 短时间超限返回 429，单次凭据最多 500 张选票。
- 限流计数保存在进程内存，服务重启后清零；该机制用于防误用，不用于抗分布式攻击。

### 可见性与越权口径

- 资源不存在，或当前用户非所有者而需隐藏其存在性时，返回 **404**。
- 已登录但角色或可见性不足时，返回 **403**。
- 未登录访问受保护资源时，返回 **401**。
- 不按"一律 404"处理；分账、排班、决策的归属校验按上述口径分别实现。

### 输入与输出防护

- 请求体剥离原型污染危险键（`__proto__` / `constructor` / `prototype`），限制嵌套深度与数组长度；请求体上限 512KB；非 JSON 请求体返回 415，非法 JSON 返回 400；文本字段经 `cleanText` 清洗控制符。
- 未知前端路径回退 `index.html` 但返回 404 并带 `X-Robots-Tag: noindex`；带扩展名的缺失资源按静态 404 处理；未知 `/api` 路径返回 JSON 404。
- 响应 JSON 超过 1024B 且客户端接受 gzip 时按协商压缩，附带 `Vary: Accept-Encoding`。
- 静态资源做路径穿越校验，不服务隐藏文件（`.env`、`.git` 等）。
- 写接口校验 `Origin`，缺失时回退校验 `Referer`；两个头都缺失时判定为非浏览器客户端放行。
- 安全响应头：CSP（`default-src 'self'`、`object-src 'none'`、`frame-ancestors 'none'` 等）、`X-Content-Type-Options: nosniff`、`Referrer-Policy`、`X-Frame-Options: DENY`、`Cross-Origin-Opener-Policy: same-origin`、`Cross-Origin-Resource-Policy: same-origin`、`Permissions-Policy`（含 `interest-cohort=()`）；响应不携带 `X-Powered-By`。

### 隐私边界

- 系统只返回聚合结果，不向他人返回"谁投了什么"；匿名决策连参与者名单都不返回。
- 凭据导出中的参与者 ID 与决策绑定做伪名化：前缀 `p_`，取 `sha256(participantId|decisionId)` 前 16 位。

## 7. 部署形态

- **单进程**：`npm start` 同时提供 API 与 `dist` 静态站点，同源 Cookie；生产构建先 `npm run build`。
- **数据持久化**：SQLite 主库与 WAL/SHM 兄弟文件落在本机磁盘；部署时把 `DINGLE_DB` 指到持久化卷挂载点。放到网络文件系统会被启动时存储延迟自检标记告警。
- **进程内状态**：SSE 订阅集合与限流计数保存在单实例进程内；当前版本支持单实例部署。多实例部署需要替换为网络数据库、消息总线与共享限流存储。
- **容器化**：`Dockerfile` 多阶段构建（前端构建阶段 + `node:22-slim` 运行时阶段），非 root 用户运行，内置 `/api/health` 健康检查；`docker-compose.yml` 提供单服务编排与命名卷持久化。部署步骤见 [DEPLOY.md](DEPLOY.md)，故障处理见 [RUNBOOK.md](RUNBOOK.md)。
