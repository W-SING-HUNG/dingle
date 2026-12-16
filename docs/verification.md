# 验证与质量基线

> 版本 1.2.0，文档日期 2026-12-17。本文说明如何在本地复现测试、覆盖率与前端自动化 QA，以及当前记录的质量基线。
> 基线数值随版本实测更新，复测结果以命令实际输出为准。

## 1. 前置环境

- Node.js ≥ 22.5.0（内置 `node:sqlite`），npm ≥ 10。
- 安装依赖：`npm ci`（后端运行期零第三方依赖，依赖仅用于前端构建与工具链）。
- 前端 QA 需要已构建的 `dist/index.html`，即先执行 `npm run build`；本机需有 Chromium/Chrome，或通过 `CHROME_BIN` 指定浏览器可执行文件。

## 2. 验证步骤

### 2.1 提交前总检

```bash
npm run verify
```

依次执行：ESLint（`npm run lint`）、Prettier 校验（`npm run format:check`）、TypeScript 类型检查（`npm run typecheck`）、全量测试（`npm test`）与前端构建（`npm run build`）；任一步失败即返回非零退出码。

### 2.2 测试与覆盖率

```bash
npm test                 # 全量测试：算法引擎 + API/集成
npm run test:engine      # 仅算法引擎测试（server/engine/__tests__）
npm run test:api         # 仅 API / 集成测试（tests/）
npm run test:coverage    # Node 内置 V8 覆盖率（行 / 分支 / 函数覆盖）
```

覆盖率报告由 Node 内置测试覆盖率输出生成，覆盖 `server/**` 与 `tests/**`。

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

## 3. 质量基线（版本 1.2.0 记录值）

| 项目          | 基线数值                              | 说明                   |
| ------------- | ------------------------------------- | ---------------------- |
| 全量测试      | 165 例（引擎 84 + API/集成 81）       | 全部通过               |
| 覆盖率        | 行 93.18% / 分支 80.62% / 函数 92.01% | V8 覆盖率，随代码变化  |
| 冒烟 smoke    | 52                                    | 页面与主流程可达性检查 |
| 可访问性 a11y | 34 个页面状态，0 违例                 | axe 扫描结果           |
| 端到端 e2e    | 14                                    | 关键业务链路浏览器用例 |

以上为记录基线，随版本实测更新；改动代码后请重新运行 `npm run verify` 与 `npm run qa:web`，以当次实际输出为准。
