<div align="center">

# 定了 Dingle

**一群人，三分钟，一个都服气的决定。**

群体决策与公平分配引擎：把吃什么、去哪玩、房租怎么分、值班怎么排，收敛成可复核的决策结论、分摊方案与排班表。

![Node](https://img.shields.io/badge/node-%E2%89%A522.12-3c873a)
![License](https://img.shields.io/badge/license-MIT-blue)
![TypeScript](https://img.shields.io/badge/typescript-strict-3178c6)
![Backend](https://img.shields.io/badge/backend-zero--dependency-8957ff)
![CI](https://github.com/W-SING-HUNG/dingle/actions/workflows/ci.yml/badge.svg)

[快速开始](#快速开始) · [功能一览](#功能一览) · [算法与可复核](#算法与可复核) · [文档索引](#文档索引) · [Issues](https://github.com/W-SING-HUNG/dingle/issues)

<img src="docs/assets/hero.png" alt="定了 Dingle 首屏主图" width="100%" />

</div>

---

## 它解决什么

宿舍点菜、团建选址、合租摊房租、社团排值班——这类群体事项最怕的不是算不出来，而是算完之后有人不服：凭什么是这个结果？过程能不能重新算一遍？

Dingle 把群体事项拆成三类可求解的问题：**决策表决**（谁赢、为什么赢）、**公平分配**（钱怎么分、东西怎么配）、**约束排班**（谁什么时候在岗）。发一个链接或邀请码，成员点开就能参与；服务端用社会选择算法算出结果，每份结论都附带可独立重算的完整性凭据。

它是一套**算法可解释、结果可验证、决定可执行**的协作工具，而不是又一个投票小程序。

---

## 功能一览

| 模块             | 能力                                        | 算法与口径                                                                                                                 |
| ---------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **六种决策算法** | 单选、赞成、排序、评分、预算分配、是/否表决 | 排序投票用 Schulze 方法求 Condorcet 胜者，并列由 Copeland 打破；表决支持法定人数与通过门槛（相对多数、三分之二、全体一致） |
| **公平分配**     | AA 分账、权重分摊、物品分配、房租分摊       | 最少转账笔数（min cash flow）、最大余数法（合计精确到分）、序列独裁 + 零眼红检验                                           |
| **约束排班**     | 成员可用性 × 时间槽 × 硬软约束求解          | 回溯搜索 + 最小冲突修复，公平度目标函数最小化班次标准差；求解时限内返回当前最优解并标注未满足项                            |
| **空间协作**     | 空间、成员角色、邀请码、游客身份、三档匿名  | 名单公开 / 只公开票数 / 完全匿名；系统不向他人返回「谁投了什么」                                                           |
| **实时结果**     | 投票、人数、排名在页面即时更新              | SSE（`text/event-stream`）推送，断线自动重连                                                                               |
| **可验证凭据**   | 结果附带中文解释与 SHA-256 完整性指纹       | 确定性序列化 + 哈希；导出凭据后可在复核页现场重算比对，改动任何一张票哈希都会变                                            |

### 决策结果

胜者卡、两两对比矩阵、「怎么算出来的」过程、完整性哈希、决定卡与凭据导出一屏呈现。

<img src="docs/assets/decision-result.png" alt="排序投票结果页：胜者卡、矩阵、决定卡与哈希" width="100%" />

### AA 分账

按支出与参与人轧平到最小转账笔数，分摊合计精确到分。

<img src="docs/assets/split-bill.png" alt="AA 分账结果页" width="100%" />

### 约束排班

在可用性、班次上限、技能与连续上班天数等硬约束内排出负载均衡的班表。

<img src="docs/assets/schedule.png" alt="约束排班结果页" width="100%" />

公开聚合洞察汇总各空间的决策与分配趋势；工作台集中管理参与的空间、决策与方案。

<img src="docs/assets/insights.png" alt="公开聚合洞察：聚合数字卡、选票趋势与方法分布" width="48%" />
<img src="docs/assets/workspace.png" alt="工作台：进行中决策、我的空间与最近动态" width="48%" />

---

## 三分钟走通一条完整路径

```mermaid
flowchart LR
    A["1. 建空间<br/>发链接或邀请码"] --> B["2. 成员参与<br/>投票 / 填分配 / 排班"]
    B --> C["3. 引擎求解<br/>出排名、方案或班表"]
    C --> D["4. 查看解释<br/>矩阵、过程与决定卡"]
    D --> E["5. 导出凭据<br/>离线重算复核"]
```

1. **建空间**：创建空间，生成邀请码或分享链接，成员凭身份进入。
2. **参与**：投票、填写分账支出或排班可用性；未登录身份由游客 Cookie 标记，改票自动覆盖并保留版本记录。
3. **求解**：决策关闭时在事务内重载状态并重算；分账与排班由引擎按对应模型求解。
4. **查看结果**：排名、两两对比矩阵、解释文本、法定人数结论与决定卡一屏可见。
5. **复核**：结果经确定性序列化生成 SHA-256 指纹；凭据可导出为 JSON，复核页粘贴或上传后按相同口径重算比对。

---

## 算法与可复核

- **排序投票**：Schulze 方法求 Condorcet 胜者，并列由 Copeland 指数打破；六种方法的计票口径由引擎回归用例固化。
- **最少转账**：分账按零和分组求最小转账笔数；求解预算内由子集 DP 给出最优分组，超预算回落贪心轧平，并在结果中标记 `optimalTransfers=false`。
- **最大余数法**：权重分摊与房租分摊按比例分配，最大余数兜底，合计精确到分。
- **约束排班**：回溯搜索结合最小冲突修复，硬约束不可违反，软约束按负载均衡目标排序；超时返回当前最优解并标注未满足项。
- **完整性凭据**：结果确定性序列化后计算 SHA-256 指纹；凭据导出中的参与者 ID 与决策绑定做伪名化（前缀 `p_`，取 `sha256(participantId|decisionId)` 前 16 位）。
- **隐私口径**：系统只返回聚合结果；匿名决策连参与者名单都不返回，不向他人暴露「谁投了什么」。

算法性质与边界口径详见 [docs/ENGINE.md](docs/ENGINE.md)。

---

## 快速开始

### 环境要求

- Node.js **≥ 22.12**（后端运行期依赖 `node:sqlite`，Vite 7 / Vitest 5 工具链需 22.12+）
- npm ≥ 10

### 安装与运行

```bash
# 1. 安装前端与工具链依赖（后端运行期零第三方依赖）
npm install

# 2. 开发模式：Vite 前端热更新（5173 端口，/api 代理到本机 8787）
npm run dev
#    另开一个终端启动后端
npm run server

# 3. 生产构建并启动单进程服务（API 与静态站点同源，默认 http://localhost:8787）
npm run build
npm start
```

### Docker 部署

```bash
docker compose up -d --build
```

镜像为多阶段构建：前端在构建阶段编译，运行时只携带 `dist/`、`server/`、`scripts/` 下的运行期脚本（`start.js`、`seed.js`）、`deploy/` 与 `package.json`，不拷贝 `node_modules`；以非 root 用户运行，内置 `/api/health` 健康检查。

### 示例数据

播种示例数据（可选，幂等，只清理 `@dingle.app` 种子用户及其级联数据，不动真实注册账号）：

```bash
node scripts/seed.js
```

- **主示例账号**：`demo@dingle.app` / `dingle2026`
- **其他示例账号**：`miao@dingle.app`、`wang@dingle.app`、`zhe@dingle.app`（同一密码）
- **空间邀请码**：`J302DORM`（宿舍）、`JDEBATE`（辩论社）

> 上线部署前请清除种子用户与示例数据。

---

## 质量基线

当前版本 1.4.0（2026-12-24）。

| 分组         | 命令                  | 例数 | 覆盖范围                                                          |
| ------------ | --------------------- | ---- | ----------------------------------------------------------------- |
| 算法引擎     | `npm run test:engine` | 90   | 六种投票方法、公平分配、排班约束、哈希与法定人数口径              |
| API / 集成   | `npm run test:api`    | 104  | 真实 HTTP 流程、鉴权与会话、可见性、输入上限、索引、SSE、可观测性 |
| 前端单元测试 | `npm run test:web`    | 167  | Vitest + Testing Library（jsdom），页面逻辑、草稿与工具库         |

全量自动化测试共 **361 例**；Node 内置 V8 覆盖率口径（`npm run test:coverage`，覆盖后端与引擎范围）：

| 维度     | 覆盖率 |
| -------- | ------ |
| 行覆盖   | 94.73% |
| 分支覆盖 | 82.68% |
| 函数覆盖 | 93.89% |

Web QA 自动化（`npm run qa:web`）：smoke 冒烟 59 项、axe-core 可访问性扫描 34 个页面状态 0 违例（规则标签含 `wcag22a` / `wcag22aa`）、e2e 端到端 15 项。

本地门禁：

| 命令                    | 作用                                                      |
| ----------------------- | --------------------------------------------------------- |
| `npm run verify`        | 依次跑 lint、格式校验、类型检查、后端测试、前端单测、构建 |
| `npm run test:coverage` | 测试 + 覆盖率统计                                         |
| `npm run qa:web`        | Web QA 自动化（smoke · a11y · e2e）                       |

CI（`.github/workflows/ci.yml`）在 Node 22.x 上执行安装、`npm audit --audit-level=high` 依赖审计（失败即阻断）、lint、格式、类型、后端测试、前端单测、构建与启动自检，并上传 `dist` 构建产物；另有独立 Docker 构建任务（镜像标签 `dingle:ci`）在 CI 环境完成镜像构建校验。依赖更新由 Dependabot 覆盖 npm、github-actions 与 docker 三类生态。

---

## 自托管与部署

- **单进程**：`npm start` 同时提供 API 与 `dist/` 静态站点，同源 Cookie；生产构建先 `npm run build`。
- **数据持久化**：SQLite 单文件（WAL 模式）落本机磁盘；部署时把 `DINGLE_DB` 指到持久化卷挂载点。
- **备份恢复**：备份用 `deploy/backup.sh`（`VACUUM INTO` 一致快照 + `integrity_check`），恢复用 `deploy/restore.sh`；详细步骤见 [docs/DEPLOY.md](docs/DEPLOY.md)，线上故障处理见 [docs/RUNBOOK.md](docs/RUNBOOK.md)。
- **进程内状态**：SSE 订阅集合与限流计数保存在单实例进程内；多实例部署需要替换为网络数据库、消息总线与共享限流存储。

---

## 定价

本仓库代码以 [MIT 许可证](LICENSE) 发布，商业与非商业使用保留版权与许可声明即可。

| 档位         | 价格       | 说明                                                                                                                         |
| ------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| **开源自建** | ¥0         | 克隆仓库自行部署，数据落本机 SQLite；功能完整，不限空间与决策数量                                                            |
| **托管版**   | 按年订阅   | 项目组托管运维、版本升级、备份恢复、运行容量保障与支持；通过 [Issues](https://github.com/W-SING-HUNG/dingle/issues) 联系开通 |
| **企业定制** | 项目制报价 | 白标与私有化部署协助、内部培训、定制算法评估与群体偏好测试项目交付                                                           |

---

## 文档索引

| 文档                                         | 内容                                   |
| -------------------------------------------- | -------------------------------------- |
| [docs/README.md](docs/README.md)             | 文档总览与导航                         |
| [docs/API.md](docs/API.md)                   | 面向调用方的接口参考                   |
| [docs/CONTRACT.md](docs/CONTRACT.md)         | 接口契约、字段与选票格式               |
| [docs/ENGINE.md](docs/ENGINE.md)             | 算法说明与性质口径                     |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 系统分层、数据模型、数据流与安全边界   |
| [docs/DEPLOY.md](docs/DEPLOY.md)             | 部署步骤、健康检查、备份恢复           |
| [docs/RUNBOOK.md](docs/RUNBOOK.md)           | 线上常见故障处理手册                   |
| [docs/SECURITY.md](docs/SECURITY.md)         | 安全策略与漏洞报告渠道                 |
| [docs/RELEASE.md](docs/RELEASE.md)           | 版本策略、发布检查清单与回滚步骤       |
| [docs/DESIGN.md](docs/DESIGN.md)             | 设计语言、色彩令牌与组件规范           |
| [docs/verification.md](docs/verification.md) | 测试、覆盖率与前端 QA 基线             |
| [docs/credits.md](docs/credits.md)           | 致谢与第三方说明                       |
| [docs/legal/](docs/legal/)                   | 隐私政策、服务条款、数据与 Cookie 说明 |

---

## 参与贡献

- 开发环境、代码规范与提交要求见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 安全问题请私下报告：[Security Advisory](https://github.com/W-SING-HUNG/dingle/security/advisories/new)，不要开公开 Issue。
- 协作行为遵循 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
- 版本变更记录见 [CHANGELOG.md](CHANGELOG.md)。

提交前统一跑一次总检：

```bash
npm run verify
```

---

## 作者与许可

**翁成航 (Chenghang Weng)** · [github.com/W-SING-HUNG](https://github.com/W-SING-HUNG)

本项目以 [MIT 许可证](LICENSE) 发布，可自由用于商业与非商业场景，保留版权与许可声明即可。「定了」「Dingle」名称与标识不随代码许可授权，二次分发请勿使用相同名称造成混淆。
