/**
 * 三大能力模块的小型可视化（纯 CSS / 手写 SVG，静态示例）。
 * - DecisionViz：排名条 + 两两矩阵缩略
 * - SplitViz：三人转账箭头图
 * - ScheduleViz：7 天 × 4 人班表格子
 */

/* ---------------- 决策：排名条 + 矩阵缩略 ---------------- */

const DECISION_ROWS = [
  { label: '火锅', value: 4, lead: true },
  { label: '烧烤', value: 2, lead: false },
  { label: '奶茶', value: 1, lead: false }
];

const MATRIX = [
  [0, 3, 2],
  [1, 0, 2],
  [2, 1, 0]
];

export function DecisionViz() {
  return (
    <div className="md-viz">
      <div className="dg-bars">
        {DECISION_ROWS.map((r) => (
          <div className="dg-bar" data-lead={r.lead ? 'true' : 'false'} key={r.label}>
            <div className="dg-bar__label">
              <span className="truncate">{r.label}</span>
            </div>
            <div className="dg-bar__value num">{r.value}</div>
            <div className="dg-bar__track">
              <div className="dg-bar__fill" style={{ width: `${(r.value / 4) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <div
        className="dg-matrix md-viz__matrix"
        style={{ gridTemplateColumns: `repeat(4, minmax(34px, 1fr))` }}
        role="img"
        aria-label="两两对比矩阵缩略示意：行与列交叉处颜色表示胜负"
      >
        <div className="dg-matrix__head" />
        {DECISION_ROWS.map((r) => (
          <div className="dg-matrix__head" key={r.label}>
            {r.label}
          </div>
        ))}
        {DECISION_ROWS.map((row, i) => (
          <div key={row.label} className="contents">
            <div className="dg-matrix__head" style={{ justifyContent: 'flex-start' }}>
              {row.label}
            </div>
            {DECISION_ROWS.map((_, j) => (
              <div
                className="dg-matrix__cell num"
                key={j}
                data-self={i === j ? 'true' : undefined}
                data-win={i === j ? undefined : MATRIX[i][j] > MATRIX[j][i] ? 'true' : 'false'}
              >
                {MATRIX[i][j]}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- 分配：转账箭头图 ---------------- */

export function SplitViz() {
  const nodes = [
    { id: 'm1', name: '阿航', x: 36, y: 78 },
    { id: 'm2', name: '大文', x: 214, y: 32 },
    { id: 'm3', name: '妙莹', x: 214, y: 124 }
  ];
  const arrows = [
    { from: 'm1', to: 'm3', label: '¥18' },
    { from: 'm2', to: 'm3', label: '¥6' }
  ];
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  return (
    <svg
      viewBox="0 0 250 156"
      className="md-viz__svg"
      role="img"
      aria-label="三人 AA 分账转账示意图：阿航付给妙莹 18 元，大文付给妙莹 6 元，共两笔结清"
    >
      <defs>
        <marker
          id="md-arrow"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--ink-3)" />
        </marker>
      </defs>
      {arrows.map((a, i) => {
        const s = byId[a.from];
        const t = byId[a.to];
        const mx = (s.x + t.x) / 2;
        const my = (s.y + t.y) / 2;
        return (
          <g key={i}>
            <line
              x1={s.x + (t.x > s.x ? 24 : -24)}
              y1={s.y}
              x2={t.x + (t.x > s.x ? -24 : 24)}
              y2={t.y}
              stroke="var(--ink-3)"
              strokeWidth="1.6"
              markerEnd="url(#md-arrow)"
            />
            <text x={mx} y={my - 6} textAnchor="middle" className="num" fontSize="11" fill="var(--ink-2)">
              {a.label}
            </text>
          </g>
        );
      })}
      {nodes.map((n) => (
        <g key={n.id}>
          <circle cx={n.x} cy={n.y} r="24" fill="var(--paper-2)" stroke="var(--line-2)" strokeWidth="1.2" />
          <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="12" fill="var(--ink-2)">
            {n.name}
          </text>
        </g>
      ))}
    </svg>
  );
}

/* ---------------- 排班：7 天 × 4 人 ---------------- */

const DAYS = ['一', '二', '三', '四', '五', '六', '日'];
const PEOPLE = ['阿航', '妙莹', '大文', '小周'];
/* 格子值：人名或空；1 表示该成员这天不可用 */
const GRID: Record<string, Record<number, { who?: string; off?: boolean }>> = {
  阿航: { 0: {}, 1: { who: '阿航' }, 2: {}, 3: { off: true }, 4: {}, 5: { who: '阿航' }, 6: {} },
  妙莹: { 0: { who: '妙莹' }, 1: {}, 2: { off: true }, 3: {}, 4: { who: '妙莹' }, 5: {}, 6: {} },
  大文: { 0: {}, 1: { off: true }, 2: { who: '大文' }, 3: {}, 4: {}, 5: {}, 6: { who: '大文' } },
  小周: { 0: { off: true }, 1: {}, 2: {}, 3: { who: '小周' }, 4: { off: true }, 5: { who: '小周' }, 6: {} }
};

export function ScheduleViz() {
  return (
    <div className="md-sched" role="img" aria-label="一周排班示意图：4 名成员、7 天，标出值班与不可用">
      <div className="md-sched__corner" />
      {DAYS.map((d) => (
        <div className="md-sched__head" key={d}>
          周{d}
        </div>
      ))}
      {PEOPLE.map((p) => (
        <div key={p} className="contents">
          <div className="md-sched__label">{p}</div>
          {DAYS.map((_, day) => {
            const cell = GRID[p][day];
            return (
              <div
                key={day}
                className={`md-sched__cell ${cell.who ? 'md-sched__cell--on' : ''} ${
                  cell.off ? 'md-sched__cell--off' : ''
                }`}
                aria-label={
                  cell.who ? `${p} 周${DAYS[day]} 值班` : cell.off ? `${p} 周${DAYS[day]} 不可用` : ''
                }
              >
                {cell.who ? '值' : cell.off ? '休' : ''}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
