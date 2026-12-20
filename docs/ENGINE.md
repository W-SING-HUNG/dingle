# 算法引擎说明（ENGINE.md）

> 本文件是 `server/engine/` 的算法真源：记录每个算法的选择理由、复杂度、运行边界与输入输出口径。所有口径以源码与 `server/engine/__tests__/`、`tests/` 内回归测试为准。
> 引擎约束：零第三方依赖、纯 ESM、纯同步函数、无 IO / 网络 / DB；金额一律用整数「分」，禁止浮点累加；所有输出确定性（相同输入 + 相同种子必得相同输出）。求解入口对入参深拷贝，不改写调用方传入的对象；校验文案为面向用户的中文说明，不暴露内部标识或英文键名。

## 1. 模块一览

| 文件                        | 导出                                                                          | 职责                                  |
| --------------------------- | ----------------------------------------------------------------------------- | ------------------------------------- |
| `server/engine/hash.js`     | `stableStringify`, `contentHash`                                              | 确定性序列化与 SHA-256 内容哈希       |
| `server/engine/rank.js`     | `tally`, `validateBallot`                                                     | 六种投票方式计票与选票校验            |
| `server/engine/fairness.js` | `computeBill`, `computeShare`, `computeAssign`, `computeRent`, `computeSplit` | AA 分账、权重分摊、物品分配、房租分摊 |
| `server/engine/schedule.js` | `solveSchedule`                                                               | 约束排班求解器                        |
| `server/engine/index.js`    | 统一 re-export                                                                | 对外出口                              |

---

## 2. 决策投票（rank.js）

### 2.1 输入 / 输出

`tally(input)` 输入：

```js
{
  decisionId,            // 可空，进入完整性快照
  method,                // single_choice | approval | ranking | score | budget | yes_no
  options: [{ id, label }],
  ballots: [{ participantId, weight, payload }],
  settings: { threshold, quorumPct, maxPoints, weightMode, anonymity, invited },
  invited,               // 可选，受邀 / 已加入人数；缺省取 settings.invited，再回落已投票数
  now                    // 可选，ISO 字符串，缺省取当前时间
}
```

`payload` 按方法区分，见 2.2。输出即 `CONTRACT.md` §1.5 的 `Result`：`counts / ranking / winners / winner / passed / pairwise / condorcet / consistency / explanation / integrity`。

### 2.2 选票校验（validateBallot）

通用校验：选项列表须为非空数组、不超过 12 个、ID 非空且不重复；选票 payload 必须是对象。

| method          | payload 形状                             | 校验规则                                                                       |
| --------------- | ---------------------------------------- | ------------------------------------------------------------------------------ |
| `single_choice` | `{ optionId }`                           | 选项须存在                                                                     |
| `approval`      | `{ optionIds: [] }`                      | 数组非空；选项须存在；不得重复                                                 |
| `ranking`       | `{ ranked: [optionId…] }`                | 非空数组；选项须存在；不得重复；允许只排部分选项                               |
| `score`         | `{ scores: { optionId: 0–100 } }`        | 分值必须是 0–100 整数；可只给部分选项打分                                      |
| `budget`        | `{ allocations: { optionId: 点数 } }`    | 点数必须是整数且非负；单点 ≤ `maxPoints`；总额为正且 ≤ `maxPoints`；选项须存在 |
| `yes_no`        | `{ choice: 'yes' \| 'no' \| 'abstain' }` | 三选一                                                                         |

`maxPoints` 取自 `settings.maxPoints`，缺省 100。校验返回 `{ ok: true }` 或 `{ ok: false, error: 文案 }`。

### 2.3 六种方法口径

**single_choice（单选 / 多数制）**：一人一票，权重累加到对应选项；按票数降序，平分看选项 ID 字典序。

- 理由：最简单、最易理解，适合二选一或倾向性极强的场景。
- 局限：不满足 Condorcet 一致性；少数派被完全忽略；容易被「分票」拖垮。

**approval（批准投票）**：可多选，按批准数排序；平分时看被反对次数（没批准该选项的加权人数），再看选项 ID 字典序。

- 理由：表达「都行 / 都接受」，避免被迫在两个都不喜欢的选项里二选一。
- 局限：不揭示偏好强度；无法区分「最赞成」与「勉强接受」。

**ranking（排序投票，Schulze 最强路径法）**：

1. 建两两对比矩阵 `W[i][j]`：认为 i 优于 j 的加权票数。已排名选项优于未排名选项；未排名之间平手，不记对决票。
2. Floyd-Warshall 求最强路径 `P[i][j]`（路径强度 = 路径上最弱边的最大值）。
3. 按 `P[i][j]` 与 `P[j][i]` 完成 Schulze 排序；并列时用 Copeland 分数（对决胜场数）再并列，最后按选项 ID 顺序打破。
4. 附固定 n 选项标尺的 Borda 分数作为参考 `stats.points`：已排名者按 `n−1−r` 计分；未排名选项平分剩余底部位置（底部位置 0..u−1 的平均分 `(u−1)/2`），避免不同长度选票标尺漂移。
5. 检测 Condorcet 胜者（两两击败所有对手）与偏好循环（对决图有向环）。

允许部分排名：未排名选项在成对对比中记为平手 / 垫底，不视为缺失选票。

**为什么排序用 Schulze，而不是 Borda 或 IRV：**

- **Condorcet 一致性**：存在 Condorcet 胜者时，Schulze 必然选出它；Borda 可能把 Condorcet 胜者压到低分，IRV 也可能淘汰 Condorcet 胜者。
- **抗分票 / 抗策略性**：IRV 对提名分流极敏感，且不满足单调性；Borda 中埋高票对手的策略成本低。Schulze 满足克隆一致性，策略性提名收益更小。
- **可解释性**：两两矩阵可以直接展示「谁赢了谁、赢多少」，结果可复核。
- **局限**：Schulze 不满足无关选项独立性（IIA）；并列依赖 Copeland 等次规则；存在 Schulze 胜者与 Borda 第一不一致的情形；计算复杂度 O(n³)（n ≤ 12）。

**score（评分）**：按平均分排序，并列看中位数，再看选项 ID；`stats` 附平均分、中位数、打分人数。

- 理由：允许表达强度（0–100），比批准投票更细。
- 局限：分数标尺在不同人之间不可比；极端高分 / 低分对平均分拉动明显，故用中位数作并列参考。

**budget（预算投票）**：每人固定点数分配到选项，按累计点数排序，并列看平均点数，再看选项 ID；总额超上限或总额为 0 的选票在计票层视为非法，不计入 `voted` 与完整性哈希。

- 理由：用「点数预算」表达偏好强度，适合资源分配类决策。
- 局限：点数分配策略影响结果；不记录完整偏好顺序。

**yes_no（表决）**：统计赞成 / 反对 / 弃权（加权），按门槛与法定人数判定：

- `majority`：赞成 > 反对；
- `supermajority`：赞成 /（赞成 + 反对）≥ 2/3；
- `unanimous`：反对票为 0 且至少 1 票赞成；弃权不计反对也不计赞成，纯弃权或零赞成不判通过；
- 未通过时 `winners = []`、`winner = null`，不得把反对项标为胜者；通过时 `winners = [yesId]`、`winner = yesId`。

### 2.4 权重口径

- HTTP 链路票权恒为等权 1：服务层落库参与者 `weight = 1`，计票入参 `weight` 恒为 1，对外设置不暴露 `weightMode`。
- 引擎内部保留权重分支：`weightMode` 缺省或为 `equal` 时强制权重 1，忽略选票自带 weight；仅当传入 `weightMode === 'custom'` 时采信传入权重。传入权重必须为正实数，否则该票非法，不计入 `voted / weightedVoted`。
- 该 custom 分支仅供离线复核与引擎测试使用，HTTP 接口不会传入 custom 模式或自定义权重。

### 2.5 重复选票去重

同一 `participantId` 出现多张选票时，只保留最后一张（后票覆盖前票），不重复计权重；去重发生在合法性校验之前。

### 2.6 法定人数与参与率口径

- 受邀人数取值优先级：`input.invited` → `settings.invited` → 已投票数；数值非有限或 ≤0 时回落已投票数，避免参与率恒为 100% 或出现除零。
- `yes_no` 的有效参与 `eligible` 只计赞成 + 反对；法定人数按 `eligible / invited` 比对 `quorumPct`。其余方法按加权投票人数 / `invited` 计算。
- `counts.invited` 为基数；`counts.participationPct` 为参与百分比（一位小数）；`counts.quorumMet` 为布尔。`invited` 为 0 时法定人数按达标处理。
- 服务层传入的 `invited` 为已加入参与者数（计入尚未投票者）；若业务存在外部受邀名单，应由路由层传入真实邀请人数。

### 2.7 完整性哈希（integrity）

```
hash = sha256( stableStringify({
  decisionId,
  method,
  options: [{ id, label }],
  settings: { threshold, quorumPct, maxPoints, weightMode, anonymity },  // 归一化后的计票设置
  ballots: [{ participantId, weight, payload }]                          // 按 participantId 字典序排序
}) )
```

- `settings` 经引擎归一化：门槛、法定人数、点数上限、权重模式、匿名级别；改动其中任一项，哈希随之变化。
- `computedAt` 取 `input.now` 或当前 ISO 时间，在快照之外；哈希本身不含时间，保证同输入可复算。
- 非法选票不进入快照，`integrity.ballotCount` 为有效选票数。

### 2.8 explanation 口径

- 输出确定性中文解释 1–6 条；零票时首条为「还没有人投票，结果暂未产生。」。
- 并列判定使用未取整的原始分（`rawScore` / `rawAvg`），避免四舍五入后把不同均值误判为并列。
- 评分方法不报「占总得分」类无统计意义的占比文案；法定人数不足单独表述，不与通过门槛混为一谈。
- 排序方法附 Condorcet 胜者 / Schulze 排序说明与循环偏好检测结论；表决方法区分「门槛未达」与「法定人数不足」。

### 2.9 复杂度

| 方法                                      | 时间         | 备注                         |
| ----------------------------------------- | ------------ | ---------------------------- |
| single_choice / approval / score / budget | O(B·n)       | B 有效选票数，n 选项数       |
| yes_no                                    | O(B)         | —                            |
| ranking                                   | O(B·n² + n³) | 矩阵 O(B·n²)，最强路径 O(n³) |

---

## 3. 公平分配（fairness.js）

金额一律整数分；最大余数法保证合计精确，不产生浮点误差。

### 3.1 bill（AA 分账）

**payload**：

```js
{
  members: [{ id, name }],
  expenses: [{ id?, label?, payer, amountCents, participants: [memberId…] }]
}
```

**result**：

```js
{
  balances: [{ id, name, paidCents, owesCents, netCents }],
  transfers: [{ from, fromName, to, toName, amountCents }],
  totalCents,
  transferCount,
  optimalTransfers
}
```

**算法**：

1. 每笔支出用最大余数法按参与人均摊到分（先取整，余数按小数部分大小依次补 1 分）；
2. `净额 = 已付 − 应摊`；`balances.netCents` 反映真实净额，不被转账清算抹平；
3. 最少笔数轧平：
   - 净额非零成员 ≤ 18 人时，用子集 DP 求最大零和分组（每组内部自行轧平），转账笔数 = 人数 − 组数，得到真正最少笔数，`optimalTransfers = true`；
   - DP 求解预算由 `DINGLE_FAIRNESS_DP_BUDGET_MS` 配置，默认 400ms；超时即中止 DP，回落贪心分支，`optimalTransfers = false`；
   - 超过 18 人时直接回落贪心：最大债务人配最大债权人逐笔轧差，笔数为上界（≤ 人数 − 1），`optimalTransfers = false`；
4. 转账后残余净额必须全部为 0。

**校验边界**：成员非空且 ≤100 人、ID 非空唯一；支出 ≤500 条；金额为正整数分；付款人 / 参与人须在成员列表内；同一支出参与人重复被拒绝；支出缺 `label` 时回退 `id`，再缺省为「支出」。

- 理由：最大余数法分毫不差；小规模子集 DP 保证转账笔数最优，超规模回落贪心避免指数开销。
- 局限：轧平不考虑转账手续费或关系远近；贪心回落分支不保证笔数最少。

### 3.2 share（权重分摊）

**payload**：`{ totalCents, members: [{ id, name, weight? }] }`
**result**：`{ shares: [{ id, name, cents, pct }], totalCents, reconcileCents }`

- 最大余数法按权重取整，余数按小数部分补 1；`reconcileCents = totalCents − Σcents`，恒为 0；`pct` 保留两位小数。
- 校验：`totalCents` 为正整数分；权重不能为负；权重全 0 拒绝；权重为 0 的成员分得 0，总额仍精确。

### 3.3 assign（物品 / 座位分配）

**payload**：`{ items: [{ id, label }], members: [{ id, name }], preferences: { memberId: [itemId…] } }`
**result**：

```js
{
  assignments: [{ itemId, label, memberId, memberName, rank }],
  unassigned: [{ itemId, label }],
  envyFree: boolean,
  notes: [中文说明]
}
```

**算法（序列独裁 serial dictatorship）**：

1. 成员排序：有偏好者先选，偏好名单越短（最受限）越优先；其次无偏好者；同序按 ID 稳定排序；
2. 每人按偏好顺序取走仍可用的第一个物品；凭偏好分到物品的 `rank` 为其在偏好列表中的位次；
3. 兜底：未凭偏好分到物品的成员（无偏好或偏好落空），按物品原始顺序补发剩余物品，兜底项 `rank = null`；
4. `envyFree` 检验：不存在 i 更羡慕 j 拿到的物品胜过自己拿到的物品；`envyFree` 是事后检验结论。自有物品为空的成员，自有位次按 `+∞` 处理：仅当其偏好清单包含被分配给他人的物品时才判眼红；偏好清单不含他人物品时不判眼红。
5. `notes` 按结论给出「零眼红（envy-free）/ 存在眼红」说明，并注明未凭偏好分到物品的成员已兜底补发。

**校验边界**：成员非空、ID 唯一；物品非空、ID 唯一；偏好所属成员须在成员列表内；偏好必须是数组；偏好物须存在；偏好列表内重复物品报错。物品 `label` 直接透出，未提供时输出字段为 `undefined`，引擎不回退到 `id`，调用方应保证 `items` 带 `label`。

- 理由：序列独裁结果满足 Pareto 最优，规则透明、可复核。
- 局限：序列独裁不保证 envy-free，`envyFree` 仅为检验结论；先选者占优。

### 3.4 rent（房租分摊）

**payload**：`{ rooms: [{ id?, label, valueCents, occupantId }], members: [{ id, name }] }`
**result**：`{ shares: [{ id, name, cents, pct }], totalCents, fairness: { maxDiffPct, verdict } }`

- 房间价值按居住归属聚合成成员权重，最大余数法精确到分；
- `maxDiffPct`：各人占比与人均占比（100 / 人数）的最大偏差（一位小数）；`verdict`：≤5% 公平，≤15% 略偏，否则需协商。
- 校验：居住人须在成员列表内；房间价值为非负整数分；房租总额大于 0。

### 3.5 复杂度

| 算法                           | 时间               | 备注                                                         |
| ------------------------------ | ------------------ | ------------------------------------------------------------ |
| bill（≤18 非零净额）           | O(2ⁿ · n²) 子集 DP | n 为净额非零成员数；DP 上限 18，求解预算 400ms，超时回落贪心 |
| bill（>18 或 DP 超时回落贪心） | O(m log m)         | 债务人 / 债权人排序配对，`optimalTransfers = false`          |
| share / rent                   | O(m log m)         | 排序补余数                                                   |
| assign                         | O(m² + Σ偏好长度)  | envy 检验为两两对比                                          |

---

## 4. 排班求解器（schedule.js）

### 4.1 输入 / 输出

**payload**：

```js
{
  slots: [{ id, label?, date?, need?, skills? }],
  members: [{ id, name?, min?, max?, skills? }],
  availability: { memberId: { slotId: 'no' | 'avoid' | 'ok' | 'prefer' } },
  rules: { maxConsecutiveDays?, balanceTolerance? },
  seed // 可选，固定种子可复现，缺省 42
}
```

**result**：

```js
{
  assignments: [{ slotId, label, date, memberIds, memberNames, filled }],
  fairness: { minLoad, maxLoad, stdev, score(0–100), verdict },
  violations: [{ type: 'unmet' | 'hard' | 'soft', message, slotId }],
  unmet: [{ slotId, label, need, missing }],
  loads: [{ memberId, name, count, preferredCount, avoidedCount }],
  feasible: boolean,
  solver: { timedOut, precheckReasons, totalNeed, totalCapacity }
}
```

### 4.2 输入校验边界

- `slots`、`members` 均为非空数组；时间段 ≤50，成员 ≤50；
- 成员 ID 非空且不重复；成员名字 ≤40 字；`min` 为 0–50 整数，`max` 为 0–50 整数，`min ≤ max`；`max` 缺省回落 50，`min` 缺省回落 0；
- 时间段 ID 非空且不重复；`need`（需求人数）未提供时按 1 归一化，取值须为 1–成员数的整数；`date` 可缺省，给出时必须是合法日历日期 `YYYY-MM-DD`；
- `availability` 取值只能是 `no | avoid | ok | prefer`，非法值直接报错，不静默当作可用。

### 4.3 求解流程

1. **容量预检**：进入回溯前先做可行性检查——全局总需求 ≤ Σ每人 `max`；单槽可排人数 ≥ `need`，且可排者 `max` 之和 ≥ `need`。预检不通过时记录 `precheckReasons`，直接跳过指数回溯，避免不可行实例卡死。
2. **构造（回溯）**：MRV 启发式——每次选候选人数最少的槽位优先安排；前向检查：已达 `max` 上限者不再入选；`no` 不可用与技能不符者直接排除。每个节点先查时限。
3. **时限**：求解截止 `SOLVE_DEADLINE_MS = 800` ms；超时即中止回溯并沿路径返回 `timeout`，`solver.timedOut = true`，交修复阶段补槽。
4. **修复（最小冲突）**：在时限内用固定种子 PRNG（mulberry32）随机挑选未填满槽位补人，候选已排除超上限与不可用者；修复迭代上限 `REPAIR_MAX_ITERATIONS = 3000` 次。
5. **汇总**：复核硬约束并生成违规清单、公平度与每人负载。

### 4.4 约束与公平度

- **硬约束**：`no` 不可用绝不安排；不超 `max`；满足技能要求；连续上班天数不超 `maxConsecutiveDays`（填 0 或留空表示不限制）。
- **软约束**：优先避开 `avoid`、优先 `prefer`；候选排序在可用性相同时负载低者优先；`min` 班次不足记软违规；`balanceTolerance` 为均衡容差，忙闲差 `maxLoad − minLoad` 超出时追加软提醒，不阻断出表。
- **缺 date 槽位**：缺省日期的槽位按独立日期处理，各自持有专属日期标记，互不共享日期、也不相邻，连续天数约束不会被缺日期绕过。
- **连续天数判定**：按 `slot.date`（YYYY-MM-DD）判定，同一天多槽只算一天；汇总阶段再复核一次并输出 `hard` 违规（防御性检查）。
- **公平度**：负载总体标准差 `stdev`（除以成员数，两位小数）；先算均衡分 `balanceScore = max(0, 100 − min(SD_PENALTY_CAP, stdev × SD_WEIGHT))`，再得 `score = max(0, min(100, round(balanceScore − 硬违规数 × HARD_VIOLATION_PENALTY − 缺口数 × UNMET_PENALTY)))`（`SD_WEIGHT=20`、`SD_PENALTY_CAP=50`、`HARD_VIOLATION_PENALTY=25`、`UNMET_PENALTY=15`）；`verdict`：`stdev ≤ SD_BALANCED(0.5)` 很均衡，`≤ SD_ACCEPTABLE(1.5)` 基本均衡，否则忙闲不均。连续上班天数按 `MS_PER_DAY`（86 400 000 ms）判定自然日边界。
- **确定性**：禁止 `Math.random`，使用 mulberry32 固定种子 PRNG；同输入同种子输出完全一致；超时保留当前最优解，`feasible = false`。

### 4.5 复杂度与局限

- 排班是 NP-hard 问题：回溯最坏指数量级，配合 MRV、前向检查与容量预检，在槽位 / 人数有限时快速构造可行解；修复阶段为启发式，不保证全局最优。
- `solver.precheckReasons` 记录容量不可行原因；`solver.totalNeed` / `totalCapacity` 为需求与容量对照；`timedOut` 标记是否触及 800 ms 时限。
- 公平度以总体负载标准差计算，未考虑班次时段偏好。

---

## 5. 哈希约定（hash.js）

- `stableStringify`：对象键字典序递归排序，数组保序，`undefined` 归 `null`，`-0` 归 `0`，非有限数归 `null`；
- `contentHash`：SHA-256，返回 `"sha256:<hex>"`；
- 用途：决策结果完整性校验、证据导出复核；匿名身份伪名派生在路由层完成，不在引擎内。

## 6. 运行边界与算法约束汇总

1. Schulze 不满足 IIA；并列依赖 Copeland 等次规则；存在与 Borda 第一不一致的情形。
2. 批准 / 预算 / 评分投票不记录完整偏好顺序，标尺因人而异。
3. 序列独裁不保证 envy-free，`envyFree` 仅为检验结论；兜底分配不保证凭偏好获得。
4. 排班 NP-hard，启发式不保证最优；连续班次上限为硬约束、均衡容差为软约束，均已落地。
5. bill 在非零净额成员超过 18 人、或子集 DP 触及 400ms 求解预算时回落贪心，`optimalTransfers = false`，转账笔数不保证最优。
6. 引擎只做确定性计算；匿名化、权限、截止时间、限流、票权归一由路由层负责，本模块不接触 IO。
