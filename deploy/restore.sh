#!/usr/bin/env bash
#
# 定了 Dingle —— 从快照备份恢复 SQLite 主库。
#
# 流程：
#   1. 校验备份文件：SQLite 文件头 + PRAGMA integrity_check，不通过直接非零退出；
#   2. 若服务仍在写库（主库存在 -wal 兄弟文件），默认中止，不留下任何副作用；
#   3. 覆盖前先把当前主库另存为 pre-restore-<时间戳>.db（可回滚）；
#   4. 替换主库，并删除旧的 -wal / -shm 兄弟文件（快照已把 WAL 折进主库）。
#
# 注意：恢复前应先停掉服务（容器场景：先 docker compose stop / 另起一次性容器执行）。
# 确需在线恢复时显式设置 FORCE_RESTORE=1（不推荐，有写坏库的风险）。
#
# 快照与校验逻辑放在 deploy/sqlite-tools.mjs，不内嵌进 shell 引号：
# 内嵌写法在 bash 下会被单引号截断（SQL 里的 '...' 会提前闭合 shell 字符串），
# Node 收到残缺代码后报 ERR_SQLITE_ERROR。
#
# 可配置环境变量：
#   DINGLE_DB       主库路径，默认 /app/data/dingle.db
#   BACKUP_DIR     备份目录，默认 /app/data/backups
#   NODE_BIN       node 可执行文件，默认 node
#   FORCE_RESTORE  设为 1 时跳过“服务可能在运行”的拦截
#
# 用法：
#   bash deploy/restore.sh /app/data/backups/dingle-20261215-103000.db

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOL="${SCRIPT_DIR}/sqlite-tools.mjs"

DINGLE_DB="${DINGLE_DB:-/app/data/dingle.db}"
BACKUP_DIR="${BACKUP_DIR:-/app/data/backups}"
NODE_BIN="${NODE_BIN:-node}"
FORCE_RESTORE="${FORCE_RESTORE:-0}"

BACKUP_FILE="${1:-}"

if [ -z "$BACKUP_FILE" ]; then
  echo "[restore] 错误：缺少备份文件参数" >&2
  echo "[restore] 用法：$0 <备份文件.db>" >&2
  exit 1
fi
if [ ! -f "$BACKUP_FILE" ]; then
  echo "[restore] 错误：备份文件不存在：$BACKUP_FILE" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

# 1) 校验备份文件有效性（文件头 + integrity_check）
if ! "$NODE_BIN" --no-warnings "$TOOL" verify "$BACKUP_FILE"; then
  echo "[restore] 错误：备份文件校验未通过，已中止，主库未改动" >&2
  exit 1
fi

echo "[restore] 备份文件校验通过：$BACKUP_FILE"

if [ -f "$DINGLE_DB" ]; then
  # 2) 服务可能仍在写库的拦截：放在任何写操作之前，避免中止时留下半成品
  if [ -f "${DINGLE_DB}-wal" ] && [ "$FORCE_RESTORE" != "1" ]; then
    echo "[restore] 错误：检测到 ${DINGLE_DB}-wal 仍存在，服务可能还在运行。" >&2
    echo "[restore] 请先停止服务再恢复；确需强行恢复请设置 FORCE_RESTORE=1。" >&2
    exit 1
  fi

  # 3) 覆盖前先另存当前主库（回滚用）
  TS="$(date +%Y%m%d-%H%M%S)"
  PRE_FILE="${BACKUP_DIR}/pre-restore-${TS}.db"
  if ! "$NODE_BIN" --no-warnings "$TOOL" snapshot "$DINGLE_DB" "$PRE_FILE"; then
    echo "[restore] 错误：当前库快照失败，已中止，主库未改动" >&2
    exit 1
  fi
  echo "[restore] 当前库已另存（回滚用）：$PRE_FILE"
fi

# 4) 替换主库并清理 WAL/SHM 兄弟文件
rm -f "$DINGLE_DB" "$DINGLE_DB-wal" "$DINGLE_DB-shm"
cp "$BACKUP_FILE" "$DINGLE_DB"

echo "[restore] 恢复完成：$DINGLE_DB"
echo "[restore] 下一步：启动服务，访问 /api/health 与业务页面核对数据。"