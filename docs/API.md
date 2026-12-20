# 接口调用参考（API.md）

> 面向调用方的精简接口参考。完整字段口径、鉴权矩阵与错误语义以 `docs/CONTRACT.md` 为准；算法与结果结构以 `docs/ENGINE.md` 为准。
> 本地基址：`http://127.0.0.1:8787`，所有接口前缀 `/api`。示例账号：`demo@dingle.app` / `dingle2026`。

## 0. 通用约定

- 请求体为 JSON 对象，`Content-Type: application/json`；非空请求体类型不符返回 415，非法 JSON 返回 400；响应体直接是业务对象，无 `data` 包裹。
- 响应 JSON 超过 1024B 且客户端接受 gzip 时，返回 `Content-Encoding: gzip` 与 `Vary: Accept-Encoding`。
- 会话通过 Cookie `dg_sid` 维持；示例用 `cookies.txt` 保存会话。
- 时间为 ISO-8601 UTC 字符串；金额单位为整数分。
- 失败响应统一为 `{ "error": { "code", "message", "details?" } }`。
- 写接口（POST/PUT/PATCH/DELETE）在浏览器环境受 Origin/Referer 校验；curl 等非浏览器客户端不带这两个头时放行。

## 1. 认证获取

### 1.1 登录

```bash
curl -c cookies.txt -X POST http://127.0.0.1:8787/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"demo@dingle.app","password":"dingle2026"}'
```

成功 200：

```json
{
  "user": {
    "id": "uuid",
    "email": "demo@dingle.app",
    "name": "昵称",
    "avatar": "d1",
    "plan": "free",
    "createdAt": "ISO"
  }
}
```

失败 401：`{ "error": { "code": "UNAUTHORIZED", "message": "邮箱或密码不正确" } }`。

### 1.2 注册

```bash
curl -c cookies.txt -X POST http://127.0.0.1:8787/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"new@example.com","password":"dingle2026","name":"新用户"}'
```

成功 201 `{ "user": {...} }`；邮箱已注册 409 `CONFLICT`；密码 8–72 位、邮箱格式不合法 400。

### 1.3 当前身份 / 退出 / 游客

```bash
# 当前登录用户与游客身份
curl -b cookies.txt http://127.0.0.1:8787/api/auth/me

# 退出登录
curl -b cookies.txt -c cookies.txt -X POST http://127.0.0.1:8787/api/auth/logout

# 创建游客身份（可选，游客可参与链接可见决策）
curl -c cookies.txt -X POST http://127.0.0.1:8787/api/auth/guest \
  -H 'Content-Type: application/json' \
  -d '{"name":"访客甲"}'
```

### 1.4 修改本人资料

```bash
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/me \
  -H 'Content-Type: application/json' \
  -d '{"name":"新昵称","avatar":"d3"}'
```

## 2. 决策全流程

### 2.1 创建决策

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/decisions \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "周五晚上吃什么",
    "method": "ranking",
    "options": [{"label":"火锅"},{"label":"烧烤"},{"label":"日料"}],
    "settings": {"liveResult": true, "anonymity": "none", "maxPoints": 100}
  }'
```

`method`：`single_choice | approval | ranking | score | budget | yes_no`。成功 201 `{ "decision": {...} }`，记下返回的 `decision.id`（下称 `<id>`）。

常用 `settings`：

| 字段              | 取值                                       |
| ----------------- | ------------------------------------------ |
| `anonymity`       | `none` / `partial` / `full`                |
| `deadline`        | ISO 字符串或 `null`                        |
| `allowChange`     | 布尔，`false` 时不可改票                   |
| `visibility`      | `link` / `space`                           |
| `liveResult`      | 布尔，开放阶段是否公开实时结果             |
| `quorumPct`       | 0–100                                      |
| `threshold`       | `majority` / `supermajority` / `unanimous` |
| `guestAllowed`    | 布尔                                       |
| `maxPoints`       | 1–10000，默认 100                          |
| `showWhoNotVoted` | 布尔                                       |

### 2.2 加入决策

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/decisions/<id>/join \
  -H 'Content-Type: application/json' \
  -d '{"name":"小林"}'
```

成功 200 `{ "participant": { "id", "name", "weight", "hasVoted" }, "decision": {...} }`。已加入为幂等操作；决策已结束（closed）或已取消（canceled）返回 422。

### 2.3 提交 / 覆盖选票

```bash
# single_choice
curl -b cookies.txt -X PUT http://127.0.0.1:8787/api/decisions/<id>/ballot \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"optionId":"o1"}}'

# approval
curl -b cookies.txt -X PUT http://127.0.0.1:8787/api/decisions/<id>/ballot \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"optionIds":["o1","o2"]}}'

# ranking（允许部分排名）
curl -b cookies.txt -X PUT http://127.0.0.1:8787/api/decisions/<id>/ballot \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"ranked":["o1","o2","o3"]}}'

# score
curl -b cookies.txt -X PUT http://127.0.0.1:8787/api/decisions/<id>/ballot \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"scores":{"o1":85,"o2":60}}}'

# budget
curl -b cookies.txt -X PUT http://127.0.0.1:8787/api/decisions/<id>/ballot \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"allocations":{"o1":40,"o2":60}}}'

# yes_no
curl -b cookies.txt -X PUT http://127.0.0.1:8787/api/decisions/<id>/ballot \
  -H 'Content-Type: application/json' \
  -d '{"payload":{"choice":"yes"}}'
```

成功 200：

```json
{
  "ballot": { "participantId": "uuid", "payload": {}, "revision": 1, "updatedAt": "ISO" },
  "result": null,
  "votedCount": 1,
  "participantCount": 1
}
```

重复提交为覆盖，`revision` 递增。已截止 410；已结束 / 已取消 422；`allowChange=false` 且已投票 409；选票不合法 400。

### 2.4 实时订阅（SSE）

```bash
curl -N -b cookies.txt http://127.0.0.1:8787/api/decisions/<id>/stream
```

事件：`snapshot`（首帧计数摘要）、`participant`（新加入）、`ballot`（票数变化）、`closed`（结束 / 取消）；每 25 秒有 `: ping` 心跳注释帧。

### 2.5 查询详情与结果

```bash
# 决策详情
curl -b cookies.txt http://127.0.0.1:8787/api/decisions/<id>

# 当前结果
curl -b cookies.txt http://127.0.0.1:8787/api/decisions/<id>/result
```

开放阶段未开启 `liveResult` 时，非管理者读取结果返回 403。

### 2.6 结束决策

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/decisions/<id>/close
```

成功 200 `{ "decision": {...}, "result": {...} }`。非管理者 403；已取消 422。

### 2.7 修改 / 取消 / 删除

```bash
# 改标题或描述（已有选票后仅允许改标题 / 描述）
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/decisions/<id> \
  -H 'Content-Type: application/json' \
  -d '{"title":"新标题"}'

# 取消决策
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/decisions/<id> \
  -H 'Content-Type: application/json' \
  -d '{"status":"canceled"}'

# 删除决策（级联清理参与者与选票）
curl -b cookies.txt -X DELETE http://127.0.0.1:8787/api/decisions/<id>
```

已有选票后改计票规则或选项返回 409；已结束 / 已取消状态改其他字段返回 422。

### 2.8 决策列表

```bash
curl -b cookies.txt "http://127.0.0.1:8787/api/decisions?mine=1&limit=20"
curl -b cookies.txt "http://127.0.0.1:8787/api/decisions?spaceId=<spaceId>&status=open"
```

本人创建或参与的决策：

```bash
curl -b cookies.txt http://127.0.0.1:8787/api/me/decisions
```

## 3. 公平分配

### 3.1 AA 分账（bill）

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/splits \
  -H 'Content-Type: application/json' \
  -d '{
    "kind": "bill",
    "title": "旅行 AA",
    "payload": {
      "members": [{"id":"m1","name":"甲"},{"id":"m2","name":"乙"},{"id":"m3","name":"丙"}],
      "expenses": [
        {"id":"e1","label":"车费","payer":"m1","amountCents":3000,"participants":["m1","m2","m3"]},
        {"id":"e2","label":"饭钱","payer":"m2","amountCents":6000,"participants":["m1","m2"]}
      ]
    }
  }'
```

### 3.2 权重分摊（share）

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/splits \
  -H 'Content-Type: application/json' \
  -d '{
    "kind": "share",
    "payload": {
      "totalCents": 100000,
      "members": [{"id":"m1","name":"甲","weight":2},{"id":"m2","name":"乙","weight":1}]
    }
  }'
```

### 3.3 物品分配（assign）

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/splits \
  -H 'Content-Type: application/json' \
  -d '{
    "kind": "assign",
    "payload": {
      "items": [{"id":"i1","label":"靠窗位"},{"id":"i2","label":"靠门位"}],
      "members": [{"id":"m1","name":"甲"},{"id":"m2","name":"乙"}],
      "preferences": {"m1":["i1"]}
    }
  }'
```

### 3.4 房租分摊（rent）

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/splits \
  -H 'Content-Type: application/json' \
  -d '{
    "kind": "rent",
    "payload": {
      "rooms": [{"id":"r1","label":"主卧","valueCents":200000,"occupantId":"m1"},{"id":"r2","label":"次卧","valueCents":100000,"occupantId":"m2"}],
      "members": [{"id":"m1","name":"甲"},{"id":"m2","name":"乙"}]
    }
  }'
```

### 3.5 预览 / 查询 / 修改 / 删除

```bash
# 只算不存
curl -X POST http://127.0.0.1:8787/api/splits/preview \
  -H 'Content-Type: application/json' \
  -d '{"kind":"bill","payload":{...}}'

# 列表 / 详情 / 修改 / 删除
curl -b cookies.txt http://127.0.0.1:8787/api/splits
curl -b cookies.txt http://127.0.0.1:8787/api/splits/<id>
# 修改（标题 ≤60 字，超限 400；空标题保留原值；payload 缺省沿用旧值重算）
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/splits/<id> \
  -H 'Content-Type: application/json' -d '{"title":"新标题","payload":{...}}'
curl -b cookies.txt -X DELETE http://127.0.0.1:8787/api/splits/<id>
```

## 4. 排班

### 4.1 创建排班并求解

```bash
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/schedules \
  -H 'Content-Type: application/json' \
  -d '{
    "title": "12 月值日",
    "payload": {
      "slots": [
        {"id":"s1","label":"周一","date":"2026-12-16","need":1,"skills":[]},
        {"id":"s2","label":"周二","date":"2026-12-17","need":1,"skills":[]}
      ],
      "members": [
        {"id":"m1","name":"甲","min":1,"max":2,"skills":[]},
        {"id":"m2","name":"乙","min":1,"max":2,"skills":[]}
      ],
      "availability": {"m1":{"s1":"no"}},
      "rules": {"maxConsecutiveDays":2,"balanceTolerance":1},
      "seed": 42
    }
  }'
```

### 4.2 预览 / 修改 / 查询 / 删除 / 导出 ICS

```bash
# 只算不存
curl -X POST http://127.0.0.1:8787/api/schedules/preview \
  -H 'Content-Type: application/json' -d '{"payload":{...}}'

# 列表 / 详情 / 修改（标题 ≤60 字，超限 400，空标题保留原值；payload 缺省沿用库内原值重算）/ 删除
curl -b cookies.txt http://127.0.0.1:8787/api/schedules
curl -b cookies.txt http://127.0.0.1:8787/api/schedules/<id>
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/schedules/<id> \
  -H 'Content-Type: application/json' -d '{"title":"新标题","payload":{...}}'
curl -b cookies.txt -X DELETE http://127.0.0.1:8787/api/schedules/<id>

# 导出 .ics 日历附件
curl -b cookies.txt -O http://127.0.0.1:8787/api/schedules/<id>/ics
```

## 5. 空间

```bash
# 我加入的空间
curl -b cookies.txt http://127.0.0.1:8787/api/spaces

# 创建空间
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/spaces \
  -H 'Content-Type: application/json' \
  -d '{"name":"6-302 宿舍","purpose":"dorm"}'

# 空间详情（含成员、统计、决策列表）
curl -b cookies.txt http://127.0.0.1:8787/api/spaces/<spaceId>

# 修改空间名称与用途（owner / admin；name 2–30 字，purpose: dorm/family/club/team/class/other）
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/spaces/<spaceId> \
  -H 'Content-Type: application/json' \
  -d '{"name":"6-302 宿舍","purpose":"dorm"}'

# 生成邀请码：maxUses 0 为不限（0–1000 整数），ttlHours 1–720 整数
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/spaces/<spaceId>/invites \
  -H 'Content-Type: application/json' \
  -d '{"maxUses":5,"ttlHours":24}'

# 凭码加入（邀请码：前缀 J + 12 位大写十六进制，总长 13 位）
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/spaces/join \
  -H 'Content-Type: application/json' \
  -d '{"code":"JXXXXXXXXXXXX"}'

# 调整成员角色（仅 owner；role: admin|member）
curl -b cookies.txt -X PATCH http://127.0.0.1:8787/api/spaces/<spaceId>/members/<userId> \
  -H 'Content-Type: application/json' \
  -d '{"role":"admin"}'

# 移除成员 / 退出空间（本人退出，或 owner/admin 移除他人）
curl -b cookies.txt -X DELETE http://127.0.0.1:8787/api/spaces/<spaceId>/members/<userId>

# 空间用途枚举
curl http://127.0.0.1:8787/api/meta/purposes
```

## 6. 洞察与公共数据

```bash
# 公开聚合统计
curl http://127.0.0.1:8787/api/insights/overview

# 公开样例摘要
curl http://127.0.0.1:8787/api/insights/showcase

# 场景模板
curl http://127.0.0.1:8787/api/templates

# 健康检查 / 服务元信息（数据库探针失败返回 503）
curl http://127.0.0.1:8787/api/health
curl http://127.0.0.1:8787/api/meta

# 站点规则与站点地图（公开只读）
curl http://127.0.0.1:8787/robots.txt
curl http://127.0.0.1:8787/sitemap.xml
```

## 7. 结果复核

### 7.1 导出凭据

```bash
curl -b cookies.txt http://127.0.0.1:8787/api/decisions/<id>/evidence
```

返回 `{ "evidence": { decisionId, title, method, options, settings, ballots, result, hash, generatedAt } }`。

### 7.2 离线复核

把 `evidence` 对象整体回传，服务端重算并比对哈希：

```bash
curl -X POST http://127.0.0.1:8787/api/decisions/<id>/verify \
  -H 'Content-Type: application/json' \
  -d '{"evidence":{...}}'
```

成功 200：

```json
{
  "valid": true,
  "recomputedHash": "sha256:...",
  "expectedHash": "sha256:...",
  "recomputedWinner": "o1",
  "originalWinner": "o1",
  "winnerMatches": true
}
```

`valid` 为真要求两边哈希同时存在且相等；凭据选票数超过 500 返回 400。

## 8. 账号导出与注销

```bash
# 工作台概览
curl -b cookies.txt http://127.0.0.1:8787/api/me/overview

# 本人数据导出（不含口令散列与他人选票明细）
curl -b cookies.txt -X POST http://127.0.0.1:8787/api/me/export

# 注销账号：事务内清理本人全部数据并失效会话
curl -b cookies.txt -X DELETE http://127.0.0.1:8787/api/me
```

## 9. 状态码与错误码表

| HTTP | code                     | 触发场景                                                                    |
| ---- | ------------------------ | --------------------------------------------------------------------------- |
| 200  | —                        | 请求成功                                                                    |
| 201  | —                        | 创建成功（注册、创建空间 / 决策 / 分账 / 排班 / 邀请码）                    |
| 400  | `BAD_REQUEST`            | 参数缺失或非法、JSON 不合法、选票不合法、枚举值越界、请求体结构非对象       |
| 401  | `UNAUTHORIZED`           | 需要登录但未登录                                                            |
| 403  | `FORBIDDEN`              | 已登录但无权限；跨站写请求；邀请码过期或用尽                                |
| 404  | `NOT_FOUND`              | 资源不存在；非管理者访问他人资源                                            |
| 405  | `METHOD_NOT_ALLOWED`     | 路径存在但方法不支持                                                        |
| 409  | `CONFLICT`               | 邮箱已注册；已有选票后改计票规则 / 选项；修改空间创建者角色；移除空间创建者 |
| 410  | `GONE`                   | 决策已过截止时间，不可再投票                                                |
| 413  | `PAYLOAD_TOO_LARGE`      | 请求体超过 512 KB                                                           |
| 415  | `UNSUPPORTED_MEDIA_TYPE` | 非空请求体的 `Content-Type` 不是 `application/json`                         |
| 422  | `INVALID_STATE`          | 决策已结束或已取消，当前操作不被允许                                        |
| 429  | `RATE_LIMITED`           | 触发限流或 SSE 订阅达上限                                                   |
| 500  | `INTERNAL`               | 服务端未处理异常                                                            |

### 常见 400 校验口径

- 注册：邮箱格式合法且 ≤120 字符；密码 8–72 位；昵称 1–24 字。
- 决策：标题 2–80 字；选项 2–12 个，`ranking` 至少 3 个；选项标签 ≤60 字。
- 投票：选项须存在且不重复；评分为 0–100 整数；预算点数为非负整数、单点与总额不超 `maxPoints`、总额不为 0；表决三选一。
- 邀请码：`maxUses` 为 0–1000 整数；`ttlHours` 为 1–720 整数。
