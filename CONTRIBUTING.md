# 参与贡献

感谢你愿意改进「定了 Dingle」。本文档说明本地环境、代码规范与提交路径，目标是让每一次改动都能被快速审阅、复现与回滚。

## 环境要求

| 项       | 版本                    | 说明                                                           |
| -------- | ----------------------- | -------------------------------------------------------------- |
| Node.js  | **≥ 22.12**             | 后端 `node:sqlite` 需 22.5+，Vite 7 / Vitest 5 工具链需 22.12+ |
| npm      | ≥ 10                    | 与 Node 22 一同安装                                            |
| 操作系统 | macOS / Linux / Windows | 备份恢复脚本需在 Linux 上验证                                  |

```bash
git clone https://github.com/W-SING-HUNG/dingle.git && cd dingle
npm ci                 # 安装前端与工具链依赖（后端零运行时依赖）
node scripts/seed.js   # 播种种子数据（可选，幂等）
npm start              # 构建并启动，默认 http://localhost:8787
```

## 常用命令

| 命令                                          | 作用                                                                                                                                                              |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                 | 启动 Vite 开发服务器（前端热更新，接口需另起 `npm run server`）                                                                                                   |
| `npm start`                                   | 构建前端 + 启动单进程服务（API 与静态站点同源）                                                                                                                   |
| `npm test`                                    | 全量后端测试（当前基线：引擎 90 + API/集成 102，数值以实际运行为准）                                                                                              |
| `npm run test:web` / `npm run test:web:watch` | 前端单元测试（Vitest + Testing Library，jsdom；当前基线 160 例，14 个文件）；`test:web:watch` 为监听模式                                                          |
| `npm run test:api` / `npm run test:engine`    | 分组运行后端测试                                                                                                                                                  |
| `npm run test:coverage`                       | V8 覆盖率（行 / 分支 / 函数覆盖）                                                                                                                                 |
| `npm run qa:web`                              | 前端自动化 QA：冒烟 + axe 可访问性 + 端到端；截图目录 `QA_SHOTS_DIR`（默认 `/tmp/dingle-qa-shots`），报告写入 `qa-reports/`（`QA_REPORT_DIR`，默认 `qa-reports`） |
| `npm run lint`                                | ESLint（要求 0 error、0 warning）                                                                                                                                 |
| `npm run format` / `npm run format:check`     | Prettier 写入 / 校验                                                                                                                                              |
| `npm run typecheck`                           | TypeScript 严格模式类型检查（`strict` 全开）                                                                                                                      |
| `npm run verify`                              | 提交前总检：lint + format:check + typecheck + 后端测试 + 前端单测 + 构建                                                                                          |

## 代码规范

- **语言**：后端为纯 ESM JavaScript（`server/`、`scripts/`、`deploy/`），前端为 TypeScript + React 19。
- **类型**：前端启用 `strict`、`noImplicitAny`、`noUnusedLocals`、`noUnusedParameters`；**禁止 `any`**，外部数据先用 `unknown` 收窄或给出 DTO 类型。
- **格式**：由 Prettier 统一（`printWidth: 110`、单引号），提交前跑 `npm run format`。
- **命名**：文件用小写短横线或语义化单词；React 组件用 PascalCase；数据库字段统一 `snake_case`，接口 JSON 统一 `camelCase`。
- **错误处理**：接口错误一律抛 `HttpError` 子类（`bad` / `forbidden` / `notFound` / `conflict` / `rateLimit` / `invalidState`），由 `server/http.js` 统一序列化为 `{"error":{"code","message"}}`；**不要吞异常**，可恢复的分支至少记录 `console.error`。
- **SQL**：只允许参数化查询；新增语句会被 `server/db.js` 的语句缓存复用，避免在请求路径里重复 `prepare`。
- **文案**：面向用户的文案使用陈述句与条款体，禁止内部待办记号、空位填充、免责式措辞直接出现在页面上；内部说明只写在 `docs/`。

## 注释规范

- **写什么**：注释只陈述事实、意图、约束、参数与返回值语义、算法依据或必要来由；用词客观克制，术语前后统一。
- **JSDoc / TSDoc**：导出的函数、类、重要常量应有简洁 JSDoc——一句话简述，必要时补 `@param`、`@returns` 语义与 `@throws` 或前置约束；文件头仅在存在跨文件约定时简要说明。
- **算法与护栏**：复杂算法（投票规则、分账 DP、排班回溯与修复、哈希规范化等）写明方法名称与关键口径；魔法数（时长、次数、阈值、上限、评分权重）提取为具名常量并注释取值依据；安全关键逻辑（时序防护、会话摘要、限流与桶清理、原型污染剥离、代理头信任、日志转义）说明防护意图与边界。
- **不写什么**：
  - 不写口语化、情绪化、自夸或玩笑内容，不使用「我们」「这里」「其实」「注意」「不要…否则」「坑」「搞定」等表述；
  - 不记录改造过程与历史轶事（如「之前」「此前」「改为」「不再」「修复前」「压测里」「实测 p50」「历史数据」「第几轮」「待补」「临时」）；
  - 不保留与代码不符的过时注释，不复述代码已自解释的内容；
  - 不提交被注释掉的代码；不留无 owner、无含义的 TODO / FIXME。
- **语言**：注释以中文为主，标识符、协议名与标准术语保留英文；跨文件引用写明文档章节（如 `docs/CONTRACT.md §2.3.1`）。

## 算法改动

`server/engine/` 是纯函数内核，任何行为变化都必须同时满足：

1. 在 `server/engine/__tests__/` 增加或更新用例（当前算法引擎 90 例），并随全量测试一起通过；
2. 不破坏 `docs/CONTRACT.md` 中约定的输入输出字段与语义；
3. 若影响完整性哈希，需在 PR 描述中说明旧凭据是否仍可复核。

## 提交与 PR

- 分支：从主分支拉出特性分支，分支名按用途加前缀（`feat/`、`fix/`、`docs/`、`refactor/`、`test/`），不在主分支直接提交。
- 提交信息采用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`、`perf:`、`ci:`。
- 一个 PR 只做一件事；重构与功能改动分开提交，便于回滚。
- 门禁：提交前本地跑通 `npm run verify`（含后端测试、前端单测与构建）；涉及前端界面或交互的改动，补跑 `npm run qa:web`；改动前端逻辑或工具库时，同步更新 `npm run test:web` 用例。CI 会在 Node 22 上重复同一套检查。
- PR 描述请包含：**问题**、**改动**、**验证方式**（贴真实命令与输出，不要写"应该没问题"）。
- 涉及数据库结构、鉴权、限流、SSE 的改动，请在 PR 中单独列出兼容性与回滚方案。

## 安全与合规

- 发现安全问题时**不要开公开 Issue**，按 [SECURITY.md](SECURITY.md) 通过 GitHub 私密漏洞报告渠道私下提交；一般反馈走 <https://github.com/W-SING-HUNG/dingle/issues>。
- 提交内容不得包含真实个人信息、真实用户数据或生产环境密钥；种子数据请使用 `scripts/seed.js` 生成的虚构账号。

## 行为准则

参与本项目即表示同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
