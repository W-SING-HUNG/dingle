# 参与贡献

感谢你愿意改进「定了 Dingle」。本文档说明本地环境、代码规范与提交路径，目标是让每一次改动都能被快速审阅、复现与回滚。

## 环境要求

| 项       | 版本                    | 说明                                       |
| -------- | ----------------------- | ------------------------------------------ |
| Node.js  | **≥ 22.5**              | 后端依赖 `node:sqlite`，低于此版本无法启动 |
| npm      | ≥ 10                    | 与 Node 22 一同安装                        |
| 操作系统 | macOS / Linux / Windows | 备份恢复脚本需在 Linux 上验证              |

```bash
git clone https://github.com/W-SING-HUNG/dingle.git && cd dingle
npm ci                 # 安装前端与工具链依赖（后端零运行时依赖）
node scripts/seed.js   # 播种种子数据（可选，幂等）
npm start              # 构建并启动，默认 http://localhost:8787
```

## 常用命令

| 命令                                       | 作用                                                                                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                              | 启动 Vite 开发服务器（前端热更新，接口需另起 `npm run server`）                                                                                                   |
| `npm start`                                | 构建前端 + 启动单进程服务（API 与静态站点同源）                                                                                                                   |
| `npm test`                                 | 全量测试（当前基线 165 例：引擎 84 + API/集成 81，数值以实际运行为准）                                                                                            |
| `npm run test:api` / `npm run test:engine` | 分组运行测试                                                                                                                                                      |
| `npm run test:coverage`                    | V8 覆盖率（行 / 分支 / 函数覆盖）                                                                                                                                 |
| `npm run qa:web`                           | 前端自动化 QA：冒烟 + axe 可访问性 + 端到端；截图目录 `QA_SHOTS_DIR`（默认 `/tmp/dingle-qa-shots`），报告写入 `qa-reports/`（`QA_REPORT_DIR`，默认 `qa-reports`） |
| `npm run lint`                             | ESLint（要求 0 error、0 warning）                                                                                                                                 |
| `npm run format` / `npm run format:check`  | Prettier 写入 / 校验                                                                                                                                              |
| `npm run typecheck`                        | TypeScript 严格模式类型检查（`strict` 全开）                                                                                                                      |
| `npm run verify`                           | 提交前总检：lint + format:check + typecheck + 全量测试 + 构建                                                                                                     |

## 代码规范

- **语言**：后端为纯 ESM JavaScript（`server/`、`scripts/`、`deploy/`），前端为 TypeScript + React 19。
- **类型**：前端启用 `strict`、`noImplicitAny`、`noUnusedLocals`、`noUnusedParameters`；**禁止 `any`**，外部数据先用 `unknown` 收窄或给出 DTO 类型。
- **格式**：由 Prettier 统一（`printWidth: 110`、单引号），提交前跑 `npm run format`。
- **命名**：文件用小写短横线或语义化单词；React 组件用 PascalCase；数据库字段统一 `snake_case`，接口 JSON 统一 `camelCase`。
- **错误处理**：接口错误一律抛 `HttpError` 子类（`bad` / `forbidden` / `notFound` / `conflict` / `rateLimit` / `invalidState`），由 `server/http.js` 统一序列化为 `{"error":{"code","message"}}`；**不要吞异常**，可恢复的分支至少记录 `console.error`。
- **SQL**：只允许参数化查询；新增语句会被 `server/db.js` 的语句缓存复用，避免在请求路径里重复 `prepare`。
- **文案**：面向用户的文案使用陈述句与条款体，禁止内部待办记号、空位填充、免责式措辞直接出现在页面上；内部说明只写在 `docs/`。

## 算法改动

`server/engine/` 是纯函数内核，任何行为变化都必须同时满足：

1. 在 `server/engine/__tests__/` 增加或更新用例（当前算法引擎 84 例），并随全量测试一起通过；
2. 不破坏 `docs/CONTRACT.md` 中约定的输入输出字段与语义；
3. 若影响完整性哈希，需在 PR 描述中说明旧凭据是否仍可复核。

## 提交与 PR

- 分支：从主分支拉出特性分支，分支名按用途加前缀（`feat/`、`fix/`、`docs/`、`refactor/`、`test/`），不在主分支直接提交。
- 提交信息采用 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/)：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`、`perf:`、`ci:`。
- 一个 PR 只做一件事；重构与功能改动分开提交，便于回滚。
- 门禁：提交前本地跑通 `npm run verify`；涉及前端界面或交互的改动，补跑 `npm run qa:web`。CI 会在 Node 22 上重复同一套检查。
- PR 描述请包含：**问题**、**改动**、**验证方式**（贴真实命令与输出，不要写"应该没问题"）。
- 涉及数据库结构、鉴权、限流、SSE 的改动，请在 PR 中单独列出兼容性与回滚方案。

## 安全与合规

- 发现安全问题时**不要开公开 Issue**，按 [SECURITY.md](SECURITY.md) 通过 GitHub 私密漏洞报告渠道私下提交；一般反馈走 <https://github.com/W-SING-HUNG/dingle/issues>。
- 提交内容不得包含真实个人信息、真实用户数据或生产环境密钥；种子数据请使用 `scripts/seed.js` 生成的虚构账号。

## 行为准则

参与本项目即表示同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
