# 定了 Dingle 设计系统规范

本文档是 Dingle 前端界面的公开设计规范，面向开源社区开发者与贡献者。规范覆盖设计原则、色彩语义、圆角、字体排版、间距栅格、组件目录、数据可视化、无障碍基线、动效、暗色主题与页面布局。组件实现位于 `web/src/ui/`，设计令牌位于 `web/src/styles/tokens.css`；界面只允许引用令牌，禁止在业务代码中写死颜色、间距与圆角数值。

## 1. 设计原则

### 1.1 克制

色彩、动效与装饰元素从简。界面以信息本身为主体，不使用大面积铺色、渐变背景或多余阴影；每一处视觉强调都应当对应一项明确的功能含义。

### 1.2 清晰的信息层级

标题、正文、辅助说明逐级递减字号、字重与对比度。一屏之内只存在一个视觉焦点；并列信息使用统一的间距与对齐口径，避免读者自行分辨主次。

### 1.3 决策明确

主行动入口在页面中一眼可读；结果状态（胜出、确认、提醒、破坏）通过固定的语义色与控件形态表达。操作完成后界面状态如实反映系统当前状态，不使用模糊的中性表述掩盖结果。

### 1.4 可复核可信

数据与结论附带来源、凭据与可重算口径；数字、票数、金额等读数使用等宽数字字形对齐。界面表达与实际算法结果一致，不通过视觉修饰放大或缩小差距。

### 1.5 品牌识别

整体气质为「纸、墨、朱印」：暖纸底色、墨色文字、朱红印记。在精密感上对齐 Linear 的克制与严谨，在信息组织上对齐 Stripe 的层级与节奏；品牌朱红仅用于决定性动作与核心强调，不充当装饰色。

## 2. 色彩与语义

### 2.1 纸底与墨色（Light）

| 令牌          | 色值      | 用途                       |
| ------------- | --------- | -------------------------- |
| `--paper`     | `#F7F5F0` | 页面底色                   |
| `--paper-2`   | `#EFEBE3` | 次级纸面、对照分区         |
| `--paper-3`   | `#E6E0D4` | 轨道、未填充区域、分隔底纹 |
| `--surface`   | `#FFFFFF` | 卡片、弹窗、浮层表面       |
| `--surface-2` | `#FBFAF7` | 次级表面、内嵌面板         |
| `--ink`       | `#191614` | 主标题与正文               |
| `--ink-2`     | `#36312B` | 次级正文                   |
| `--ink-3`     | `#57514A` | 辅助说明文字               |
| `--muted`     | `#6B635A` | 弱化文字、标签             |
| `--muted-2`   | `#655D54` | 进一步弱化的说明文字       |

### 2.2 品牌朱红

| 令牌          | Light 色值 | 用途                           |
| ------------- | ---------- | ------------------------------ |
| `--brand`     | `#C2321E`  | 主行动、核心强调、当前导航指示 |
| `--brand-600` | `#A62615`  | 朱红按压态、深一级层级         |
| `--brand-700` | `#8A1F10`  | 最深一级朱红                   |
| `--brand-50`  | `#FBEFEA`  | 朱红浅底、选中芯片底色         |
| `--brand-100` | `#F6DCD4`  | 朱红边框、浅底描边             |

暗色主题下 `--brand` 为 `#F06A56`，用于链接与文字强调；实心主按钮不随暗色翻转亮底，固定使用 `--btn-primary-bg: #C2321E`、`--btn-primary-fg: #FFFFFF`，hover 为 `#D43C27`。

### 2.3 玉绿、警示金、危险与信息

| 令牌          | Light 色值 | 语义                         |
| ------------- | ---------- | ---------------------------- |
| `--jade`      | `#0D6B58`  | 正向结果、确认、胜出         |
| `--jade-50`   | `#E8F3EF`  | 正向浅底                     |
| `--warn`      | `#8A5300`  | 提醒、次级标记               |
| `--warn-bg`   | `#FCF3E0`  | 提醒浅底                     |
| `--gold`      | `#8A5300`  | 金色标记，与 `--warn` 同口径 |
| `--danger`    | `#B42318`  | 不可逆破坏性操作             |
| `--danger-bg` | `#FEF2F0`  | 破坏性浅底                   |
| `--info`      | `#244A7C`  | 中性信息说明                 |
| `--info-bg`   | `#ECF2FA`  | 信息浅底                     |

暗色主题下玉绿为 `#52BDA2`、`--jade-50` 为 `#172A24`；警示金与警示色的暗面色值以 `tokens.css` 暗色令牌为准。

### 2.4 线条与控件边界

| 令牌               | 色值      | 用途                                                |
| ------------------ | --------- | --------------------------------------------------- |
| `--line`           | `#E6E0D4` | 装饰发丝线、卡片细分隔                              |
| `--line-2`         | `#D5CCBD` | 次级边框                                            |
| `--line-strong`    | `#B8AC9A` | 强调分隔线                                          |
| `--control-border` | `#7F7363` | 表单控件边界，对相邻表面对比度 ≥ 3:1（WCAG 1.4.11） |

不随主题翻转的固定墨纸色：`--ink-fixed: #171513`、`--on-ink: #F7F5F0`，用于墨色卡片、结果横幅等深底表面。

### 2.5 头像色板

头像首字背景从以下 8 个低饱和色中按稳定散列取值，白字与各色底对比度 ≥ 4.5:1：

`#B33828`、`#1F5F52`、`#334E68`、`#6B4F2A`、`#5B4768`、`#35595E`、`#7C3D31`、`#4A513B`。

### 2.6 语义使用规则

- **朱红只用于主行动与核心强调**：primary CTA、当前导航指示、关键结论标记。朱红不充当装饰底色、不用于普通链接的大面积铺陈。
- **玉绿用于正向结果与确认**：胜出选项、已确认状态、参与率与正向指标。
- **`--danger` 仅用于不可逆破坏性操作**：删除决策、退出群组、解散会议等。普通的「结束投票」「关闭决策」不属于破坏操作，使用 primary 或 secondary 按钮，不得套用 danger 形态。
- **状态色不滥用、不大面积铺色**：语义色以小面积标识、文字与细边框为主；浅底仅用于需要区分状态的卡片与徽章。
- 同一界面内不重复堆叠多种语义色；并列选项的色系统一，差异通过文字、图标与边框表达。

## 3. 圆角规范

### 3.1 圆角数值表

| 控件类别                             | 圆角                     | 令牌口径                       |
| ------------------------------------ | ------------------------ | ------------------------------ |
| 按钮 sm / md / lg                    | 6px / 8px / 10px         | `--r-sm` / `--r-md` / `--r-lg` |
| 输入框、Select、Textarea、IconButton | 8px                      | `--r-md`                       |
| Badge、Tag                           | 4–5px                    | `--r-xs` 量级                  |
| Chip                                 | 6px                      | `--r-sm`                       |
| Segmented 外框 / 内部项              | 8px / 6px                | `--r-md` / `--r-sm`            |
| Card、Panel                          | 12px                     | `--r-lg`                       |
| Alert 提示条                         | 8px                      | `--r-md`                       |
| Modal                                | 14px                     | `--r-xl`                       |
| 进度条、BarList 轨道                 | 轨道高 5px，2.5px 微圆角 | 微圆角口径                     |
| 头像、状态小圆点                     | 圆形                     | 仅这两类允许圆形 / 50% 圆角    |

### 3.2 禁用项

按钮、徽章、标签、选项芯片、分段控件、输入框、卡片、弹窗严禁使用 999px 跑道胶囊圆角。`--r-full: 999px` 仅保留给头像与状态小圆点。Tabs 两种形态均不使用胶囊底：`line` 为底部 2px 朱红指示条，`segment` 为分段按钮组。

## 4. 字体与排版

### 4.1 字号令牌

| 令牌       | 字号                       | 典型用途             |
| ---------- | -------------------------- | -------------------- |
| `--t-2xs`  | 11px                       | 角标、附注、极小标签 |
| `--t-xs`   | 12px                       | 辅助说明、徽章文字   |
| `--t-sm`   | 13px                       | 次级正文、表单项     |
| `--t-base` | 14px                       | 正文默认字号         |
| `--t-md`   | 16px                       | 卡片正文、强调段落   |
| `--t-lg`   | 18px                       | 小节标题             |
| `--t-xl`   | 21px                       | 页面内标题           |
| `--t-2xl`  | 26px                       | 区块大标题           |
| `--t-3xl`  | 32px                       | 页面主标题           |
| `--t-4xl`  | `clamp(34px, 4.4vw, 50px)` | 首屏大标题           |
| `--t-5xl`  | `clamp(40px, 5.8vw, 66px)` | 首屏超大标题         |

### 4.2 字重与字距

- 标题字重 650–700，正文字重 400。
- 标题字距 `-0.02em`；大标题 `-0.03em`。
- 行高口径：`--lh-tight: 1.16`、`--lh-snug: 1.35`、`--lh-normal: 1.55`、`--lh-relaxed: 1.7`。

### 4.3 等宽数字

数字、金额、票数、评分等读数统一加 `.num` 类，使用 `font-variant-numeric: tabular-nums`，保证纵向对齐与读数稳定。进度条、矩阵、排行、指标卡中的数字均须套用该口径。

### 4.4 字体族

无衬线正文使用系统字体栈：`-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', 'Helvetica Neue', Arial, sans-serif`；等宽数字与代码引用使用 `--font-mono`。

## 5. 间距与栅格

### 5.1 间距基准

间距以 4px 为基准递增，令牌取值如下，界面内边距与间距只允许引用令牌：

| 令牌    | 数值 | 令牌     | 数值  |
| ------- | ---- | -------- | ----- |
| `--s-1` | 4px  | `--s-7`  | 32px  |
| `--s-2` | 8px  | `--s-8`  | 40px  |
| `--s-3` | 12px | `--s-9`  | 48px  |
| `--s-4` | 16px | `--s-10` | 64px  |
| `--s-5` | 20px | `--s-11` | 88px  |
| `--s-6` | 24px | `--s-12` | 120px |

### 5.2 页面容器与栅格

- 页面最大宽度 `--w-page: 1180px`，两侧留白使用 `--s-6` 量级。
- 栅格类 `.g2`、`.g3`、`.g4` 分别对应两列、三列、四列；响应式断点为 900px 与 620px：900px 以下三列、四列回落为两列，620px 以下全部回落为单列。
- 窄屏页面左右内边距使用 `--s-4`，卡片之间的纵向间距不小于 `--s-3`。

## 6. 组件目录

组件统一从 `web/src/ui/index.ts` 导出。本节共收录 22 个组件小节，每个组件给出核心 props 与简短用法示例；未列出的 props 透传给底层原生元素。

### 6.1 品牌标识 BrandMark / BrandLogo

`BrandMark` 为纯几何图形标识，表达「群体偏好汇聚为一个确定结论」，图形本身不含文字；`BrandLogo` 为图标与「定了」文字的组合，图标与文字间距 10px，文字字号 17px、字重 700。`mono` 变体为 `currentColor` 单路径 `fillRule="evenodd"` 绘制：外章为实色、内部符号以负形镂空，在透明底、深色底与浅色底上均可干净显示。

| 属性        | 类型                | `BrandMark` 默认值           | `BrandLogo` 默认值 | 说明                                               |
| ----------- | ------------------- | ---------------------------- | ------------------ | -------------------------------------------------- |
| `size`      | `number \| string`  | `32`                         | `28`               | 标识尺寸                                           |
| `className` | `string`            | `''`                         | `''`               | 附加样式类                                         |
| `variant`   | `'color' \| 'mono'` | `'color'`                    | `'color'`          | 彩色 / 单色版本                                    |
| `title`     | `string`            | 未传时为装饰性 `aria-hidden` | 同左               | 传入后渲染为 `role="img"` 并以该文本作为可访问名称 |

```tsx
import { BrandMark, BrandLogo } from '../ui';

<BrandMark size={32} variant="color" />
<BrandLogo size={28} title="定了 Dingle" />
```

### 6.2 Button

| 属性        | 类型                                                                   | 默认值        | 说明                              |
| ----------- | ---------------------------------------------------------------------- | ------------- | --------------------------------- |
| `variant`   | `'primary' \| 'secondary' \| 'ghost' \| 'quiet' \| 'danger' \| 'jade'` | `'secondary'` | 按钮形态                          |
| `size`      | `'sm' \| 'md' \| 'lg'`                                                 | `'md'`        | 高度：sm 32px / md 38px / lg 44px |
| `block`     | `boolean`                                                              | `false`       | 是否占满父级宽度                  |
| `loading`   | `boolean`                                                              | `false`       | 加载态，禁用点击并置 `aria-busy`  |
| `icon`      | `IconName`                                                             | —             | 前置图标                          |
| `iconRight` | `IconName`                                                             | —             | 后置图标                          |

```tsx
import { Button } from '../ui';

<Button variant="primary" size="md" icon="check">
  提交决策
</Button>
<Button variant="danger" icon="trash">
  删除
</Button>
```

### 6.3 IconButton

仅承载图标的方形按钮，必须提供无障碍标签。

| 属性    | 类型       | 默认值 | 说明                      |
| ------- | ---------- | ------ | ------------------------- |
| `name`  | `IconName` | —      | 图标名称                  |
| `label` | `string`   | —      | 无障碍标签与 `title` 提示 |
| `size`  | `number`   | `18`   | 图标尺寸                  |

```tsx
import { IconButton } from '../ui';

<IconButton name="x" label="关闭" />;
```

### 6.4 表单 Field / Input / Textarea / Select

`Field` 为表单控件的外层结构，承接标签、必填标记、错误提示与辅助说明；`Input`、`Textarea`、`Select` 为底层控件，透传原生属性。

| 属性       | 类型        | 默认值   | 说明                                              |
| ---------- | ----------- | -------- | ------------------------------------------------- |
| `label`    | `ReactNode` | —        | 控件标签                                          |
| `hint`     | `ReactNode` | —        | 辅助说明文字                                      |
| `error`    | `ReactNode` | —        | 错误信息，渲染 `role="alert"` 并置 `aria-invalid` |
| `required` | `boolean`   | `false`  | 必填标记与 `aria-required`                        |
| `htmlFor`  | `string`    | 自动生成 | 标签关联的控件 id                                 |
| `suffix`   | `ReactNode` | —        | 标签行右侧附加内容                                |
| `children` | `ReactNode` | —        | 表单控件                                          |

控件高度默认 38px，sm 32px、lg 44px；左右内边距 12px。

```tsx
import { Field, Input, Textarea, Select } from '../ui';

<Field label="决策标题" required error="标题不能为空">
  <Input placeholder="给这次决定起个名字" />
</Field>
<Field label="补充说明" hint="选填，仅参与成员可见">
  <Textarea rows={3} />
</Field>
<Field label="表决方式">
  <Select>
    <option>多数决</option>
    <option>两两对比</option>
  </Select>
</Field>
```

### 6.5 Checkbox / Switch

| 属性       | 类型                   | 默认值   | 说明                |
| ---------- | ---------------------- | -------- | ------------------- |
| `checked`  | `boolean`              | —        | 选中状态            |
| `onChange` | `(v: boolean) => void` | —        | 状态回调            |
| `label`    | `ReactNode`            | —        | 勾选框文字          |
| `disabled` | `boolean`              | `false`  | 禁用态              |
| `id`       | `string`               | 自动生成 | 控件 id（Checkbox） |

`Switch` 渲染为 `role="switch"` 按钮，以 `aria-checked` 表达状态；`Checkbox` 为原生勾选框关联文字标签。

```tsx
import { Checkbox, Switch } from '../ui';

<Checkbox checked={agreed} onChange={setAgreed} label="公开结果给参与成员" />
<Switch checked={notify} onChange={setNotify} label="结果通知" />
```

### 6.6 RadioCard

带图标、标题与说明的可选卡片，用于选项列表与模式切换。

| 属性        | 类型                                                  | 默认值     | 说明                                                                                        |
| ----------- | ----------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| `mode`      | `'toggle' \| 'radio'`                                 | `'toggle'` | `toggle` 为开关按钮（`aria-pressed`）；`radio` 为单选卡片（`role="radio"`、`aria-checked`） |
| `active`    | `boolean`                                             | `false`    | 当前激活态（toggle 模式）                                                                   |
| `checked`   | `boolean`                                             | `false`    | 当前选中态（radio 模式）                                                                    |
| `onClick`   | `() => void`                                          | —          | 点击回调                                                                                    |
| `icon`      | `IconName`                                            | —          | 前置图标                                                                                    |
| `title`     | `ReactNode`                                           | —          | 卡片标题                                                                                    |
| `desc`      | `ReactNode`                                           | —          | 卡片说明                                                                                    |
| `badge`     | `ReactNode`                                           | —          | 标题旁徽章                                                                                  |
| `disabled`  | `boolean`                                             | `false`    | 禁用态                                                                                      |
| `tabIndex`  | `number`                                              | —          | 键盘序列位置                                                                                |
| `onKeyDown` | `(e: React.KeyboardEvent<HTMLButtonElement>) => void` | —          | 键盘事件处理                                                                                |

```tsx
import { RadioCard } from '../ui';

<RadioCard
  mode="radio"
  checked={value === 'rank'}
  onClick={() => setValue('rank')}
  icon="list"
  title="排序表决"
  desc="按偏好顺序排列选项"
  badge={<Badge tone="brand">推荐</Badge>}
/>;
```

### 6.7 Chip

可交互的选项芯片；无 `onClick` 时渲染为纯展示 `<span>`。

| 属性       | 类型         | 默认值  | 说明                       |
| ---------- | ------------ | ------- | -------------------------- |
| `active`   | `boolean`    | `false` | 选中态                     |
| `onClick`  | `() => void` | —       | 点击回调；传入后渲染为按钮 |
| `children` | `ReactNode`  | —       | 芯片内容                   |
| `icon`     | `IconName`   | —       | 前置图标                   |

选中态具备高对比边框与底色区分：浅品牌底配品牌边框，或墨底反白；圆角 6px，不使用胶囊形态。

```tsx
import { Chip } from '../ui';

<Chip active={filter === 'open'} onClick={() => setFilter('open')} icon="inbox">
  进行中
</Chip>;
```

### 6.8 Segmented

分段控制器，用于少量互斥视图切换。

| 属性        | 类型                               | 默认值 | 说明             |
| ----------- | ---------------------------------- | ------ | ---------------- |
| `value`     | `T`                                | —      | 当前值           |
| `options`   | `{ value: T; label: ReactNode }[]` | —      | 分段选项         |
| `onChange`  | `(v: T) => void`                   | —      | 切换回调         |
| `ariaLabel` | `string`                           | —      | 控制器可访问名称 |

键盘支持左右 / 上下方向键循环切换、Home / End 跳转首尾；外框 8px、内部项 6px。

```tsx
import { Segmented } from '../ui';

<Segmented
  value={view}
  onChange={setView}
  ariaLabel="结果视图"
  options={[
    { value: 'list', label: '排行' },
    { value: 'matrix', label: '矩阵' }
  ]}
/>;
```

### 6.9 Tabs

选项卡，带方向键导航与 `tabpanel` 关联；支持下划线式与分段按钮组两种形态。

| 属性        | 类型                                               | 默认值   | 说明                                                                                                             |
| ----------- | -------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------- |
| `value`     | `T`                                                | —        | 当前选项                                                                                                         |
| `items`     | `{ value: T; label: ReactNode; count?: number }[]` | —        | 选项列表，`count` 为角标计数                                                                                     |
| `onChange`  | `(v: T) => void`                                   | —        | 切换回调                                                                                                         |
| `ariaLabel` | `string`                                           | —        | 选项卡组可访问名称                                                                                               |
| `panels`    | `Record<T, ReactNode>`                             | —        | 各选项对应面板；传入后渲染 `role="tabpanel"` 并与标签互相关联                                                    |
| `variant`   | `'line' \| 'segment'`                              | `'line'` | `line` 为底部 2px 朱红指示条的下划线式；`segment` 为分段按钮组样式，圆角沿用分段控件口径（外框 8px、内部项 6px） |

`line` 形态指示条为底部 2px 朱红线条，无胶囊底。

```tsx
import { Tabs } from '../ui';

<Tabs
  variant="line"
  value={tab}
  onChange={setTab}
  items={[
    { value: 'decisions', label: '决策', count: 4 },
    { value: 'bills', label: '分摊' }
  ]}
  panels={{ decisions: <DecisionsPanel />, bills: <BillsPanel /> }}
/>;
```

### 6.10 Modal

对话框，通过 Portal 渲染到 `document.body`。

| 属性       | 类型         | 默认值  | 说明                                |
| ---------- | ------------ | ------- | ----------------------------------- |
| `open`     | `boolean`    | —       | 是否打开                            |
| `onClose`  | `() => void` | —       | 关闭回调（Esc、遮罩点击、关闭按钮） |
| `title`    | `ReactNode`  | —       | 弹窗标题，关联 `aria-labelledby`    |
| `desc`     | `ReactNode`  | —       | 标题下说明                          |
| `children` | `ReactNode`  | —       | 弹窗主体                            |
| `footer`   | `ReactNode`  | —       | 底部操作区                          |
| `wide`     | `boolean`    | `false` | 宽弹窗形态                          |

弹窗开启时隔离背景节点（`inert`）、锁定 body 滚动、焦点进入首个可聚焦元素并在内部循环；关闭后焦点归还触发元素。圆角 14px。

```tsx
import { Modal, Button } from '../ui';

<Modal
  open={open}
  onClose={() => setOpen(false)}
  title="确认解散"
  footer={
    <>
      <Button onClick={() => setOpen(false)}>取消</Button>
      <Button variant="danger" onClick={disband}>
        确认解散
      </Button>
    </>
  }
>
  解散后成员将无法再查看本次决策结果。
</Modal>;
```

### 6.11 CopyButton

复制按钮，内置复制成功反馈与计时复位。

| 属性        | 类型       | 默认值     | 说明                               |
| ----------- | ---------- | ---------- | ---------------------------------- |
| `text`      | `string`   | —          | 待复制文本                         |
| `label`     | `string`   | `'复制'`   | 复制前按钮文字                     |
| `doneLabel` | `string`   | `'已复制'` | 复制成功后文字                     |
| `variant`   | `Variant`  | `'quiet'`  | 按钮形态                           |
| `size`      | `Size`     | `'sm'`     | 按钮尺寸                           |
| `icon`      | `IconName` | `'copy'`   | 未复制态图标；成功后切换为 `check` |

```tsx
import { CopyButton } from '../ui';

<CopyButton text="https://dingle.example/invite/abc" label="复制链接" doneLabel="已复制" />;
```

### 6.12 Card / Panel

| 属性        | 类型          | 默认值  | 说明                 |
| ----------- | ------------- | ------- | -------------------- |
| `children`  | `ReactNode`   | —       | 卡片内容             |
| `className` | `string`      | `''`    | 附加样式类           |
| `flat`      | `boolean`     | `false` | 去阴影、使用细线边框 |
| `hover`     | `boolean`     | `false` | 悬停态层级           |
| `ink`       | `boolean`     | `false` | 墨底反白卡片         |
| `brand`     | `boolean`     | `false` | 朱红强调卡片         |
| `padSm`     | `boolean`     | `false` | 紧凑内边距           |
| `as`        | `ElementType` | `'div'` | 渲染的宿主元素       |

`Panel` 为分区容器，`outline` 为细边框形态；Card 与 Panel 圆角 12px。

```tsx
import { Card, Panel } from '../ui';

<Card hover padSm>
  <Panel outline>分区内容</Panel>
</Card>;
```

### 6.13 Alert

内联状态提示条，用于信息说明、正向反馈、提醒与危险告知。

| 属性        | 类型                                           | 默认值   | 说明                                                                                 |
| ----------- | ---------------------------------------------- | -------- | ------------------------------------------------------------------------------------ |
| `tone`      | `'info' \| 'success' \| 'warning' \| 'danger'` | `'info'` | 提示色调，对应 `--info-bg`、`--jade-50`、`--warn-bg`、`--danger-bg` 系列浅底与细边框 |
| `title`     | `ReactNode`                                    | —        | 提示标题                                                                             |
| `children`  | `ReactNode`                                    | —        | 描述正文                                                                             |
| `action`    | `ReactNode`                                    | —        | 右侧操作区                                                                           |
| `className` | `string`                                       | `''`     | 附加样式类                                                                           |

可访问性：`tone='danger'` 时渲染 `role="alert"`，其余 `tone` 为 `role="status"`；左侧自动配对应图标（info 配 `info`、success 配 `check-circle`、warning 与 danger 配 `alert`）。面板圆角 8px，浅底配细边框，不使用胶囊形态。

```tsx
import { Alert } from '../ui';

<Alert tone="success" title="表决已汇总" desc="共 12 名成员参与，结果已生成。" />
<Alert tone="warning" title="即将结束" desc="本次投票还有 10 分钟截止。" action={<Button size="sm">继续投票</Button>} />
```

### 6.14 Badge

状态徽章与标签。

| 属性       | 类型                                                             | 默认值      | 说明           |
| ---------- | ---------------------------------------------------------------- | ----------- | -------------- |
| `children` | `ReactNode`                                                      | —           | 徽章文字       |
| `tone`     | `'default' \| 'brand' \| 'jade' \| 'gold' \| 'ink' \| 'outline'` | `'default'` | 徽章色调       |
| `size`     | `'lg'`                                                           | —           | 大号徽章       |
| `icon`     | `IconName`                                                       | —           | 前置图标       |
| `dot`      | `boolean`                                                        | `false`     | 6px 状态小圆点 |

```tsx
import { Badge } from '../ui';

<Badge tone="jade" dot>已确认</Badge>
<Badge tone="brand" size="lg" icon="trophy">胜者</Badge>
```

### 6.15 Avatar / AvatarGroup

| 属性     | 类型                           | 默认值  | 说明                               |
| -------- | ------------------------------ | ------- | ---------------------------------- |
| `name`   | `string \| null`               | —       | 成员名称，用于首字提取与可访问名称 |
| `avatar` | `string \| null`               | —       | 头像地址                           |
| `size`   | `'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'`  | 头像尺寸                           |
| `ring`   | `boolean`                      | `false` | 外圈描边                           |
| `title`  | `string`                       | —       | 悬停提示                           |

`AvatarGroup` 以堆叠形式展示多名成员：

| 属性     | 类型                                                   | 默认值 | 说明                              |
| -------- | ------------------------------------------------------ | ------ | --------------------------------- |
| `people` | `{ name?: string \| null; avatar?: string \| null }[]` | —      | 成员列表                          |
| `max`    | `number`                                               | `4`    | 最多展示的头像数，超出折叠为 `+N` |
| `size`   | `'sm' \| 'md'`                                         | `'sm'` | 头像尺寸                          |

```tsx
import { Avatar, AvatarGroup } from '../ui';

<Avatar name="翁成航" />
<AvatarGroup people={members} max={4} />
```

### 6.16 Progress

进度条，`role="progressbar"` 并携带当前值与上下限。

| 属性    | 类型                         | 默认值   | 说明             |
| ------- | ---------------------------- | -------- | ---------------- |
| `value` | `number`                     | —        | 0–100 之间的数值 |
| `tone`  | `'ink' \| 'brand' \| 'jade'` | `'ink'`  | 填充色           |
| `thin`  | `boolean`                    | `false`  | 细进度条         |
| `large` | `boolean`                    | `false`  | 大进度条         |
| `label` | `string`                     | `'进度'` | 可访问名称       |

```tsx
import { Progress } from '../ui';

<Progress value={72} tone="jade" thin label="参与进度" />;
```

### 6.17 空态 / 错误 / 骨架

| 组件         | 属性                                                                                                       | 说明                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `EmptyState` | `icon?: IconName`（默认 `inbox`）、`title: ReactNode`、`desc?: ReactNode`、`action?: ReactNode`            | 列表与页面的空状态，居中展示图标、标题、说明与行动入口                                                |
| `ErrorPanel` | `title?: ReactNode`（默认 `'加载失败'`）、`desc?: ReactNode`、`onRetry?: () => void`、`action?: ReactNode` | 浅朱底错误面板（`dg-error`）：左侧警示图标 + 标题/描述 + 重试 secondary 小按钮；不再包裹在 `Panel` 内 |
| `Skeleton`   | `lines?: number`（默认 `3`）、`className?: string`                                                         | 加载骨架屏，内容标记 `aria-hidden`                                                                    |

```tsx
import { EmptyState, ErrorPanel, Skeleton } from '../ui';

<EmptyState icon="inbox" title="还没有决策" desc="创建一个决定并邀请成员参与" action={<Button>新建决策</Button>} />
<ErrorPanel onRetry={load} desc="网络连接异常，请稍后重试" />
<Skeleton lines={4} />
```

### 6.18 Verdict

结论横幅，用于呈现最终决策结果。

| 属性       | 类型                         | 默认值  | 说明           |
| ---------- | ---------------------------- | ------- | -------------- |
| `label`    | `ReactNode`                  | —       | 结论上方小标签 |
| `children` | `ReactNode`                  | —       | 结论主体       |
| `tone`     | `'ink' \| 'brand' \| 'jade'` | `'ink'` | 横幅色调       |
| `sub`      | `ReactNode`                  | —       | 结论补充说明   |
| `right`    | `ReactNode`                  | —       | 右侧附加内容   |

```tsx
import { Verdict } from '../ui';

<Verdict tone="jade" label="最终结论" sub="按多数决规则产生">
  晚餐选择火锅
</Verdict>;
```

### 6.19 Steps

步骤条，用于多环节流程的进度指示。

| 属性      | 类型       | 默认值 | 说明                    |
| --------- | ---------- | ------ | ----------------------- |
| `steps`   | `string[]` | —      | 步骤名称列表            |
| `current` | `number`   | —      | 当前步骤序号（从 0 起） |

已完成步骤显示对勾，当前步骤高亮，未到达步骤为静态序号。

```tsx
import { Steps } from '../ui';

<Steps steps={['发起', '表决', '汇总', '公布']} current={2} />;
```

### 6.20 SectionHead

区块标题结构，支持眉题、标题、说明与右侧行动入口。

| 属性      | 类型        | 默认值  | 说明         |
| --------- | ----------- | ------- | ------------ |
| `eyebrow` | `ReactNode` | —       | 标题上方眉题 |
| `title`   | `ReactNode` | —       | 区块标题     |
| `desc`    | `ReactNode` | —       | 标题下说明   |
| `action`  | `ReactNode` | —       | 右侧操作区   |
| `center`  | `boolean`   | `false` | 居中排布     |

```tsx
import { SectionHead } from '../ui';

<SectionHead
  eyebrow="进行中"
  title="本次表决"
  desc="成员投票结束后自动汇总"
  action={<Button size="sm">查看详情</Button>}
/>;
```

### 6.21 Stat

指标卡片，数字默认套用等宽数字字形。

| 属性    | 类型                | 默认值 | 说明       |
| ------- | ------------------- | ------ | ---------- |
| `label` | `ReactNode`         | —      | 指标名称   |
| `value` | `ReactNode`         | —      | 指标数值   |
| `unit`  | `ReactNode`         | —      | 数值单位   |
| `hint`  | `ReactNode`         | —      | 指标附注   |
| `tone`  | `'brand' \| 'jade'` | —      | 指标强调色 |

```tsx
import { Stat } from '../ui';

<Stat label="参与成员" value={12} unit="人" hint="共 15 人受邀" tone="jade" />;
```

### 6.22 Icon

内联 SVG 图标集，24 视口，描边线稿；禁止使用 emoji 充当图标。

| 属性          | 类型            | 默认值  | 说明                 |
| ------------- | --------------- | ------- | -------------------- |
| `name`        | `IconName`      | —       | 图标名称             |
| `size`        | `number`        | `20`    | 图标尺寸（px）       |
| `strokeWidth` | `number`        | `1.75`  | 描边宽度             |
| `className`   | `string`        | —       | 附加样式类           |
| `style`       | `CSSProperties` | —       | 内联样式             |
| `filled`      | `boolean`       | `false` | 是否填充当前色       |
| `aria-hidden` | `boolean`       | `true`  | 是否从辅助技术中隐藏 |

可用图标名称：`check`、`check-circle`、`x`、`x-circle`、`plus`、`minus`、`arrow-right`、`arrow-left`、`arrow-up-right`、`chevron-down`、`chevron-up`、`chevron-right`、`copy`、`share`、`download`、`upload`、`link`、`users`、`user`、`calendar`、`clock`、`list`、`bar-chart`、`shield`、`sparkles`、`settings`、`logout`、`login`、`trash`、`edit`、`lock`、`eye`、`eye-off`、`alert`、`info`、`refresh`、`sun`、`moon`、`monitor`、`home`、`grid`、`menu`、`external`、`mail`、`key`、`trophy`、`flag`、`star`、`wallet`、`scale`、`swap`、`target`、`inbox`、`github`、`filter`、`grip`。

```tsx
import { Icon } from '../ui';

<Icon name="filter" size={16} />;
```

## 7. 数据可视化规范

### 7.1 通用口径

- **色彩克制**：图表主色使用 `--ink` 或语义色（`--brand`、`--jade`），不引入彩虹多色编码；对照项通过明度与边框区分。
- **0 值处理**：数值为 0 时条宽与柱高严格为 0，不绘制最小假条；0 值在文字读数中如实呈现。
- **等宽数字**：所有数值、票数、百分比套用 `.num` 等宽数字字形，纵向对齐。
- **对比度**：图表文字与底色对比度满足正文 4.5:1、大字号 3:1；轨道与填充色边界区分不依赖单一色相。
- **可访问名称**：图表容器携带 `role="img"` 或 `role="group"` 与描述当前数据的可访问标签；标题与附注通过 `title` 提供完整读数。

### 7.2 BarList

横条排行组件。

| 属性          | 类型                                                                                      | 默认值    | 说明               |
| ------------- | ----------------------------------------------------------------------------------------- | --------- | ------------------ |
| `items`       | `{ label: ReactNode; value: number; share?: number; note?: ReactNode; lead?: boolean }[]` | —         | 排行条目           |
| `tone`        | `'brand' \| 'jade'`                                                                       | `'brand'` | 条带颜色           |
| `showShare`   | `boolean`                                                                                 | `true`    | 数值后是否附带单位 |
| `unit`        | `string`                                                                                  | `'%'`     | 数值单位           |
| `formatValue` | `(v: number) => string`                                                                   | —         | 自定义数值格式化   |

领先项以 `--brand` 条带配方形名次小标；0 值条宽严格为 0；轨道高 5px、2.5px 微圆角。

### 7.3 PairwiseMatrix

两两对比矩阵，使用原生 `table` 与 `scope` 表头。

| 属性       | 类型                              | 默认值 | 说明             |
| ---------- | --------------------------------- | ------ | ---------------- |
| `options`  | `{ id: string; label: string }[]` | —      | 选项列表         |
| `matrix`   | `number[][]`                      | —      | 两两对比人数矩阵 |
| `winnerId` | `string \| null`                  | —      | 胜者选项标识     |

胜方格使用玉绿浅底 `--jade-50` 配 `--jade` 字；负方格使用浅暖灰 `--paper-2` 或极浅暖红；对角线显示 `—`。窄屏容器提供横向滚动并可聚焦；矩阵附带只读说明文案，单元格标题提示完整对比读数。

### 7.4 ColumnChart

柱状图，用于数值分布展示。

| 属性     | 类型                                 | 默认值           | 说明             |
| -------- | ------------------------------------ | ---------------- | ---------------- |
| `data`   | `{ label: string; value: number }[]` | —                | 柱形数据         |
| `height` | `number`                             | `120`            | 图表高度（px）   |
| `tone`   | `string`                             | `'var(--brand)'` | 柱形颜色         |
| `labels` | `boolean`                            | `true`           | 是否显示横轴标签 |

0 值柱形高度严格为 0，不绘制最小假条；柱形顶部 3px 微圆角，底部以 `--line-2` 作为基线；横轴标签按步长抽样（最多约 5 个刻度），末位刻度仅在与上一刻度间隔不小于 2 列时补入，标签允许在空列内对称延伸以避免截断与重叠。

### 7.5 ScoreRing

评分环，用于百分制评分展示。

| 属性    | 类型     | 默认值 | 说明           |
| ------- | -------- | ------ | -------------- |
| `score` | `number` | —      | 0–100 评分     |
| `size`  | `number` | `96`   | 环体尺寸（px） |
| `label` | `string` | —      | 可访问名称     |
| `sub`   | `string` | —      | 环内附注       |

评分段配色：≥80 玉绿 `--jade`，≥60 金色 `--gold`，其余朱红 `--brand`；环内数字使用等宽数字字形。

### 7.6 Turnout

参与率进度组件。

| 属性    | 类型     | 默认值     | 说明       |
| ------- | -------- | ---------- | ---------- |
| `voted` | `number` | —          | 已参与人数 |
| `total` | `number` | —          | 总人数     |
| `label` | `string` | `'参与率'` | 组件标签   |

读数格式为 `voted/total · 百分比%`，数字使用等宽字形；进度条为细玉绿形态。

## 8. 无障碍基线

界面遵循 WCAG 2.2 AA。以下为强制基线：

### 8.1 对比度

- 正文文字与底色对比度 ≥ 4.5:1。
- 大字号（18px 及以上，或 14px 加粗及以上）对比度 ≥ 3:1。
- 控件边界、图标与状态图形等非文本对比 ≥ 3:1；表单控件使用 `--control-border`。

### 8.2 触控目标

可点击控件的最小触控目标不小于 24px；相邻可点击元素之间保留足够间距，避免误触。

### 8.3 焦点可见

- 键盘聚焦时显示 2px 可见 `:focus-visible` 外描边，焦点环使用朱红系 `--ring` 口径。
- 焦点顺序与视觉顺序一致；不可见元素不进入 Tab 序列。

### 8.4 键盘与语义

- **Modal**：焦点陷阱在弹窗内部循环；Esc 关闭；关闭后焦点归还触发元素；背景节点置 `inert` 并隐藏。
- **Tabs**：支持左右 / 上下方向键循环切换、Home / End 跳转首尾；标签与面板通过 `aria-controls`、`aria-labelledby` 互相关联。
- **Segmented**：`role="group"` 分组，选项以 `aria-pressed` 表达选中态，方向键导航与焦点转移。
- **RadioCard**：`radio` 模式使用 `role="radio"` 与 `aria-checked`；`toggle` 模式使用 `aria-pressed`；同组单选需配合 `role="radiogroup"`。
- **Chip**：可交互芯片渲染为按钮；选中态除视觉外通过按钮状态属性表达。
- **Switch**：`role="switch"` 与 `aria-checked` 同步。
- 所有交互控件可仅通过键盘完成操作；不依赖鼠标悬停作为唯一信息来源。

### 8.5 减少动态效果

遵循 `prefers-reduced-motion`：用户关闭动态效果后，非必要动画与位移全部关闭，仅保留必要的状态切换。

## 9. 动效规范

### 9.1 时长与缓动

| 令牌         | 时长  | 用途                           |
| ------------ | ----- | ------------------------------ |
| `--dur-fast` | 120ms | 按压态、选中态切换、小图标反馈 |
| `--dur`      | 200ms | 悬停态、面板展开、常规过渡     |
| `--dur-slow` | 320ms | 入场编排、弹窗浮现、区块加载   |

缓动口径：`--ease: cubic-bezier(0.22, 0.8, 0.24, 1)`、`--ease-out: cubic-bezier(0.16, 1, 0.3, 1)`。

### 9.2 位移与克制原则

- 位移动效幅度 ≤ 2px，不做大幅滑入滑出；浮层与弹窗以淡入为主。
- 动效只服务于状态变化与层级提示，不添加装饰性循环动画。
- 进度、数值变化等数据反馈避免跳动；`prefers-reduced-motion` 下时长令牌回落至 1ms。

## 10. 暗色主题

### 10.1 启用方式

在根节点声明 `data-theme="dark"`，令牌同时设置 `color-scheme: dark`；表单控件、滚动条与系统 UI 按暗色口径渲染。

### 10.2 暗色令牌口径

| 类别        | 令牌与暗面色值                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 纸面        | `--paper: #131110`、`--paper-2: #1A1715`、`--paper-3: #24201C`、`--surface: #1C1917`、`--surface-2: #23201C`                   |
| 墨色        | `--ink: #F5EFE7`、`--ink-2: #E4DBD0`、`--ink-3: #C9BFB3`、`--muted: #ADA295`、`--muted-2: #A2978A`                             |
| 线条        | `--line: #2A2520`、`--line-2: #3A332B`、`--line-strong: #554A3E`、`--control-border: #8D7E6D`                                  |
| 品牌        | `--brand: #F06A56`（链接与文字强调）；实心主按钮固定 `--btn-primary-bg: #C2321E`、`--btn-primary-fg: #FFFFFF`，hover `#D43C27` |
| 玉绿        | `--jade: #52BDA2`、`--jade-50: #172A24`                                                                                        |
| 警示金      | `--gold`、`--warn` 暗面色值以 `tokens.css` 暗色令牌为准；`--warn-bg: #2E2412`                                                  |
| 危险 / 信息 | `--danger: #FF7B72`、`--danger-bg: #3A1A17`；`--info: #9CC0F2`、`--info-bg: #17243A`                                           |

### 10.3 层级与对比

- 暗色下实心主按钮保持深朱底白字，不使用亮红底配白字，避免对比不足。
- 卡片表面与页面底色保持一档明度差；层级区分优先依靠边框 `--line` 系列与阴影，不靠高饱和色块。
- 暗色阴影使用黑色透明叠加（见 `tokens.css` 暗色 `--sh-1` 至 `--sh-4`），层级比 Light 更沉，不泛灰。
- 正文与辅助文字在暗色底上仍满足 4.5:1；弱化文字不低于 `--muted` 口径。

## 11. 页面布局建议

### 11.1 单一主行动

每一屏只保留一个主 CTA，使用 primary 形态；其余操作收敛为 secondary、ghost 或 quiet。主 CTA 的位置遵循页面既有阅读路径，长页面的底部操作栏可吸底固定。

### 11.2 操作栏与层级

- 页面顶部为标题与次级操作；主体内容按栅格排布；底部为提交或确认类操作。
- 并列卡片使用统一内边距与间距；卡片之间的留白不小于 `--s-3`，卡片内边距默认 `--s-4`，紧凑场景使用 `padSm`。
- 表格与列表保持稳定密度：行高一致，对齐方式统一，长文本截断并保留完整标题提示。

### 11.3 空态、加载与错误

- 尚未产生数据的列表使用 `EmptyState`，说明当前状态并给出唯一行动入口。
- 异步内容加载期间展示 `Skeleton`，避免内容跳动；加载失败使用 `ErrorPanel` 提供重试。
- 空态、错误态与正常态共用同一栅格与容器宽度，不单独设计布局。

### 11.4 页脚

应用壳页脚使用竖排链接列，常规布局最多四列；列内链接纵向排列，列间距使用 `--s-6` 量级。窄屏断点下链接列回落为单列竖排。页脚文字使用弱化墨色，不使用语义色装饰。

### 11.5 页面装配顺序

1. 确定本屏的主行动与读者目标；
2. 排布标题、说明与核心结论；
3. 填入列表、卡片与数据可视化；
4. 收敛次要操作与辅助链接；
5. 对照无障碍基线与色彩语义逐项核验。
