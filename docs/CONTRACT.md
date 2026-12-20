# 技术契约（前后端、算法、数据模型唯一真源）

> 本文件以 `server/routes/*.js`、`server/service/*.js`、`server/auth.js`、`server/sse.js`、`server/engine/*` 的实际实现为准。字段名、状态码、错误码与代码不一致时，以代码为准。
> 服务默认端口 `8787`，接口前缀 `/api`，同源 Cookie 会话。

## 0. 通用约定

### 0.1 通信与信封

- 请求/响应默认 `Content-Type: application/json; charset=utf-8`；SSE 与 ICS 导出为例外。
- 响应 JSON 超过 1024B 且客户端 `Accept-Encoding` 含 `gzip` 时返回 `Content-Encoding: gzip`，并附带 `Vary: Accept-Encoding`；SSE 不压缩。
- 站点公开绝对地址优先取 `DINGLE_PUBLIC_URL`；未设置时按可信代理协议与 Host 合法性校验推导，非法值回退 `http://localhost`，用于 canonical、`og:url`、robots 与 sitemap。
- 成功：HTTP 200 或 201，响应体直接是业务对象，不使用 `data` 包裹。处理器未主动写响应时，框架回落为 `200 { "ok": true }`。
- 失败统一结构：

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "中文说明",
    "details": {}
  }
}
```

`details` 仅在存在结构化细节时出现。

### 0.2 状态码与错误码

| HTTP | code                     | 语义                                                          |
| ---- | ------------------------ | ------------------------------------------------------------- |
| 400  | `BAD_REQUEST`            | 参数缺失、类型非法、取值越界、JSON 解析失败、选票不合法       |
| 401  | `UNAUTHORIZED`           | 需要登录但当前未登录                                          |
| 403  | `FORBIDDEN`              | 已登录但无权限；跨站写请求被拒绝；邀请码过期或已用尽          |
| 404  | `NOT_FOUND`              | 资源不存在；非管理者访问他人资源时按 404 隐藏资源存在性       |
| 405  | `METHOD_NOT_ALLOWED`     | 路径存在但方法不被支持                                        |
| 409  | `CONFLICT`               | 邮箱唯一冲突；已有选票后锁定计票规则/选项；修改空间创建者角色 |
| 410  | `GONE`                   | 决策已过截止时间，不可再投票                                  |
| 413  | `PAYLOAD_TOO_LARGE`      | 请求体超过 512 KB                                             |
| 415  | `UNSUPPORTED_MEDIA_TYPE` | 非空请求体的 `Content-Type` 不是 `application/json`           |
| 422  | `INVALID_STATE`          | 决策处于 `closed` 或 `canceled`，当前操作在该状态下不被允许   |
| 429  | `RATE_LIMITED`           | 触发限流                                                      |
| 500  | `INTERNAL`               | 未处理的服务端异常，响应体不暴露堆栈                          |

### 0.3 身份与 Cookie

- 登录会话 Cookie：`dg_sid`，HttpOnly，SameSite=Lax，有效期 30 天；落库只存令牌的 SHA-256 摘要，库内不存明文令牌。
- 游客身份 Cookie：`dg_gid`，HttpOnly，有效期 365 天。
- Secure 属性由 `DINGLE_COOKIE_SECURE` 与可信代理头决定；本地纯 HTTP 不带 Secure。
- `DINGLE_TRUST_PROXY` 默认 `0`：只有显式设为 `1` 时才采信反代透传的 `X-Forwarded-For` 与 `X-Forwarded-Proto`；直连保持 `0`。
- 写方法（POST/PUT/PATCH/DELETE）校验 `Origin`，缺失时回退 `Referer`；两者都缺失视为非浏览器客户端放行。Origin/Referer 与 Host 不一致返回 403。

### 0.4 输入与分页

- 请求体必须是 JSON 对象；数组、原始值、`null` 一律 400。非空请求体的 `Content-Type` 不是 `application/json` 返回 415；请求体不是合法 JSON 返回 400。解析时剥离 `__proto__`、`constructor`、`prototype` 键；嵌套深度上限 8，数组长度上限 5000。
- 名字、标题、描述、选项等文本字段经 `cleanText` 清洗：去除 C0 / DEL 控制符，单行归一、多行保留换行。
- 参与者身份以 `(decision_id, COALESCE(user_id, guest_key))` 唯一表达式索引约束，同一身份重复加入为幂等操作。
- 时间字段一律为 ISO-8601 UTC 字符串；非法日期在设置归一化时落为 `null`，不抛 500。
- 实体 ID 为 `crypto.randomUUID()` 字符串。
- 列表接口统一返回 `{ "items": [...], "nextCursor": null }`；当前未实现游标分页，`nextCursor` 恒为 `null`。`limit` 查询参数裁剪到 1–100，缺省 50；空间、分账、排班列表固定上限 40。

### 0.5 鉴权角色口径

- 决策管理者：决策创建者本人；或所属空间的 `owner` / `admin`。
- 空间角色：`owner`（创建者）、`admin`、`member`。
- 未登录访问需要登录的资源返回 401；已登录但无权限访问他人资源，按 404 处理，不泄露资源是否存在。

## 1. 对象模型

### 1.1 User（公开视图）

```json
{
  "id": "uuid",
  "email": "a@b.com",
  "name": "昵称",
  "avatar": "d1",
  "plan": "free",
  "createdAt": "ISO"
}
```

`email` 只出现在本人资料与自身响应中，不出现在他人任何响应里。响应中永不包含口令散列或口令字段。

### 1.2 Space

基础视图：

```json
{
  "id": "uuid",
  "name": "6-302 宿舍",
  "purpose": "dorm",
  "purposeLabel": "宿舍",
  "role": "owner",
  "memberCount": 6,
  "decisionCount": 12,
  "openDecisionCount": 2,
  "createdAt": "ISO",
  "lastActiveAt": "ISO"
}
```

`purpose` 取值：`dorm | family | club | team | class | other`。

详情视图（`GET /api/spaces/:id`、创建/加入返回）额外包含：

- `members`: `[{ id, name, avatar, role, joinedAt, decisionsJoined }]`；`decisionsJoined` 只统计本空间内的参与记录。
- `stats`: `{ decisions, open, closed, medianResolveHours, participationPct, topMethods }`；`topMethods` 为 `{ method: count }`。
- `canManage`: `role === 'owner' || role === 'admin'`。
- `ownerId`: 空间创建者 ID。

### 1.3 DecisionOption

```json
{ "id": "o1", "label": "火锅", "note": "备注文字" }
```

- 选项数量 2–12；`ranking` 至少 3 个选项；`yes_no` 固定为赞成 / 反对 / 弃权三项。
- `label` 非空且不超过 60 字；`note` 不超过 120 字；同决策内 `label` 不得重复，显式 `id` 不得重复；未显式给 id 时服务端生成 `o1`、`o2`……。

### 1.4 Decision

```json
{
  "id": "uuid",
  "spaceId": "uuid|null",
  "spaceName": "空间名|null",
  "title": "周五晚上吃什么",
  "description": "就这一顿",
  "method": "single_choice",
  "options": [DecisionOption],
  "settings": {
    "anonymity": "none",
    "deadline": null,
    "allowChange": true,
    "visibility": "link",
    "liveResult": true,
    "quorumPct": 0,
    "threshold": "majority",
    "guestAllowed": true,
    "maxPoints": 100,
    "showWhoNotVoted": true
  },
  "status": "open",
  "owner": { "id": "uuid", "name": "创建者", "avatar": "d1" },
  "createdAt": "ISO",
  "closedAt": "ISO|null",
  "deadline": "ISO|null",
  "participantCount": 5,
  "invitedCount": 5,
  "votedCount": 4,
  "participationPct": 80.0,
  "myParticipant": { "id": "uuid", "name": "阿航", "weight": 1, "hasVoted": true },
  "myBallot": { "participantId": "uuid", "payload": {}, "revision": 2, "updatedAt": "ISO" },
  "canManage": true,
  "result": null,
  "shareUrl": "/d/<id>",
  "participants": null,
  "notVotedCount": 1
}
```

`settings` 字段口径：

| 字段              | 取值 / 归一化                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `anonymity`       | `none`（名单公开）/ `partial`（只公开计数）/ `full`（完全匿名）；旧值 `pseudo` 归一化为 `partial`；非法值回落 `none` |
| `deadline`        | ISO 字符串或 `null`；非法字符串落 `null`；过去时间（留 60 秒宽限）视为不限                                           |
| `allowChange`     | 布尔，默认 `true`；为 `false` 时已投票者不能改票                                                                     |
| `visibility`      | `link`（拿到链接可访问）/ `space`（仅空间成员）；未指定或无空间归属时回落 `link`                                     |
| `liveResult`      | 布尔，默认 `true`；`false` 时开放阶段不公开实时结果与选票明细                                                        |
| `quorumPct`       | 0–100 整数口径的百分比，默认 0                                                                                       |
| `threshold`       | `majority` / `supermajority` / `unanimous`，默认 `majority`                                                          |
| `guestAllowed`    | 布尔，默认 `true`；`false` 时游客不能参与                                                                            |
| `maxPoints`       | 1–10000 整数，默认 100；预算投票单点与总额上限                                                                       |
| `showWhoNotVoted` | 布尔，默认 `true`；`false` 时 `notVotedCount` 下发为 `null`                                                          |

决策票权恒为等权 1：服务端不持久化自定义权重，参与者 `weight` 恒为 1；契约与设置中不出现 `weightMode` 字段。

`status`：`open` / `closed` / `canceled`。

`participants`：仅当 `anonymity === 'none'` 时返回数组 `[{ id, name, hasVoted, joinedAt }]`，否则为 `null`；其中 `id` 为与决策绑定的伪名 `p_<sha256(participantId|decisionId) 前 16 位>`，不可跨决策关联。

`result`：决策已结束时返回落库结果；开放阶段仅在 `liveResult === true` 时实时计算返回，否则为 `null`。

### 1.5 Result（引擎 `tally()` 返回值，原样透出）

```json
{
  "method": "ranking",
  "counts": {
    "participants": 5,
    "voted": 4,
    "weightedVoted": 4,
    "invited": 5,
    "participationPct": 80.0,
    "quorumMet": true
  },
  "ranking": [
    {
      "optionId": "o1",
      "label": "火锅",
      "rank": 1,
      "score": 3,
      "share": 0.55,
      "rawScore": 3,
      "stats": { "firstPlace": 2, "avgScore": 0, "medianScore": 0, "approvals": 3, "points": 42 }
    }
  ],
  "winners": ["o1"],
  "winner": "o1",
  "passed": null,
  "pairwise": [
    [0, 3, 2],
    [1, 0, 2],
    [2, 1, 0]
  ],
  "condorcet": "o1",
  "consistency": { "condorcetWinnerExists": true, "cycleDetected": false, "topGapPct": 18.4 },
  "explanation": ["中文解释 1–6 条"],
  "integrity": {
    "algorithm": "schulze",
    "version": "1.0.0",
    "hash": "sha256:...",
    "computedAt": "ISO",
    "ballotCount": 4
  }
}
```

- `counts.invited` 为受邀 / 已加入人数；服务层传入已加入参与者数，引擎在受邀信息缺失时回落已投票数；`participationPct` 为有效参与 / 受邀人数的百分比；`quorumMet` 为法定人数是否达标。
- `pairwise[i][j]` 为认为 i 优于 j 的加权票数，对角为 0；仅 `ranking` 非空。
- `passed` 仅 `yes_no` 有布尔值，其余方法为 `null`。
- 并列第一时 `winners` 含全部并列项，`winner` 为 `null`；`yes_no` 未通过时 `winners` 为空、`winner` 为 `null`，不得把反对项标为胜者。
- 各方法 `ranking[i].score` 语义：单选=票数；批准=被批准次数；排序=Borda 标尺分；评分=平均分；预算=获得点数；表决=赞成票数。`share` 为 0–1 比例，展示百分比时自行乘 100。

### 1.6 Split（公平分配）

```json
{
  "id": "uuid",
  "kind": "bill",
  "kindLabel": "AA 分账",
  "title": "三亚 4 人 AA",
  "payload": {},
  "result": {},
  "ownerId": "uuid",
  "spaceId": "uuid|null",
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

`kind`：`bill | share | assign | rent`。`payload` / `result` 结构见 `docs/ENGINE.md`。

### 1.7 Schedule（排班）

```json
{
  "id": "uuid",
  "title": "12 月宿舍值日",
  "payload": {
    "slots": [{ "id": "s1", "label": "12/16 周一", "date": "2026-12-16", "need": 1, "skills": [] }],
    "members": [{ "id": "m1", "name": "阿航", "min": 1, "max": 3 }],
    "availability": { "m1": { "s1": "no" } },
    "rules": { "maxConsecutiveDays": 2, "balanceTolerance": 1 },
    "seed": 42
  },
  "result": {
    "assignments": [
      {
        "slotId": "s1",
        "label": "12/16 周一",
        "date": "2026-12-16",
        "memberIds": ["m1"],
        "memberNames": ["阿航"],
        "filled": true
      }
    ],
    "fairness": { "minLoad": 2, "maxLoad": 3, "stdev": 0.47, "score": 88, "verdict": "很均衡" },
    "violations": [{ "type": "unmet", "message": "缺 1 人", "slotId": "s3" }],
    "unmet": [{ "slotId": "s3", "label": "12/18", "need": 2, "missing": 1 }],
    "loads": [{ "memberId": "m1", "name": "阿航", "count": 2, "preferredCount": 1, "avoidedCount": 0 }],
    "feasible": true,
    "solver": { "timedOut": false, "precheckReasons": [], "totalNeed": 4, "totalCapacity": 6 }
  },
  "ownerId": "uuid",
  "spaceId": "uuid|null",
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

槽位 `need`（需求人数）未提供时按 1 归一化处理；取值须为 1–成员数的整数。

## 2. 接口清单

### 2.1 认证与账号

| 方法  | 路径                 | 鉴权 | 请求体 / 参数                                                                 | 成功响应                                               | 主要错误码与语义                                                                                              |
| ----- | -------------------- | ---- | ----------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| POST  | `/api/auth/register` | 公开 | `{ email, password, name }`；邮箱合法且 ≤120 字符；密码 8–72 位；昵称 1–24 字 | 201 `{ user }`，种 `dg_sid`                            | 400 参数不合法；409 邮箱已注册；429 注册限流（12 次/分钟/IP）                                                 |
| POST  | `/api/auth/login`    | 公开 | `{ email, password }`                                                         | 200 `{ user }`，种 `dg_sid`                            | 401 邮箱或密码不正确（账号不存在与口令错误同口径，不区分）；429 登录限流（20 次/分钟/IP，10 次/分钟/IP+邮箱） |
| POST  | `/api/auth/logout`   | 任意 | 无                                                                            | 200 `{ ok: true }`，销毁会话并清 `dg_sid`              | —                                                                                                             |
| GET   | `/api/auth/me`       | 公开 | 无                                                                            | 200 `{ user: User\|null, guest: { key, name }\|null }` | —                                                                                                             |
| POST  | `/api/auth/guest`    | 公开 | `{ name? }`                                                                   | 200 `{ guest: { key, name } }`，种 `dg_gid`            | 400 昵称不合法；429 限流（60 次/分钟/IP）                                                                     |
| PATCH | `/api/me`            | 登录 | `{ name?, avatar? }`；avatar 须为内置编号之一                                 | 200 `{ user }`                                         | 401 未登录；400 无更新字段或头像编号不合法                                                                    |

### 2.2 空间

| 方法   | 路径                              | 鉴权 / 角色                             | 请求体 / 参数                                                                                                      | 成功响应                                                                          | 主要错误码与语义                                                                  |
| ------ | --------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| GET    | `/api/spaces`                     | 登录可选                                | 无                                                                                                                 | 200 `{ items: [Space], nextCursor: null }`；未登录返回空列表                      | —                                                                                 |
| POST   | `/api/spaces`                     | 登录                                    | `{ name, purpose? }`；名称 2–30 字                                                                                 | 201 `{ space }`（详情视图）                                                       | 400 名称不合法                                                                    |
| GET    | `/api/spaces/:id`                 | 空间成员                                | 路径 `id`                                                                                                          | 200 `{ space: Space(详情), decisions: [Decision] }`                               | 404 空间不存在；401 未登录；403 非成员                                            |
| PATCH  | `/api/spaces/:id`                 | owner / admin                           | `{ name?, purpose? }`（部分更新）；名称 2–30 字；`purpose` 取值 `dorm \| family \| club \| team \| class \| other` | 200 `{ space: Space(详情) }`                                                      | 400 名称或用途不合法；403 非 owner/admin；404 空间不存在                          |
| POST   | `/api/spaces/:id/invites`         | owner / admin                           | `{ maxUses?, ttlHours? }`；`maxUses` 为 0–1000 整数（0 不限），缺省 0；`ttlHours` 为 1–720 整数，缺省 168          | 201 `{ code, url, expiresAt, spaceId, spaceName }`                                | 400 参数越界；403 非管理员；404 空间不存在                                        |
| POST   | `/api/spaces/join`                | 登录                                    | `{ code }`                                                                                                         | 200 `{ space: Space(详情), joined: boolean }`；已是成员时幂等返回 `joined: false` | 400 缺少邀请码；404 邀请码无效；403 邀请码过期或已用尽；429 限流（10 次/分钟/IP） |
| DELETE | `/api/spaces/:id/members/:userId` | 登录；本人退出，或 owner/admin 移除他人 | 路径 `userId`                                                                                                      | 200 `{ ok: true }`                                                                | 404 目标不在空间；409 空间创建者不能被移除；403 非 owner/admin 移除他人           |
| PATCH  | `/api/spaces/:id/members/:userId` | 仅 owner                                | `{ role: 'admin' \| 'member' }`                                                                                    | 200 `{ space: Space(详情) }`；写入 `space.role` 审计事件                          | 403 非 owner；404 目标非成员；409 不能修改创建者角色；400 角色取值非法            |
| GET    | `/api/meta/purposes`              | 公开                                    | 无                                                                                                                 | 200 `{ items: [{ id, label }] }`                                                  | —                                                                                 |

邀请码由加密随机数生成：前缀 `J` 加 12 位大写十六进制（6 个随机字节，总长 13 位，48 bit 随机性）；写入时若撞唯一键冲突，自动换码重试（最多数次），仍冲突才返回错误。种子数据中的固定邀请码保持可用。

### 2.3 决策

| 方法   | 路径                          | 鉴权 / 角色                        | 请求体 / 参数                                                                                                | 成功响应                                                                                                                                 | 主要错误码与语义                                                                                                                                    |
| ------ | ----------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/decisions`              | 登录可选                           | 查询 `spaceId`、`status`、`mine=1\|true`、`limit`                                                            | 200 `{ items: [Decision], nextCursor: null }`；可见范围：本人创建/参与、所属空间成员、链接可见决策                                       | —                                                                                                                                                   |
| POST   | `/api/decisions`              | 登录                               | `{ title, description?, method, options, settings?, spaceId? }`；标题 2–80 字；描述 ≤400 字；`method` 见下表 | 201 `{ decision }`；创建者自动成为第一个参与者                                                                                           | 400 方法不支持 / 选项不合法；403 非空间成员挂入他人空间；429 创建限流（40 次/分钟/用户）                                                            |
| GET    | `/api/decisions/:id`          | 可见即可访问                       | 路径 `id`                                                                                                    | 200 `{ decision }`；按当前身份填充 `myParticipant` / `myBallot` / `canManage`                                                            | 404 不存在；403 空间可见决策对非成员拒绝                                                                                                            |
| PATCH  | `/api/decisions/:id`          | 管理者                             | `{ status: 'canceled' }` 或 `{ title?, description?, settings?, options? }`                                  | 200 `{ decision }`                                                                                                                       | 401 未登录；404 非管理者；422 已结束 / 已取消状态不可改；409 已有选票后不能改计票规则或选项；400 无修改内容                                         |
| DELETE | `/api/decisions/:id`          | 管理者                             | 无                                                                                                           | 200 `{ ok: true }`；级联清理参与者与选票                                                                                                 | 401 未登录；404 非管理者                                                                                                                            |
| POST   | `/api/decisions/:id/join`     | 可见即可访问                       | `{ name? }`（游客昵称，≤16 字）                                                                              | 200 `{ participant: { id, name, weight, hasVoted }, decision }`；已加入返回原记录                                                        | 422 决策已结束（closed）或已取消（canceled）；403 空间可见决策非成员 / 游客被禁；403 仅登录用户参与的决策拒绝游客；409 参与者人数已达上限（200 人） |
| PUT    | `/api/decisions/:id/ballot`   | 可见即可访问                       | `{ payload }`，形状见 2.3.1                                                                                  | 200 `{ ballot: { participantId, payload, revision, updatedAt }, result, votedCount, participantCount }`；重复投票为覆盖，`revision` 递增 | 403 不可见；422 已结束 / 已取消；410 已过截止时间；409 `allowChange === false` 且已投票；400 选票不合法；429 投票限流（120 次/分钟/IP）             |
| POST   | `/api/decisions/:id/close`    | 管理者；到点由读取路径惰性自动关闭 | 无                                                                                                           | 200 `{ decision, result }`；结果与审计事件在同一事务落库                                                                                 | 403 非管理者；422 已取消；已关闭请求先过可见性校验再返回已存结果                                                                                    |
| GET    | `/api/decisions/:id/result`   | 可见即可访问                       | 无                                                                                                           | 200 `{ result, status }`                                                                                                                 | 403 开放阶段未开实时结果且非管理者；422 已取消                                                                                                      |
| GET    | `/api/decisions/:id/stream`   | 可见即可访问                       | 无                                                                                                           | SSE 流，见第 3 节                                                                                                                        | 403 不可见；429 订阅人数达上限（在写响应头之前返回 JSON 429）                                                                                       |
| GET    | `/api/decisions/:id/evidence` | 可见即可访问                       | 无                                                                                                           | 200 `{ evidence }`，结构见第 4 节                                                                                                        | 403 开放阶段未开实时结果且非管理者；422 已取消，凭据不可导出                                                                                        |
| POST   | `/api/decisions/:id/verify`   | 公开                               | `{ evidence }`                                                                                               | 200 `{ valid, recomputedHash, expectedHash, recomputedWinner, originalWinner, winnerMatches }`                                           | 400 凭据缺字段 / 选票数超 500 / 无法解析；429 复核限流（20 次/分钟/IP）                                                                             |

#### 2.3.1 选票 payload

| method          | payload 形状                                | 校验要点                                               |
| --------------- | ------------------------------------------- | ------------------------------------------------------ |
| `single_choice` | `{ "optionId": "o1" }`                      | 选项须存在                                             |
| `approval`      | `{ "optionIds": ["o1", "o2"] }`             | 非空数组；选项存在；不得重复                           |
| `ranking`       | `{ "ranked": ["o1", "o2", "o3"] }`          | 非空数组；选项存在；不得重复；允许部分排名             |
| `score`         | `{ "scores": { "o1": 85, "o2": 60 } }`      | 0–100 整数；可只给部分选项打分                         |
| `budget`        | `{ "allocations": { "o1": 40, "o2": 60 } }` | 非负整数；单点 ≤ `maxPoints`；总额为正且 ≤ `maxPoints` |
| `yes_no`        | `{ "choice": "yes" \| "no" \| "abstain" }`  | 三选一                                                 |

payload 中一律使用 `optionId`，不使用 `label`。

### 2.4 公平分配

| 方法   | 路径                  | 鉴权 / 角色 | 请求体 / 参数                                                                   | 成功响应                                                 | 主要错误码与语义                                                                                  |
| ------ | --------------------- | ----------- | ------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/api/splits`         | 登录可选    | 无                                                                              | 200 `{ items: [Split], nextCursor: null }`；未登录空列表 | —                                                                                                 |
| POST   | `/api/splits`         | 登录        | `{ kind, title?, payload, spaceId? }`；`payload` 为对象                         | 201 `{ split }`；服务端调用引擎计算并存入 `result`       | 400 类型不支持 / payload 非法 / 计算报错；403 非空间成员挂入他人空间；429 限流（30 次/分钟/用户） |
| GET    | `/api/splits/:id`     | 创建者本人  | 路径 `id`                                                                       | 200 `{ split }`                                          | 404 不存在或非创建者                                                                              |
| PATCH  | `/api/splits/:id`     | 创建者本人  | `{ title?, payload? }`；`payload` 缺省沿用旧值重算；标题 ≤60 字，空标题保留原值 | 200 `{ split }`                                          | 404 不存在或非创建者；400 计算报错或标题越界                                                      |
| DELETE | `/api/splits/:id`     | 创建者本人  | 无                                                                              | 200 `{ ok: true }`                                       | 404 不存在或非创建者                                                                              |
| POST   | `/api/splits/preview` | 公开        | `{ kind, payload }`                                                             | 200 `{ result }`，只算不存                               | 400 类型不支持 / 计算报错；429 限流（30 次/分钟/IP）                                              |

### 2.5 排班

| 方法   | 路径                     | 鉴权 / 角色 | 请求体 / 参数                                                                     | 成功响应                                                    | 主要错误码与语义                                                         |
| ------ | ------------------------ | ----------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| GET    | `/api/schedules`         | 登录可选    | 无                                                                                | 200 `{ items: [Schedule], nextCursor: null }`；未登录空列表 | —                                                                        |
| POST   | `/api/schedules`         | 登录        | `{ title?, payload, spaceId? }`；`payload` 含 `slots` 与 `members` 数组           | 201 `{ schedule }`；自动求解一次                            | 400 payload 非法 / 求解报错；403 非空间成员；429 限流（30 次/分钟/用户） |
| GET    | `/api/schedules/:id`     | 创建者本人  | 路径 `id`                                                                         | 200 `{ schedule }`                                          | 404 不存在或非创建者                                                     |
| PATCH  | `/api/schedules/:id`     | 创建者本人  | `{ title?, payload? }`；`payload` 缺省取库内原值重算；标题 ≤60 字，空标题保留原值 | 200 `{ schedule }`                                          | 404 不存在或非创建者；400 求解报错或标题越界                             |
| POST   | `/api/schedules/preview` | 公开        | `{ payload }`                                                                     | 200 `{ result }`，只算不存                                  | 400 求解报错；429 限流（30 次/分钟/IP）                                  |
| DELETE | `/api/schedules/:id`     | 创建者本人  | 无                                                                                | 200 `{ ok: true }`                                          | 404 不存在或非创建者                                                     |
| GET    | `/api/schedules/:id/ics` | 创建者本人  | 路径 `id`                                                                         | `text/calendar` 附件，每个班次生成一个 VEVENT               | 404 不存在或非创建者                                                     |

### 2.6 个人工作台与账号

| 方法   | 路径                | 鉴权 | 请求体 / 参数 | 成功响应                                                                                                                                                                      | 主要错误码与语义                             |
| ------ | ------------------- | ---- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| GET    | `/api/me/overview`  | 登录 | 无            | 200 `{ openDecisions, pendingDecisions, recentSpaces, stats: { decisionsCreated, votesCast, spaces, avgResolveHours }, activity: [{ id, kind, label, refType, refId, at }] }` | 401 未登录                                   |
| GET    | `/api/me/decisions` | 登录 | 查询 `limit`  | 200 `{ items: [Decision], nextCursor: null }`；仅返回本人创建或参与的决策                                                                                                     | 401 未登录                                   |
| POST   | `/api/me/export`    | 登录 | 无            | 200 本人全部数据导出：`exportedAt, profile, spaces, decisionsOwned, participations, ballots, splits, schedules, events`；不含口令散列与他人选票明细                           | 401 未登录；429 导出限流（10 次/60 秒/用户） |
| DELETE | `/api/me`           | 登录 | 无            | 200 `{ ok: true }`；事务内清理本人参与记录、选票、自建决策/分账/排班/空间、审计事件与会话，随后清 Cookie                                                                      | 401 未登录；429 注销限流（3 次/60 秒/用户）  |

### 2.7 洞察与公共

| 方法 | 路径                     | 鉴权 | 成功响应                                                                                                                                                                                                                           |
| ---- | ------------------------ | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET  | `/api/insights/overview` | 公开 | 聚合值：`decisionsTotal, closedTotal, participantsTotal, ballotsTotal, optionsTotal, splitsTotal, schedulesTotal, medianResolveHours, methodMix: [{ method, label, count }], dailySeries: [{ date, count, ballots }], generatedAt` |
| GET  | `/api/insights/showcase` | 公开 | 已结束、链接可见的样例摘要 `{ items: [{ id, title, method, methodLabel, voted, winnerLabel, participantCount, closedAt, explanation }] }`                                                                                          |
| GET  | `/api/templates`         | 公开 | `{ items: [模板对象] }`                                                                                                                                                                                                            |
| GET  | `/api/health`            | 公开 | `{ ok, version, uptime, db }`；数据库探针失败返回 503 `{ ok: false, db: 'error', ... }`                                                                                                                                            |
| GET  | `/api/meta`              | 公开 | `{ product, version, time }`                                                                                                                                                                                                       |
| GET  | `/robots.txt`            | 公开 | 纯文本站点规则，Sitemap 地址为绝对地址                                                                                                                                                                                             |
| GET  | `/sitemap.xml`           | 公开 | 公开路由清单，URL 为绝对地址                                                                                                                                                                                                       |

## 3. SSE 实时推送

- 连接：`GET /api/decisions/:id/stream`，响应 `Content-Type: text/event-stream; charset=utf-8`，`Cache-Control: no-cache, no-transform`，`Connection: keep-alive`。
- 首帧下发 `retry: 3000`，随后推送初始 `snapshot` 事件。
- 心跳：每 25 秒向所有连接写注释帧 `: ping`，不产生业务事件。
- 每个决策频道订阅者上限 100；超限在写响应头之前抛出 429 `RATE_LIMITED`，走统一 JSON 错误出口。

### 3.1 事件类型与载荷

| 事件          | 载荷                                                         | 触发时机                                                                        |
| ------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `snapshot`    | `{ status, participantCount, votedCount, participationPct }` | 建立连接时首帧                                                                  |
| `participant` | `{ participantCount, votedCount }`                           | 有新参与者加入                                                                  |
| `ballot`      | `{ votedCount, participantCount, changed, result }`          | 提交或覆盖选票；`changed` 表示是否为改票；`result` 仅在 `liveResult` 开启时存在 |
| `closed`      | `{ status: 'closed' \| 'canceled', result? }`                | 决策结束或被取消；`closed` 携带结果                                             |
| （心跳）      | 注释帧 `: ping`，无 `event` 与 `data`                        | 每 25 秒                                                                        |

## 4. 凭据导出与完整性哈希

### 4.1 Evidence JSON（`GET /api/decisions/:id/evidence` 返回体）

```json
{
  "evidence": {
    "decisionId": "uuid",
    "title": "决策标题",
    "method": "single_choice",
    "options": [{ "id": "o1", "label": "选项" }],
    "settings": { "anonymity": "none", "threshold": "majority", "quorumPct": 0, "maxPoints": 100 },
    "ballots": [{ "participantId": "p_xxxxxxxxxxxxxxxx", "weight": 1, "payload": {} }],
    "result": { "ranking": [], "winners": [], "winner": "o1", "integrity": {} },
    "hash": "sha256:...",
    "generatedAt": "ISO"
  }
}
```

- `ballots[].participantId` 为决策绑定伪名；服务端入库的真实参与者 ID 不下发。
- `hash` 取自落库结果的 `integrity.hash`；未结束且未存结果时由实时计算结果提供。

### 4.2 哈希快照绑定范围

完整性哈希对以下归一化快照做 SHA-256 内容哈希，输出形如 `sha256:<hex>`：

```js
{
  decisionId,
  method,
  options: [{ id, label }],
  settings: { threshold, quorumPct, maxPoints, weightMode, anonymity }, // 归一化后的计票设置
  ballots: [{ participantId, weight, payload }]                            // 按 participantId 字典序排序
}
```

- `settings` 经引擎归一化：门槛、法定人数、点数上限、匿名级别；改动其中任一项，哈希随之变化。
- `computedAt` 在快照之外，哈希本身不含时间，保证同输入可复算。
- 序列化确定性：对象键字典序递归排序，数组保序，`undefined` 归 `null`，`-0` 归 `0`，非有限数归 `null`。

### 4.3 复核流程（`POST /api/decisions/:id/verify`）

- 请求体为完整 `evidence` 对象；服务端用其中的 `decisionId / method / options / ballots / settings` 重新计票，得到 `recomputedHash`。
- `valid` 为真的条件：`expectedHash` 与 `recomputedHash` 同时存在且相等。
- 响应另给 `recomputedWinner`、`originalWinner` 与 `winnerMatches`，供前端并列 / 篡改提示使用。
- 凭据内选票数量上限 500，超出返回 400。

## 5. 可见性与权限规则

- 链接可见（`visibility: 'link'`）：拿到链接的登录用户与游客均可访问。
- 空间可见（`visibility: 'space'`）：仅所属空间成员可访问；未登录拒绝 401，非成员拒绝 403。
- 决策管理者：创建者本人，或所属空间 `owner` / `admin`。
- 开放阶段 `liveResult === false` 时，非管理者不能读取实时结果、选票明细与凭据；管理者不受此限。
- 决策参与者身份：登录用户按 `user_id` 关联；游客按 `dg_gid` 关联；同一身份重复加入幂等。
- 分账方案、排班表的读取 / 修改 / 删除仅创建者本人；非创建者一律按 404 处理，不泄露资源是否存在。
- 把分账 / 排班挂入空间时，须为该空间成员，否则 403。

## 6. 限流规则

限流按 IP 或用户 ID 分桶，固定时间窗口计数；超限返回 429 `RATE_LIMITED`。

| 场景     | 桶键        | 阈值 / 窗口                  |
| -------- | ----------- | ---------------------------- |
| 注册     | IP          | 12 次 / 60 秒                |
| 登录     | IP；IP+邮箱 | 20 次 / 60 秒；10 次 / 60 秒 |
| 游客身份 | IP          | 60 次 / 60 秒                |
| 空间加入 | IP          | 10 次 / 60 秒                |
| 决策加入 | IP          | 20 次 / 60 秒                |
| 创建决策 | 用户 ID     | 40 次 / 60 秒                |
| 投票     | IP          | 120 次 / 60 秒               |
| 复核     | IP          | 20 次 / 60 秒                |
| 分账提交 | 用户 ID     | 30 次 / 60 秒                |
| 分账预览 | IP          | 30 次 / 60 秒                |
| 排班提交 | 用户 ID     | 30 次 / 60 秒                |
| 排班预览 | IP          | 30 次 / 60 秒                |
| 本人导出 | 用户 ID     | 10 次 / 60 秒                |
| 账号注销 | 用户 ID     | 3 次 / 60 秒                 |
| SSE 订阅 | 决策频道    | 100 连接 / 频道              |

单决策参与者上限 200 人，超出返回 409 `CONFLICT`。请求体大小上限 512 KB，超出 413。

## 7. 非目标（当前后端未实现的能力）

以下能力在代码中不存在，前端与调用方不得假设其存在：

- **重开决策**：已 `closed` 或 `canceled` 的决策没有重新开放、恢复投票的接口；取消决策仅 `PATCH /api/decisions/:id` 传 `{ status: 'canceled' }`，删除仅 `DELETE /api/decisions/:id`。
- **修改 / 重置密码**：没有改密、找回密码、邮箱验证类接口；口令仅在注册时设置，散列以 scrypt 落库。
- **移除决策参与者**：没有把某个参与者从单条决策中踢出的接口；决策参与者随决策删除或账号注销级联清理。空间成员移除走 `DELETE /api/spaces/:id/members/:userId`，与决策参与者是两套关系。
- **撤销邀请码**：没有作废、删除邀请码的接口；邀请码仅按过期时间与已用次数失效。
- **自定义票权 / 加权投票**：对外设置不提供 `weightMode`，参与者票权恒为 1；引擎内部保留等权 / 加权兼容分支，但 HTTP 链路不会传入自定义权重。
- **游标分页**：列表 `nextCursor` 恒为 `null`，不存在翻页游标参数。

## 8. 引擎模块契约

引擎导出签名与算法口径以 `docs/ENGINE.md` 为准：

```js
// hash.js
stableStringify(value): string
contentHash(value): string                 // "sha256:<hex>"

// rank.js
tally(input): Result
validateBallot(method, options, payload, settings?): { ok: boolean, error?: string }

// fairness.js
computeBill(payload): BillResult
computeShare(payload): ShareResult
computeAssign(payload): AssignResult
computeRent(payload): RentResult
computeSplit(kind, payload): object

// schedule.js
solveSchedule(payload): ScheduleResult
```

引擎全部为 ESM、零第三方依赖、纯同步函数，不接触 IO、网络与数据库。
