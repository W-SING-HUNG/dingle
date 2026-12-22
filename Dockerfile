# syntax=docker/dockerfile:1
# 定了 Dingle —— 多阶段构建
# 后端零第三方运行时依赖（node:http / node:sqlite / node:crypto），
# 运行镜像里不需要 node_modules；react/react-dom 只在前端构建阶段使用。

# ---------- 构建阶段：编译前端静态产物 ----------
FROM node:26-slim AS builder

WORKDIR /app

# 先拷依赖清单，利用 Docker 层缓存
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# 前端源码与 Vite 配置（.dockerignore 不会排除 web/）
COPY web/ ./web/
COPY vite.config.ts tsconfig.json ./

# 构建产物输出到 /app/dist（vite root=web，outDir=../dist）
RUN npm run build

# ---------- 运行时阶段 ----------
# 基础镜像选型：node:22-slim（Debian / glibc），不用 alpine。
# 原因：node:sqlite 是 Node 内置原生模块，在 musl 环境下加载兼容性不确定；
# slim 基于 Debian / glibc，运行更稳，镜像体积也可接受。
# 版本要求：运行时 node:sqlite 自 Node 22.5.0 内置；构建/测试工具链（Vite 7 / Vitest 5）需 >= 22.12.0。
# node:22-slim 当前主版本满足两项要求。
# 上线前可执行：docker run --rm node:22-slim node -v 核对主版本。
FROM node:26-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    NODE_NO_WARNINGS=1 \
    PORT=8787 \
    HOST=0.0.0.0 \
    DINGLE_DB=/app/data/dingle.db

# 非 root 用户运行；数据目录归属该用户
RUN groupadd --system app \
    && useradd --system --gid app --home /app app \
    && mkdir -p /app/data \
    && chown -R app:app /app

# 运行期只带：构建产物、后端源码、运行期脚本（start / seed）、部署辅助与依赖清单
# 不拷 node_modules：后端运行期零第三方依赖；测试脚本（scripts/qa、loadtest）不进运行镜像
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --chown=app:app server ./server
COPY --chown=app:app scripts/seed.js ./scripts/seed.js
COPY --chown=app:app scripts/start.js ./scripts/start.js
COPY --chown=app:app deploy ./deploy
COPY --chown=app:app package.json ./package.json

USER app

EXPOSE 8787

# 健康检查：打 GET /api/health（Node 22 自带全局 fetch，不依赖 curl/wget）
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# 数据目录挂载点（SQLite 主库 + WAL/SHM 兄弟文件 + 备份）
VOLUME ["/app/data"]

CMD ["node", "server/index.js"]
