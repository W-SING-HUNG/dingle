# 验证与质量基线

> 版本 1.4.0，文档日期 2026-12-24。本文说明如何在本地复现测试、覆盖率与前端自动化 QA，以及当前记录的质量基线。
> 基线数值随版本实测更新，复测结果以命令实际输出为准。

## 1. 前置环境

- Node.js ≥ 22.12.0（内置 `node:sqlite`；Vite 7 / Vitest 5 工具链需 22.12+），npm ≥ 10。
- 安装依赖：`npm ci`（后端运行期零第三方依赖，依赖仅用于前端构建与工具链）。
- 后端 / 引擎 / API 测试自给自足：使用独立临时数据库、临时静态目录与随机端口，不依赖仓库预先构建的 `dist/`，干净克隆后可直接运行。
- 前端 QA 需要已构建的 `dist/index.html`，即先执行 `npm run build`；本机需有 Chromium/Chrome，或通过 `CHROME_BIN` 指定浏览器可执行文件。

## 2. 验证步骤

### 2.1 提交前总检

```bash
npm run verify
```

依次执行：ESLint（`npm run lint`）、Prettier 校验（`npm run format:check`）、TypeScript 类型检查（`npm run typecheck`）、后端测试（`npm test`）、前端单测（`npm run test:web`）与前端构建（`npm run build`）；任一步失败即返回非零退出码。

### 2.2 测试与覆盖率

```bash
npm test                 # 后端测试：算法引擎 + API/集成
npm run test:engine      # 仅算法引擎测试（server/engine/__tests__）
npm run test:api         # 仅 API / 集成测试（tests/）
npm run test:web         # 前端单元测试（Vitest + Testing Library，jsdom）
npm run test:coverage    # Node 内置 V8 覆盖率（行 / 分支 / 函数覆盖）
```

覆盖率报告由 Node 内置测试覆盖率输出生成，覆盖 `server/**` 与 `tests/**`（后端与引擎范围）。

### 2.3 前端自动化 QA

```bash
npm run qa:web
# 可选：只跑指定环节，smoke / a11y / e2e 可组合
npm run qa:web -- --only=smoke,a11y
```

执行流程：

1. 在系统临时目录创建临时数据库并播种种子数据；
2. 在独立端口（`QA_PORT`，默认 8977）启动服务，绑定 `127.0.0.1`；
3. 依次跑冒烟（smoke）、axe 可访问性扫描（a11y）与端到端用例（e2e）；
4. 结束后清理临时数据库。

可配置环境变量：

| 变量            | 默认值                 | 作用                           |
| --------------- | ---------------------- | ------------------------------ |
| `QA_PORT`       | `8977`                 | QA 服务端口                    |
| `QA_SHOTS_DIR`  | `/tmp/dingle-qa-shots` | 截图产物目录                   |
| `QA_REPORT_DIR` | `qa-reports`           | QA 报告目录，输出 `qa-*.json`  |
| `CHROME_BIN`    | 自动探测               | Chromium/Chrome 可执行文件路径 |

## 3. 质量基线（版本 1.4.0 记录值）

| 项目          | 基线数值                                    | 说明                                                           |
| ------------- | ------------------------------------------- | -------------------------------------------------------------- |
| 后端测试      | 194 例（引擎 90 + API/集成 104）            | 全部通过                                                       |
| 前端单元测试  | 167 例（15 个文件）                         | Vitest + Testing Library（jsdom）                              |
| 全量测试      | 361 例（引擎 90 + API/集成 104 + 前端 167） | 全部通过                                                       |
| 覆盖率        | 行 94.73% / 分支 82.68% / 函数 93.89%       | V8 覆盖率，后端与引擎范围，随代码变化                          |
| 冒烟 smoke    | 59                                          | 页面、主流程、robots / sitemap / 软 404 / 安全头与健康字段检查 |
| 可访问性 a11y | 34 个页面状态，0 违例                       | axe 扫描，规则标签含 `wcag22a` / `wcag22aa`                    |
| 端到端 e2e    | 15                                          | 关键业务链路浏览器用例，含空间设置改名流程                     |

布局稳定性（CLS，1440×900、冷缓存、4 倍 CPU 降速、PerformanceObserver 口径）：`/` 0.012、`/pricing` 0.001、`/insights` 0.040，均低于 0.1。

以上为记录基线，随版本实测更新；改动代码后请重新运行 `npm run verify` 与 `npm run qa:web`，以当次实际输出为准。
