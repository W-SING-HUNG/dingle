# 发布流程

本文说明版本策略、发布前检查清单、构建产物与 Docker 镜像、回滚步骤，以及 v1.3.0 的发布摘要。版本变更记录见 [CHANGELOG.md](../CHANGELOG.md)。

## 1. 版本策略

版本号遵循 [语义化版本 SemVer](https://semver.org/lang/zh-CN/)：`MAJOR.MINOR.PATCH`。

| 档位            | 触发条件                                     | 示例    |
| --------------- | -------------------------------------------- | ------- |
| MAJOR（主版本） | 存在不兼容旧版本 API / 数据 / 部署方式的变更 | `2.0.0` |
| MINOR（次版本） | 向后兼容的新增能力                           | `1.3.0` |
| PATCH（补丁）   | 向后兼容的缺陷修复与口径收紧                 | `1.3.1` |

- 发布候选版本在版本号后加 `-rc.N`，例如 `1.3.0-rc.1`；正式发布去掉预发布标记。
- `package.json` 中的 `version` 必须与 CHANGELOG 中对应版本条目一致。
- 数据库结构变更需要在本文件与 [DEPLOY.md](DEPLOY.md) 中写明兼容性与迁移口径。

## 2. 发布前检查清单

发布前在干净检出的代码上逐项执行，全部通过后再打版本标签。

| #   | 检查项     | 命令 / 动作                                        | 通过标准                                              |
| --- | ---------- | -------------------------------------------------- | ----------------------------------------------------- |
| 1   | 版本号对齐 | 核对 `package.json` 的 `version` 与 CHANGELOG 条目 | 两处版本号一致，日期为发布当天                        |
| 2   | 代码规范   | `npm run lint`                                     | 0 error、0 warning                                    |
| 3   | 格式校验   | `npm run format:check`                             | 全部文件符合 Prettier 规则                            |
| 4   | 类型检查   | `npm run typecheck`                                | TypeScript 严格模式 0 报错                            |
| 5   | 自动化测试 | `npm test`、`npm run test:web`                     | 后端与前端单测全部通过，无失败、无跳过                |
| 6   | 覆盖率统计 | `npm run test:coverage`                            | 记录行覆盖、分支覆盖、函数覆盖数值                    |
| 7   | Web QA     | `npm run qa:web`                                   | smoke、a11y、e2e 三套检查通过，产物落在 `qa-reports/` |
| 8   | 生产构建   | `npm run build`                                    | `dist/` 产物生成，无构建错误                          |
| 9   | 启动自检   | 起服务后访问 `/api/health` 与首页                  | 健康检查 `ok: true`，首页可打开                       |
| 10  | 变更记录   | 将 `[Unreleased]` 中已落地内容归入新版本条目       | 未落地能力不写入发布说明                              |

`npm run verify` 依次执行 lint、格式校验、类型检查、测试与构建；覆盖率与 Web QA 在 `verify` 之外单独运行。

## 3. 构建产物与 Docker 镜像

### 前端构建产物

- 命令：`npm run build`（Vite 构建，出口 `dist/`）。
- 产物按路由分包，`/assets/*` 文件名带内容哈希；入口 HTML 引用哈希后的 JS 与 CSS。
- 后端启动时直接服务 `dist/` 静态站点，无需额外 Web 服务器。

### Docker 镜像

- 构建文件：根目录 `Dockerfile`；编排文件：`docker-compose.yml`。
- 多阶段构建：前端在 `node:22-slim` 构建阶段编译，运行时阶段只携带 `dist/`、`server/`、`scripts/` 下的运行期脚本（`start.js`、`seed.js`）、`deploy/` 与 `package.json`，不拷贝 `node_modules`（后端运行期零第三方依赖）。
- 运行镜像以非 root 用户运行，内置 `/api/health` 健康检查，数据目录为持久化卷挂载点。
- Compose 内镜像标签为 `dingle:1.3.0`；发布镜像前核对标签与 `package.json` 版本一致。
- 常用命令：

```bash
# 构建并后台启动
docker compose up -d --build

# 跟踪日志
docker compose logs -f

# 停止（数据保留在命名卷 dingle-data）
docker compose down
```

### 数据持久化

- SQLite 主库与 WAL/SHM 兄弟文件落在本机持久化卷；`DINGLE_DB` 必须指向持久化目录。
- 备份用 `deploy/backup.sh`（`VACUUM INTO` 一致快照 + `integrity_check`）；恢复用 `deploy/restore.sh <快照路径>`。

## 4. 回滚步骤

发布后若出现阻断问题，按下列顺序回滚到上一稳定版本。

1. **停止当前实例**：容器场景执行 `docker compose stop`；进程场景停止对应服务进程。确认旧版本写库进程已退出。
2. **切回上一版本**：代码检出上一版本标签，或拉取上一版本对应的 Docker 镜像标签；不要在新版本二进制上回滚数据库结构。
3. **评估数据库**：
   - 若新版本未改动数据库结构与数据，直接启动上一版本即可。
   - 若新版本已写入新结构或新数据，使用上一版本兼容的快照恢复；恢复前保留当前主库（`deploy/restore.sh` 覆盖前会把当前主库另存为 `pre-restore-<时间戳>.db`）。
4. **启动并校验**：启动上一版本后访问 `/api/health` 与首页，确认登录、投票、结果查看、凭据复核主流程可用。
5. **记录归档**：在变更记录中写明回滚原因、影响范围、涉及版本号与处置结果。

## 5. v1.3.0 发布摘要

v1.3.0 为向后兼容的接口收口、安全加固与前端质量收口版本，详细条目见 [CHANGELOG.md](../CHANGELOG.md#130---2026-12-20)。

- **接口**：新增 `PATCH /api/spaces/:id` 修改空间名称与用途；排班修改收口为 `PATCH /api/schedules/:id`，`payload` 缺省沿用库内原值。
- **站点与可发现性**：新增 `/robots.txt` 与 `/sitemap.xml`；入口 HTML 注入 canonical 与 `og:url` 绝对地址；补充 og / Twitter 元数据、图标与 manifest 主题色。
- **安全**：新增 COOP / CORP 同源策略头与 `interest-cohort=()` 权限策略，移除 `X-Powered-By`；nginx 示例补充 HSTS。
- **口径**：邀请码改为 `J` 加 12 位大写十六进制；非 JSON 请求体返回 415，非法 JSON 返回 400；响应 JSON 超 1KB 按协商 gzip；健康检查数据库失败返回 503；补充限流口径、参与者上限 200 人与软 404 行为。
- **引擎**：修正物品分配眼红判定，补充眼红回归用例；求解入参深拷贝隔离；校验文案全中文；排班常量具名化，公平分配 DP 预算可由环境变量配置。
- **前端**：接入 Vitest + Testing Library 单元测试；可访问性按 APG 收口对话框、菜单、单选组与标签页；CLS 三个代表页面均低于 0.1。
- **工程口径**：`verify` 顺序为 lint → format:check → typecheck → 后端测试 → 前端单测 → 构建；CI 依赖审计失败即阻断，新增独立 Docker 构建任务（`dingle:ci`）；Dependabot 覆盖 npm、github-actions 与 docker。

### 基线数值

| 维度       | 数值                                                                      |
| ---------- | ------------------------------------------------------------------------- |
| 自动化测试 | 352 例通过（算法引擎 90 + API/集成 102 + 前端单元测试 160）               |
| 行覆盖     | 94.66%                                                                    |
| 分支覆盖   | 82.91%                                                                    |
| 函数覆盖   | 93.77%                                                                    |
| Web QA     | smoke 59 项、a11y 34 个页面状态 0 违例、e2e 15 项，产物落在 `qa-reports/` |
