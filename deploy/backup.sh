#!/usr/bin/env bash
#
# 定了 Dingle —— SQLite 一致快照备份。
#
# 为什么不用 sqlite3 CLI：运行镜像（node:22-slim）里没有 sqlite3 命令行工具。
# 这里用 Node 内置 node:sqlite 在进程内打开主库，执行 VACUUM INTO 生成快照。
# VACUUM INTO 会把 WAL 里未落盘的事务一并折进快照文件，
# 产物是单个自包含 .db，不需要连带拷贝 -wal / -shm 兄弟文件。
#
# 备份后立刻对快照跑 PRAGMA integrity_check，校验不通过则非零退出。
#
# 快照与校验逻辑放在 deploy/sqlite-tools.mjs，不内嵌进 shell 引号：
# 内嵌写法在 bash 下会被单引号截断（SQL 里的 '...' 会提前闭合 shell 字符串），
# Node 收到残缺代码后报 ERR_SQLITE_ERROR，备份直接失败。
#
# 可配置环境变量（均有默认值）：
#   DINGLE_DB    主库路径，默认 /app/data/dingle.db
#   BACKUP_DIR   备份目录，默认 /app/data/backups
#   KEEP         保留最近多少份，默认 7
#   NODE_BIN     node 可执行文件，默认 node
#
# 用法：
#   bash deploy/backup.sh
#   DINGLE_DB=/data/dingle.db KEEP=14 bash deploy/backup.sh

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TOOL="${SCRIPT_DIR}/sqlite-tools.mjs"

DINGLE_DB="${DINGLE_DB:-/app/data/dingle.db}"
BACKUP_DIR="${BACKUP_DIR:-/app/data/backups}"
KEEP="${KEEP:-7}"
NODE_BIN="${NODE_BIN:-node}"

TS="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="${BACKUP_DIR}/dingle-${TS}.db"

mkdir -p "$BACKUP_DIR"

if [ ! -f "$DINGLE_DB" ]; then
  echo "[backup] 错误：主库不存在：$DINGLE_DB" >&2
  exit 1
fi

# 1) 生成一致快照；2) 打开快照做完整性校验。任一步失败即非零退出。
if ! "$NODE_BIN" --no-warnings "$TOOL" snapshot "$DINGLE_DB" "$BACKUP_FILE"; then
  echo "[backup] 错误：快照生成或完整性校验失败" >&2
  exit 1
fi

echo "[backup] 备份完成：$BACKUP_FILE"

# 保留最近 KEEP 份，多余的最旧备份删除
shopt -s nullglob
mapfile -t old_backups < <(
  ls -1 "${BACKUP_DIR}"/dingle-*.db 2>/dev/null | sort -r | tail -n +"$((KEEP + 1))"
)
for f in "${old_backups[@]:-}"; do
  [ -n "$f" ] || continue
  rm -f "$f" "$f-wal" "$f-shm"
  echo "[backup] 清理旧备份：$f"
done