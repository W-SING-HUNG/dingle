# 运维值班手册（RUNBOOK）

> 面向运维人员：服务怎么查活没活、日志在哪、磁盘涨了怎么办、怎么平滑重启、出问题先看哪。
> 部署步骤、环境变量、反代配置见 [`DEPLOY.md`](DEPLOY.md)；安全设计与边界见 [`SECURITY.md`](SECURITY.md)。

## 1. 服务概览

| 项          | 值 / 说明                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------- |
| 形态        | 单 Node 进程，同时提供 `/api/*` 与静态站点；单实例部署                                                   |
| 监听端口    | `8787`（可用 `PORT` 改），绑定 `0.0.0.0`（可用 `HOST` 改）                                               |
| 数据库      | SQLite 单文件，默认 `/app/data/dingle.db`，WAL 模式；伴随 `-wal` / `-shm` 兄弟文件                       |
| 实时通道    | SSE（`text/event-stream`，25 秒心跳），单决策订阅上限 100 人，超限返回 429；订阅关系在内存里，重启即清空 |
| 限流 / 会话 | 限流计数器、会话记录都在服务端；限流桶在内存，重启重置                                                   |
| 运行用户    | 容器内非 root 用户 `app`，数据目录 `/app/data` 归属该用户                                                |

## 2. 健康检查

接口：`GET /api/health`（无需登录）。

```bash
# 本机
curl -s http://127.0.0.1:8787/api/health

# 容器
docker compose exec dingle node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>r.json()).then(console.log)"
```

返回示例：

```json
{ "ok": true, "version": "1.3.0", "uptime": 1234, "db": "ok" }
```

判读：

- `ok: true` 且 `db: "ok"`：服务与数据库都正常。
- `db: "error"`：数据库查询失败，健康检查返回 503 `{ ok: false, db: 'error', ... }`，看日志与数据目录权限。
- 连不上 / 超时：进程没起、端口不对、或反代层故障（见第 7 节排查顺序）。

Compose 已配 HEALTHCHECK（30s 间隔、5s 超时、启动宽限 10s、3 次重试）；
`docker compose ps` 看状态应为 `running (healthy)`。

## 3. 日志在哪

**代码不写日志文件**：后端只往标准输出（stdout）/ 标准错误（stderr）打日志，
没有 `writeFile` / `createWriteStream` 落盘逻辑。
`data/server.out.log`、`data/server.err.log` 是本机开发时手动重定向产生的文件，不是服务自动生成。

容器方式：

```bash
docker compose logs -f          # 跟踪全部日志
docker compose logs --since 30m # 最近 30 分钟
docker compose logs dingle | grep -i error
```

裸进程 / systemd 方式（本机或虚拟机直接跑）：

```bash
# 启动时把 stdout/stderr 重定向到文件（路径按实际改）
node server/index.js >> data/server.out.log 2>> data/server.err.log
```

日志里能看到什么：

- 启动横幅：监听地址、数据库路径、静态目录（`server/index.js` 启动横幅）；
- 未捕获异常：`[server] unhandled: ...`（`server/http.js` 异常出口）；
- 关闭信号：`收到 SIGTERM/SIGINT，正在关闭…`。

建议：长期运行用 systemd 或容器收集日志，避免只看终端；定期轮转，别让日志把磁盘写满。

## 4. 磁盘增长点

按从大到小关注：

1. **SQLite 主库 + WAL/SHM**：业务数据、选票、审计事件（`events` 表）、会话记录都在里面。
   WAL 在 checkpoint 前会一直增长，可能暂时比主库大。
2. **备份目录**：`/app/data/backups/`，每份快照一个 `.db`；脚本按 `KEEP` 份滚动清理。
3. **日志**：stdout/stderr 重定向文件或容器日志驱动。
4. **构建产物**：`dist/` 在镜像里，不占宿主机业务盘。

例行查看：

```bash
# 容器内数据目录占用
docker compose exec dingle du -sh /app/data /app/data/backups

# 主库 / WAL 大小
docker compose exec dingle ls -lh /app/data
```

## 5. 数据库膨胀怎么处理

**不要直接删 `.db` / `-wal` / `-shm` 文件**，也不要在服务运行时替换主库。

- **WAL 过大**：正常情况下 SQLite 会自动 checkpoint；如果 WAL 长期不回落，先确认没有长事务占用。
  稳妥做法：备份 → 停服务 → 启动时库会做恢复 checkpoint；必要时做一次 `VACUUM` 整理。
- **库文件碎片化 / 历史数据多**：在服务低峰期、先备份后，用 `VACUUM` 重建库文件回收空间。
  备份与恢复的快照、完整性校验由 `deploy/sqlite-tools.mjs`（`snapshot` / `verify` 子命令）经 `node:sqlite` 完成；
  容器内手动整理可执行：

  ```bash
  docker compose exec dingle node -e "const {DatabaseSync}=require('node:sqlite'); const db=new DatabaseSync(process.env.DINGLE_DB||'/app/data/dingle.db'); db.exec('VACUUM'); db.close();"
  ```

- **会话表膨胀**：后端在登录/注册时顺手清理过期会话（`server/auth.js` 的过期会话清理），一般不用人工干预；
  若长期不登录导致表很大，低峰期可在备份后清理 `expires_at` 过期的会话。
- **审计事件表**：事件按 `DINGLE_EVENT_RETENTION_DAYS`（默认 180 天）保留，启动时与每日定时清理超出保留期的旧事件；磁盘紧张时仍可在备份后按时间窗口归档。
- 任何库结构 / 数据操作前，先跑一次 `deploy/backup.sh` 并确认快照校验通过。

## 6. 平滑重启

- 后端监听 `SIGTERM` / `SIGINT`：收到信号后停止接新连接，处理完在途请求，关闭数据库后退出
  （`server/index.js` 的关闭信号处理）；另有 3 秒兜底强制退出。
- 重启命令：

  ```bash
  docker compose restart            # 滚动重启单实例
  # 或
  docker compose up -d --build      # 改了镜像后重建
  ```

- 重启期间预期现象：SSE 连接断开，前端按 `retry: 3000` 自动重连；在途写请求短暂失败，用户重试即可。
- 多实例不在当前支持范围：SSE 订阅与限流都在内存，横向扩实例需要网络数据库、共享存储与外部限流状态（见 `docs/DEPLOY.md` 第 6 节）。

## 7. 出问题先看这 3 个地方

按顺序排查，大部分问题在前两步就能定位：

1. **健康检查与容器状态**：`docker compose ps`、`GET /api/health`。先确认进程活着、库能查。
2. **服务日志**：`docker compose logs -f`，搜 `error` / `unhandled` / 启动横幅是否正常打出。
3. **数据目录与磁盘**：`du -sh /app/data`、`ls -lh /app/data`，看是不是磁盘满、库文件异常、
   备份堆积；再核对反代（Nginx/Caddy）日志与状态。

### 常见值班处置对照

| 症状                     | 先做什么                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| 健康检查挂、容器反复重启 | 看 `docker compose logs` 启动报错；核对 `DINGLE_DB` 路径、`/app/data` 写权限、Node 版本 >= 22.12 |
| 磁盘满                   | 清旧备份（脚本自动滚动，也可人工删最旧快照）；轮转日志；按第 5 节处理库膨胀                      |
| 登录不了 / 登录态留不住  | 核对 HTTPS 下 `DINGLE_COOKIE_SECURE=1`、HTTP 本机环境没误设；看日志有没有 Cookie/Origin 相关报错 |
| 投票不实时刷新           | 反代缓冲是否关闭（`proxy_buffering off`）、读超时是否 3600s；后端日志看 SSE 订阅是否建立         |
| 接口 429 限流            | 反代后 `DINGLE_TRUST_PROXY=1` 是否打开；排查异常来源 IP；限流桶内存态，重启可临时重置但不治本    |
| 页面 503「前端还没构建」 | `dist/` 缺失，重新构建镜像（`docker compose up -d --build`）                                     |
| 数据库锁 / 写入超时      | 确认没有多进程写同一库；低峰期备份后做 checkpoint / VACUUM；恢复操作先停服务                     |

## 8. 备份与恢复（值班口径）

- 例行备份：按 `DEPLOY.md` 第 7 节配定时任务；脚本每次备份后自动做完整性校验。
- 变更（升级、改库、清数据）前：手动跑一次备份，确认快照在 `backups/` 目录且校验通过。
- 恢复演练：上线前应完成一次；之后建议每季度或大版本前再做一次。
- 恢复操作：停服务 → `deploy/restore.sh <快照>` → 启动 → 健康检查 + 业务核对。
  脚本覆盖前会自动另存当前库（`pre-restore-*.db`），可回滚。

## 9. 升级与回滚速查

- 升级：备份 → `docker compose up -d --build` → 健康检查 → 走主流程核对。
- 回滚：停服务 → 恢复备份 → 切回旧镜像启动 → 核对数据。旧镜像标签不要提前清掉。
