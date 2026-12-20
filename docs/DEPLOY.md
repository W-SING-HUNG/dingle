# 部署手册（DEPLOY）

> 产品：定了 Dingle —— 群体决策与公平分配引擎。版本 1.3.0（2026-12-20）。
> 形态：Node.js 22 原生后端（零第三方运行时依赖，`node:http` / `node:sqlite` / `node:crypto`）
>
> - React 19 / Vite 构建的静态前端 + SQLite 单文件库（WAL 模式）。单进程同时提供 API 与静态站点。

本文只讲工程交付物：容器化、环境变量、反代与 HTTPS、升级回滚、备份恢复、故障排查、上线检查清单。
接口约定见 [`CONTRACT.md`](CONTRACT.md)，值班操作见 [`RUNBOOK.md`](RUNBOOK.md)，安全设计与边界见 [`SECURITY.md`](SECURITY.md)。

---

## 1. 运行前提

- Node.js **>= 22.12.0**（后端 `node:sqlite` 自 22.5.0 内置；Vite 7 / Vitest 5 工具链需 22.12+）。本机核对：

  ```bash
  node -v    # 期望 v22.12.0 或更高
  ```

- 后端运行期**不需要** `node_modules`：`package.json` 里的 `react` / `react-dom` 只在前端构建阶段使用。
- 数据库默认 `data/dingle.db`，WAL 模式下会伴随 `dingle.db-wal`、`dingle.db-shm` 两个兄弟文件；
  备份不能只拷主库文件（见第 7 节）。

### 镜像选型说明

Dockerfile 运行阶段用 **`node:22-slim`（Debian / glibc）**，不用 alpine：

- `node:sqlite` 是 Node 内置原生模块，早期在 alpine（musl）上存在加载/兼容问题；
- slim 基于 Debian，glibc 运行更稳，镜像体积也可接受。
- 上线前核对镜像内 Node 版本：

  ```bash
  docker run --rm node:22-slim node -v    # 必须 >= v22.12.0
  ```

---

## 2. 三种跑法

### 2.1 本机直接跑（开发 / 评审环境）

```bash
# 1. 安装前端构建依赖（仅构建需要；后端零依赖）
npm install

# 2.（可选）播种种子数据。生产环境不要跑，见 3.2
node scripts/seed.js

# 3. 构建 + 启动；dist 已存在时会复用，强制重建加 --build
npm start
```

打开 <http://localhost:8787>。

开发模式（前端热更新，另开一个终端起后端）：

```bash
npm run dev      # 前端 5173，已代理 /api
npm run server   # 后端 8787
```

### 2.2 Docker 单容器

```bash
# 构建镜像
docker build -t dingle:1.3.0 .

# 启动：命名卷持久化 /app/data，端口 8787，开机自启
docker run -d \
  --name dingle \
  -p 8787:8787 \
  -v dingle-data:/app/data \
  --restart unless-stopped \
  -e DINGLE_COOKIE_SECURE=1 \
  -e DINGLE_TRUST_PROXY=1 \
  dingle:1.3.0

# 查看日志 / 健康检查
docker logs -f dingle
docker exec dingle node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>r.json()).then(console.log)"
```

### 2.3 Docker Compose（推荐）

```bash
# 构建并后台启动
docker compose up -d --build

# 跟踪日志
docker compose logs -f

# 停止（数据保留在命名卷 dingle-data）
docker compose down
```

Compose 文件已包含：端口映射、命名卷、重启策略、健康检查、环境变量（见 `docker-compose.yml`）。

---

## 3. 首次部署完整步骤

### 3.1 标准流程

1. 确认运行环境：Node 版本 >= 22.12.0；容器方式部署需 Docker 守护进程与 Docker Compose 可用，且镜像构建环境可访问 Docker Hub。
2. 准备持久化目录（Compose 用命名卷 `dingle-data` 挂 `/app/data`）。
3. 按第 4 节配置环境变量；经反代对外时，打开 `DINGLE_TRUST_PROXY=1`，HTTPS 下打开 `DINGLE_COOKIE_SECURE=1`。
4. 构建启动：`docker compose up -d --build`。
5. 打健康检查：`GET /api/health`，返回 `{"ok":true,"db":"ok",...}`。
6. 走一遍主流程：注册/登录 → 建决策 → 投票 → 看结果；再验证分账、排班各一例。
7. 按第 7 节做一次备份，并做一次恢复演练。
8. 对照第 10 节检查清单逐项打勾后再对外开放。

### 3.2 种子数据（seed）要不要在生产跑

**生产环境不要跑 `node scripts/seed.js`。**

- seed 会创建 10 个 `@dingle.app` 账号（统一弱口令 `dingle2026`）和 12 条种子决策，密码是公开弱口令，暴露在公网等于留后门。可登录的示例账号为 `demo@dingle.app`、`miao@dingle.app`（同一口令）。
- 播种是幂等的：只清理邮箱后缀 `@dingle.app` 的自建数据，不动真实用户数据；重复跑会覆盖种子数据。
- **关掉方式**：不执行 seed 脚本即可；生产库初始为空，用户自行注册。
- 评审环境若需要种子数据，跑完后务必改密或不要把入口公网暴露。

容器内执行 seed（仅评审环境）：

```bash
docker compose exec dingle node scripts/seed.js
# 或一次性容器（不留驻）
docker compose run --rm dingle node scripts/seed.js
```

---

## 4. 环境变量表

下表列出代码实际读取的环境变量；未被代码读取的变量不在此列。

| 变量                           | 默认值           | 作用                                                                                                                                                                                  | 读取位置                                                            |
| ------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `PORT`                         | `8787`           | 服务监听端口                                                                                                                                                                          | `server/index.js`                                                   |
| `HOST`                         | `0.0.0.0`        | 绑定地址；容器内保持 `0.0.0.0`，本机调试可填 `127.0.0.1`                                                                                                                              | `server/index.js`                                                   |
| `DINGLE_DB`                    | `data/dingle.db` | SQLite 数据库文件路径，必须落在持久化卷下                                                                                                                                             | `server/db.js`（seed 经 db.js 同一变量）                            |
| `DINGLE_COOKIE_SECURE`         | 关闭（非 `1`）   | 会话 / 游客 Cookie 是否带 `Secure`：`1` 强制开启，`0` 强制关闭，留空跟随可信代理透传的 `X-Forwarded-Proto`。HTTPS 反代后设 `1`；HTTP 本机环境留空或 `0`                               | `server/auth.js` `requestIsSecure()`                                |
| `DINGLE_TRUST_PROXY`           | `0`              | 是否采信反代传来的 `X-Forwarded-For`（按真实 IP 限流）与 `X-Forwarded-Proto`（决定 Cookie Secure）。经过 nginx/Caddy 设 `1`，直连保持 `0`，防止伪造头绕过限流                         | `server/http.js` `clientIp()`、`server/auth.js` `requestIsSecure()` |
| `DINGLE_EVENT_RETENTION_DAYS`  | `180`            | 审计事件保留天数；非法或 ≤0 回退 180。超出保留期的事件在启动时与每日定时清理                                                                                                          | `server/index.js`、`server/db.js` `pruneExpiredEvents()`            |
| `DINGLE_FAIRNESS_DP_BUDGET_MS` | `400`            | 公平分配零和分组最优解 DP 搜索预算（毫秒）；超出预算回落当前最优分组                                                                                                                  | `server/engine/fairness.js`                                         |
| `DINGLE_PUBLIC_URL`            | 留空             | 站点公开访问绝对地址（如 `https://dingle.example.com`）；用于 robots.txt / sitemap.xml / canonical 与 og:url。留空时按可信代理协议与 Host 合法性校验推导，非法回退 `http://localhost` | `server/http.js`                                                    |
| `DINGLE_DIST`                  | `dist/`          | 静态站点目录（含 `index.html` 与 `assets/`）；默认仓库根目录 `dist`，一般无需设置；测试用临时目录隔离构建产物                                                                         | `server/index.js`                                                   |

补充：

- `NODE_ENV=production`、`NODE_NO_WARNINGS=1` 由 Dockerfile / Compose 直接设置，无需写进 `.env`；
  代码本身不读取 `NODE_ENV`。
- `DINGLE_TEST_VERBOSE=1` 是测试专用变量，生产不读取。
- `.env.example` 是模板，复制为 `.env` 使用；**`.env` 不要提交进仓库**。

---

## 5. 反向代理与 HTTPS

### 5.1 示例配置

`deploy/nginx.conf` 是一份完整示例：HTTP 301 跳 HTTPS、443 终止 TLS、反代到 `127.0.0.1:8787`。
按实际域名与证书路径修改后放进 nginx `conf.d/`，`nginx -t && nginx -s reload`。

要点：

- **SSE**（`/api/decisions/:id/stream`）：`proxy_buffering off`、`proxy_cache off`、
  `proxy_read_timeout 3600s`、`proxy_send_timeout 3600s`、`Connection ""`。
  后端 SSE 已自报 `X-Accel-Buffering: no`，Nginx 识别后不再缓冲。
- **上传大小**：`client_max_body_size 2m`（后端 JSON 体上限 512KB，这里留余量）。
- **gzip**：对文本/JS/CSS/SVG 兜底压缩；**不要对 `text/event-stream` 开 gzip**，会缓冲 SSE 事件。
- **静态资源**：`/assets/` 带内容指纹，后端已发 `immutable` 长缓存，示例里再补一层 30 天过期。
- **HSTS**：443 示例配置下发 `Strict-Transport-Security: max-age=63072000; includeSubDomains`，仅在确认为 HTTPS 域名时启用。
- **透传头**：`Host`、`X-Real-IP`、`X-Forwarded-For`、`X-Forwarded-Proto` 全部透传。

也可以用 Caddy，核心等价项：关闭缓冲、拉长超时、透传 `X-Forwarded-*`；Caddy 自动 HTTPS。

### 5.2 HTTPS 下 Cookie 的注意事项（已核实代码）

- Cookie 的 `Secure` 属性由 `server/auth.js` 的 `requestIsSecure()` 判定，**不是硬编码**；判定优先级如下：
  1. 环境变量 `DINGLE_COOKIE_SECURE` 显式取值：`1` 置 `Secure`，`0` 关闭；
  2. 未显式设置时，仅当 `DINGLE_TRUST_PROXY=1` 才采信反代透传的 `X-Forwarded-Proto`，值为 `https` 时置 `Secure`；
  3. 其余情况默认关闭，HTTP 下也能登录。
- 反代终止 TLS 的正式环境：直接把 `DINGLE_COOKIE_SECURE=1` 最稳妥；若依赖 `X-Forwarded-Proto` 判定，必须同时打开 `DINGLE_TRUST_PROXY=1`，否则后端不采信该头。
- 纯 HTTP 本机环境不要设 `1`，否则浏览器会丢弃带 `Secure` 的 Cookie，表现为登录态留不住。
- 会话 Cookie 已带 `HttpOnly` + `SameSite=Lax`；写接口有 Origin/Referer 校验（CSRF），这些由后端实现，反代不需要额外处理。

---

## 6. 升级与回滚

### 6.1 升级（滚动重启单实例）

1. 先做一次备份（第 7 节），确认快照通过完整性校验。
2. 拉取最新代码 / 构建新镜像：

   ```bash
   docker compose up -d --build
   ```

   后端收到 `SIGTERM` 会优雅关闭（停接新连接、关闭数据库后退出，见 `server/index.js` 的关闭信号处理）。

3. 打健康检查，走一遍主流程核对。

### 6.2 回滚

1. 保留旧版本镜像标签（不要 `docker image prune` 清掉回滚镜像）。
2. 若新版本数据有问题，先停服务：`docker compose stop`。
3. 用备份恢复（`deploy/restore.sh`，脚本覆盖前会自动另存当前库）。
4. 切回旧镜像启动：修改 Compose 镜像标签或 `docker tag` 后 `docker compose up -d`。
5. 核对 `/api/health` 与业务数据。

> 单实例约束：SQLite + 内存态 SSE 订阅与限流计数，当前版本不支持多实例横向扩展；多实例需要网络数据库、
> 共享存储与外部限流状态（见本文第 3 节与 `docs/RUNBOOK.md`）。

---

## 7. 备份与恢复演练

### 7.1 为什么不能直接拷文件

数据库是 WAL 模式，运行中主库 + `-wal` + `-shm` 三个文件是一组；直接 `cp` 主库可能拷到不一致状态。
运行镜像里没有 `sqlite3` CLI，备份脚本用 Node 内置 `node:sqlite` 执行 **`VACUUM INTO`** 生成一致快照：
WAL 事务折进快照文件，产物是单个自包含 `.db`，不需要连带兄弟文件。

### 7.2 备份脚本 `deploy/backup.sh`

- 产物：`$BACKUP_DIR/dingle-YYYYMMDD-HHMMSS.db`（默认 `/app/data/backups`）。
- 备份后立刻对快照跑 `PRAGMA integrity_check`，不通过则非零退出。
- 保留最近 `KEEP` 份（默认 7），多余最旧备份自动删除。
- 可配置环境变量：`DINGLE_DB`、`BACKUP_DIR`、`KEEP`、`NODE_BIN`。

容器内执行：

```bash
docker compose exec dingle bash deploy/backup.sh
docker compose exec dingle ls -1 /app/data/backups
```

定时备份示例（宿主机 crontab，每天凌晨 3 点）：

```cron
0 3 * * * cd /opt/dingle && docker compose exec -T dingle bash deploy/backup.sh
```

### 7.3 恢复脚本 `deploy/restore.sh`

流程：校验备份文件头与完整性 → 覆盖前自动另存当前库为 `pre-restore-<时间戳>.db`（可回滚）
→ 替换主库并清理旧的 `-wal` / `-shm`。

**恢复前先停服务。** 脚本检测到主库仍有 `-wal` 兄弟文件时默认中止（防写坏库）；确需强行恢复设 `FORCE_RESTORE=1`（不推荐）。

### 7.4 恢复演练步骤（上线前必须做一次）

1. 跑一次备份，记录快照文件名。
2. 停服务：`docker compose stop`。
3. 一次性容器执行恢复：

   ```bash
   docker compose run --rm dingle bash deploy/restore.sh /app/data/backups/dingle-<时间戳>.db
   ```

4. 启动：`docker compose start`。
5. 访问 `/api/health`，登录后核对决策、分账、排班数据与备份时点一致。
6. 确认回滚用的 `pre-restore-*.db` 也在备份目录里。

---

## 8. 质量门禁与 QA 验收

### 8.1 提交前总检

```bash
npm run verify
```

该命令依次执行 ESLint、Prettier 校验、TypeScript 类型检查、全量测试与前端构建；任一步失败即返回非零退出码。

### 8.2 测试与覆盖率

```bash
npm test                 # 后端测试：算法引擎 90 例 + API/集成 102 例
npm run test:engine      # 仅算法引擎测试
npm run test:api         # 仅 API / 集成测试
npm run test:web         # 前端单元测试（Vitest + Testing Library，jsdom，160 例）
npm run test:coverage    # Node 内置 V8 覆盖率（含行 / 分支 / 函数覆盖）
```

当前基线（版本 1.3.0，数值以实际运行测试为准）：全量 352 例全部通过（引擎 90 + API/集成 102 + 前端 160）；覆盖率行 94.66%、分支 82.91%、函数 93.77%。

### 8.3 前端自动化 QA

```bash
npm run qa:web
```

该入口在临时数据库与独立端口（`QA_PORT`，默认 8977）起服务，依次跑冒烟、axe 可访问性扫描与端到端用例：

- 运行前需已执行 `npm run build`（存在 `dist/index.html`）；本机需有 Chromium/Chrome，或通过 `CHROME_BIN` 指定浏览器可执行文件。
- 截图产物目录由 `QA_SHOTS_DIR` 控制，默认 `/tmp/dingle-qa-shots`；扫描结果写入 `qa-reports/qa-*.json`，目录由 `QA_REPORT_DIR` 控制，默认 `qa-reports`。
- 可选步骤：`npm run qa:web -- --only=smoke,a11y`（`smoke` / `a11y` / `e2e` 可组合）。
- 当前基线：smoke 59 项；axe 扫描 34 个页面状态，0 违例（规则标签含 `wcag22a` / `wcag22aa`）；e2e 15 项（数值以实际运行为准）。

---

## 9. 常见故障排查

| 现象                                         | 排查方向 / 处理                                                                                                                                                       |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 端口被占用（`EADDRINUSE :8787`）             | Windows：`netstat -ano \| findstr :8787`；Linux：`lsof -i:8787`。确认占用进程后停掉，或改 `PORT`。8787 上可能存在正在运行的开发服务，处置前先核对进程归属，不要误杀。 |
| `database is locked` / WAL 锁                | 后端已设 `busy_timeout=4000ms`。检查是否有多个进程同时写同一库；备份走 `VACUUM INTO`，不要在服务运行时直接替换主库文件；恢复按第 7 节先停服务。                       |
| 页面 503「前端还没构建」                     | `dist/` 缺失。本机跑 `npm run build`；容器重新 `docker compose up -d --build`。                                                                                       |
| 启动报 `node:sqlite` 不存在 / 实验性模块错误 | Node 版本低于 22.5.0（构建与测试工具链需 22.12.0+）。`node -v` 核对并升级；容器基础镜像保持 `node:22-slim` 并按 1 节约束核对主版本。                                  |
| SSE 不刷新 / 页面卡在读结果                  | 反代缓冲没关：核对 `proxy_buffering off`、读超时 3600s；后端日志看订阅是否建立。                                                                                      |
| 登录态留不住                                 | HTTPS 下 `DINGLE_COOKIE_SECURE` 未设 `1`；或纯 HTTP 本机环境却设了 `1`。对照 5.2 检查。                                                                               |
| 被限流 / 接口 429                            | 反代后 `DINGLE_TRUST_PROXY` 未设 `1`，后端按直连 IP 计数；检查是否有异常来源。                                                                                        |
| Windows 路径问题                             | 脚本与配置里路径用正斜杠；容器内是 Linux 路径（`/app/data/...`），不要把 `D:\...` 写进容器配置；WSL 路径需另行映射。                                                  |
| 健康检查失败                                 | `docker logs dingle` 看启动报错；检查数据目录权限（运行用户 `app` 可写 `/app/data`）、`DINGLE_DB` 路径是否落在卷内。                                                  |

---

## 10. 上线检查清单

- [ ] Node 版本 >= 22.12.0（镜像基础 `node:22-slim`，已核对主版本不低于 22.12）
- [ ] `DINGLE_DB` 指向持久化卷（`/app/data/dingle.db`），数据不落在容器可写层
- [ ] 生产库未跑 seed；种子账号弱口令（`demo@dingle.app` / `dingle2026`）未在公网暴露
- [ ] 反代已开启 HTTPS，证书在有效期内，HTTP 已跳转 HTTPS
- [ ] HTTPS 下 `DINGLE_COOKIE_SECURE=1`；HTTP 本机环境未误设
- [ ] 经过反代时 `DINGLE_TRUST_PROXY=1`
- [ ] 备份任务已手动跑过一次，快照通过 `integrity_check`
- [ ] 已完成一次恢复演练，备份可还原、数据可核对
- [ ] `.env` 与本地数据库未提交进仓库（`data/`、`node_modules/`、`.env` 已被忽略）
- [ ] SSE 反代参数已核对：缓冲关闭、读超时 3600s、`Connection ""`
- [ ] 磁盘容量已评估，备份保留份数 `KEEP` 已设定，旧备份会自动清理
- [ ] 日志可收集（`docker logs` 或重定向文件），出错有处可查
- [ ] 重启策略已设（`unless-stopped`），容器健康检查状态为 healthy
- [ ] 对外端口/域名已确认，未把管理面或调试接口暴露公网
- [ ] 升级回滚方案已过一遍：旧镜像保留、备份可恢复
